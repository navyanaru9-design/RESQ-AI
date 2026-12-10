import {
  AgentExecutionRecord,
  AgentName,
  OperationalState,
  SwarmRun,
  SwarmRunSchema,
  Vehicle,
  Warehouse,
} from '../../shared/types.ts';
import { runDisasterIntelligenceAgent } from '../agents/disasterIntelligenceAgent.ts';
import { runFleetMonitoringAgent } from '../agents/fleetMonitoringAgent.ts';
import { runMissionCoordinationAgent } from '../agents/missionCoordinationAgent.ts';
import {
  runRouteIntelligenceAgent,
  selectSafestRouteForIncident,
} from '../agents/routeIntelligenceAgent.ts';
import { runSupplyManagementAgent } from '../agents/supplyManagementAgent.ts';
import { IOperationalRepository } from '../repository/repository.ts';
import { generateSwarmContextSummary } from '../services/geminiService.ts';

export class SwarmAlreadyRunningError extends Error {
  constructor() {
    super('Swarm orchestration is already in progress. Duplicate dispatch prevented.');
    this.name = 'SwarmAlreadyRunningError';
  }
}

export interface SwarmStepEvent {
  type: 'step_update';
  runId: string;
  stepOrder: number;
  agentName: AgentName;
  status: 'Pending' | 'Running' | 'Completed' | 'Completed with Warnings' | 'Failed';
  decision?: string;
  record?: AgentExecutionRecord;
}

export class SwarmOrchestrator {
  private readonly repository: IOperationalRepository;
  private inMemoryLock = false;

  constructor(repository: IOperationalRepository) {
    this.repository = repository;
  }

  public isRunning(): boolean {
    return this.inMemoryLock;
  }

  public async executeSwarm(options: {
    planningHorizonHours: number;
    triggerSource: 'Operator Console' | 'API Trigger';
    onStepEvent?: (event: SwarmStepEvent) => void;
  }): Promise<{ run: SwarmRun; state: OperationalState }> {
    if (this.inMemoryLock) {
      throw new SwarmAlreadyRunningError();
    }

    this.inMemoryLock = true;
    await this.repository.setExecutingSwarm(true);

    const startedAt = new Date().toISOString();
    const runId = `SWM-${Date.now().toString(36).toUpperCase()}`;
    const emit = options.onStepEvent;

    try {
      const currentState = await this.repository.getState();

      // Reset warehouse availableStock to initialStock (including replenishments) for clean allocation
      const baselineWarehouses: Warehouse[] = currentState.warehouses.map((w) => ({
        ...w,
        availableStock: { ...w.initialStock },
        allocatedStock: {
          waterLiters: 0,
          foodPackets: 0,
          medicalKits: 0,
          emergencySupplyKits: 0,
        },
        operationalStatus: 'Operational',
      }));

      // Preserve Maintenance exclusions; free prior mission locks before regenerating the unified response plan
      const baselineVehicles: Vehicle[] = currentState.vehicles.map((v) =>
        v.status === 'Maintenance'
          ? v
          : {
              ...v,
              status: 'Available',
              assignedMissionId: null,
            },
      );

      // Step 1: Disaster Intelligence Agent
      emit?.({
        type: 'step_update',
        runId,
        stepOrder: 1,
        agentName: 'Disaster Intelligence Agent',
        status: 'Running',
      });
      const step1 = runDisasterIntelligenceAgent({
        runId,
        incidents: currentState.incidents,
      });
      emit?.({
        type: 'step_update',
        runId,
        stepOrder: 1,
        agentName: 'Disaster Intelligence Agent',
        status: step1.record.status,
        decision: step1.record.decision,
        record: step1.record,
      });

      // Step 2: Supply Chain Agent
      emit?.({
        type: 'step_update',
        runId,
        stepOrder: 2,
        agentName: 'Supply Chain Agent',
        status: 'Running',
      });
      const step2 = runSupplyManagementAgent({
        runId,
        rankedIncidents: step1.rankedIncidents,
        warehouses: baselineWarehouses,
        planningHorizonHours: options.planningHorizonHours,
      });
      emit?.({
        type: 'step_update',
        runId,
        stepOrder: 2,
        agentName: 'Supply Chain Agent',
        status: step2.record.status,
        decision: step2.record.decision,
        record: step2.record,
      });

      // Step 3: Fleet Management Agent
      emit?.({
        type: 'step_update',
        runId,
        stepOrder: 3,
        agentName: 'Fleet Management Agent',
        status: 'Running',
      });
      const step3 = runFleetMonitoringAgent({
        runId,
        rankedIncidents: step1.rankedIncidents,
        allocations: step2.allocations,
        vehicles: baselineVehicles,
      });
      emit?.({
        type: 'step_update',
        runId,
        stepOrder: 3,
        agentName: 'Fleet Management Agent',
        status: step3.record.status,
        decision: step3.record.decision,
        record: step3.record,
      });

      // Step 4: Route Intelligence Agent
      emit?.({
        type: 'step_update',
        runId,
        stepOrder: 4,
        agentName: 'Route Intelligence Agent',
        status: 'Running',
      });
      const step4 = runRouteIntelligenceAgent({
        runId,
        rankedIncidents: step1.rankedIncidents,
        assignments: step3.assignments,
        routes: currentState.routes,
      });
      emit?.({
        type: 'step_update',
        runId,
        stepOrder: 4,
        agentName: 'Route Intelligence Agent',
        status: step4.record.status,
        decision: step4.record.decision,
        record: step4.record,
      });

      // Step 5: Mission Coordination Agent
      emit?.({
        type: 'step_update',
        runId,
        stepOrder: 5,
        agentName: 'Mission Coordination Agent',
        status: 'Running',
      });
      const step5 = runMissionCoordinationAgent({
        runId,
        rankedIncidents: step1.rankedIncidents,
        analyses: step1.analyses,
        allocations: step2.allocations,
        assignments: step3.assignments,
        routeDecisions: step4.routeDecisions,
        warehouses: step2.updatedWarehouses,
        vehicles: step3.updatedVehicles,
      });
      emit?.({
        type: 'step_update',
        runId,
        stepOrder: 5,
        agentName: 'Mission Coordination Agent',
        status: step5.record.status,
        decision: step5.record.decision,
        record: step5.record,
      });

      // Contextual summarization via Gemini (with automatic deterministic fallback if unavailable)
      const contextSummary = await generateSwarmContextSummary({
        incidents: step5.updatedIncidents,
        missions: step5.missions,
        totalShortages: step2.totalShortages,
        routesRejected: step4.routesRejectedCount,
      });

      const agentRecords: AgentExecutionRecord[] = [
        step1.record,
        step2.record,
        step3.record,
        step4.record,
        step5.record,
      ];

      const allWarnings = agentRecords.flatMap((r) => r.warnings);
      const allErrors = agentRecords.flatMap((r) => r.errors);

      const status: SwarmRun['status'] =
        allErrors.length > 0
          ? 'Failed'
          : allWarnings.length > 0
            ? 'Completed with Warnings'
            : 'Completed';

      const completedAt = new Date().toISOString();

      const run = SwarmRunSchema.parse({
        runId,
        startedAt,
        completedAt,
        status,
        triggerSource: options.triggerSource,
        planningHorizonHours: options.planningHorizonHours,
        aiContextSummary: contextSummary.summary,
        aiMode: contextSummary.aiMode,
        summary: {
          incidentsAnalyzed: step1.rankedIncidents.length,
          missionsGenerated: step5.missions.length,
          vehiclesAssigned: step5.missions.filter((m) => m.vehicleId !== null).length,
          routesEvaluated: step4.routesEvaluatedCount,
          routesRejected: step4.routesRejectedCount,
          conflictsResolved: step5.conflictsResolved,
          totalShortages: step2.totalShortages,
        },
        agentRecords,
        warnings: allWarnings,
        errors: allErrors,
      });

      await this.repository.saveSwarmArtifacts({
        incidents: step5.updatedIncidents,
        warehouses: step2.updatedWarehouses,
        vehicles: step5.updatedVehicles,
        missions: step5.missions,
        run,
      });

      await this.repository.setExecutingSwarm(false);
      const nextState = await this.repository.getState();
      return { run, state: nextState };
    } finally {
      this.inMemoryLock = false;
      await this.repository.setExecutingSwarm(false);
    }
  }

  /**
   * Automatically recalculates active missions when road conditions change,
   * avoiding newly blocked routes or restoring safe corridors.
   */
  public async recalculateRoutesOnConditionChange(): Promise<number> {
    const state = await this.repository.getState();
    if (state.missions.length === 0) return 0;

    let recalculatedCount = 0;
    const updatedMissions = structuredClone(state.missions);
    const updatedVehicles = structuredClone(state.vehicles);

    for (const mission of updatedMissions) {
      if (mission.status === 'Delivered') continue;

      const incident = state.incidents.find((i) => i.id === mission.incidentId);
      if (!incident) continue;

      const routeDec = selectSafestRouteForIncident({
        incident,
        routes: state.routes,
        preferredOriginWarehouseId: mission.warehouseId,
      });

      const currentRouteChanged =
        (routeDec.selectedRoute?.id ?? 'UNROUTED') !== mission.routeId;

      if (currentRouteChanged) {
        recalculatedCount++;
        if (routeDec.selectedRoute) {
          mission.routeId = routeDec.selectedRoute.id;
          mission.routeName = routeDec.selectedRoute.name;
          mission.distanceKm = routeDec.selectedRoute.distanceKm;
          mission.estimatedMinutes = routeDec.selectedRoute.estimatedMinutes;
          mission.warehouseId = routeDec.selectedRoute.originWarehouseId;
          const wh = state.warehouses.find((w) => w.id === routeDec.selectedRoute!.originWarehouseId);
          if (wh) mission.warehouseName = wh.name;
          mission.routeSelectionReason = `Recalculated after road condition change: ${routeDec.decisionReason}`;
          if (mission.status === 'Hold - Unreachable') {
            if (!mission.vehicleId) {
              const standby = updatedVehicles.find((v) => v.status === 'Available');
              if (standby) {
                standby.status = 'Assigned';
                standby.assignedMissionId = mission.id;
                mission.vehicleId = standby.id;
                mission.vehicleCallsign = standby.callsign;
                mission.vehicleSelectionReason = `Re-assigned standby ${standby.callsign} after corridor restoration.`;
              }
            }
            const hasCargo =
              mission.cargo.waterLiters +
                mission.cargo.foodPackets +
                mission.cargo.medicalKits +
                mission.cargo.emergencySupplyKits >
              0;
            if (mission.vehicleId && hasCargo) {
              mission.status = 'Dispatched';
              mission.progressPercent = 15;
            } else {
              mission.status = 'Hold - Shortage';
              mission.progressPercent = 0;
            }
          }
        } else {
          mission.routeId = 'UNROUTED';
          mission.routeName = 'No Safe Route Available';
          mission.status = 'Hold - Unreachable';
          mission.progressPercent = 0;
          mission.routeSelectionReason = `Recalculated after road condition change: ${routeDec.decisionReason}`;
          if (mission.vehicleId) {
            const veh = updatedVehicles.find((v) => v.id === mission.vehicleId);
            if (veh && veh.status !== 'Maintenance') {
              veh.status = 'Available';
              veh.assignedMissionId = null;
            }
            mission.vehicleId = null;
            mission.vehicleCallsign = null;
          }
        }
      }
    }

    if (recalculatedCount > 0) {
      await this.repository.saveRecalculatedMissions(updatedMissions, updatedVehicles);
    }

    return recalculatedCount;
  }
}
