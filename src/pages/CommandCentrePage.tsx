import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Compass,
  Cpu,
  Package,
  Sparkles,
} from 'lucide-react';
import { OperationalState } from '../../shared/types.ts';
import { GeminiBriefing, requestGeminiBriefing } from '../api/client.ts';
import { DeltaTacticalMap, MapSelection } from '../components/DeltaTacticalMap.tsx';
import { ConditionLabel, SeverityLabel } from '../components/StatusText.tsx';

interface CommandCentrePageProps {
  state: OperationalState;
  geminiConfigured: boolean;
  isExecuting: boolean;
  resetCounter: number;
  onInitiateSwarm: () => void;
  onNavigate: (
    page:
      | 'command'
      | 'incidents'
      | 'resources'
      | 'fleet'
      | 'routes'
      | 'missions'
      | 'agents',
  ) => void;
}

export const CommandCentrePage: React.FC<CommandCentrePageProps> = ({
  state,
  geminiConfigured,
  isExecuting,
  resetCounter,
  onInitiateSwarm,
  onNavigate,
}) => {
  const [selected, setSelected] = useState<MapSelection>(null);
  const [briefing, setBriefing] = useState<GeminiBriefing | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);

  useEffect(() => {
    if (resetCounter > 0) {
      setSelected(null);
      setBriefing(null);
      setBriefingError(null);
    }
  }, [resetCounter]);

  const liveSelected = useMemo<MapSelection>(() => {
    if (!selected) return null;
    if (selected.kind === 'incident') {
      const fresh = state.incidents.find((i) => i.id === selected.item.id);
      return fresh ? { kind: 'incident', item: fresh } : null;
    }
    if (selected.kind === 'warehouse') {
      const fresh = state.warehouses.find((w) => w.id === selected.item.id);
      return fresh ? { kind: 'warehouse', item: fresh } : null;
    }
    if (selected.kind === 'route') {
      const fresh = state.routes.find((r) => r.id === selected.item.id);
      return fresh ? { kind: 'route', item: fresh } : null;
    }
    const fresh = state.vehicles.find((v) => v.id === selected.item.id);
    return fresh ? { kind: 'vehicle', item: fresh } : null;
  }, [selected, state]);

  const latestRun = state.swarmRuns[0] ?? null;

  const totalAffected = state.incidents.reduce((s, i) => s + i.affectedPopulation, 0);
  const totalWaterAvail = state.warehouses.reduce((s, w) => s + w.availableStock.waterLiters, 0);
  const totalWaterInit = state.warehouses.reduce((s, w) => s + w.initialStock.waterLiters, 0);
  const totalFoodAvail = state.warehouses.reduce((s, w) => s + w.availableStock.foodPackets, 0);
  const totalMedAvail = state.warehouses.reduce((s, w) => s + w.availableStock.medicalKits, 0);
  const totalEmergAvail = state.warehouses.reduce(
    (s, w) => s + w.availableStock.emergencySupplyKits,
    0,
  );

  const operationalVehicles = state.vehicles.filter((v) => v.status !== 'Maintenance').length;
  const availableVehicles = state.vehicles.filter((v) => v.status === 'Available').length;
  const blockedRoutes = state.routes.filter((r) => r.condition !== 'Safe').length;

  async function handleGenerateBriefing() {
    setBriefingLoading(true);
    setBriefingError(null);
    try {
      const res = await requestGeminiBriefing();
      setBriefing(res.briefing);
    } catch (err) {
      setBriefingError(err instanceof Error ? err.message : 'Unable to generate briefing.');
    } finally {
      setBriefingLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Operational KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#233042] bg-[#111923] rounded divide-y lg:divide-y-0 lg:divide-x divide-[#233042]">
        <div className="p-4">
          <div className="text-xs text-slate-400">Affected Population</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-100">
              {totalAffected.toLocaleString()}
            </span>
            <span className="font-mono text-xs text-red-400">
              {state.incidents.filter((i) => i.severity === 'Critical').length} Critical
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Across {state.incidents.length} Andhra Pradesh villages
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-400">Supply Readiness (Water)</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-100">
              {totalWaterAvail.toLocaleString()} L
            </span>
            <span className="font-mono text-xs text-slate-400">
              of {totalWaterInit.toLocaleString()} L
            </span>
          </div>
          <div className="mt-1 font-mono text-xs text-slate-500">
            {totalFoodAvail.toLocaleString()} food · {totalMedAvail.toLocaleString()} med ·{' '}
            {totalEmergAvail.toLocaleString()} emerg.
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-400">Fleet Availability</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-100">
              {availableVehicles} / {operationalVehicles}
            </span>
            <span className="font-mono text-xs text-amber-400">
              {state.vehicles.filter((v) => v.status === 'Maintenance').length} Maint.
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {state.missions.length} active relief mission(s)
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-400">Corridor Integrity</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-100">
              {state.routes.length - blockedRoutes} / {state.routes.length}
            </span>
            <span className="font-mono text-xs text-red-400">{blockedRoutes} Blocked/Restr.</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">Simulated road assessment</div>
        </div>
      </div>

      {/* Map-First Split: Tactical Map + Inspector / Urgent Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8">
          <DeltaTacticalMap
            incidents={state.incidents}
            warehouses={state.warehouses}
            vehicles={state.vehicles}
            routes={state.routes}
            missions={state.missions}
            selected={liveSelected}
            onSelect={setSelected}
          />
        </div>

        <div className="xl:col-span-4 space-y-5">
          {/* Selected Map Entity Inspector */}
          <div className="border border-[#233042] bg-[#111923] rounded p-4">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#233042]">
              <h3 className="text-sm font-semibold text-slate-100">
                {liveSelected ? 'Tactical Entity Inspection' : 'Immediate Action Required'}
              </h3>
              {liveSelected && (
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="text-xs text-sky-400 hover:text-sky-300"
                >
                  Clear
                </button>
              )}
            </div>

            {liveSelected?.kind === 'incident' && (
              <div className="mt-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-100">
                    {liveSelected.item.villageName} ({liveSelected.item.id})
                  </span>
                  <SeverityLabel severity={liveSelected.item.severity} />
                </div>
                <div className="font-mono text-slate-400">
                  {liveSelected.item.district} District · {liveSelected.item.coordinates.lat.toFixed(4)}°N,{' '}
                  {liveSelected.item.coordinates.lng.toFixed(4)}°E
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#1D2836]">
                  <div>
                    <span className="text-slate-500">Affected</span>
                    <div className="font-mono text-slate-200">
                      {liveSelected.item.affectedPopulation.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Flood Depth</span>
                    <div className="font-mono text-slate-200">
                      {liveSelected.item.floodDepthMeters.toFixed(1)} m
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Road Access</span>
                    <div className="font-mono text-amber-400">
                      {liveSelected.item.roadAccessState}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Priority Score</span>
                    <div className="font-mono text-sky-400">
                      {liveSelected.item.priorityScore !== null
                        ? `${liveSelected.item.priorityScore} (#${liveSelected.item.priorityRank})`
                        : 'Pending Swarm'}
                    </div>
                  </div>
                </div>
                <p className="text-slate-400 leading-relaxed pt-1">{liveSelected.item.notes}</p>
              </div>
            )}

            {liveSelected?.kind === 'warehouse' && (
              <div className="mt-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-100">
                    {liveSelected.item.name}
                  </span>
                  <ConditionLabel condition={liveSelected.item.operationalStatus} />
                </div>
                <div className="font-mono text-slate-400">
                  {liveSelected.item.id} · {liveSelected.item.city} ·{' '}
                  {liveSelected.item.coordinates.lat.toFixed(4)}°N,{' '}
                  {liveSelected.item.coordinates.lng.toFixed(4)}°E
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#1D2836]">
                  <div>
                    <span className="text-slate-500">Water Avail</span>
                    <div className="font-mono text-slate-200">
                      {liveSelected.item.availableStock.waterLiters.toLocaleString()} L
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Food Avail</span>
                    <div className="font-mono text-slate-200">
                      {liveSelected.item.availableStock.foodPackets.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Med Avail</span>
                    <div className="font-mono text-slate-200">
                      {liveSelected.item.availableStock.medicalKits.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Emergency Avail</span>
                    <div className="font-mono text-slate-200">
                      {liveSelected.item.availableStock.emergencySupplyKits.toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {liveSelected?.kind === 'route' && (
              <div className="mt-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-100">
                    {liveSelected.item.name}
                  </span>
                  <ConditionLabel condition={liveSelected.item.condition} />
                </div>
                <div className="font-mono text-slate-400">
                  {liveSelected.item.id} · {liveSelected.item.distanceKm} km ·{' '}
                  {liveSelected.item.estimatedMinutes} min
                </div>
                <div className="text-slate-300">{liveSelected.item.corridorDescription}</div>
                <p className="text-slate-400 leading-relaxed pt-1">
                  {liveSelected.item.conditionReason}
                </p>
              </div>
            )}

            {liveSelected?.kind === 'vehicle' && (
              <div className="mt-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-100">
                    {liveSelected.item.callsign}
                  </span>
                  <ConditionLabel condition={liveSelected.item.status} />
                </div>
                <div className="text-slate-400">{liveSelected.item.type}</div>
                <div className="font-mono text-slate-400">
                  {liveSelected.item.currentLocationLabel}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#1D2836]">
                  <div>
                    <span className="text-slate-500">Max Payload</span>
                    <div className="font-mono text-slate-200">
                      {liveSelected.item.capacity.maxPayloadKg.toLocaleString()} kg
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Flood Clearance</span>
                    <div className="font-mono text-slate-200">
                      {liveSelected.item.maxFloodDepthMeters.toFixed(2)} m
                    </div>
                  </div>
                </div>
                <p className="text-slate-400">{liveSelected.item.operationalCondition}</p>
              </div>
            )}

            {!liveSelected && (
              <div className="mt-3 space-y-3 text-xs">
                {state.missions.length === 0 ? (
                  <>
                    <p className="text-slate-400 leading-relaxed">
                      Three flooded Andhra Pradesh villages await coordinated supply, vehicle, and
                      corridor assignment. Execute the five-agent swarm to generate verified
                      relief missions.
                    </p>
                    <button
                      type="button"
                      disabled={isExecuting}
                      onClick={onInitiateSwarm}
                      className="w-full py-2.5 px-4 bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white font-semibold rounded transition-colors"
                    >
                      {isExecuting ? 'Executing Swarm Pipeline...' : 'INITIATE SWARM RESPONSE'}
                    </button>
                  </>
                ) : (
                  <div className="space-y-2">
                    <div className="font-mono text-slate-300">
                      Latest Run: {latestRun?.runId} · {latestRun?.status}
                    </div>
                    <div className="text-slate-400">
                      {latestRun?.summary.missionsGenerated} missions generated ·{' '}
                      {latestRun?.summary.routesRejected} unsafe routes rejected
                    </div>
                    {latestRun && latestRun.warnings.length > 0 && (
                      <div className="pt-2 border-t border-[#1D2836] space-y-1.5">
                        <div className="flex items-center gap-1.5 text-amber-400 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Active Operational Warnings ({latestRun.warnings.length})</span>
                        </div>
                        <ul className="space-y-1 text-slate-400 max-h-36 overflow-y-auto pr-1">
                          {latestRun.warnings.slice(0, 4).map((w, i) => (
                            <li key={i} className="leading-snug">
                              · {w}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Server-side Gemini SITREP Panel */}
          <div className="border border-[#233042] bg-[#111923] rounded p-4">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#233042]">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Gemini Command Briefing
                </h3>
                <p className="text-xs text-slate-500">
                  Server-side synthesis via @google/genai
                </p>
              </div>
              <button
                type="button"
                disabled={briefingLoading}
                onClick={handleGenerateBriefing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A2636] hover:bg-[#233349] border border-[#33465E] text-slate-100 rounded transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                {briefingLoading ? 'Synthesizing...' : 'Generate SITREP'}
              </button>
            </div>

            {briefingError && (
              <div
                role="alert"
                className="mt-3 p-2.5 border border-red-900/60 bg-red-950/30 rounded text-xs text-red-300"
              >
                {briefingError}
              </div>
            )}

            {briefing ? (
              <div className="mt-3 space-y-2.5 text-xs">
                <p className="text-slate-300 leading-relaxed">{briefing.executiveSummary}</p>
                {briefing.criticalBottlenecks.length > 0 && (
                  <div className="pt-2 border-t border-[#1D2836]">
                    <div className="text-red-400 font-medium mb-1">Critical Bottlenecks</div>
                    <ul className="space-y-1 text-slate-300">
                      {briefing.criticalBottlenecks.map((item, idx) => (
                        <li key={idx}>· {item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {briefing.recommendedActions.length > 0 && (
                  <div className="pt-2 border-t border-[#1D2836]">
                    <div className="text-sky-400 font-medium mb-1">Recommended Actions</div>
                    <ul className="space-y-1 text-slate-300">
                      {briefing.recommendedActions.map((item, idx) => (
                        <li key={idx}>· {item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="pt-2 border-t border-[#1D2836]">
                  <div className="text-amber-400 font-medium mb-1">Replenishment Priority</div>
                  <p className="text-slate-300">{briefing.replenishmentPriority}</p>
                </div>
                <div className="font-mono text-[11px] text-slate-500">
                  Model: {briefing.model} · {new Date(briefing.generatedAt).toLocaleTimeString()}
                </div>
              </div>
            ) : (
              !briefingError && (
                <p className="mt-3 text-xs text-slate-500">
                  {geminiConfigured
                    ? 'Click Generate SITREP to synthesize an executive logistics briefing from current operational state.'
                    : 'Gemini API key is not set in environment secrets. Deterministic swarm agents remain fully operational.'}
                </p>
              )
            )}
          </div>
        </div>
      </div>

      {/* Lower Operational Triad: Missions, Supply Readiness, Agent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Active Relief Missions */}
        <div className="border border-[#233042] bg-[#111923] rounded p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#233042]">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-sky-400" />
                <h3 className="text-sm font-semibold text-slate-100">Coordinated Missions</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('missions')}
                className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300"
              >
                Open <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            {state.missions.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                No relief missions generated yet. Initiate the swarm response to dispatch convoys.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-[#1D2836]">
                {state.missions.map((m) => (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-medium text-slate-200">
                        #{m.priorityRank} {m.villageName} · {m.id}
                      </div>
                      <div className="font-mono text-slate-400 mt-0.5">
                        {m.vehicleCallsign ?? 'Unassigned'} · {m.routeName}
                      </div>
                    </div>
                    <ConditionLabel condition={m.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Warehouse Readiness */}
        <div className="border border-[#233042] bg-[#111923] rounded p-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#233042]">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-slate-100">Depot Inventory Status</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('resources')}
              className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300"
            >
              Manage <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="mt-3 divide-y divide-[#1D2836]">
            {state.warehouses.map((w) => (
              <div key={w.id} className="py-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-200">{w.name}</span>
                  <ConditionLabel condition={w.operationalStatus} />
                </div>
                <div className="mt-1 font-mono text-slate-400 flex flex-wrap items-center gap-3">
                  <span>W: {w.availableStock.waterLiters.toLocaleString()}L</span>
                  <span>F: {w.availableStock.foodPackets.toLocaleString()}</span>
                  <span>M: {w.availableStock.medicalKits.toLocaleString()}</span>
                  <span>E: {w.availableStock.emergencySupplyKits.toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Agent Activity Timeline */}
        <div className="border border-[#233042] bg-[#111923] rounded p-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#233042]">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-slate-100">Swarm Agent Activity</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('agents')}
              className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300"
            >
              Inspect <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {!latestRun ? (
            <p className="mt-4 text-xs text-slate-500">
              Five specialized software agents are standing by for orchestration.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[#1D2836]">
              {latestRun.agentRecords.map((rec) => (
                <div key={rec.id} className="py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-200">
                      0{rec.stepOrder}. {rec.agentName}
                    </span>
                    <ConditionLabel condition={rec.status} />
                  </div>
                  <p className="text-slate-400 mt-0.5 line-clamp-2">{rec.decision}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
