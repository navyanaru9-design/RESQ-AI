import { z } from 'zod';
import {
  AgentExecutionRecord,
  Coordinates,
  Incident,
  IncidentSchema,
  ResourceStock,
  VillageAllocation,
  VillageAllocationSchema,
  Warehouse,
  WarehouseSchema,
} from '../../shared/types.ts';

const SupplyInputSchema = z.object({
  runId: z.string().min(1),
  rankedIncidents: z.array(IncidentSchema).min(1),
  warehouses: z.array(WarehouseSchema).min(1),
  planningHorizonHours: z.number().int().min(24).max(168),
});

function haversineKm(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function calculateVillageDemand(
  incident: Incident,
  planningHorizonHours: number,
): ResourceStock {
  const days = planningHorizonHours / 24;
  const waterLiters = Math.round(incident.affectedPopulation * 1.15 * days);
  const foodPackets = Math.round(incident.affectedPopulation * 0.55 * days);
  const medicalKits = Math.round(
    incident.affectedPopulation / 18 + incident.vulnerablePopulation / 12,
  );
  const emergencySupplyKits = Math.round(
    incident.affectedPopulation / 10 + incident.vulnerablePopulation / 6,
  );

  return {
    waterLiters: Math.max(0, waterLiters),
    foodPackets: Math.max(0, foodPackets),
    medicalKits: Math.max(0, medicalKits),
    emergencySupplyKits: Math.max(0, emergencySupplyKits),
  };
}

export function runSupplyManagementAgent(rawInput: {
  runId: string;
  rankedIncidents: Incident[];
  warehouses: Warehouse[];
  planningHorizonHours: number;
}): {
  allocations: VillageAllocation[];
  updatedWarehouses: Warehouse[];
  totalShortages: ResourceStock;
  record: AgentExecutionRecord;
} {
  const startMs = Date.now();
  const parsed = SupplyInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new Error(`Supply Chain Agent validation failed: ${parsed.error.message}`);
  }

  const { runId, rankedIncidents, planningHorizonHours } = parsed.data;
  const updatedWarehouses: Warehouse[] = structuredClone(parsed.data.warehouses);
  const allocations: VillageAllocation[] = [];
  const warnings: string[] = [];

  const totalShortages: ResourceStock = {
    waterLiters: 0,
    foodPackets: 0,
    medicalKits: 0,
    emergencySupplyKits: 0,
  };

  for (const incident of rankedIncidents) {
    const demand = calculateVillageDemand(incident, planningHorizonHours);
    let remainingWater = demand.waterLiters;
    let remainingFood = demand.foodPackets;
    let remainingMed = demand.medicalKits;
    let remainingEmergency = demand.emergencySupplyKits;

    const nearestWarehouses = [...updatedWarehouses].sort(
      (a, b) =>
        haversineKm(a.coordinates, incident.coordinates) -
        haversineKm(b.coordinates, incident.coordinates),
    );

    const warehouseSources: VillageAllocation['warehouseSources'] = [];

    for (const wh of nearestWarehouses) {
      if (
        remainingWater === 0 &&
        remainingFood === 0 &&
        remainingMed === 0 &&
        remainingEmergency === 0
      ) {
        break;
      }

      const takeWater = Math.min(remainingWater, Math.max(0, wh.availableStock.waterLiters));
      const takeFood = Math.min(remainingFood, Math.max(0, wh.availableStock.foodPackets));
      const takeMed = Math.min(remainingMed, Math.max(0, wh.availableStock.medicalKits));
      const takeEmergency = Math.min(
        remainingEmergency,
        Math.max(0, wh.availableStock.emergencySupplyKits),
      );

      if (takeWater > 0 || takeFood > 0 || takeMed > 0 || takeEmergency > 0) {
        wh.availableStock.waterLiters -= takeWater;
        wh.availableStock.foodPackets -= takeFood;
        wh.availableStock.medicalKits -= takeMed;
        wh.availableStock.emergencySupplyKits -= takeEmergency;

        wh.allocatedStock.waterLiters += takeWater;
        wh.allocatedStock.foodPackets += takeFood;
        wh.allocatedStock.medicalKits += takeMed;
        wh.allocatedStock.emergencySupplyKits += takeEmergency;

        if (
          wh.availableStock.waterLiters < 0 ||
          wh.availableStock.foodPackets < 0 ||
          wh.availableStock.medicalKits < 0 ||
          wh.availableStock.emergencySupplyKits < 0
        ) {
          throw new Error(`Inventory integrity invariant violated at warehouse ${wh.id}`);
        }

        remainingWater -= takeWater;
        remainingFood -= takeFood;
        remainingMed -= takeMed;
        remainingEmergency -= takeEmergency;

        warehouseSources.push({
          warehouseId: wh.id,
          warehouseName: wh.name,
          waterLiters: takeWater,
          foodPackets: takeFood,
          medicalKits: takeMed,
          emergencySupplyKits: takeEmergency,
        });
      }
    }

    const allocated: ResourceStock = {
      waterLiters: demand.waterLiters - remainingWater,
      foodPackets: demand.foodPackets - remainingFood,
      medicalKits: demand.medicalKits - remainingMed,
      emergencySupplyKits: demand.emergencySupplyKits - remainingEmergency,
    };

    const shortage: ResourceStock = {
      waterLiters: remainingWater,
      foodPackets: remainingFood,
      medicalKits: remainingMed,
      emergencySupplyKits: remainingEmergency,
    };

    totalShortages.waterLiters += shortage.waterLiters;
    totalShortages.foodPackets += shortage.foodPackets;
    totalShortages.medicalKits += shortage.medicalKits;
    totalShortages.emergencySupplyKits += shortage.emergencySupplyKits;

    if (
      shortage.waterLiters > 0 ||
      shortage.foodPackets > 0 ||
      shortage.medicalKits > 0 ||
      shortage.emergencySupplyKits > 0
    ) {
      warnings.push(
        `Shortage for ${incident.villageName}: ${shortage.waterLiters.toLocaleString()} L water, ${shortage.foodPackets.toLocaleString()} food packets, ${shortage.medicalKits.toLocaleString()} medical kits, ${shortage.emergencySupplyKits.toLocaleString()} emergency kits unmet across regional depots.`,
      );
    }

    allocations.push(
      VillageAllocationSchema.parse({
        incidentId: incident.id,
        villageName: incident.villageName,
        demand,
        allocated,
        shortage,
        warehouseSources,
      }),
    );
  }

  for (const wh of updatedWarehouses) {
    const remainingTotal =
      wh.availableStock.waterLiters +
      wh.availableStock.foodPackets +
      wh.availableStock.medicalKits +
      wh.availableStock.emergencySupplyKits;
    wh.operationalStatus =
      remainingTotal === 0 ? 'Depleted' : remainingTotal < 3500 ? 'Low Stock' : 'Operational';
  }

  const hasDeficit =
    totalShortages.waterLiters +
      totalShortages.foodPackets +
      totalShortages.medicalKits +
      totalShortages.emergencySupplyKits >
    0;

  const record: AgentExecutionRecord = {
    id: `${runId}-AGT-02`,
    runId,
    stepOrder: 2,
    agentName: 'Supply Chain Agent',
    taskPerformed:
      'Calculate food, drinking water, medical kits, and emergency supply requirements and allocate bounded stock in priority order.',
    status: warnings.length > 0 ? 'Completed with Warnings' : 'Completed',
    timestamp: new Date().toISOString(),
    durationMs: Math.max(10, Date.now() - startMs),
    inputSummary: {
      villagesQueued: rankedIncidents.length,
      planningHorizonHours,
      initialWaterLiters: parsed.data.warehouses.reduce((s, w) => s + w.availableStock.waterLiters, 0),
      initialFoodPackets: parsed.data.warehouses.reduce((s, w) => s + w.availableStock.foodPackets, 0),
      initialMedicalKits: parsed.data.warehouses.reduce((s, w) => s + w.availableStock.medicalKits, 0),
      initialEmergencyKits: parsed.data.warehouses.reduce(
        (s, w) => s + w.availableStock.emergencySupplyKits,
        0,
      ),
    },
    decision: hasDeficit
      ? `Allocated priority-ordered stock without exceeding inventory; identified shortages of ${totalShortages.waterLiters.toLocaleString()} L water, ${totalShortages.foodPackets.toLocaleString()} food, ${totalShortages.medicalKits.toLocaleString()} medical, and ${totalShortages.emergencySupplyKits.toLocaleString()} emergency kits.`
      : 'All village demand across water, food, medical kits, and emergency supplies fully covered from existing warehouse inventory.',
    explanation:
      'Distribution follows Disaster Intelligence priority rank (#1 first) and draws from geographically nearest operational warehouses first while enforcing availableStock >= 0.',
    outputSummary: {
      allocations: allocations.map((a) => ({
        incidentId: a.incidentId,
        village: a.villageName,
        allocatedWaterL: a.allocated.waterLiters,
        allocatedFood: a.allocated.foodPackets,
        allocatedMedical: a.allocated.medicalKits,
        allocatedEmergency: a.allocated.emergencySupplyKits,
        shortageWaterL: a.shortage.waterLiters,
        shortageFood: a.shortage.foodPackets,
        shortageMedical: a.shortage.medicalKits,
        shortageEmergency: a.shortage.emergencySupplyKits,
      })),
    },
    warnings,
    errors: [],
  };

  return {
    allocations,
    updatedWarehouses,
    totalShortages,
    record,
  };
}
