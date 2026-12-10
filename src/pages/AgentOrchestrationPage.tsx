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
            className="px-4 py-2 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white rounded transition-colors whitespace-nowrap shrink-0"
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
              className="border border-[#233042] bg-[#111923] rounded p-3.5 flex flex-col justify-between space-y-2"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-sky-400">STEP 0{agent.step}</span>
                  <ConditionLabel condition={displayStatus} />
                </div>
                <h3 className="text-sm font-semibold text-slate-100 mt-1">{agent.name}</h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">{agent.role}</p>
              </div>
              {exec && !isExecuting && (
                <div className="pt-2 border-t border-[#1D2836] font-mono text-[11px] text-slate-500">
                  Duration: {exec.durationMs} ms
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Run History Selector & Execution Trace */}
      {state.swarmRuns.length === 0 ? (
        <div className="border border-[#233042] bg-[#111923] rounded p-6 text-xs text-slate-400">
          No swarm runs recorded yet. Trigger INITIATE SWARM RESPONSE to inspect structured agent
          inputs, decisions, explanations, and warnings.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border border-[#233042] bg-[#111923] rounded p-4">
            <div className="flex items-center gap-3 text-xs">
              <span className="text-slate-400">Execution History:</span>
              <select
                aria-label="Execution history run selector"
                value={safeRunIndex}
                onChange={(e) => setSelectedRunIndex(Number(e.target.value))}
                className="px-3 py-1.5 bg-[#0B1118] border border-[#233042] rounded font-mono text-slate-100"
              >
                {state.swarmRuns.map((run, idx) => (
                  <option key={run.runId} value={idx}>
                    {run.runId} · {new Date(run.startedAt).toLocaleTimeString()} · {run.status}
                  </option>
                ))}
              </select>
            </div>

            {selectedRun && (
              <div className="font-mono text-xs text-slate-400 flex flex-wrap items-center gap-4">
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
              <div className="border border-[#233042] bg-[#111923] rounded p-4 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-200">
                    Swarm Executive Summary
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    Summary engine: {selectedRun.aiMode}
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed">{selectedRun.aiContextSummary}</p>
              </div>

              <div className="space-y-4">
                {selectedRun.agentRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="border border-[#233042] bg-[#111923] rounded p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#1D2836]">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs text-sky-400">
                          0{rec.stepOrder}
                        </span>
                        <h4 className="text-sm font-semibold text-slate-100">{rec.agentName}</h4>
                        <ConditionLabel condition={rec.status} />
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        {new Date(rec.timestamp).toLocaleTimeString()} · {rec.durationMs} ms
                      </div>
                    </div>

                    <div className="text-xs text-slate-400">
                      <span className="text-slate-300 font-medium">Task Performed: </span>
                      {rec.taskPerformed}
                    </div>

                    <div className="text-xs text-slate-200 leading-relaxed">
                      <span className="text-slate-400 font-medium">Important Decision: </span>
                      {rec.decision}
                    </div>

                    <div className="text-xs text-sky-300/90 leading-relaxed">
                      <span className="text-slate-400 font-medium">Decision Rationale: </span>
                      {rec.explanation}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="bg-[#0B1118] border border-[#1D2836] rounded p-3">
                        <div className="font-mono text-[11px] text-slate-400 mb-1.5">
                          Structured Input Summary
                        </div>
                        <pre className="font-mono text-[11px] text-slate-300 overflow-x-auto whitespace-pre-wrap">
                          {JSON.stringify(rec.inputSummary, null, 2)}
                        </pre>
                      </div>
                      <div className="bg-[#0B1118] border border-[#1D2836] rounded p-3">
                        <div className="font-mono text-[11px] text-slate-400 mb-1.5">
                          Structured Output Summary
                        </div>
                        <pre className="font-mono text-[11px] text-slate-300 overflow-x-auto whitespace-pre-wrap">
                          {JSON.stringify(rec.outputSummary, null, 2)}
                        </pre>
                      </div>
                    </div>

                    {rec.warnings.length > 0 && (
                      <div className="text-xs text-amber-400 space-y-1">
                        {rec.warnings.map((w, i) => (
                          <div key={i}>Warning: {w}</div>
                        ))}
                      </div>
                    )}
                    {rec.errors.length > 0 && (
                      <div className="text-xs text-red-400 space-y-1">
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
