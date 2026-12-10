import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { Incident, OperationalState, ReliefMission, ResourceStock } from '../../shared/types.ts';

export interface GeminiCommandBriefing {
  generatedAt: string;
  model: string;
  executiveSummary: string;
  criticalBottlenecks: string[];
  recommendedActions: string[];
  replenishmentPriority: string;
}

const GeminiBriefingPayloadSchema = z.object({
  executiveSummary: z.string().min(1),
  criticalBottlenecks: z.array(z.string()).default([]),
  recommendedActions: z.array(z.string()).default([]),
  replenishmentPriority: z.string().min(1),
});

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export async function generateSwarmContextSummary(params: {
  incidents: Incident[];
  missions: ReliefMission[];
  totalShortages: ResourceStock;
  routesRejected: number;
}): Promise<{ summary: string; aiMode: 'gemini-4-hydrogen' | 'deterministic-fallback' }> {
  const topIncident = params.incidents[0];
  const dispatchedCount = params.missions.filter((m) => m.status === 'Dispatched').length;
  const heldCount = params.missions.length - dispatchedCount;
  const hasShortages =
    params.totalShortages.waterLiters +
      params.totalShortages.foodPackets +
      params.totalShortages.medicalKits +
      params.totalShortages.emergencySupplyKits >
    0;

  const deterministicFallback = `Coordinated ${params.missions.length} relief mission(s) (${dispatchedCount} dispatched, ${heldCount} held) led by ${topIncident?.villageName ?? 'N/A'} (${topIncident?.priorityLevel ?? 'N/A'}, score ${topIncident?.priorityScore ?? 0}/100). Avoided ${params.routesRejected} blocked/restricted corridor(s).${
    hasShortages
      ? ` Unmet demand remains: ${params.totalShortages.waterLiters.toLocaleString()} L water, ${params.totalShortages.foodPackets.toLocaleString()} food packets, ${params.totalShortages.medicalKits.toLocaleString()} medical kits, and ${params.totalShortages.emergencySupplyKits.toLocaleString()} emergency kits.`
      : ' All demand satisfied within available depot inventory.'
  }`;

  if (!isGeminiConfigured()) {
    return {
      summary: `${deterministicFallback} (Deterministic summary — Gemini API key not configured.)`,
      aiMode: 'deterministic-fallback',
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY!.trim(),
      httpOptions: {
        timeout: 15000,
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Summarize this coordinated flood response plan in 2 factual sentences for an emergency operations commander. Use only the provided metrics.\n${JSON.stringify({
        incidents: params.incidents.map((i) => ({
          village: i.villageName,
          priorityLevel: i.priorityLevel,
          score: i.priorityScore,
          affected: i.affectedPopulation,
        })),
        missions: params.missions.map((m) => ({
          id: m.id,
          village: m.villageName,
          vehicle: m.vehicleCallsign,
          route: m.routeName,
          status: m.status,
        })),
        routesRejected: params.routesRejected,
        totalShortages: params.totalShortages,
      })}`,
      config: {
        systemInstruction:
          'You are a concise emergency logistics coordinator. Return 2 plain-text sentences summarizing priorities, route avoidance, and supply constraints without fabricating numbers.',
      },
    });

    const text = response.text?.trim();
    if (!text) {
      return {
        summary: deterministicFallback,
        aiMode: 'deterministic-fallback',
      };
    }

    return {
      summary: text,
      aiMode: 'gemini-4-hydrogen',
    };
  } catch {
    return {
      summary: `${deterministicFallback} (Deterministic fallback used after Gemini API unavailability.)`,
      aiMode: 'deterministic-fallback',
    };
  }
}

export async function generateOperationalBriefing(
  state: OperationalState,
): Promise<GeminiCommandBriefing> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add a valid key in Settings > Secrets to generate an AI command briefing.',
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 20000,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const latestRun = state.swarmRuns[0] ?? null;

  const operationalContext = {
    scenario: state.scenarioInfo.title,
    isSimulated: state.scenarioInfo.isSimulated,
    incidents: state.incidents.map((i) => ({
      id: i.id,
      village: i.villageName,
      severity: i.severity,
      priorityLevel: i.priorityLevel,
      affected: i.affectedPopulation,
      floodDepthM: i.floodDepthMeters,
      roadAccess: i.roadAccessState,
      priorityScore: i.priorityScore,
      priorityRank: i.priorityRank,
    })),
    warehouses: state.warehouses.map((w) => ({
      id: w.id,
      name: w.name,
      available: w.availableStock,
      allocated: w.allocatedStock,
      status: w.operationalStatus,
    })),
    missions: state.missions.map((m) => ({
      id: m.id,
      village: m.villageName,
      vehicle: m.vehicleCallsign,
      route: m.routeName,
      cargo: m.cargo,
      shortage: m.unmetShortage,
      status: m.status,
      warnings: m.warnings,
    })),
    latestSwarmRunSummary: latestRun?.summary ?? null,
    latestWarnings: latestRun?.warnings ?? [],
  };

  let responseText: string | undefined;
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Analyze this simulated Andhra Pradesh flood disaster response state and produce a concise, factual Incident Command Situation Report (SITREP). Rely strictly on the numbers provided—do not invent external weather, GPS, or stock figures.\n\nSTATE:\n${JSON.stringify(operationalContext, null, 2)}`,
      config: {
        systemInstruction:
          'You are an emergency operations logistics analyst supporting Andhra Pradesh flood relief coordination. Produce concise, plain-language operational guidance based solely on the structured state provided.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveSummary: {
              type: Type.STRING,
              description:
                '2-3 sentence factual overview of incident priorities, dispatched missions, and constraints.',
            },
            criticalBottlenecks: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                'Up to 4 specific supply, fleet, or blocked-route bottlenecks observed in the state.',
            },
            recommendedActions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                'Up to 4 concrete next operational actions (e.g. replenish specific depots, stage alternate transport).',
            },
            replenishmentPriority: {
              type: Type.STRING,
              description:
                'Single sentence specifying which warehouse and resource needs replenishment first.',
            },
          },
          required: [
            'executiveSummary',
            'criticalBottlenecks',
            'recommendedActions',
            'replenishmentPriority',
          ],
        },
      },
    });
    responseText = response.text?.trim();
  } catch (err) {
    console.error('Upstream Gemini briefing error:', err);
    throw new Error(
      'Gemini briefing service is temporarily unavailable due to upstream API limits or network error. Deterministic swarm agents remain fully operational.',
    );
  }

  if (!responseText) {
    throw new Error('Gemini returned an empty response for the operational briefing.');
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(responseText);
  } catch {
    throw new Error('Gemini returned malformed JSON for the operational briefing.');
  }

  const parsed = GeminiBriefingPayloadSchema.parse(parsedJson);

  return {
    generatedAt: new Date().toISOString(),
    model: 'gemini-4-hydrogen',
    executiveSummary: parsed.executiveSummary,
    criticalBottlenecks: parsed.criticalBottlenecks.slice(0, 4),
    recommendedActions: parsed.recommendedActions.slice(0, 4),
    replenishmentPriority: parsed.replenishmentPriority,
  };
}
