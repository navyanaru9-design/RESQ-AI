import { z } from 'zod';
import {
  AgentExecutionRecord,
  Incident,
  IncidentSchema,
  RouteSegment,
  RouteSegmentSchema,
} from '../../shared/types.ts';
import { VehicleAssignmentPlan } from './fleetMonitoringAgent.ts';

const RouteInputSchema = z.object({
  runId: z.string().min(1),
  rankedIncidents: z.array(IncidentSchema).min(1),
  routes: z.array(RouteSegmentSchema).min(1),
});

export interface RouteDecision {
  incidentId: string;
  villageName: string;
  selectedRoute: RouteSegment | null;
  rejectedRoutes: Array<{
    routeId: string;
    routeName: string;
    condition: string;
    reason: string;
  }>;
  decisionReason: string;
}

/**
 * Safety-first composite route scoring:
 * Prioritizes low flood risk & low standing water ahead of raw distance/travel time
 * so the agent recommends the SAFEST feasible corridor rather than blindly the shortest.
 */
export function computeRouteSafetyCost(route: RouteSegment): number {
  return Number(
    (route.riskScore * 2.5 + route.surfaceWaterMeters * 40 + route.estimatedMinutes * 0.4).toFixed(2),
  );
}

export function selectSafestRouteForIncident(params: {
  incident: Incident;
  routes: RouteSegment[];
  preferredOriginWarehouseId?: string;
}): RouteDecision {
  const { incident, routes, preferredOriginWarehouseId } = params;

  const allToVillage = routes.filter((r) => r.destinationIncidentId === incident.id);
  const preferredCandidates = preferredOriginWarehouseId
    ? allToVillage.filter((r) => r.originWarehouseId === preferredOriginWarehouseId)
    : allToVillage;
  const primaryPool = preferredCandidates.length > 0 ? preferredCandidates : allToVillage;

  const rejectedRoutes: RouteDecision['rejectedRoutes'] = [];
  const safeCandidates: RouteSegment[] = [];

  for (const route of primaryPool) {
    if (route.condition === 'Blocked' || route.condition === 'Restricted') {
      rejectedRoutes.push({
        routeId: route.id,
        routeName: route.name,
        condition: route.condition,
        reason: route.conditionReason,
      });
    } else {
      safeCandidates.push(route);
    }
  }

  // Fallback to alternate origin warehouses serving the same village if primary origin has no Safe route
  if (safeCandidates.length === 0 && primaryPool.length < allToVillage.length) {
    for (const fallbackRoute of allToVillage) {
      if (primaryPool.some((c) => c.id === fallbackRoute.id)) continue;
      if (fallbackRoute.condition === 'Safe') {
        safeCandidates.push(fallbackRoute);
      } else {
        rejectedRoutes.push({
          routeId: fallbackRoute.id,
          routeName: fallbackRoute.name,
          condition: fallbackRoute.condition,
          reason: fallbackRoute.conditionReason,
        });
      }
    }
  }

  safeCandidates.sort((a, b) => computeRouteSafetyCost(a) - computeRouteSafetyCost(b));
  const selectedRoute = safeCandidates[0] ?? null;

  let decisionReason: string;
  if (selectedRoute) {
    const outrankedShorter = safeCandidates.find(
      (c) => c.id !== selectedRoute.id && c.distanceKm < selectedRoute.distanceKm,
    );
    const rejectedText =
      rejectedRoutes.length > 0
        ? ` Rejected ${rejectedRoutes.length} blocked/restricted corridor(s) (${rejectedRoutes
            .map((r) => r.routeId)
            .join(', ')}).`
        : '';
    const safetyPreferenceText = outrankedShorter
      ? ` Preferred over shorter ${outrankedShorter.id} (${outrankedShorter.distanceKm} km, risk ${outrankedShorter.riskScore}/100) due to superior flood-safety profile.`
      : '';
    decisionReason = `Selected ${selectedRoute.id} (${selectedRoute.name}) [${selectedRoute.distanceKm} km, ${selectedRoute.estimatedMinutes} min, risk ${selectedRoute.riskScore}/100, surface water ${selectedRoute.surfaceWaterMeters}m].${rejectedText}${safetyPreferenceText}`;
  } else if (allToVillage.length === 0) {
    decisionReason = `No simulated road corridors are currently registered to reach ${incident.villageName}.`;
  } else {
    decisionReason = `All ${rejectedRoutes.length} evaluated corridor(s) to ${incident.villageName} are currently Blocked or Restricted.`;
  }

  return {
    incidentId: incident.id,
    villageName: incident.villageName,
    selectedRoute,
    rejectedRoutes,
    decisionReason,
  };
}

export function runRouteIntelligenceAgent(rawInput: {
  runId: string;
  rankedIncidents: Incident[];
  assignments: VehicleAssignmentPlan[];
  routes: RouteSegment[];
}): {
  routeDecisions: RouteDecision[];
  routesEvaluatedCount: number;
  routesRejectedCount: number;
  record: AgentExecutionRecord;
} {
  const startMs = Date.now();
  const parsed = RouteInputSchema.safeParse({
    runId: rawInput.runId,
    rankedIncidents: rawInput.rankedIncidents,
    routes: rawInput.routes,
  });
  if (!parsed.success) {
    throw new Error(`Route Intelligence Agent validation failed: ${parsed.error.message}`);
  }

  const { runId, rankedIncidents, routes } = parsed.data;
  const warnings: string[] = [];
  const errors: string[] = [];
  const routeDecisions: RouteDecision[] = [];
  let routesEvaluatedCount = 0;
  let routesRejectedCount = 0;

  for (const incident of rankedIncidents) {
    const plan = rawInput.assignments.find((a) => a.incidentId === incident.id);
    const decision = selectSafestRouteForIncident({
      incident,
      routes,
      preferredOriginWarehouseId: plan?.primaryWarehouseId,
    });

    const villageRoutes = routes.filter((r) => r.destinationIncidentId === incident.id);
    routesEvaluatedCount += villageRoutes.length;
    routesRejectedCount += decision.rejectedRoutes.length;

    for (const rej of decision.rejectedRoutes) {
      warnings.push(
        `Rejected ${rej.routeId} (${rej.routeName}) to ${incident.villageName}: [${rej.condition}] ${rej.reason}`,
      );
    }

    if (!decision.selectedRoute) {
      errors.push(
        `No safe corridor available to reach ${incident.villageName} (${incident.id}).`,
      );
    }

    routeDecisions.push(decision);
  }

  const record: AgentExecutionRecord = {
    id: `${runId}-AGT-04`,
    runId,
    stepOrder: 4,
    agentName: 'Route Intelligence Agent',
    taskPerformed:
      'Evaluate distance, travel time, surface water, and flood risk across candidate corridors; avoid blocked roads and choose safest feasible route.',
    status:
      errors.length > 0
        ? 'Failed'
        : warnings.length > 0
          ? 'Completed with Warnings'
          : 'Completed',
    timestamp: new Date().toISOString(),
    durationMs: Math.max(11, Date.now() - startMs),
    inputSummary: {
      totalSimulatedCorridors: routes.length,
      targetVillages: rankedIncidents.length,
    },
    decision: `Evaluated ${routesEvaluatedCount} simulated routes; rejected ${routesRejectedCount} blocked/restricted corridor(s) and locked ${routeDecisions.filter((d) => d.selectedRoute !== null).length} safest feasible route(s).`,
    explanation: routeDecisions.map((d) => d.decisionReason).join(' '),
    outputSummary: {
      selectedCorridors: routeDecisions.map((d) => ({
        village: d.villageName,
        selectedRouteId: d.selectedRoute?.id ?? 'NONE',
        selectedRouteName: d.selectedRoute?.name ?? 'NO SAFE ROUTE',
        rejectedCount: d.rejectedRoutes.length,
      })),
    },
    warnings,
    errors,
  };

  return {
    routeDecisions,
    routesEvaluatedCount,
    routesRejectedCount,
    record,
  };
}
