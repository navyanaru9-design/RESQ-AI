import {
  AgentExecutionRecord,
  AgentExecutionStatus,
  AgentName,
  MissionStatus,
  OperationalState,
  RouteCondition,
  SeverityLevel,
  SwarmRun,
} from '../../shared/types.ts';

export interface OperationalStateResponse extends OperationalState {
  geminiConfigured: boolean;
}

export interface GeminiBriefing {
  generatedAt: string;
  model: string;
  executiveSummary: string;
  criticalBottlenecks: string[];
  recommendedActions: string[];
  replenishmentPriority: string;
}

export interface SwarmStepStreamEvent {
  type: 'step_update';
  runId: string;
  stepOrder: number;
  agentName: AgentName;
  status: AgentExecutionStatus;
  decision?: string;
  record?: AgentExecutionRecord;
}

async function handleResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const fieldErrors = data?.details?.fieldErrors as Record<string, string[] | undefined> | undefined;
    const firstField = fieldErrors
      ? Object.entries(fieldErrors).find(([, errs]) => Array.isArray(errs) && errs.length > 0)
      : undefined;
    const baseMsg =
      typeof data?.error === 'string'
        ? data.error
        : `Request failed with status ${res.status}`;
    const message = firstField
      ? `${baseMsg} (${firstField[0]}: ${firstField[1]![0]})`
      : baseMsg;
    throw new Error(message);
  }
  return data as T;
}

export async function fetchOperationalState(): Promise<OperationalStateResponse> {
  const res = await fetch('/api/state');
  return handleResponse<OperationalStateResponse>(res);
}

export async function executeSwarmResponse(planningHorizonHours = 72): Promise<{
  run: SwarmRun;
  state: OperationalState;
  geminiConfigured: boolean;
}> {
  const res = await fetch('/api/swarm/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ planningHorizonHours }),
  });
  return handleResponse(res);
}

export async function executeSwarmStream(
  planningHorizonHours: number,
  onStep: (event: SwarmStepStreamEvent) => void,
): Promise<{
  run: SwarmRun;
  state: OperationalState;
  geminiConfigured: boolean;
}> {
  const res = await fetch('/api/swarm/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ planningHorizonHours }),
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(
      typeof errData?.error === 'string'
        ? errData.error
        : `Swarm stream failed with status ${res.status}`,
    );
  }

  if (!res.body) {
    return executeSwarmResponse(planningHorizonHours);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalPayload: {
    run: SwarmRun;
    state: OperationalState;
    geminiConfigured: boolean;
  } | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n\n');
    buffer = lines.pop() ?? '';

    for (const chunk of lines) {
      const dataLine = chunk
        .split('\n')
        .find((l) => l.startsWith('data: '));
      if (!dataLine) continue;
      const jsonStr = dataLine.slice(6).trim();
      if (!jsonStr) continue;
      const evt = JSON.parse(jsonStr) as
        | SwarmStepStreamEvent
        | {
            type: 'swarm_completed';
            run: SwarmRun;
            state: OperationalState;
            geminiConfigured: boolean;
          }
        | { type: 'swarm_error'; error: string };

      if (evt.type === 'step_update') {
        onStep(evt);
      } else if (evt.type === 'swarm_error') {
        throw new Error(evt.error);
      } else if (evt.type === 'swarm_completed') {
        finalPayload = {
          run: evt.run,
          state: evt.state,
          geminiConfigured: evt.geminiConfigured,
        };
      }
    }
  }

  if (!finalPayload) {
    throw new Error('Swarm orchestration stream ended before returning a completion payload.');
  }

  return finalPayload;
}

export async function createSimulatedIncident(payload: {
  villageName: string;
  district: string;
  mandal: string;
  lat: number;
  lng: number;
  incidentType: 'Cyclonic Flood' | 'Embankment Breach' | 'Coastal Storm Surge';
  severity: SeverityLevel;
  populationTotal: number;
  affectedPopulation: number;
  vulnerablePopulation: number;
  floodDepthMeters: number;
  roadAccessState: 'Cut Off' | 'Compromised' | 'Detour Required' | 'Passable';
  medicalUrgencyIndex: number;
  notes: string;
}): Promise<{ state: OperationalState }> {
  const res = await fetch('/api/incidents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse(res);
}

export async function replenishWarehouseStock(
  warehouseId: string,
  addition: {
    waterLiters: number;
    foodPackets: number;
    medicalKits: number;
    emergencySupplyKits: number;
  },
): Promise<{ state: OperationalState }> {
  const res = await fetch(`/api/warehouses/${encodeURIComponent(warehouseId)}/replenish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(addition),
  });
  return handleResponse(res);
}

export async function updateSimulatedRouteCondition(
  routeId: string,
  condition: RouteCondition,
): Promise<{ state: OperationalState; recalculatedMissions: number }> {
  const res = await fetch(`/api/routes/${encodeURIComponent(routeId)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ condition }),
  });
  return handleResponse(res);
}

export async function updateMissionProgress(
  missionId: string,
  status: MissionStatus,
  progressPercent: number,
): Promise<{ state: OperationalState }> {
  const res = await fetch(`/api/missions/${encodeURIComponent(missionId)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, progressPercent }),
  });
  return handleResponse(res);
}

export async function resetSimulatedScenario(): Promise<OperationalStateResponse> {
  const res = await fetch('/api/scenario/reset', { method: 'POST' });
  return handleResponse<OperationalStateResponse>(res);
}

export async function requestGeminiBriefing(): Promise<{ briefing: GeminiBriefing }> {
  const res = await fetch('/api/gemini/briefing', { method: 'POST' });
  return handleResponse<{ briefing: GeminiBriefing }>(res);
}
