import { z } from 'zod';
import {
  AgentExecutionRecord,
  Incident,
  IncidentSchema,
  PriorityLevel,
  SeverityLevel,
} from '../../shared/types.ts';

const DisasterInputSchema = z.object({
  runId: z.string().min(1),
  incidents: z.array(IncidentSchema).min(1),
});

export interface ScoredIncidentAnalysis {
  incidentId: string;
  villageName: string;
  severity: SeverityLevel;
  priorityScore: number;
  priorityLevel: PriorityLevel;
  priorityRank: number;
  factorBreakdown: {
    severityWeight: number;
    affectedPopScore: number;
    vulnerableRatioScore: number;
    floodDepthScore: number;
    isolationScore: number;
    medicalScore: number;
  };
  rationale: string;
}

const DisasterOutputSchema = z.object({
  rankedIncidents: z.array(IncidentSchema),
  analyses: z.array(
    z.object({
      incidentId: z.string(),
      villageName: z.string(),
      severity: z.enum(['Critical', 'High', 'Elevated', 'Moderate']),
      priorityScore: z.number(),
      priorityLevel: z.enum(['Critical', 'High', 'Medium', 'Low']),
      priorityRank: z.number(),
      factorBreakdown: z.object({
        severityWeight: z.number(),
        affectedPopScore: z.number(),
        vulnerableRatioScore: z.number(),
        floodDepthScore: z.number(),
        isolationScore: z.number(),
        medicalScore: z.number(),
      }),
      rationale: z.string(),
    }),
  ),
});

const SEVERITY_BASE: Record<SeverityLevel, number> = {
  Critical: 30,
  High: 22,
  Elevated: 14,
  Moderate: 8,
};

const ACCESS_SCORE: Record<Incident['roadAccessState'], number> = {
  'Cut Off': 15,
  Compromised: 11,
  'Detour Required': 6,
  Passable: 2,
};

export function mapScoreToPriorityLevel(score: number): PriorityLevel {
  if (score >= 80) return 'Critical';
  if (score >= 60) return 'High';
  if (score >= 40) return 'Medium';
  return 'Low';
}

export function runDisasterIntelligenceAgent(rawInput: {
  runId: string;
  incidents: Incident[];
}): {
  rankedIncidents: Incident[];
  analyses: ScoredIncidentAnalysis[];
  record: AgentExecutionRecord;
} {
  const startMs = Date.now();
  const parsed = DisasterInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new Error(`Disaster Intelligence Agent validation failed: ${parsed.error.message}`);
  }

  const { runId, incidents } = parsed.data;
  const warnings: string[] = [];

  const scored = incidents.map((inc) => {
    const severityWeight = SEVERITY_BASE[inc.severity];
    const affectedPopScore = Number(
      Math.min(20, (inc.affectedPopulation / 8000) * 20).toFixed(1),
    );
    const vulnRatio =
      inc.affectedPopulation > 0 ? inc.vulnerablePopulation / inc.affectedPopulation : 0;
    const vulnerableRatioScore = Number(Math.min(10, vulnRatio * 45).toFixed(1));
    const floodDepthScore = Number(Math.min(15, (inc.floodDepthMeters / 2.5) * 15).toFixed(1));
    const isolationScore = ACCESS_SCORE[inc.roadAccessState];
    const medicalScore = Number(Math.min(10, inc.medicalUrgencyIndex).toFixed(1));

    const priorityScore = Number(
      Math.min(
        100,
        severityWeight +
          affectedPopScore +
          vulnerableRatioScore +
          floodDepthScore +
          isolationScore +
          medicalScore,
      ).toFixed(1),
    );
    const priorityLevel = mapScoreToPriorityLevel(priorityScore);

    const rationale = `${inc.villageName} assigned ${priorityLevel} priority (${priorityScore}/100): ${inc.severity} severity (+${severityWeight}), ${inc.affectedPopulation.toLocaleString()} affected (+${affectedPopScore}), vulnerable population ${inc.vulnerablePopulation.toLocaleString()} (+${vulnerableRatioScore}), ${inc.floodDepthMeters}m flood depth (+${floodDepthScore}), road access '${inc.roadAccessState}' (+${isolationScore}), and medical urgency ${inc.medicalUrgencyIndex}/10 (+${medicalScore}).`;

    if (inc.floodDepthMeters >= 2.0 && inc.roadAccessState === 'Cut Off') {
      warnings.push(
        `${inc.villageName} (${inc.id}) has ${inc.floodDepthMeters}m flood depth and Cut Off road access; elevated bypass routing mandatory.`,
      );
    }

    return {
      incident: {
        ...inc,
        priorityScore,
        priorityLevel,
        priorityExplanation: rationale,
        status: 'Analyzing' as const,
      },
      analysis: {
        incidentId: inc.id,
        villageName: inc.villageName,
        severity: inc.severity,
        priorityScore,
        priorityLevel,
        priorityRank: 0,
        factorBreakdown: {
          severityWeight,
          affectedPopScore,
          vulnerableRatioScore,
          floodDepthScore,
          isolationScore,
          medicalScore,
        },
        rationale,
      },
    };
  });

  scored.sort((a, b) => b.incident.priorityScore - a.incident.priorityScore);

  const rankedIncidents: Incident[] = scored.map((item, idx) => ({
    ...item.incident,
    priorityRank: idx + 1,
    status: 'Coordinated',
  }));

  const analyses: ScoredIncidentAnalysis[] = scored.map((item, idx) => ({
    ...item.analysis,
    priorityRank: idx + 1,
  }));

  const validatedOutput = DisasterOutputSchema.parse({ rankedIncidents, analyses });

  const record: AgentExecutionRecord = {
    id: `${runId}-AGT-01`,
    runId,
    stepOrder: 1,
    agentName: 'Disaster Intelligence Agent',
    taskPerformed:
      'Analyse incident severity, affected population, flood depth, and access isolation to rank affected villages.',
    status: warnings.length > 0 ? 'Completed with Warnings' : 'Completed',
    timestamp: new Date().toISOString(),
    durationMs: Math.max(12, Date.now() - startMs),
    inputSummary: {
      incidentCount: incidents.length,
      totalAffectedPopulation: incidents.reduce((sum, i) => sum + i.affectedPopulation, 0),
    },
    decision: `Ranked ${rankedIncidents.length} villages: ${rankedIncidents
      .map((i) => `#${i.priorityRank} ${i.villageName} [${i.priorityLevel} · ${i.priorityScore}]`)
      .join(' > ')}.`,
    explanation: analyses.map((a) => a.rationale).join(' '),
    outputSummary: {
      priorities: analyses.map((a) => ({
        id: a.incidentId,
        village: a.villageName,
        rank: a.priorityRank,
        priorityLevel: a.priorityLevel,
        score: a.priorityScore,
      })),
    },
    warnings,
    errors: [],
  };

  return {
    rankedIncidents: validatedOutput.rankedIncidents,
    analyses: validatedOutput.analyses,
    record,
  };
}
