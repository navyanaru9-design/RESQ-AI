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

      <div className="grid grid-cols-1 md:grid-cols-3 border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg divide-y md:divide-y-0 md:divide-x divide-[#EBD5C7] shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
        <div className="p-4">
          <div className="text-xs text-[#8A7567]">Mission-Ready Fleet</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[#39312C]">
            {readyCount} / {state.vehicles.length}
          </div>
          <div className="mt-1 text-xs text-[#8A7567]">Units cleared for flood dispatch</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#8A7567]">Assigned / In Transit</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[#B96548]">
            {assignedCount}
          </div>
          <div className="mt-1 text-xs text-[#8A7567]">Bound to active relief missions</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#8A7567]">Grounded / Maintenance</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[#B37E20]">
            {maintCount}
          </div>
          <div className="mt-1 text-xs text-[#8A7567]">Excluded by Fleet Monitoring Agent</div>
        </div>
      </div>

      <div className="border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg overflow-hidden shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EBD5C7] bg-[#EBD5C7]/35 text-xs text-[#8A7567]">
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
            <tbody className="divide-y divide-[#EBD5C7]/60 text-xs">
              {state.vehicles.map((veh) => (
                <tr key={veh.id} className="hover:bg-[#F4EDE3]/55 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-mono font-semibold text-[#39312C]">{veh.callsign}</div>
                    <div className="font-mono text-[#8A7567]">{veh.id}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-[#39312C] font-medium">{veh.type}</div>
                    <div className="text-[#8A7567]">{veh.operationalCondition}</div>
                  </td>
                  <td className="py-3 px-4">
                    <ConditionLabel condition={veh.status} />
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-[#39312C]">
                    <div>{veh.capacity.maxPayloadKg.toLocaleString()} kg</div>
                    <div className="text-[11px] text-[#8A7567]">
                      {veh.capacity.waterLiters.toLocaleString()}L ·{' '}
                      {veh.capacity.foodPackets.toLocaleString()}F · {veh.capacity.medicalKits}M ·{' '}
                      {veh.capacity.emergencySupplyKits}E
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-[#39312C]">
                    {veh.maxFloodDepthMeters.toFixed(2)} m{' '}
                    <span className="text-[#8A7567]">
                      ({veh.floodCapable ? 'High-Water' : 'Std'})
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-[#39312C]">
                    {veh.fuelPercent}%
                  </td>
                  <td className="py-3 px-4 font-mono font-medium text-[#914B37]">
                    {veh.assignedMissionId ?? '—'}
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-[#39312C]">{veh.currentLocationLabel}</div>
                    <div className="font-mono text-[11px] text-[#8A7567]">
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
