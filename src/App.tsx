import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Compass,
  Cpu,
  Layers,
  Map as MapIcon,
  Package,
  RotateCcw,
  Truck,
} from 'lucide-react';
import {
  AgentExecutionStatus,
  AgentName,
  OperationalState,
  SwarmRun,
} from '../shared/types.ts';
import {
  executeSwarmStream,
  fetchOperationalState,
  resetSimulatedScenario,
} from './api/client.ts';
import { AgentOrchestrationPage } from './pages/AgentOrchestrationPage.tsx';
import { CommandCentrePage } from './pages/CommandCentrePage.tsx';
import { FleetOperationsPage } from './pages/FleetOperationsPage.tsx';
import { IncidentIntelligencePage } from './pages/IncidentIntelligencePage.tsx';
import { MissionControlPage } from './pages/MissionControlPage.tsx';
import { ResourceOperationsPage } from './pages/ResourceOperationsPage.tsx';
import { RouteIntelligencePage } from './pages/RouteIntelligencePage.tsx';

type NavPage =
  | 'command'
  | 'incidents'
  | 'resources'
  | 'fleet'
  | 'routes'
  | 'missions'
  | 'agents';

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'command', label: 'Command Centre', icon: Layers },
  { id: 'incidents', label: 'Incident Intelligence', icon: AlertOctagon },
  { id: 'resources', label: 'Resource Operations', icon: Package },
  { id: 'fleet', label: 'Fleet Operations', icon: Truck },
  { id: 'routes', label: 'Route Intelligence', icon: MapIcon },
  { id: 'missions', label: 'Mission Control', icon: Compass },
  { id: 'agents', label: 'Agent Orchestration', icon: Cpu },
];

export interface LiveAgentStepState {
  stepOrder: number;
  agentName: AgentName;
  status: AgentExecutionStatus;
  decision?: string;
}

const INITIAL_LIVE_STEPS: LiveAgentStepState[] = [
  { stepOrder: 1, agentName: 'Disaster Intelligence Agent', status: 'Pending' },
  { stepOrder: 2, agentName: 'Supply Chain Agent', status: 'Pending' },
  { stepOrder: 3, agentName: 'Fleet Management Agent', status: 'Pending' },
  { stepOrder: 4, agentName: 'Route Intelligence Agent', status: 'Pending' },
  { stepOrder: 5, agentName: 'Mission Coordination Agent', status: 'Pending' },
];

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>('command');
  const [state, setState] = useState<OperationalState | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [liveSteps, setLiveSteps] = useState<LiveAgentStepState[]>(INITIAL_LIVE_STEPS);
  const [activeStepText, setActiveStepText] = useState<string>('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastRunBanner, setLastRunBanner] = useState<SwarmRun | null>(null);
  const [resetCounter, setResetCounter] = useState(0);

  const loadState = useCallback(async () => {
    try {
      const data = await fetchOperationalState();
      setState(data);
      setGeminiConfigured(data.geminiConfigured);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to reach RESQ.AI backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  async function handleInitiateSwarm() {
    if (isExecuting) return;
    setIsExecuting(true);
    setActionError(null);
    setLiveSteps(INITIAL_LIVE_STEPS.map((s) => ({ ...s, status: 'Pending', decision: undefined })));
    setActiveStepText('Dispatching central swarm orchestrator...');

    try {
      const result = await executeSwarmStream(72, (evt) => {
        setLiveSteps((prev) =>
          prev.map((step) =>
            step.stepOrder === evt.stepOrder
              ? { ...step, status: evt.status, decision: evt.decision ?? step.decision }
              : step,
          ),
        );
        setActiveStepText(
          `0${evt.stepOrder}. ${evt.agentName} — ${evt.status}${
            evt.decision ? `: ${evt.decision}` : ''
          }`,
        );
      });
      setState(result.state);
      setGeminiConfigured(result.geminiConfigured);
      setLastRunBanner(result.run);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Swarm execution failed.');
    } finally {
      setIsExecuting(false);
    }
  }

  async function handleResetScenario() {
    if (isExecuting) return;
    setActionError(null);
    setLastRunBanner(null);
    setLiveSteps(INITIAL_LIVE_STEPS.map((s) => ({ ...s, status: 'Pending', decision: undefined })));
    try {
      const next = await resetSimulatedScenario();
      setState(next);
      setGeminiConfigured(next.geminiConfigured);
      setResetCounter((c) => c + 1);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Scenario reset failed.');
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B1118] text-slate-200 flex items-center justify-center">
        <div className="space-y-2 text-center">
          <div className="font-display text-lg font-semibold tracking-tight">RESQ.AI</div>
          <div className="font-mono text-xs text-slate-400">
            Loading operational command state...
          </div>
        </div>
      </div>
    );
  }

  if (loadError || !state) {
    return (
      <div className="min-h-screen bg-[#0B1118] text-slate-200 flex items-center justify-center p-6">
        <div className="max-w-md border border-red-900/60 bg-[#111923] rounded p-6 space-y-3">
          <h1 className="font-display text-lg font-semibold text-red-400">
            Backend Connection Unavailable
          </h1>
          <p className="text-xs text-slate-400">{loadError ?? 'No state returned.'}</p>
          <button
            type="button"
            onClick={loadState}
            className="px-4 py-2 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B1118] text-slate-100 flex">
      {/* Left Navigation Sidebar */}
      <aside className="w-60 shrink-0 border-r border-[#233042] bg-[#0E151F] flex flex-col justify-between hidden md:flex">
        <div>
          <div className="px-5 py-4 border-b border-[#233042]">
            <div className="font-display text-lg font-bold tracking-tight text-slate-100">
              RESQ.AI
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
              Intelligence that coordinates action when every minute matters.
            </div>
          </div>

          <nav className="p-3 space-y-1" aria-label="Primary operational views">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setActivePage(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded transition-colors text-left whitespace-nowrap ${
                    isActive
                      ? 'bg-[#172333] text-sky-400 border border-[#2B405A]'
                      : 'text-slate-300 hover:bg-[#141E2B] hover:text-slate-100 border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#233042] text-[11px] text-slate-500 space-y-1.5">
          <div className="font-mono text-amber-400">SIMULATED SCENARIO</div>
          <div>Andhra Pradesh Delta Exercise</div>
          <div className="font-mono text-slate-400">
            Store: {state.scenarioInfo.storageMode}
          </div>
        </div>
      </aside>

      {/* Main Operational Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Command Header */}
        <header className="border-b border-[#233042] bg-[#111923] px-5 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <span className="md:hidden font-display text-base font-bold text-slate-100">
              RESQ.AI
            </span>
            <div className="text-xs text-slate-400 truncate">
              <span className="text-slate-200 font-medium">
                {NAV_ITEMS.find((n) => n.id === activePage)?.label}
              </span>
              <span className="mx-2 text-slate-600" aria-hidden="true">
                /
              </span>
              <span>{state.scenarioInfo.region}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={isExecuting}
              onClick={handleResetScenario}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-transparent hover:bg-[#192433] border border-[#2B3B4E] text-slate-300 rounded transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Scenario
            </button>

            <button
              type="button"
              disabled={isExecuting}
              onClick={handleInitiateSwarm}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] disabled:bg-[#0369A1]/60 text-white rounded transition-colors whitespace-nowrap shrink-0"
            >
              <Activity className="w-3.5 h-3.5" />
              {isExecuting ? 'SWARM EXECUTING...' : 'INITIATE SWARM RESPONSE'}
            </button>
          </div>
        </header>

        {/* Mobile Nav Strip */}
        <div className="md:hidden border-b border-[#233042] bg-[#0E151F] px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={activePage === item.id ? 'page' : undefined}
              onClick={() => setActivePage(item.id)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 ${
                activePage === item.id
                  ? 'bg-[#172333] text-sky-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Honest Simulation Notice */}
        <div className="border-b border-[#233042] bg-[#0D141D] px-5 py-2 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>{state.scenarioInfo.simulationNotice}</span>
          <span className="font-mono text-[11px] text-slate-500">
            Updated {new Date(state.scenarioInfo.lastUpdated).toLocaleTimeString()}
          </span>
        </div>

        {/* Live Backend SSE Orchestration Progress */}
        {isExecuting && (
          <div
            role="status"
            aria-live="polite"
            className="border-b border-sky-900/60 bg-sky-950/30 px-5 py-2.5 text-xs text-sky-300 flex flex-wrap items-center justify-between gap-4"
          >
            <span className="font-mono truncate">{activeStepText}</span>
            <div className="flex items-center gap-3 font-mono text-[11px]">
              {liveSteps.map((s) => (
                <span
                  key={s.stepOrder}
                  className={
                    s.status === 'Running'
                      ? 'text-sky-300 font-semibold'
                      : s.status === 'Completed' || s.status === 'Completed with Warnings'
                        ? 'text-emerald-400'
                        : s.status === 'Failed'
                          ? 'text-red-400'
                          : 'text-slate-500'
                  }
                >
                  0{s.stepOrder}:{s.status}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Action Error Banner */}
        {actionError && (
          <div
            role="alert"
            className="border-b border-red-900/60 bg-red-950/30 px-5 py-2.5 text-xs text-red-300 flex items-center justify-between gap-4"
          >
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-red-200 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Latest Swarm Execution Summary Banner */}
        {lastRunBanner && !isExecuting && (
          <div className="border-b border-[#233042] bg-[#131E2B] px-5 py-2.5 text-xs space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono font-semibold text-sky-400">
                  {lastRunBanner.runId}
                </span>
                <span className="text-slate-300">
                  {lastRunBanner.summary.missionsGenerated} missions generated ·{' '}
                  {lastRunBanner.summary.vehiclesAssigned} vehicles assigned ·{' '}
                  {lastRunBanner.summary.routesRejected} unsafe routes rejected ·{' '}
                  {lastRunBanner.summary.conflictsResolved} conflicts resolved
                </span>
                {(lastRunBanner.summary.totalShortages.waterLiters > 0 ||
                  lastRunBanner.summary.totalShortages.foodPackets > 0 ||
                  lastRunBanner.summary.totalShortages.medicalKits > 0 ||
                  lastRunBanner.summary.totalShortages.emergencySupplyKits > 0) && (
                  <span className="font-mono text-amber-400">
                    Shortage: {lastRunBanner.summary.totalShortages.waterLiters.toLocaleString()}L water ·{' '}
                    {lastRunBanner.summary.totalShortages.foodPackets.toLocaleString()} food ·{' '}
                    {lastRunBanner.summary.totalShortages.medicalKits} med ·{' '}
                    {lastRunBanner.summary.totalShortages.emergencySupplyKits} emergency
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActivePage('agents')}
                  className="text-sky-400 hover:text-sky-300 font-medium"
                >
                  Inspect Agent Trace
                </button>
                <button
                  type="button"
                  onClick={() => setLastRunBanner(null)}
                  className="text-slate-500 hover:text-slate-300"
                >
                  Dismiss
                </button>
              </div>
            </div>
            <div className="text-slate-400">
              {lastRunBanner.aiContextSummary}{' '}
              <span className="font-mono text-[11px] text-slate-500">
                [{lastRunBanner.aiMode}]
              </span>
            </div>
          </div>
        )}

        {/* Active Page Viewport */}
        <main className="flex-1 p-5 lg:p-6 max-w-[1440px] w-full mx-auto">
          {activePage === 'command' && (
            <CommandCentrePage
              state={state}
              geminiConfigured={geminiConfigured}
              isExecuting={isExecuting}
              resetCounter={resetCounter}
              onInitiateSwarm={handleInitiateSwarm}
              onNavigate={setActivePage}
            />
          )}
          {activePage === 'incidents' && (
            <IncidentIntelligencePage state={state} onStateUpdated={setState} />
          )}
          {activePage === 'resources' && (
            <ResourceOperationsPage state={state} onStateUpdated={setState} />
          )}
          {activePage === 'fleet' && <FleetOperationsPage state={state} />}
          {activePage === 'routes' && (
            <RouteIntelligencePage state={state} onStateUpdated={setState} />
          )}
          {activePage === 'missions' && (
            <MissionControlPage
              state={state}
              isExecuting={isExecuting}
              onInitiateSwarm={handleInitiateSwarm}
              onStateUpdated={setState}
            />
          )}
          {activePage === 'agents' && (
            <AgentOrchestrationPage
              state={state}
              isExecuting={isExecuting}
              liveSteps={liveSteps}
              onInitiateSwarm={handleInitiateSwarm}
            />
          )}
        </main>
      </div>
    </div>
  );
}
