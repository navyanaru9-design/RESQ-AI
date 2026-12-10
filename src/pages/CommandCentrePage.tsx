import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Cpu,
  Maximize2,
  Package,
  Sparkles,
} from 'lucide-react';
import { OperationalState } from '../../shared/types.ts';
import { GeminiBriefing, requestGeminiBriefing } from '../api/client.ts';
import { buildPrimaryEpicenter, LiveIncidentMap } from '../components/LiveIncidentMap.tsx';
import { MapEntityInspector, MapSelection } from '../components/MapEntityInspector.tsx';
import { ConditionLabel } from '../components/StatusText.tsx';

interface CommandCentrePageProps {
  state: OperationalState;
  geminiConfigured: boolean;
  isExecuting: boolean;
  resetCounter: number;
  onInitiateSwarm: () => void;
  onNavigate: (
    page:
      | 'command'
      | 'map'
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

  const epicenter = useMemo(() => buildPrimaryEpicenter(state.incidents), [state.incidents]);

  const liveSelected = useMemo<MapSelection>(() => {
    if (!selected) return null;
    if (selected.kind === 'epicenter') {
      return { kind: 'epicenter', item: epicenter };
    }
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
  }, [selected, state, epicenter]);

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
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-[#EBD5C7] shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
        <div className="p-4">
          <div className="text-xs text-[#8A7567]">Affected Population</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-[#39312C]">
              {totalAffected.toLocaleString()}
            </span>
            <span className="font-mono text-xs font-medium text-[#C94F45]">
              {state.incidents.filter((i) => i.severity === 'Critical').length} Critical
            </span>
          </div>
          <div className="mt-1 text-xs text-[#8A7567]">
            Across {state.incidents.length} Andhra Pradesh villages
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-[#8A7567]">Supply Readiness (Water)</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-[#39312C]">
              {totalWaterAvail.toLocaleString()} L
            </span>
            <span className="font-mono text-xs text-[#8A7567]">
              of {totalWaterInit.toLocaleString()} L
            </span>
          </div>
          <div className="mt-1 font-mono text-xs text-[#8A7567]">
            {totalFoodAvail.toLocaleString()} food · {totalMedAvail.toLocaleString()} med ·{' '}
            {totalEmergAvail.toLocaleString()} emerg.
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-[#8A7567]">Fleet Availability</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-[#39312C]">
              {availableVehicles} / {operationalVehicles}
            </span>
            <span className="font-mono text-xs font-medium text-[#B37E20]">
              {state.vehicles.filter((v) => v.status === 'Maintenance').length} Maint.
            </span>
          </div>
          <div className="mt-1 text-xs text-[#8A7567]">
            {state.missions.length} active relief mission(s)
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-[#8A7567]">Corridor Integrity</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-[#39312C]">
              {state.routes.length - blockedRoutes} / {state.routes.length}
            </span>
            <span className="font-mono text-xs font-medium text-[#C94F45]">
              {blockedRoutes} Blocked/Restr.
            </span>
          </div>
          <div className="mt-1 text-xs text-[#8A7567]">Simulated road assessment</div>
        </div>
      </div>

      {/* Map-First Split: Live Incident Map + Inspector / Gemini SITREP */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8">
          <LiveIncidentMap
            incidents={state.incidents}
            warehouses={state.warehouses}
            vehicles={state.vehicles}
            routes={state.routes}
            missions={state.missions}
            selected={liveSelected}
            onSelect={setSelected}
            heightClassName="h-[430px] lg:h-[500px]"
            headerAction={
              <button
                type="button"
                onClick={() => onNavigate('map')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border bg-[#FFFCF7] border-[#B96548]/45 text-[#914B37] hover:bg-[#EBD5C7]/60 transition-colors whitespace-nowrap shrink-0"
              >
                <Maximize2 className="w-3 h-3" />
                Full Map View
              </button>
            }
          />
        </div>

        <div className="xl:col-span-4 space-y-5">
          {/* Selected Map Entity Inspector */}
          <MapEntityInspector
            selected={liveSelected}
            state={state}
            isExecuting={isExecuting}
            onClear={() => setSelected(null)}
            onInitiateSwarm={onInitiateSwarm}
          />

          {/* Server-side Gemini SITREP Panel */}
          <div className="border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg p-4 shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#EBD5C7]">
              <div>
                <h3 className="text-sm font-semibold text-[#39312C]">
                  Gemini Command Briefing
                </h3>
                <p className="text-xs text-[#8A7567]">
                  Server-side synthesis via @google/genai
                </p>
              </div>
              <button
                type="button"
                disabled={briefingLoading}
                onClick={handleGenerateBriefing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#EBD5C7]/65 hover:bg-[#EBD5C7] border border-[#D9C0B0] text-[#39312C] rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#B96548]" />
                {briefingLoading ? 'Synthesizing...' : 'Generate SITREP'}
              </button>
            </div>

            {briefingError && (
              <div
                role="alert"
                className="mt-3 p-2.5 border border-[#C94F45]/35 bg-[#C94F45]/10 rounded-md text-xs text-[#C94F45]"
              >
                {briefingError}
              </div>
            )}

            {briefing ? (
              <div className="mt-3 space-y-2.5 text-xs">
                <p className="text-[#39312C] leading-relaxed">{briefing.executiveSummary}</p>
                {briefing.criticalBottlenecks.length > 0 && (
                  <div className="pt-2 border-t border-[#EBD5C7]/60">
                    <div className="text-[#C94F45] font-medium mb-1">Critical Bottlenecks</div>
                    <ul className="space-y-1 text-[#39312C]">
                      {briefing.criticalBottlenecks.map((item, idx) => (
                        <li key={idx}>· {item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {briefing.recommendedActions.length > 0 && (
                  <div className="pt-2 border-t border-[#EBD5C7]/60">
                    <div className="text-[#914B37] font-medium mb-1">Recommended Actions</div>
                    <ul className="space-y-1 text-[#39312C]">
                      {briefing.recommendedActions.map((item, idx) => (
                        <li key={idx}>· {item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="pt-2 border-t border-[#EBD5C7]/60">
                  <div className="text-[#B37E20] font-medium mb-1">Replenishment Priority</div>
                  <p className="text-[#39312C]">{briefing.replenishmentPriority}</p>
                </div>
                <div className="font-mono text-[11px] text-[#8A7567]">
                  Model: {briefing.model} · {new Date(briefing.generatedAt).toLocaleTimeString()}
                </div>
              </div>
            ) : (
              !briefingError && (
                <p className="mt-3 text-xs text-[#8A7567]">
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
        <div className="border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg p-4 flex flex-col justify-between shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#EBD5C7]">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#B96548]" />
                <h3 className="text-sm font-semibold text-[#39312C]">Coordinated Missions</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('missions')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#B96548] hover:text-[#914B37]"
              >
                Open <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            {state.missions.length === 0 ? (
              <p className="mt-4 text-xs text-[#8A7567]">
                No relief missions generated yet. Initiate the swarm response to dispatch convoys.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-[#EBD5C7]/60">
                {state.missions.map((m) => (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-medium text-[#39312C]">
                        #{m.priorityRank} {m.villageName} · {m.id}
                      </div>
                      <div className="font-mono text-[#8A7567] mt-0.5">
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
        <div className="border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg p-4 shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
          <div className="flex items-center justify-between pb-3 border-b border-[#EBD5C7]">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-[#B96548]" />
              <h3 className="text-sm font-semibold text-[#39312C]">Depot Inventory Status</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('resources')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#B96548] hover:text-[#914B37]"
            >
              Manage <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="mt-3 divide-y divide-[#EBD5C7]/60">
            {state.warehouses.map((w) => (
              <div key={w.id} className="py-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[#39312C]">{w.name}</span>
                  <ConditionLabel condition={w.operationalStatus} />
                </div>
                <div className="mt-1 font-mono text-[#8A7567] flex flex-wrap items-center gap-3">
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
        <div className="border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg p-4 shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
          <div className="flex items-center justify-between pb-3 border-b border-[#EBD5C7]">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#B96548]" />
              <h3 className="text-sm font-semibold text-[#39312C]">Swarm Agent Activity</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('agents')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#B96548] hover:text-[#914B37]"
            >
              Inspect <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {!latestRun ? (
            <p className="mt-4 text-xs text-[#8A7567]">
              Five specialized software agents are standing by for orchestration.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[#EBD5C7]/60">
              {latestRun.agentRecords.map((rec) => (
                <div key={rec.id} className="py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#39312C]">
                      0{rec.stepOrder}. {rec.agentName}
                    </span>
                    <ConditionLabel condition={rec.status} />
                  </div>
                  <p className="text-[#8A7567] mt-0.5 line-clamp-2">{rec.decision}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
