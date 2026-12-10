import React from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  Coordinates,
  Incident,
  OperationalState,
  RouteSegment,
  Vehicle,
  Warehouse,
} from '../../shared/types.ts';
import { ConditionLabel, SeverityLabel } from './StatusText.tsx';

export interface DisasterEpicenter {
  id: string;
  name: string;
  locationLabel: string;
  coordinates: Coordinates;
  severity: 'Critical';
  status: string;
  impactRadiusKm: number;
  summary: string;
  isSimulated: true;
}

export type MapSelection =
  | { kind: 'epicenter'; item: DisasterEpicenter }
  | { kind: 'incident'; item: Incident }
  | { kind: 'warehouse'; item: Warehouse }
  | { kind: 'vehicle'; item: Vehicle }
  | { kind: 'route'; item: RouteSegment }
  | null;

interface MapEntityInspectorProps {
  selected: MapSelection;
  state: OperationalState;
  isExecuting: boolean;
  onClear: () => void;
  onInitiateSwarm: () => void;
}

export const MapEntityInspector: React.FC<MapEntityInspectorProps> = ({
  selected,
  state,
  isExecuting,
  onClear,
  onInitiateSwarm,
}) => {
  const latestRun = state.swarmRuns[0] ?? null;

  const assignedMissionForVehicle =
    selected?.kind === 'vehicle' && selected.item.assignedMissionId
      ? state.missions.find((m) => m.id === selected.item.assignedMissionId) ?? null
      : null;

  const activeMissionForRoute =
    selected?.kind === 'route'
      ? state.missions.find((m) => m.routeId === selected.item.id) ?? null
      : null;

  return (
    <div className="border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg p-4 shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
      <div className="flex items-center justify-between pb-2.5 border-b border-[#EBD5C7]">
        <h3 className="text-sm font-semibold text-[#39312C]">
          {selected ? 'Selected Map Feature' : 'Immediate Action Required'}
        </h3>
        {selected && (
          <button
            type="button"
            onClick={onClear}
            className="text-xs font-medium text-[#B96548] hover:text-[#914B37] whitespace-nowrap"
          >
            Clear Selection
          </button>
        )}
      </div>

      {selected?.kind === 'epicenter' && (
        <div className="mt-3 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[#39312C]">{selected.item.name}</span>
            <SeverityLabel severity={selected.item.severity} />
          </div>
          <div className="font-mono text-[#8A7567]">
            {selected.item.id} · {selected.item.coordinates.lat.toFixed(4)}°N,{' '}
            {selected.item.coordinates.lng.toFixed(4)}°E
          </div>
          <div className="text-[#39312C] font-medium">{selected.item.locationLabel}</div>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#EBD5C7]/60">
            <div>
              <span className="text-[#8A7567]">Operational Status</span>
              <div className="font-mono text-[#C94F45] font-medium">{selected.item.status}</div>
            </div>
            <div>
              <span className="text-[#8A7567]">Impact Radius</span>
              <div className="font-mono text-[#39312C] font-medium">
                {selected.item.impactRadiusKm} km (Simulated)
              </div>
            </div>
          </div>
          <p className="text-[#8A7567] leading-relaxed pt-1">{selected.item.summary}</p>
          <div className="text-[11px] font-mono text-[#8A7567]">
            Simulated Demonstration Data · Not Live Sensor Feed
          </div>
        </div>
      )}

      {selected?.kind === 'incident' && (
        <div className="mt-3 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[#39312C]">
              {selected.item.villageName} ({selected.item.id})
            </span>
            <SeverityLabel severity={selected.item.severity} />
          </div>
          <div className="font-mono text-[#8A7567]">
            {selected.item.district} District · {selected.item.coordinates.lat.toFixed(4)}°N,{' '}
            {selected.item.coordinates.lng.toFixed(4)}°E
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#EBD5C7]/60">
            <div>
              <span className="text-[#8A7567]">Affected Population</span>
              <div className="font-mono text-[#39312C] font-medium">
                {selected.item.affectedPopulation.toLocaleString()}
              </div>
            </div>
            <div>
              <span className="text-[#8A7567]">Flood Depth</span>
              <div className="font-mono text-[#39312C] font-medium">
                {selected.item.floodDepthMeters.toFixed(1)} m
              </div>
            </div>
            <div>
              <span className="text-[#8A7567]">Road Access</span>
              <div className="font-mono text-[#B37E20] font-medium">
                {selected.item.roadAccessState}
              </div>
            </div>
            <div>
              <span className="text-[#8A7567]">Response Status</span>
              <div className="mt-0.5">
                <ConditionLabel condition={selected.item.status} />
              </div>
            </div>
            <div className="col-span-2">
              <span className="text-[#8A7567]">Priority Assessment</span>
              <div className="font-mono text-[#914B37] font-medium">
                {selected.item.priorityScore !== null
                  ? `Score ${selected.item.priorityScore}/100 · Rank #${selected.item.priorityRank} (${selected.item.priorityLevel})`
                  : 'Pending Swarm Execution'}
              </div>
            </div>
          </div>
          <p className="text-[#8A7567] leading-relaxed pt-1">{selected.item.notes}</p>
        </div>
      )}

      {selected?.kind === 'warehouse' && (
        <div className="mt-3 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[#39312C]">{selected.item.name}</span>
            <ConditionLabel condition={selected.item.operationalStatus} />
          </div>
          <div className="font-mono text-[#8A7567]">
            {selected.item.id} · {selected.item.city} ·{' '}
            {selected.item.coordinates.lat.toFixed(4)}°N,{' '}
            {selected.item.coordinates.lng.toFixed(4)}°E
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#EBD5C7]/60">
            <div>
              <span className="text-[#8A7567]">Water Avail</span>
              <div className="font-mono text-[#39312C] font-medium">
                {selected.item.availableStock.waterLiters.toLocaleString()} L
              </div>
            </div>
            <div>
              <span className="text-[#8A7567]">Food Avail</span>
              <div className="font-mono text-[#39312C] font-medium">
                {selected.item.availableStock.foodPackets.toLocaleString()}
              </div>
            </div>
            <div>
              <span className="text-[#8A7567]">Med Avail</span>
              <div className="font-mono text-[#39312C] font-medium">
                {selected.item.availableStock.medicalKits.toLocaleString()}
              </div>
            </div>
            <div>
              <span className="text-[#8A7567]">Emergency Avail</span>
              <div className="font-mono text-[#39312C] font-medium">
                {selected.item.availableStock.emergencySupplyKits.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      )}

      {selected?.kind === 'route' && (
        <div className="mt-3 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[#39312C]">{selected.item.name}</span>
            <ConditionLabel condition={selected.item.condition} />
          </div>
          <div className="font-mono text-[#8A7567]">
            {selected.item.id} · {selected.item.distanceKm} km · {selected.item.estimatedMinutes} min
          </div>
          <div className="text-[#39312C] font-medium">{selected.item.corridorDescription}</div>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#EBD5C7]/60">
            <div>
              <span className="text-[#8A7567]">Surface Water</span>
              <div className="font-mono text-[#39312C] font-medium">
                {selected.item.surfaceWaterMeters.toFixed(2)} m
              </div>
            </div>
            <div>
              <span className="text-[#8A7567]">Risk Score</span>
              <div className="font-mono text-[#39312C] font-medium">
                {selected.item.riskScore} / 100
              </div>
            </div>
          </div>
          {activeMissionForRoute && (
            <div className="font-mono text-[#B96548] font-medium">
              Assigned Mission: {activeMissionForRoute.missionCode} →{' '}
              {activeMissionForRoute.villageName} ({activeMissionForRoute.status})
            </div>
          )}
          <p className="text-[#8A7567] leading-relaxed pt-1">{selected.item.conditionReason}</p>
        </div>
      )}

      {selected?.kind === 'vehicle' && (
        <div className="mt-3 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[#39312C]">{selected.item.callsign}</span>
            <ConditionLabel condition={selected.item.status} />
          </div>
          <div className="text-[#39312C] font-medium">{selected.item.type}</div>
          <div className="font-mono text-[#8A7567]">
            {selected.item.id} · {selected.item.currentLocationLabel}
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#EBD5C7]/60">
            <div>
              <span className="text-[#8A7567]">Max Payload</span>
              <div className="font-mono text-[#39312C] font-medium">
                {selected.item.capacity.maxPayloadKg.toLocaleString()} kg
              </div>
            </div>
            <div>
              <span className="text-[#8A7567]">Flood Clearance</span>
              <div className="font-mono text-[#39312C] font-medium">
                {selected.item.maxFloodDepthMeters.toFixed(2)} m
              </div>
            </div>
            <div>
              <span className="text-[#8A7567]">Fuel Level</span>
              <div className="font-mono text-[#39312C] font-medium">
                {selected.item.fuelPercent}%
              </div>
            </div>
            <div>
              <span className="text-[#8A7567]">Assigned Mission</span>
              <div className="font-mono text-[#914B37] font-medium">
                {assignedMissionForVehicle
                  ? `${assignedMissionForVehicle.missionCode} (${assignedMissionForVehicle.villageName})`
                  : selected.item.assignedMissionId ?? 'Standby'}
              </div>
            </div>
          </div>
          <p className="text-[#8A7567]">{selected.item.operationalCondition}</p>
        </div>
      )}

      {!selected && (
        <div className="mt-3 space-y-3 text-xs">
          {state.missions.length === 0 ? (
            <>
              <p className="text-[#8A7567] leading-relaxed">
                Click any marker or route on the map to inspect village severity, warehouse stock,
                vehicle readiness, or blocked roads. Run the five-agent swarm to dispatch relief
                missions.
              </p>
              <button
                type="button"
                disabled={isExecuting}
                onClick={onInitiateSwarm}
                className="w-full py-2.5 px-4 bg-[#B96548] hover:bg-[#914B37] disabled:opacity-50 text-[#FFFCF7] font-semibold rounded-md shadow-xs transition-colors"
              >
                {isExecuting ? 'Executing Swarm Pipeline...' : 'INITIATE SWARM RESPONSE'}
              </button>
            </>
          ) : (
            <div className="space-y-2">
              <div className="font-mono text-[#39312C] font-medium">
                Latest Run: {latestRun?.runId} · {latestRun?.status}
              </div>
              <div className="text-[#8A7567]">
                {latestRun?.summary.missionsGenerated} missions generated ·{' '}
                {latestRun?.summary.routesRejected} unsafe routes rejected
              </div>
              {latestRun && latestRun.warnings.length > 0 && (
                <div className="pt-2 border-t border-[#EBD5C7]/60 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[#B37E20] font-medium">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#D9A441]" />
                    <span>Active Operational Warnings ({latestRun.warnings.length})</span>
                  </div>
                  <ul className="space-y-1 text-[#8A7567] max-h-36 overflow-y-auto pr-1">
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
  );
};
