import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { OperationalState } from '../../shared/types.ts';
import { buildPrimaryEpicenter, LiveIncidentMap } from '../components/LiveIncidentMap.tsx';
import { MapEntityInspector, MapSelection } from '../components/MapEntityInspector.tsx';
import { ConditionLabel, SectionHeader, SeverityLabel } from '../components/StatusText.tsx';

interface LiveIncidentMapPageProps {
  state: OperationalState;
  isExecuting: boolean;
  resetCounter: number;
  onInitiateSwarm: () => void;
  onBackToCommand: () => void;
}

export const LiveIncidentMapPage: React.FC<LiveIncidentMapPageProps> = ({
  state,
  isExecuting,
  resetCounter,
  onInitiateSwarm,
  onBackToCommand,
}) => {
  const [selected, setSelected] = useState<MapSelection>(null);
  const [directoryTab, setDirectoryTab] = useState<'incidents' | 'warehouses' | 'vehicles' | 'routes'>(
    'incidents',
  );

  useEffect(() => {
    if (resetCounter > 0) {
      setSelected(null);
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

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Live Incident Map"
        subtitle="Interactive geospatial overview of the simulated Andhra Pradesh flood scenario: breach epicenter, affected villages, depots, fleet, and route corridors."
        action={
          <button
            type="button"
            onClick={onBackToCommand}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#FFFCF7] hover:bg-[#EBD5C7]/50 border border-[#D9C0B0] text-[#39312C] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Command Centre
          </button>
        }
      />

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
            heightClassName="h-[460px] lg:h-[600px]"
          />
        </div>

        <div className="xl:col-span-4 space-y-5">
          <MapEntityInspector
            selected={liveSelected}
            state={state}
            isExecuting={isExecuting}
            onClear={() => setSelected(null)}
            onInitiateSwarm={onInitiateSwarm}
          />

          {/* Interactive Scenario Entity Directory */}
          <div className="border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg overflow-hidden shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
            <div className="px-3 py-2.5 border-b border-[#EBD5C7] bg-[#EBD5C7]/35 flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'incidents', label: `Incidents (${state.incidents.length + 1})` },
                  { id: 'warehouses', label: `Depots (${state.warehouses.length})` },
                  { id: 'vehicles', label: `Fleet (${state.vehicles.length})` },
                  { id: 'routes', label: `Routes (${state.routes.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDirectoryTab(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    directoryTab === tab.id
                      ? 'bg-[#FFFCF7] border border-[#B96548]/35 text-[#914B37] shadow-2xs font-semibold'
                      : 'text-[#8A7567] hover:text-[#39312C] border border-transparent'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="divide-y divide-[#EBD5C7]/60 max-h-72 overflow-y-auto text-xs">
              {directoryTab === 'incidents' && (
                <>
                  <button
                    type="button"
                    onClick={() => setSelected({ kind: 'epicenter', item: epicenter })}
                    className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-[#F4EDE3]/60 transition-colors ${
                      liveSelected?.kind === 'epicenter' ? 'bg-[#EBD5C7]/65' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#39312C] truncate">
                        Primary Disaster Epicenter
                      </div>
                      <div className="font-mono text-[11px] text-[#8A7567] truncate">
                        {epicenter.coordinates.lat.toFixed(3)}°N, {epicenter.coordinates.lng.toFixed(3)}°E
                      </div>
                    </div>
                    <SeverityLabel severity={epicenter.severity} />
                  </button>
                  {state.incidents.map((inc) => (
                    <button
                      key={inc.id}
                      type="button"
                      onClick={() => setSelected({ kind: 'incident', item: inc })}
                      className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-[#F4EDE3]/60 transition-colors ${
                        liveSelected?.kind === 'incident' && liveSelected.item.id === inc.id
                          ? 'bg-[#EBD5C7]/65'
                          : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[#39312C] truncate">
                          {inc.priorityRank ? `#${inc.priorityRank} ` : ''}
                          {inc.villageName}
                        </div>
                        <div className="font-mono text-[11px] text-[#8A7567]">
                          {inc.floodDepthMeters.toFixed(1)}m · {inc.affectedPopulation.toLocaleString()} aff.
                        </div>
                      </div>
                      <SeverityLabel severity={inc.severity} />
                    </button>
                  ))}
                </>
              )}

              {directoryTab === 'warehouses' &&
                state.warehouses.map((wh) => (
                  <button
                    key={wh.id}
                    type="button"
                    onClick={() => setSelected({ kind: 'warehouse', item: wh })}
                    className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-[#F4EDE3]/60 transition-colors ${
                      liveSelected?.kind === 'warehouse' && liveSelected.item.id === wh.id
                        ? 'bg-[#EBD5C7]/65'
                        : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#39312C] truncate">{wh.name}</div>
                      <div className="font-mono text-[11px] text-[#8A7567]">
                        {wh.city} · {wh.availableStock.waterLiters.toLocaleString()}L water
                      </div>
                    </div>
                    <ConditionLabel condition={wh.operationalStatus} />
                  </button>
                ))}

              {directoryTab === 'vehicles' &&
                state.vehicles.map((veh) => (
                  <button
                    key={veh.id}
                    type="button"
                    onClick={() => setSelected({ kind: 'vehicle', item: veh })}
                    className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-[#F4EDE3]/60 transition-colors ${
                      liveSelected?.kind === 'vehicle' && liveSelected.item.id === veh.id
                        ? 'bg-[#EBD5C7]/65'
                        : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-semibold text-[#39312C] truncate">
                        {veh.callsign}
                      </div>
                      <div className="text-[11px] text-[#8A7567] truncate">
                        {veh.type}
                        {veh.assignedMissionId ? ` · ${veh.assignedMissionId}` : ''}
                      </div>
                    </div>
                    <ConditionLabel condition={veh.status} />
                  </button>
                ))}

              {directoryTab === 'routes' &&
                state.routes.map((route) => (
                  <button
                    key={route.id}
                    type="button"
                    onClick={() => setSelected({ kind: 'route', item: route })}
                    className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-[#F4EDE3]/60 transition-colors ${
                      liveSelected?.kind === 'route' && liveSelected.item.id === route.id
                        ? 'bg-[#EBD5C7]/65'
                        : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#39312C] truncate">{route.name}</div>
                      <div className="font-mono text-[11px] text-[#8A7567]">
                        {route.distanceKm} km · {route.estimatedMinutes} min
                      </div>
                    </div>
                    <ConditionLabel condition={route.condition} />
                  </button>
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
