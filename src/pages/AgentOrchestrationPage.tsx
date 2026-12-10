import React, { useState } from 'react';
import { OperationalState } from '../../shared/types.ts';
import type { LiveAgentStepState } from '../App.tsx';
import { ConditionLabel, SectionHeader } from '../components/StatusText.tsx';

interface AgentOrchestrationPageProps {
  state: OperationalState;
  isExecuting: boolean;
  liveSteps: LiveAgentStepState[];
  onInitiateSwarm: () => void;
}

const AGENT_ROLES = [
  {
    step: 1,
    name: 'Disaster Intelligence Agent',
    role: 'Analyses disaster reports, severity, affected population, and urgency; assigns Critical/High/Medium/Low priority levels.',
  },
  {
    step: 2,
    name: 'Supply Chain Agent',
    role: 'Calculates food, drinking water, medical kits, and emergency supplies; allocates bounded stock in priority order.',
  },
  {
    step: 3,
    name: 'Fleet Management Agent',
    role: 'Tracks available vehicles, capacity, and flood clearance; assigns unique vehicles and prevents double-booking.',
  },
  {
    step: 4,
    name: 'Route Intelligence Agent',
    role: 'Evaluates distance, travel time, road conditions, and flood risk; rejects blocked roads and recommends the safest feasible route.',
  },
  {
    step: 5,
    name: 'Mission Coordination Agent',
    role: 'Consolidates all four upstream outputs, resolves vehicle/route conflicts, prevents duplicate missions, and generates the response plan.',
  },
];

export const AgentOrchestrationPage: React.FC<AgentOrchestrationPageProps> = ({
  state,
  isExecuting,
  liveSteps,
  onInitiateSwarm,
}) => {
  const [selectedRunIndex, setSelectedRunIndex] = useState(0);
  const safeRunIndex =
    state.swarmRuns.length === 0 ? 0 : Math.min(selectedRunIndex, state.swarmRuns.length - 1);
  const selectedRun = state.swarmRuns[safeRunIndex] ?? null;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Agent Orchestration"
        subtitle="Real-time multi-agent execution timeline with structured handoffs, decision explanations, and run history."
        action={
          <button
            type="button"
            disabled={isExecuting}
            onClick={onInitiateSwarm}
            className="px-4 py-2 text-xs font-semibold bg-[#B96548] hover:bg-[#914B37] disabled:opacity-50 text-[#FFFCF7] rounded-md shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            {isExecuting ? 'Running Pipeline...' : 'Run Swarm Pipeline'}
          </button>
        }
      />

      {/* Pipeline Architecture Overview */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
        {AGENT_ROLES.map((agent) => {
          const live = liveSteps.find((s) => s.stepOrder === agent.step);
          const exec = selectedRun?.agentRecords.find((r) => r.stepOrder === agent.step);
          const displayStatus = isExecuting
            ? (live?.status ?? 'Pending')
            : (exec?.status ?? 'Pending');

          return (
            <div
              key={agent.step}
              className="border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg p-3.5 flex flex-col justify-between space-y-2 shadow-[0_1px_3px_rgba(57,49,44,0.06)]"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-[#B96548]">STEP 0{agent.step}</span>
                  <ConditionLabel condition={displayStatus} />
                </div>
                <h3 className="text-sm font-semibold text-[#39312C] mt-1">{agent.name}</h3>
                <p className="text-xs text-[#8A7567] mt-1 leading-relaxed">{agent.role}</p>
              </div>
              {exec && !isExecuting && (
                <div className="pt-2 border-t border-[#EBD5C7]/60 font-mono text-[11px] text-[#8A7567]">
                  Duration: {exec.durationMs} ms
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Run History Selector & Execution Trace */}
      {state.swarmRuns.length === 0 ? (
        <div className="border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg p-6 text-xs text-[#8A7567] shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
          No swarm runs recorded yet. Trigger INITIATE SWARM RESPONSE to inspect structured agent
          inputs, decisions, explanations, and warnings.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg p-4 shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
            <div className="flex items-center gap-3 text-xs">
              <span className="text-[#8A7567] font-medium">Execution History:</span>
              <select
                aria-label="Execution history run selector"
                value={safeRunIndex}
                onChange={(e) => setSelectedRunIndex(Number(e.target.value))}
                className="px-3 py-1.5 bg-[#FFFCF7] border border-[#D9C0B0] rounded-md font-mono text-[#39312C]"
              >
                {state.swarmRuns.map((run, idx) => (
                  <option key={run.runId} value={idx}>
                    {run.runId} · {new Date(run.startedAt).toLocaleTimeString()} · {run.status}
                  </option>
                ))}
              </select>
            </div>

            {selectedRun && (
              <div className="font-mono text-xs text-[#8A7567] flex flex-wrap items-center gap-4">
                <span>Incidents: {selectedRun.summary.incidentsAnalyzed}</span>
                <span>Missions: {selectedRun.summary.missionsGenerated}</span>
                <span>Vehicles: {selectedRun.summary.vehiclesAssigned}</span>
                <span>Routes Rejected: {selectedRun.summary.routesRejected}</span>
                <span>Conflicts Resolved: {selectedRun.summary.conflictsResolved}</span>
              </div>
            )}
          </div>

          {selectedRun && (
            <>
              <div className="border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg p-4 text-xs space-y-1 shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#39312C]">
                    Swarm Executive Summary
                  </span>
                  <span className="font-mono text-[11px] text-[#8A7567]">
                    Summary engine: {selectedRun.aiMode}
                  </span>
                </div>
                <p className="text-[#39312C] leading-relaxed">{selectedRun.aiContextSummary}</p>
              </div>

              <div className="space-y-4">
                {selectedRun.agentRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg p-4 space-y-3 shadow-[0_1px_3px_rgba(57,49,44,0.06)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#EBD5C7]">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs font-semibold text-[#B96548]">
                          0{rec.stepOrder}
                        </span>
                        <h4 className="text-sm font-semibold text-[#39312C]">{rec.agentName}</h4>
                        <ConditionLabel condition={rec.status} />
                      </div>
                      <div className="font-mono text-xs text-[#8A7567]">
                        {new Date(rec.timestamp).toLocaleTimeString()} · {rec.durationMs} ms
                      </div>
                    </div>

                    <div className="text-xs text-[#8A7567]">
                      <span className="text-[#39312C] font-medium">Task Performed: </span>
                      {rec.taskPerformed}
                    </div>

                    <div className="text-xs text-[#39312C] leading-relaxed">
                      <span className="text-[#8A7567] font-medium">Important Decision: </span>
                      {rec.decision}
                    </div>

                    <div className="text-xs text-[#914B37] leading-relaxed">
                      <span className="text-[#8A7567] font-medium">Decision Rationale: </span>
                      {rec.explanation}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="bg-[#F4EDE3]/65 border border-[#EBD5C7] rounded-md p-3">
                        <div className="font-mono text-[11px] font-medium text-[#8A7567] mb-1.5">
                          Structured Input Summary
                        </div>
                        <pre className="font-mono text-[11px] text-[#39312C] overflow-x-auto whitespace-pre-wrap">
                          {JSON.stringify(rec.inputSummary, null, 2)}
                        </pre>
                      </div>
                      <div className="bg-[#F4EDE3]/65 border border-[#EBD5C7] rounded-md p-3">
                        <div className="font-mono text-[11px] font-medium text-[#8A7567] mb-1.5">
                          Structured Output Summary
                        </div>
                        <pre className="font-mono text-[11px] text-[#39312C] overflow-x-auto whitespace-pre-wrap">
                          {JSON.stringify(rec.outputSummary, null, 2)}
                        </pre>
                      </div>
                    </div>

                    {rec.warnings.length > 0 && (
                      <div className="text-xs text-[#B37E20] space-y-1">
                        {rec.warnings.map((w, i) => (
                          <div key={i}>Warning: {w}</div>
                        ))}
                      </div>
                    )}
                    {rec.errors.length > 0 && (
                      <div className="text-xs text-[#C94F45] space-y-1">
                        {rec.errors.map((err, i) => (
                          <div key={i}>Error: {err}</div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
