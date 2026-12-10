import React, { useState } from 'react';
import { OperationalState, RouteCondition } from '../../shared/types.ts';
import { updateSimulatedRouteCondition } from '../api/client.ts';
import { ConditionLabel, SectionHeader } from '../components/StatusText.tsx';

interface RouteIntelligencePageProps {
  state: OperationalState;
  onStateUpdated: (next: OperationalState) => void;
}

export const RouteIntelligencePage: React.FC<RouteIntelligencePageProps> = ({
  state,
  onStateUpdated,
}) => {
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [recalcNotice, setRecalcNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedRouteIds = new Set(state.missions.map((m) => m.routeId));
  const safeCount = state.routes.filter((r) => r.condition === 'Safe').length;
  const rejectedCount = state.routes.filter((r) => r.condition !== 'Safe').length;

  async function handleConditionChange(routeId: string, condition: RouteCondition) {
    setUpdatingId(routeId);
    setError(null);
    setRecalcNotice(null);
    try {
      const res = await updateSimulatedRouteCondition(routeId, condition);
      onStateUpdated(res.state);
      if (res.recalculatedMissions > 0) {
        setRecalcNotice(
          `Route Intelligence automatically recalculated ${res.recalculatedMissions} active mission corridor(s) after updating ${routeId} to ${condition}.`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update route condition.');
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Route Intelligence"
        subtitle="Simulated Andhra Pradesh corridor assessment. Evaluates distance, travel time, surface water, and flood risk to select the safest feasible route and recalculate on change."
      />

      {error && (
        <div role="alert" className="p-3 border border-[#C94F45]/35 bg-[#C94F45]/10 rounded-md text-xs text-[#C94F45]">
          {error}
        </div>
      )}
      {recalcNotice && (
        <div role="status" className="p-3 border border-[#B96548]/35 bg-[#EBD5C7]/55 rounded-md text-xs text-[#914B37]">
          {recalcNotice}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg divide-y md:divide-y-0 md:divide-x divide-[#EBD5C7] shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
        <div className="p-4">
          <div className="text-xs text-[#8A7567]">Passable Safe Corridors</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[#5E664C]">
            {safeCount}
          </div>
          <div className="mt-1 text-xs text-[#8A7567]">Cleared for convoy dispatch</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#8A7567]">Blocked / Restricted Corridors</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[#C94F45]">
            {rejectedCount}
          </div>
          <div className="mt-1 text-xs text-[#8A7567]">Rejected in path selection</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#8A7567]">Selected Mission Corridors</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[#B96548]">
            {state.missions.filter((m) => m.routeId !== 'UNROUTED').length}
          </div>
          <div className="mt-1 text-xs text-[#8A7567]">
            Toggle road condition below for live mission recalculation
          </div>
        </div>
      </div>

      <div className="border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg overflow-hidden shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EBD5C7] bg-[#EBD5C7]/35 text-xs text-[#8A7567]">
                <th className="py-3 px-4 font-medium">Route ID / Corridor</th>
                <th className="py-3 px-4 font-medium">Origin → Target</th>
                <th className="py-3 px-4 font-medium text-right">Distance / ETA</th>
                <th className="py-3 px-4 font-medium text-right">Surface Water / Risk</th>
                <th className="py-3 px-4 font-medium">Simulated Condition</th>
                <th className="py-3 px-4 font-medium">Swarm Decision</th>
                <th className="py-3 px-4 font-medium">Simulate Road State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBD5C7]/60 text-xs">
              {state.routes.map((route) => {
                const origin = state.warehouses.find((w) => w.id === route.originWarehouseId);
                const dest = state.incidents.find((i) => i.id === route.destinationIncidentId);
                const isSelected = selectedRouteIds.has(route.id);

                return (
                  <tr key={route.id} className="hover:bg-[#F4EDE3]/55 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#39312C]">
                        {route.name}{' '}
                        <span className="font-mono text-[#8A7567]">({route.id})</span>
                      </div>
                      <div className="text-[#8A7567] mt-0.5">{route.corridorDescription}</div>
                      <div className="text-[11px] text-[#8A7567] mt-0.5">
                        {route.conditionReason}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[#39312C]">
                      <div>{origin?.city ?? route.originWarehouseId}</div>
                      <div className="text-[#8A7567]">→ {dest?.villageName ?? route.destinationIncidentId}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[#39312C]">
                      <div>{route.distanceKm} km</div>
                      <div className="text-[#8A7567]">{route.estimatedMinutes} min</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[#39312C]">
                      <div>{route.surfaceWaterMeters.toFixed(2)} m</div>
                      <div className="text-[#8A7567]">Risk {route.riskScore}/100</div>
                    </td>
                    <td className="py-3 px-4">
                      <ConditionLabel condition={route.condition} />
                    </td>
                    <td className="py-3 px-4 font-mono font-medium">
                      {route.condition !== 'Safe' ? (
                        <span className="text-[#C94F45]">Rejected (Unsafe)</span>
                      ) : isSelected ? (
                        <span className="text-[#B96548]">Selected for Mission</span>
                      ) : (
                        <span className="text-[#8A7567]">Standby Alternate</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1">
                        {(['Safe', 'Blocked', 'Restricted'] as RouteCondition[]).map((cond) => (
                          <button
                            key={cond}
                            type="button"
                            disabled={updatingId === route.id || route.condition === cond}
                            onClick={() => handleConditionChange(route.id, cond)}
                            className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                              route.condition === cond
                                ? 'bg-[#914B37] border-[#914B37] text-[#FFFCF7]'
                                : 'bg-[#FFFCF7] border-[#D9C0B0] text-[#39312C] hover:bg-[#EBD5C7]/60'
                            }`}
                          >
                            {cond}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
