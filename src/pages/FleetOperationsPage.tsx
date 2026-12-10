import React from 'react';
import { OperationalState } from '../../shared/types.ts';
import { ConditionLabel, SectionHeader } from '../components/StatusText.tsx';

interface FleetOperationsPageProps {
  state: OperationalState;
}

export const FleetOperationsPage: React.FC<FleetOperationsPageProps> = ({ state }) => {
  const readyCount = state.vehicles.filter((v) => v.status !== 'Maintenance').length;
  const assignedCount = state.vehicles.filter(
    (v) => v.status === 'Assigned' || v.status === 'In Transit',
  ).length;
  const maintCount = state.vehicles.filter((v) => v.status === 'Maintenance').length;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Fleet Operations"
        subtitle="Vehicle capacity, flood-depth clearance, maintenance exclusions, and simulated staging locations."
      />

      <div className="grid grid-cols-1 md:grid-cols-3 border border-[#233042] bg-[#111923] rounded divide-y md:divide-y-0 md:divide-x divide-[#233042]">
        <div className="p-4">
          <div className="text-xs text-slate-400">Mission-Ready Fleet</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-100">
            {readyCount} / {state.vehicles.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Units cleared for flood dispatch</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-400">Assigned / In Transit</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-sky-400">
            {assignedCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Bound to active relief missions</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-400">Grounded / Maintenance</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-amber-400">
            {maintCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Excluded by Fleet Monitoring Agent</div>
        </div>
      </div>

      <div className="border border-[#233042] bg-[#111923] rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#233042] bg-[#151F2B] text-xs text-slate-400">
                <th className="py-3 px-4 font-medium">Callsign / ID</th>
                <th className="py-3 px-4 font-medium">Vehicle Class</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Payload Cap</th>
                <th className="py-3 px-4 font-medium text-right">Flood Clearance</th>
                <th className="py-3 px-4 font-medium text-right">Fuel</th>
                <th className="py-3 px-4 font-medium">Assigned Mission</th>
                <th className="py-3 px-4 font-medium">Simulated Staging Location</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1D2836] text-xs">
              {state.vehicles.map((veh) => (
                <tr key={veh.id} className="hover:bg-[#16202C] transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-mono font-semibold text-slate-100">{veh.callsign}</div>
                    <div className="font-mono text-slate-500">{veh.id}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-slate-200">{veh.type}</div>
                    <div className="text-slate-500">{veh.operationalCondition}</div>
                  </td>
                  <td className="py-3 px-4">
                    <ConditionLabel condition={veh.status} />
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-200">
                    <div>{veh.capacity.maxPayloadKg.toLocaleString()} kg</div>
                    <div className="text-[11px] text-slate-500">
                      {veh.capacity.waterLiters.toLocaleString()}L ·{' '}
                      {veh.capacity.foodPackets.toLocaleString()}F · {veh.capacity.medicalKits}M ·{' '}
                      {veh.capacity.emergencySupplyKits}E
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-200">
                    {veh.maxFloodDepthMeters.toFixed(2)} m{' '}
                    <span className="text-slate-500">
                      ({veh.floodCapable ? 'High-Water' : 'Std'})
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-200">
                    {veh.fuelPercent}%
                  </td>
                  <td className="py-3 px-4 font-mono text-sky-400">
                    {veh.assignedMissionId ?? '—'}
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-slate-300">{veh.currentLocationLabel}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {veh.simulatedCoordinates.lat.toFixed(4)}°N,{' '}
                      {veh.simulatedCoordinates.lng.toFixed(4)}°E
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
