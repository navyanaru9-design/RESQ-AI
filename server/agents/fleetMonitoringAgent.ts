import { z } from 'zod';
import {
  AgentExecutionRecord,
  Incident,
  IncidentSchema,
  ResourceStock,
  Vehicle,
  VehicleSchema,
  VillageAllocation,
  VillageAllocationSchema,
} from '../../shared/types.ts';

const FleetInputSchema = z.object({
  runId: z.string().min(1),
  rankedIncidents: z.array(IncidentSchema).min(1),
  allocations: z.array(VillageAllocationSchema).min(1),
  vehicles: z.array(VehicleSchema).min(1),
});

export interface VehicleAssignmentPlan {
  incidentId: string;
  villageName: string;
  primaryWarehouseId: string;
  vehicleId: string | null;
  vehicleCallsign: string | null;
  dispatchCargo: ResourceStock;
  selectionReason: string;
  capacityWarnings: string[];
}

function estimatePayloadKg(cargo: ResourceStock): number {
  return Math.round(
    cargo.waterLiters * 1.0 +
      cargo.foodPackets * 0.85 +
      cargo.medicalKits * 2.2 +
      cargo.emergencySupplyKits * 4.5,
  );
}

export function runFleetMonitoringAgent(rawInput: {
  runId: string;
  rankedIncidents: Incident[];
  allocations: VillageAllocation[];
  vehicles: Vehicle[];
}): {
  assignments: VehicleAssignmentPlan[];
  updatedVehicles: Vehicle[];
  record: AgentExecutionRecord;
} {
  const startMs = Date.now();
  const parsed = FleetInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new Error(`Fleet Management Agent validation failed: ${parsed.error.message}`);
  }

  const { runId, rankedIncidents, allocations } = parsed.data;
  const updatedVehicles: Vehicle[] = structuredClone(parsed.data.vehicles);
  const warnings: string[] = [];

  const unavailableUnits = updatedVehicles.filter((v) => v.status !== 'Available');
  for (const unit of unavailableUnits) {
    warnings.push(
      `Excluded ${unit.callsign} (${unit.id}): status '${unit.status}' (${unit.operationalCondition}).`,
    );
  }

  const assignedVehicleIds = new Set<string>();
  const assignments: VehicleAssignmentPlan[] = [];

  for (const incident of rankedIncidents) {
    const alloc = allocations.find((a) => a.incidentId === incident.id);
    if (!alloc) continue;

    const primarySource = [...alloc.warehouseSources].sort(
      (a, b) =>
        b.waterLiters +
        b.foodPackets +
        b.emergencySupplyKits -
        (a.waterLiters + a.foodPackets + a.emergencySupplyKits),
    )[0];

    const primaryWarehouseId = primarySource?.warehouseId ?? 'WH-AP-01';
    const hasCargo =
      alloc.allocated.waterLiters +
        alloc.allocated.foodPackets +
        alloc.allocated.medicalKits +
        alloc.allocated.emergencySupplyKits >
      0;

    if (!hasCargo) {
      warnings.push(
        `No allocated stock available for ${incident.villageName}; vehicle dispatch held.`,
      );
      assignments.push({
        incidentId: incident.id,
        villageName: incident.villageName,
        primaryWarehouseId,
        vehicleId: null,
        vehicleCallsign: null,
        dispatchCargo: {
          waterLiters: 0,
          foodPackets: 0,
          medicalKits: 0,
          emergencySupplyKits: 0,
        },
        selectionReason: 'No vehicle assigned because allocated stock for this village is zero.',
        capacityWarnings: ['Zero stock allocated — vehicle not dispatched.'],
      });
      continue;
    }

    const candidates = updatedVehicles.filter(
      (v) => v.status === 'Available' && !assignedVehicleIds.has(v.id),
    );

    if (candidates.length === 0) {
      warnings.push(
        `No operational vehicles remaining for ${incident.villageName} (${incident.id}); double-booking prevented.`,
      );
      assignments.push({
        incidentId: incident.id,
        villageName: incident.villageName,
        primaryWarehouseId,
        vehicleId: null,
        vehicleCallsign: null,
        dispatchCargo: {
          waterLiters: 0,
          foodPackets: 0,
          medicalKits: 0,
          emergencySupplyKits: 0,
        },
        selectionReason:
          'All operational vehicles are already committed to higher-priority missions; double-booking prevented.',
        capacityWarnings: ['No available vehicle in fleet pool.'],
      });
      continue;
    }

    const neededKg = estimatePayloadKg(alloc.allocated);

    const rankedCandidates = [...candidates].sort((a, b) => {
      const scoreVehicle = (v: Vehicle) => {
        let score = 0;
        // High-water flood capability and clearance take top precedence for severely inundated villages
        if (incident.floodDepthMeters >= 1.5) {
          score += v.floodCapable ? 40 : -35;
          score += Math.min(42, v.maxFloodDepthMeters * 28);
        }
        if (v.homeWarehouseId === primaryWarehouseId) score += 12;
        const fitRatio = Math.min(1, v.capacity.maxPayloadKg / Math.max(1, neededKg));
        score += fitRatio * 28;
        score += (v.fuelPercent / 100) * 10;
        return score;
      };
      return scoreVehicle(b) - scoreVehicle(a);
    });

    const selected = rankedCandidates[0];
    assignedVehicleIds.add(selected.id);
    selected.status = 'Assigned';

    const capacityWarnings: string[] = [];
    if (incident.floodDepthMeters > selected.maxFloodDepthMeters) {
      capacityWarnings.push(
        `Village depth (${incident.floodDepthMeters}m) exceeds ${selected.callsign} clearance (${selected.maxFloodDepthMeters}m); elevated bypass corridor mandatory.`,
      );
      warnings.push(...capacityWarnings);
    }

    const dispatchCargo: ResourceStock = {
      waterLiters: Math.min(alloc.allocated.waterLiters, selected.capacity.waterLiters),
      foodPackets: Math.min(alloc.allocated.foodPackets, selected.capacity.foodPackets),
      medicalKits: Math.min(alloc.allocated.medicalKits, selected.capacity.medicalKits),
      emergencySupplyKits: Math.min(
        alloc.allocated.emergencySupplyKits,
        selected.capacity.emergencySupplyKits,
      ),
    };

    if (
      dispatchCargo.waterLiters < alloc.allocated.waterLiters ||
      dispatchCargo.foodPackets < alloc.allocated.foodPackets ||
      dispatchCargo.medicalKits < alloc.allocated.medicalKits ||
      dispatchCargo.emergencySupplyKits < alloc.allocated.emergencySupplyKits
    ) {
      const msg = `${selected.callsign} single-sortie payload cap applied (${selected.capacity.maxPayloadKg.toLocaleString()} kg max).`;
      capacityWarnings.push(msg);
      warnings.push(msg);
    }

    const selectionReason = `Selected ${selected.callsign} (${selected.type}): ${
      selected.floodCapable ? 'flood-capable' : 'standard clearance'
    } (${selected.maxFloodDepthMeters}m max depth), ${selected.capacity.maxPayloadKg.toLocaleString()} kg capacity, ${selected.fuelPercent}% fuel, staged at ${selected.homeWarehouseId}.`;

    assignments.push({
      incidentId: incident.id,
      villageName: incident.villageName,
      primaryWarehouseId,
      vehicleId: selected.id,
      vehicleCallsign: selected.callsign,
      dispatchCargo,
      selectionReason,
      capacityWarnings,
    });
  }

  const assignedCount = assignments.filter((a) => a.vehicleId !== null).length;

  const record: AgentExecutionRecord = {
    id: `${runId}-AGT-03`,
    runId,
    stepOrder: 3,
    agentName: 'Fleet Management Agent',
    taskPerformed:
      'Audit vehicle readiness, match carrying capacity and flood clearance to mission cargo, and assign unique vehicles without double-booking.',
    status: warnings.length > 0 ? 'Completed with Warnings' : 'Completed',
    timestamp: new Date().toISOString(),
    durationMs: Math.max(9, Date.now() - startMs),
    inputSummary: {
      totalFleet: parsed.data.vehicles.length,
      availableBeforeDispatch: parsed.data.vehicles.filter((v) => v.status === 'Available').length,
      excludedUnavailable: unavailableUnits.length,
    },
    decision: `Assigned ${assignedCount} unique mission-ready vehicle(s) across ${rankedIncidents.length} prioritized villages; excluded ${unavailableUnits.length} non-operational unit(s).`,
    explanation: assignments.map((a) => `${a.villageName}: ${a.selectionReason}`).join(' '),
    outputSummary: {
      assignments: assignments.map((a) => ({
        village: a.villageName,
        vehicleId: a.vehicleId ?? 'UNASSIGNED',
        callsign: a.vehicleCallsign ?? 'NONE',
        cargoWaterL: a.dispatchCargo.waterLiters,
        cargoFood: a.dispatchCargo.foodPackets,
        cargoMedical: a.dispatchCargo.medicalKits,
        cargoEmergency: a.dispatchCargo.emergencySupplyKits,
      })),
    },
    warnings,
    errors: [],
  };

  return {
    assignments,
    updatedVehicles,
    record,
  };
}
