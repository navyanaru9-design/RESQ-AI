import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Compass,
  Cpu,
  Layers,
  Map as MapIcon,
  MapPin,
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
import { LiveIncidentMapPage } from './pages/LiveIncidentMapPage.tsx';
import { MissionControlPage } from './pages/MissionControlPage.tsx';
import { ResourceOperationsPage } from './pages/ResourceOperationsPage.tsx';
import { RouteIntelligencePage } from './pages/RouteIntelligencePage.tsx';

type NavPage =
  | 'command'
  | 'map'
  | 'incidents'
  | 'resources'
  | 'fleet'
  | 'routes'
  | 'missions'
  | 'agents';

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'command', label: 'Command Centre', icon: Layers },
  { id: 'map', label: 'Live Incident Map', icon: MapPin },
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
      <div className="min-h-screen bg-[#F4EDE3] text-[#39312C] flex items-center justify-center">
        <div className="space-y-2 text-center">
          <div className="font-display text-lg font-semibold tracking-tight text-[#39312C]">
            RESQ.AI
          </div>
          <div className="font-mono text-xs text-[#8A7567]">
            Loading operational command state...
          </div>
        </div>
      </div>
    );
  }

  if (loadError || !state) {
    return (
      <div className="min-h-screen bg-[#F4EDE3] text-[#39312C] flex items-center justify-center p-6">
        <div className="max-w-md border border-[#C94F45]/35 bg-[#FFFCF7] rounded-lg p-6 space-y-3 shadow-[0_2px_8px_rgba(57,49,44,0.08)]">
          <h1 className="font-display text-lg font-semibold text-[#C94F45]">
            Backend Connection Unavailable
          </h1>
          <p className="text-xs text-[#8A7567]">{loadError ?? 'No state returned.'}</p>
          <button
            type="button"
            onClick={loadState}
            className="px-4 py-2 text-xs font-semibold bg-[#B96548] hover:bg-[#914B37] text-[#FFFCF7] rounded-md transition-colors"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4EDE3] text-[#39312C] flex">
      {/* Left Navigation Sidebar */}
      <aside className="w-60 shrink-0 border-r border-[#EBD5C7] bg-[#FFFCF7] flex flex-col justify-between hidden md:flex shadow-[1px_0_4px_rgba(57,49,44,0.03)]">
        <div>
          <div className="px-5 py-4 border-b border-[#EBD5C7]">
            <div className="font-display text-lg font-bold tracking-tight text-[#39312C] flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#B96548]" aria-hidden="true" />
              RESQ.AI
            </div>
            <div className="text-[11px] text-[#8A7567] mt-1 leading-snug">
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
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors text-left whitespace-nowrap ${
                    isActive
                      ? 'bg-[#EBD5C7] text-[#914B37] border border-[#B96548]/30 font-semibold shadow-2xs'
                      : 'text-[#8A7567] hover:bg-[#F4EDE3] hover:text-[#39312C] border border-transparent'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#B96548]' : ''}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#EBD5C7] bg-[#F4EDE3]/45 text-[11px] text-[#8A7567] space-y-1.5">
          <div className="font-mono font-semibold text-[#B37E20]">SIMULATED SCENARIO</div>
          <div className="text-[#39312C] font-medium">Andhra Pradesh Delta Exercise</div>
          <div className="font-mono text-[#8A7567]">
            Store: {state.scenarioInfo.storageMode}
          </div>
        </div>
      </aside>

      {/* Main Operational Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Command Header */}
        <header className="border-b border-[#EBD5C7] bg-[#FFFCF7] px-5 py-3 flex flex-wrap items-center justify-between gap-4 shadow-[0_1px_3px_rgba(57,49,44,0.04)]">
          <div className="flex items-center gap-4 min-w-0">
            <span className="md:hidden font-display text-base font-bold text-[#39312C]">
              RESQ.AI
            </span>
            <div className="text-xs text-[#8A7567] truncate">
              <span className="text-[#39312C] font-semibold">
                {NAV_ITEMS.find((n) => n.id === activePage)?.label}
              </span>
              <span className="mx-2 text-[#EBD5C7]" aria-hidden="true">
                /
              </span>
              <span className="text-[#8A7567]">{state.scenarioInfo.region}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={isExecuting}
              onClick={handleResetScenario}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#FFFCF7] hover:bg-[#EBD5C7]/50 border border-[#D9C0B0] text-[#39312C] rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#8A7567]" />
              Reset Scenario
            </button>

            <button
              type="button"
              disabled={isExecuting}
              onClick={handleInitiateSwarm}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#B96548] hover:bg-[#914B37] disabled:bg-[#B96548]/60 text-[#FFFCF7] rounded-md shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Activity className="w-3.5 h-3.5" />
              {isExecuting ? 'SWARM EXECUTING...' : 'INITIATE SWARM RESPONSE'}
            </button>
          </div>
        </header>

        {/* Mobile Nav Strip */}
        <div className="md:hidden border-b border-[#EBD5C7] bg-[#FFFCF7] px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={activePage === item.id ? 'page' : undefined}
              onClick={() => setActivePage(item.id)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                activePage === item.id
                  ? 'bg-[#EBD5C7] text-[#914B37] border border-[#B96548]/30 font-semibold'
                  : 'text-[#8A7567] hover:bg-[#F4EDE3] hover:text-[#39312C] border border-transparent'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Honest Simulation Notice */}
        <div className="border-b border-[#EBD5C7] bg-[#EBD5C7]/35 px-5 py-2 text-xs text-[#39312C] flex flex-wrap items-center justify-between gap-2">
          <span className="text-[#8A7567]">{state.scenarioInfo.simulationNotice}</span>
          <span className="font-mono text-[11px] text-[#8A7567]">
            Updated {new Date(state.scenarioInfo.lastUpdated).toLocaleTimeString()}
          </span>
        </div>

        {/* Live Backend SSE Orchestration Progress */}
        {isExecuting && (
          <div
            role="status"
            aria-live="polite"
            className="border-b border-[#B96548]/35 bg-[#EBD5C7]/60 px-5 py-2.5 text-xs text-[#914B37] flex flex-wrap items-center justify-between gap-4"
          >
            <span className="font-mono truncate font-medium">{activeStepText}</span>
            <div className="flex items-center gap-3 font-mono text-[11px]">
              {liveSteps.map((s) => (
                <span
                  key={s.stepOrder}
                  className={
                    s.status === 'Running'
                      ? 'text-[#B96548] font-semibold'
                      : s.status === 'Completed' || s.status === 'Completed with Warnings'
                        ? 'text-[#5E664C]'
                        : s.status === 'Failed'
                          ? 'text-[#C94F45]'
                          : 'text-[#8A7567]'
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
            className="border-b border-[#C94F45]/35 bg-[#C94F45]/10 px-5 py-2.5 text-xs text-[#C94F45] flex items-center justify-between gap-4"
          >
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-[#C94F45] font-semibold hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Latest Swarm Execution Summary Banner */}
        {lastRunBanner && !isExecuting && (
          <div className="border-b border-[#EBD5C7] bg-[#FFFCF7] px-5 py-2.5 text-xs space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono font-semibold text-[#B96548]">
                  {lastRunBanner.runId}
                </span>
                <span className="text-[#39312C]">
                  {lastRunBanner.summary.missionsGenerated} missions generated ·{' '}
                  {lastRunBanner.summary.vehiclesAssigned} vehicles assigned ·{' '}
                  {lastRunBanner.summary.routesRejected} unsafe routes rejected ·{' '}
                  {lastRunBanner.summary.conflictsResolved} conflicts resolved
                </span>
                {(lastRunBanner.summary.totalShortages.waterLiters > 0 ||
                  lastRunBanner.summary.totalShortages.foodPackets > 0 ||
                  lastRunBanner.summary.totalShortages.medicalKits > 0 ||
                  lastRunBanner.summary.totalShortages.emergencySupplyKits > 0) && (
                  <span className="font-mono text-[#B37E20]">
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
                  className="text-[#B96548] hover:text-[#914B37] font-medium"
                >
                  Inspect Agent Trace
                </button>
                <button
                  type="button"
                  onClick={() => setLastRunBanner(null)}
                  className="text-[#8A7567] hover:text-[#39312C]"
                >
                  Dismiss
                </button>
              </div>
            </div>
            <div className="text-[#8A7567]">
              {lastRunBanner.aiContextSummary}{' '}
              <span className="font-mono text-[11px] text-[#8A7567]">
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
          {activePage === 'map' && (
            <LiveIncidentMapPage
              state={state}
              isExecuting={isExecuting}
              resetCounter={resetCounter}
              onInitiateSwarm={handleInitiateSwarm}
              onBackToCommand={() => setActivePage('command')}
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
