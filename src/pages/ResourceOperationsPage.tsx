import React, { useState } from 'react';
import { OperationalState } from '../../shared/types.ts';
import { replenishWarehouseStock } from '../api/client.ts';
import { ConditionLabel, SectionHeader } from '../components/StatusText.tsx';

interface ResourceOperationsPageProps {
  state: OperationalState;
  onStateUpdated: (next: OperationalState) => void;
}

export const ResourceOperationsPage: React.FC<ResourceOperationsPageProps> = ({
  state,
  onStateUpdated,
}) => {
  const [selectedWarehouseId, setSelectedWarehouseId] = useState(
    state.warehouses[0]?.id ?? 'WH-AP-01',
  );
  const [waterAdd, setWaterAdd] = useState('10000');
  const [foodAdd, setFoodAdd] = useState('4500');
  const [medAdd, setMedAdd] = useState('250');
  const [emergencyAdd, setEmergencyAdd] = useState('400');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const latestSupplyOutput = state.swarmRuns[0]?.agentRecords.find(
    (r) => r.agentName === 'Supply Chain Agent',
  );

  const allocations = (latestSupplyOutput?.outputSummary?.allocations ?? []) as Array<{
    incidentId?: string;
    village: string;
    allocatedWaterL: number;
    allocatedFood: number;
    allocatedMedical: number;
    allocatedEmergency: number;
    shortageWaterL: number;
    shortageFood: number;
    shortageMedical: number;
    shortageEmergency: number;
  }>;

  const totals = state.warehouses.reduce(
    (acc, w) => ({
      initWater: acc.initWater + w.initialStock.waterLiters,
      availWater: acc.availWater + w.availableStock.waterLiters,
      allocWater: acc.allocWater + w.allocatedStock.waterLiters,
      initFood: acc.initFood + w.initialStock.foodPackets,
      availFood: acc.availFood + w.availableStock.foodPackets,
      allocFood: acc.allocFood + w.allocatedStock.foodPackets,
      initMed: acc.initMed + w.initialStock.medicalKits,
      availMed: acc.availMed + w.availableStock.medicalKits,
      allocMed: acc.allocMed + w.allocatedStock.medicalKits,
      initEmerg: acc.initEmerg + w.initialStock.emergencySupplyKits,
      availEmerg: acc.availEmerg + w.availableStock.emergencySupplyKits,
      allocEmerg: acc.allocEmerg + w.allocatedStock.emergencySupplyKits,
    }),
    {
      initWater: 0,
      availWater: 0,
      allocWater: 0,
      initFood: 0,
      availFood: 0,
      allocFood: 0,
      initMed: 0,
      availMed: 0,
      allocMed: 0,
      initEmerg: 0,
      availEmerg: 0,
      allocEmerg: 0,
    },
  );

  async function handleReplenish(e: React.FormEvent) {
    e.preventDefault();
    const w = Math.max(0, Math.round(Number(waterAdd) || 0));
    const f = Math.max(0, Math.round(Number(foodAdd) || 0));
    const m = Math.max(0, Math.round(Number(medAdd) || 0));
    const em = Math.max(0, Math.round(Number(emergencyAdd) || 0));
    if (w + f + m + em <= 0) {
      setError('Enter at least one positive quantity to replenish.');
      setFeedback(null);
      return;
    }

    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await replenishWarehouseStock(selectedWarehouseId, {
        waterLiters: w,
        foodPackets: f,
        medicalKits: m,
        emergencySupplyKits: em,
      });
      onStateUpdated(res.state);
      setFeedback(
        `Added stock to ${selectedWarehouseId}. Click INITIATE SWARM RESPONSE to re-allocate updated inventory.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Replenishment failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Resource Operations"
        subtitle="Regional warehouse inventory across drinking water, food packets, medical kits, and emergency supply kits."
      />

      {/* Aggregate Inventory Balance */}
      <div className="grid grid-cols-1 md:grid-cols-4 border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg divide-y md:divide-y-0 md:divide-x divide-[#EBD5C7] shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
        <div className="p-4">
          <div className="text-xs text-[#8A7567]">Drinking Water Reserve</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[#39312C]">
            {totals.availWater.toLocaleString()} L{' '}
            <span className="text-xs font-normal text-[#8A7567]">avail</span>
          </div>
          <div className="mt-1 font-mono text-xs text-[#8A7567]">
            Alloc: {totals.allocWater.toLocaleString()} L · Cap: {totals.initWater.toLocaleString()} L
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#8A7567]">Emergency Food Packets</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[#39312C]">
            {totals.availFood.toLocaleString()}{' '}
            <span className="text-xs font-normal text-[#8A7567]">avail</span>
          </div>
          <div className="mt-1 font-mono text-xs text-[#8A7567]">
            Alloc: {totals.allocFood.toLocaleString()} · Cap: {totals.initFood.toLocaleString()}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#8A7567]">Medical Kits</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[#39312C]">
            {totals.availMed.toLocaleString()}{' '}
            <span className="text-xs font-normal text-[#8A7567]">avail</span>
          </div>
          <div className="mt-1 font-mono text-xs text-[#8A7567]">
            Alloc: {totals.allocMed.toLocaleString()} · Cap: {totals.initMed.toLocaleString()}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#8A7567]">Emergency Supply Kits</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[#39312C]">
            {totals.availEmerg.toLocaleString()}{' '}
            <span className="text-xs font-normal text-[#8A7567]">avail</span>
          </div>
          <div className="mt-1 font-mono text-xs text-[#8A7567]">
            Alloc: {totals.allocEmerg.toLocaleString()} · Cap: {totals.initEmerg.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Warehouse Stock Table */}
      <div className="border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg overflow-hidden shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
        <div className="px-4 py-3 border-b border-[#EBD5C7] bg-[#EBD5C7]/35 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#39312C]">
            Relief Warehouse Inventory Matrix
          </h3>
          <span className="font-mono text-xs text-[#8A7567]">
            Invariant enforced: Available Stock &ge; 0
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EBD5C7] bg-[#F4EDE3]/60 text-xs text-[#8A7567]">
                <th className="py-3 px-4 font-medium">Warehouse</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Water Avail / Alloc</th>
                <th className="py-3 px-4 font-medium text-right">Food Avail / Alloc</th>
                <th className="py-3 px-4 font-medium text-right">Medical Avail / Alloc</th>
                <th className="py-3 px-4 font-medium text-right">Emergency Avail / Alloc</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBD5C7]/60 text-xs">
              {state.warehouses.map((wh) => (
                <tr key={wh.id} className="hover:bg-[#F4EDE3]/55 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-medium text-[#39312C]">{wh.name}</div>
                    <div className="font-mono text-[#8A7567]">
                      {wh.id} · {wh.city} ({wh.coordinates.lat.toFixed(3)}°N,{' '}
                      {wh.coordinates.lng.toFixed(3)}°E)
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <ConditionLabel condition={wh.operationalStatus} />
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-[#39312C]">
                    {wh.availableStock.waterLiters.toLocaleString()} L /{' '}
                    <span className="text-[#914B37] font-medium">
                      {wh.allocatedStock.waterLiters.toLocaleString()} L
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-[#39312C]">
                    {wh.availableStock.foodPackets.toLocaleString()} /{' '}
                    <span className="text-[#914B37] font-medium">
                      {wh.allocatedStock.foodPackets.toLocaleString()}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-[#39312C]">
                    {wh.availableStock.medicalKits.toLocaleString()} /{' '}
                    <span className="text-[#914B37] font-medium">
                      {wh.allocatedStock.medicalKits.toLocaleString()}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-[#39312C]">
                    {wh.availableStock.emergencySupplyKits.toLocaleString()} /{' '}
                    <span className="text-[#914B37] font-medium">
                      {wh.allocatedStock.emergencySupplyKits.toLocaleString()}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Allocation vs Shortage Breakdown + Replenishment Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg overflow-hidden shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
          <div className="px-4 py-3 border-b border-[#EBD5C7] bg-[#EBD5C7]/35">
            <h3 className="text-sm font-semibold text-[#39312C]">
              Village Demand Allocation &amp; Shortages
            </h3>
          </div>
          {allocations.length === 0 ? (
            <div className="p-5 text-xs text-[#8A7567]">
              Run INITIATE SWARM RESPONSE to calculate 72-hour relief demand, bounded warehouse
              allocations, and unmet deficits.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EBD5C7] bg-[#F4EDE3]/60 text-xs text-[#8A7567]">
                    <th className="py-2.5 px-4 font-medium">Village</th>
                    <th className="py-2.5 px-4 font-medium text-right">Water (Short)</th>
                    <th className="py-2.5 px-4 font-medium text-right">Food (Short)</th>
                    <th className="py-2.5 px-4 font-medium text-right">Med (Short)</th>
                    <th className="py-2.5 px-4 font-medium text-right">Emerg (Short)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBD5C7]/60 text-xs font-mono">
                  {allocations.map((row, idx) => (
                    <tr key={row.incidentId ?? `${row.village}-${idx}`} className="hover:bg-[#F4EDE3]/55">
                      <td className="py-2.5 px-4 font-sans font-medium text-[#39312C]">
                        {row.village}
                      </td>
                      <td className="py-2.5 px-4 text-right text-[#39312C]">
                        {row.allocatedWaterL.toLocaleString()}L{' '}
                        <span
                          className={
                            row.shortageWaterL > 0 ? 'text-[#B37E20]' : 'text-[#5E664C]'
                          }
                        >
                          ({row.shortageWaterL > 0 ? `-${row.shortageWaterL.toLocaleString()}L` : '0'})
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right text-[#39312C]">
                        {row.allocatedFood.toLocaleString()}{' '}
                        <span
                          className={
                            row.shortageFood > 0 ? 'text-[#B37E20]' : 'text-[#5E664C]'
                          }
                        >
                          ({row.shortageFood > 0 ? `-${row.shortageFood.toLocaleString()}` : '0'})
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right text-[#39312C]">
                        {row.allocatedMedical.toLocaleString()}{' '}
                        <span
                          className={
                            row.shortageMedical > 0 ? 'text-[#B37E20]' : 'text-[#5E664C]'
                          }
                        >
                          ({row.shortageMedical > 0 ? `-${row.shortageMedical.toLocaleString()}` : '0'})
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right text-[#39312C]">
                        {(row.allocatedEmergency ?? 0).toLocaleString()}{' '}
                        <span
                          className={
                            (row.shortageEmergency ?? 0) > 0
                              ? 'text-[#B37E20]'
                              : 'text-[#5E664C]'
                          }
                        >
                          (
                          {(row.shortageEmergency ?? 0) > 0
                            ? `-${row.shortageEmergency.toLocaleString()}`
                            : '0'}
                          )
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <form
          onSubmit={handleReplenish}
          className="lg:col-span-5 border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg p-4 space-y-4 shadow-[0_1px_3px_rgba(57,49,44,0.06)]"
        >
          <div className="border-b border-[#EBD5C7] pb-2.5">
            <h3 className="text-sm font-semibold text-[#39312C]">Depot Replenishment</h3>
            <p className="text-xs text-[#8A7567]">
              Inject additional simulated relief stock into a warehouse to resolve deficits.
            </p>
          </div>

          {error && (
            <div role="alert" className="p-2.5 border border-[#C94F45]/35 bg-[#C94F45]/10 rounded-md text-xs text-[#C94F45]">
              {error}
            </div>
          )}
          {feedback && (
            <div role="status" className="p-2.5 border border-[#788064]/35 bg-[#788064]/10 rounded-md text-xs text-[#5E664C]">
              {feedback}
            </div>
          )}

          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="text-[#39312C] font-medium">Target Warehouse</span>
              <select
                value={selectedWarehouseId}
                onChange={(e) => setSelectedWarehouseId(e.target.value)}
                className="w-full px-3 py-2 bg-[#FFFCF7] border border-[#D9C0B0] rounded-md text-[#39312C]"
              >
                {state.warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.id})
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <label className="space-y-1">
                <span className="text-[#39312C] font-medium">Water (L)</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={waterAdd}
                  onChange={(e) => setWaterAdd(e.target.value)}
                  className="w-full px-2.5 py-2 bg-[#FFFCF7] border border-[#D9C0B0] rounded-md font-mono text-[#39312C]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#39312C] font-medium">Food Pkts</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={foodAdd}
                  onChange={(e) => setFoodAdd(e.target.value)}
                  className="w-full px-2.5 py-2 bg-[#FFFCF7] border border-[#D9C0B0] rounded-md font-mono text-[#39312C]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#39312C] font-medium">Med Kits</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={medAdd}
                  onChange={(e) => setMedAdd(e.target.value)}
                  className="w-full px-2.5 py-2 bg-[#FFFCF7] border border-[#D9C0B0] rounded-md font-mono text-[#39312C]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#39312C] font-medium">Emerg Kits</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={emergencyAdd}
                  onChange={(e) => setEmergencyAdd(e.target.value)}
                  className="w-full px-2.5 py-2 bg-[#FFFCF7] border border-[#D9C0B0] rounded-md font-mono text-[#39312C]"
                />
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2 px-4 text-xs font-semibold bg-[#B96548] hover:bg-[#914B37] text-[#FFFCF7] rounded-md shadow-xs transition-colors disabled:opacity-50"
          >
            {submitting ? 'Updating Stock...' : 'Add Replenishment Stock'}
          </button>
        </form>
      </div>
    </div>
  );
};
