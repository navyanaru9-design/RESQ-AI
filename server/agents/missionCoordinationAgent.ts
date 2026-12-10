import {
  AgentExecutionRecord,
  Incident,
  ReliefMission,
  ReliefMissionSchema,
  Vehicle,
  VillageAllocation,
  Warehouse,
} from '../../shared/types.ts';
import { ScoredIncidentAnalysis } from './disasterIntelligenceAgent.ts';
import { VehicleAssignmentPlan } from './fleetMonitoringAgent.ts';
import { RouteDecision } from './routeIntelligenceAgent.ts';

export function runMissionCoordinationAgent(params: {
  runId: string;
  rankedIncidents: Incident[];
  analyses: ScoredIncidentAnalysis[];
  allocations: VillageAllocation[];
  assignments: VehicleAssignmentPlan[];
  routeDecisions: RouteDecision[];
  warehouses: Warehouse[];
  vehicles: Vehicle[];
}): {
  missions: ReliefMission[];
  updatedVehicles: Vehicle[];
  updatedIncidents: Incident[];
  conflictsResolved: number;
  record: AgentExecutionRecord;
} {
  const startMs = Date.now();
  const {
    runId,
    rankedIncidents,
    analyses,
    allocations,
    assignments,
    routeDecisions,
    warehouses,
    vehicles,
  } = params;

  const updatedVehicles = structuredClone(vehicles);
  const updatedIncidents = structuredClone(rankedIncidents);
  const missions: ReliefMission[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];
  const seenIncidentIds = new Set<string>();
  const committedVehicleIds = new Set<string>();
  let conflictsResolved = 0;

  for (let idx = 0; idx < updatedIncidents.length; idx++) {
    const incident = updatedIncidents[idx];
    if (seenIncidentIds.has(incident.id)) {
      conflictsResolved++;
      warnings.push(`Duplicate incident mission request prevented for ${incident.id}.`);
      continue;
    }
    seenIncidentIds.add(incident.id);

    const analysis = analyses.find((a) => a.incidentId === incident.id);
    const alloc = allocations.find((a) => a.incidentId === incident.id);
    const vehiclePlan = assignments.find((a) => a.incidentId === incident.id);
    const routeDec = routeDecisions.find((r) => r.incidentId === incident.id);

    if (!alloc || !vehiclePlan || !routeDec) {
      errors.push(`Incomplete upstream handoff data for ${incident.villageName} (${incident.id}).`);
      continue;
    }

    const selectedRoute = routeDec.selectedRoute;
    const warehouseId = selectedRoute?.originWarehouseId ?? vehiclePlan.primaryWarehouseId;
    const warehouse = warehouses.find((w) => w.id === warehouseId);
    const missionWarnings: string[] = [...vehiclePlan.capacityWarnings];

    // Conflict check 1: Prevent duplicate vehicle booking (prefer vehicle staged at selected route origin)
    let resolvedVehicleId = vehiclePlan.vehicleId;
    let resolvedCallsign = vehiclePlan.vehicleCallsign;
    let resolvedVehicleReason = vehiclePlan.selectionReason;
    let resolvedCargo = { ...vehiclePlan.dispatchCargo };

    const pickVehicleCapacityCargo = (veh: Vehicle) => ({
      waterLiters: Math.min(alloc.allocated.waterLiters, veh.capacity.waterLiters),
      foodPackets: Math.min(alloc.allocated.foodPackets, veh.capacity.foodPackets),
      medicalKits: Math.min(alloc.allocated.medicalKits, veh.capacity.medicalKits),
      emergencySupplyKits: Math.min(
        alloc.allocated.emergencySupplyKits,
        veh.capacity.emergencySupplyKits,
      ),
    });

    if (resolvedVehicleId && committedVehicleIds.has(resolvedVehicleId)) {
      conflictsResolved++;
      warnings.push(
        `Resolved duplicate vehicle booking for ${resolvedCallsign}; searching standby fleet for ${incident.villageName}.`,
      );
      const standbyPool = updatedVehicles.filter(
        (v) => v.status === 'Available' && !committedVehicleIds.has(v.id),
      );
      const fallbackVeh =
        standbyPool.find((v) => selectedRoute && v.homeWarehouseId === selectedRoute.originWarehouseId) ??
        standbyPool[0];
      if (fallbackVeh) {
        resolvedVehicleId = fallbackVeh.id;
        resolvedCallsign = fallbackVeh.callsign;
        resolvedCargo = pickVehicleCapacityCargo(fallbackVeh);
        resolvedVehicleReason = `Re-assigned standby ${fallbackVeh.callsign} during conflict resolution.`;
      } else {
        resolvedVehicleId = null;
        resolvedCallsign = null;
        resolvedVehicleReason = 'Held due to fleet conflict resolution (no alternate vehicle free).';
      }
    }

    // Conflict check 2: Vehicle clearance & depot-corridor origin alignment
    if (resolvedVehicleId && selectedRoute) {
      const assignedVeh = updatedVehicles.find((v) => v.id === resolvedVehicleId);
      if (assignedVeh && selectedRoute.surfaceWaterMeters > assignedVeh.maxFloodDepthMeters) {
        const higherClearance = updatedVehicles.find(
          (v) =>
            v.status === 'Available' &&
            !committedVehicleIds.has(v.id) &&
            v.maxFloodDepthMeters >= selectedRoute.surfaceWaterMeters,
        );
        if (higherClearance) {
          conflictsResolved++;
          assignedVeh.status = 'Available';
          assignedVeh.assignedMissionId = null;
          resolvedVehicleId = higherClearance.id;
          resolvedCallsign = higherClearance.callsign;
          resolvedCargo = pickVehicleCapacityCargo(higherClearance);
          resolvedVehicleReason = `Swapped to ${higherClearance.callsign} (${higherClearance.maxFloodDepthMeters}m clearance) to safely traverse ${selectedRoute.name} (${selectedRoute.surfaceWaterMeters}m water).`;
        }
      } else if (
        assignedVeh &&
        assignedVeh.homeWarehouseId !== selectedRoute.originWarehouseId
      ) {
        const originAligned = updatedVehicles.find(
          (v) =>
            v.status === 'Available' &&
            !committedVehicleIds.has(v.id) &&
            v.homeWarehouseId === selectedRoute.originWarehouseId &&
            v.maxFloodDepthMeters >= selectedRoute.surfaceWaterMeters &&
            v.maxFloodDepthMeters >= assignedVeh.maxFloodDepthMeters,
        );
        if (originAligned) {
          conflictsResolved++;
          assignedVeh.status = 'Available';
          assignedVeh.assignedMissionId = null;
          resolvedVehicleId = originAligned.id;
          resolvedCallsign = originAligned.callsign;
          resolvedCargo = pickVehicleCapacityCargo(originAligned);
          resolvedVehicleReason = `Aligned dispatch with ${selectedRoute.originWarehouseId} corridor origin using ${originAligned.callsign} (${originAligned.maxFloodDepthMeters}m clearance, ${originAligned.capacity.maxPayloadKg.toLocaleString()} kg payload).`;
        }
      }
    }

    if (
      alloc.shortage.waterLiters > 0 ||
      alloc.shortage.foodPackets > 0 ||
      alloc.shortage.medicalKits > 0 ||
      alloc.shortage.emergencySupplyKits > 0
    ) {
      missionWarnings.push(
        `Supply deficit: ${alloc.shortage.waterLiters.toLocaleString()} L water, ${alloc.shortage.foodPackets.toLocaleString()} food, ${alloc.shortage.medicalKits.toLocaleString()} medical, ${alloc.shortage.emergencySupplyKits.toLocaleString()} emergency kits.`,
      );
    }

    if (!selectedRoute) {
      missionWarnings.push('Unreachable destination: all evaluated corridors are Blocked or Restricted.');
    }

    const missionId = `MIS-${String(missions.length + 1).padStart(2, '0')}`;
    const hasVehicle = Boolean(resolvedVehicleId);
    const hasCargo =
      resolvedCargo.waterLiters +
        resolvedCargo.foodPackets +
        resolvedCargo.medicalKits +
        resolvedCargo.emergencySupplyKits >
      0;

    const status: ReliefMission['status'] = !selectedRoute
      ? 'Hold - Unreachable'
      : !hasVehicle || !hasCargo
        ? 'Hold - Shortage'
        : 'Dispatched';

    if (status === 'Hold - Unreachable' || status === 'Hold - Shortage') {
      warnings.push(`${missionId} (${incident.villageName}) placed on ${status}.`);
    }

    if (resolvedVehicleId && status === 'Dispatched') {
      committedVehicleIds.add(resolvedVehicleId);
    }

    const mission = ReliefMissionSchema.parse({
      id: missionId,
      missionCode: `${missionId} · ${incident.villageName.toUpperCase()}`,
      priorityRank: incident.priorityRank ?? idx + 1,
      priorityLevel: incident.priorityLevel ?? analysis?.priorityLevel ?? 'Medium',
      priorityScore: incident.priorityScore ?? analysis?.priorityScore ?? 0,
      incidentId: incident.id,
      villageName: incident.villageName,
      warehouseId,
      warehouseName: warehouse?.name ?? warehouseId,
      vehicleId: status === 'Dispatched' ? resolvedVehicleId : null,
      vehicleCallsign: status === 'Dispatched' ? resolvedCallsign : null,
      routeId: selectedRoute?.id ?? 'UNROUTED',
      routeName: selectedRoute?.name ?? 'No Safe Route Available',
      distanceKm: selectedRoute?.distanceKm ?? 1,
      estimatedMinutes: selectedRoute?.estimatedMinutes ?? 60,
      cargo: hasCargo ? resolvedCargo : alloc.allocated,
      unmetShortage: alloc.shortage,
      status,
      progressPercent: status === 'Dispatched' ? 15 : 0,
      rationale: `${analysis?.rationale ?? ''} ${routeDec.decisionReason}`.trim(),
      vehicleSelectionReason: resolvedVehicleReason,
      routeSelectionReason: routeDec.decisionReason,
      warnings: missionWarnings,
      createdAt: new Date().toISOString(),
      isSimulated: true,
    });

    if (mission.vehicleId && status === 'Dispatched') {
      const vIdx = updatedVehicles.findIndex((v) => v.id === mission.vehicleId);
      if (vIdx !== -1) {
        updatedVehicles[vIdx].assignedMissionId = mission.id;
        updatedVehicles[vIdx].status = 'Assigned';
        updatedVehicles[vIdx].currentLocationLabel = `Staged at ${warehouse?.city ?? warehouseId} for ${incident.villageName} (Simulated)`;
      }
      incident.status = 'In Relief';
    } else {
      incident.status = 'Coordinated';
    }

    missions.push(mission);
  }

  const dispatchedCount = missions.filter((m) => m.status === 'Dispatched').length;

  const record: AgentExecutionRecord = {
    id: `${runId}-AGT-05`,
    runId,
    stepOrder: 5,
    agentName: 'Mission Coordination Agent',
    taskPerformed:
      'Consolidate upstream intelligence, resolve vehicle/route conflicts, prevent duplicate missions, and issue the unified relief plan.',
    status:
      errors.length > 0
        ? 'Failed'
        : warnings.length > 0
          ? 'Completed with Warnings'
          : 'Completed',
    timestamp: new Date().toISOString(),
    durationMs: Math.max(10, Date.now() - startMs),
    inputSummary: {
      rankedVillages: updatedIncidents.length,
      verifiedRoutes: routeDecisions.filter((r) => r.selectedRoute !== null).length,
      assignedVehicles: assignments.filter((a) => a.vehicleId !== null).length,
    },
    decision: `Coordinated ${missions.length} relief mission(s) (${dispatchedCount} dispatched, ${missions.length - dispatchedCount} held); resolved ${conflictsResolved} conflict(s).`,
    explanation: missions
      .map((m) => `${m.id} (${m.villageName}, ${m.priorityLevel}): ${m.vehicleSelectionReason} ${m.routeSelectionReason}`)
      .join(' '),
    outputSummary: {
      missions: missions.map((m) => ({
        missionId: m.id,
        village: m.villageName,
        priorityLevel: m.priorityLevel,
        priorityRank: m.priorityRank,
        vehicle: m.vehicleCallsign ?? 'NONE',
        route: m.routeName,
        status: m.status,
      })),
    },
    warnings,
    errors,
  };

  return {
    missions,
    updatedVehicles,
    updatedIncidents,
    conflictsResolved,
    record,
  };
}
