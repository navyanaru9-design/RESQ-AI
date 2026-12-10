import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { OperationalState, SeverityLevel } from '../../shared/types.ts';
import { createSimulatedIncident } from '../api/client.ts';
import { ConditionLabel, SectionHeader, SeverityLabel } from '../components/StatusText.tsx';

interface IncidentIntelligencePageProps {
  state: OperationalState;
  onStateUpdated: (next: OperationalState) => void;
}

export const IncidentIntelligencePage: React.FC<IncidentIntelligencePageProps> = ({
  state,
  onStateUpdated,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [villageName, setVillageName] = useState('Machilipatnam Rural');
  const [district, setDistrict] = useState('Krishna');
  const [mandal, setMandal] = useState('Machilipatnam');
  const [lat, setLat] = useState('16.1875');
  const [lng, setLng] = useState('81.1389');
  const [incidentType, setIncidentType] = useState<
    'Cyclonic Flood' | 'Embankment Breach' | 'Coastal Storm Surge'
  >('Coastal Storm Surge');
  const [severity, setSeverity] = useState<SeverityLevel>('High');
  const [populationTotal, setPopulationTotal] = useState('16000');
  const [affectedPopulation, setAffectedPopulation] = useState('3200');
  const [vulnerablePopulation, setVulnerablePopulation] = useState('480');
  const [floodDepthMeters, setFloodDepthMeters] = useState('1.4');
  const [roadAccessState, setRoadAccessState] = useState<
    'Cut Off' | 'Compromised' | 'Detour Required' | 'Passable'
  >('Compromised');
  const [medicalUrgencyIndex, setMedicalUrgencyIndex] = useState('7.0');
  const [notes, setNotes] = useState('Simulated coastal tidal inundation along southern canal.');

  const sortedIncidents = [...state.incidents].sort((a, b) => {
    if (a.priorityScore !== null && b.priorityScore !== null) {
      return b.priorityScore - a.priorityScore;
    }
    return b.affectedPopulation - a.affectedPopulation;
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const total = Number(populationTotal);
    const affected = Number(affectedPopulation);
    const vulnerable = Number(vulnerablePopulation);

    if (affected > total) {
      setError('Affected population cannot exceed total village population.');
      return;
    }
    if (vulnerable > affected) {
      setError('Vulnerable population cannot exceed affected population.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await createSimulatedIncident({
        villageName: villageName.trim(),
        district: district.trim(),
        mandal: mandal.trim(),
        lat: Number(lat),
        lng: Number(lng),
        incidentType,
        severity,
        populationTotal: Math.round(total),
        affectedPopulation: Math.round(affected),
        vulnerablePopulation: Math.round(vulnerable),
        floodDepthMeters: Number(floodDepthMeters),
        roadAccessState,
        medicalUrgencyIndex: Number(medicalUrgencyIndex),
        notes: notes.trim(),
      });
      onStateUpdated(res.state);
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create incident.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Incident Intelligence"
        subtitle="Severity assessment, population exposure, flood depth, and explainable priority scoring across Andhra Pradesh."
        action={
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#1A2636] hover:bg-[#233349] border border-[#33465E] text-slate-100 rounded transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {showForm ? 'Cancel' : 'Add Simulated Incident'}
          </button>
        }
      />

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="border border-[#233042] bg-[#111923] rounded p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#233042] pb-3">
            <h3 className="text-sm font-semibold text-slate-100">
              Register Simulated Village Incident
            </h3>
            <span className="font-mono text-xs text-slate-400">
              Re-run Swarm Response after adding to compute priority &amp; dispatch
            </span>
          </div>

          {error && (
            <div role="alert" className="p-2.5 border border-red-900/60 bg-red-950/30 rounded text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400">Village Name</span>
              <input
                type="text"
                required
                value={villageName}
                onChange={(e) => setVillageName(e.target.value)}
                className="w-full px-3 py-2 bg-[#0B1118] border border-[#233042] rounded text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">District</span>
              <input
                type="text"
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full px-3 py-2 bg-[#0B1118] border border-[#233042] rounded text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Mandal</span>
              <input
                type="text"
                required
                value={mandal}
                onChange={(e) => setMandal(e.target.value)}
                className="w-full px-3 py-2 bg-[#0B1118] border border-[#233042] rounded text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Incident Type</span>
              <select
                value={incidentType}
                onChange={(e) =>
                  setIncidentType(
                    e.target.value as
                      | 'Cyclonic Flood'
                      | 'Embankment Breach'
                      | 'Coastal Storm Surge',
                  )
                }
                className="w-full px-3 py-2 bg-[#0B1118] border border-[#233042] rounded text-slate-100"
              >
                <option value="Cyclonic Flood">Cyclonic Flood</option>
                <option value="Embankment Breach">Embankment Breach</option>
                <option value="Coastal Storm Surge">Coastal Storm Surge</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-slate-400">Severity</span>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                className="w-full px-3 py-2 bg-[#0B1118] border border-[#233042] rounded text-slate-100"
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Elevated">Elevated</option>
                <option value="Moderate">Moderate</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Road Access State</span>
              <select
                value={roadAccessState}
                onChange={(e) =>
                  setRoadAccessState(
                    e.target.value as 'Cut Off' | 'Compromised' | 'Detour Required' | 'Passable',
                  )
                }
                className="w-full px-3 py-2 bg-[#0B1118] border border-[#233042] rounded text-slate-100"
              >
                <option value="Cut Off">Cut Off</option>
                <option value="Compromised">Compromised</option>
                <option value="Detour Required">Detour Required</option>
                <option value="Passable">Passable</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Latitude (AP: 13–20)</span>
              <input
                type="number"
                step="0.0001"
                min="13"
                max="20"
                required
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="w-full px-3 py-2 bg-[#0B1118] border border-[#233042] rounded font-mono text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Longitude (AP: 77–85)</span>
              <input
                type="number"
                step="0.0001"
                min="77"
                max="85"
                required
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="w-full px-3 py-2 bg-[#0B1118] border border-[#233042] rounded font-mono text-slate-100"
              />
            </label>

            <label className="space-y-1">
              <span className="text-slate-400">Total Population</span>
              <input
                type="number"
                min="100"
                max="500000"
                step="1"
                required
                value={populationTotal}
                onChange={(e) => setPopulationTotal(e.target.value)}
                className="w-full px-3 py-2 bg-[#0B1118] border border-[#233042] rounded font-mono text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Affected Population</span>
              <input
                type="number"
                min="50"
                max="500000"
                step="1"
                required
                value={affectedPopulation}
                onChange={(e) => setAffectedPopulation(e.target.value)}
                className="w-full px-3 py-2 bg-[#0B1118] border border-[#233042] rounded font-mono text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Vulnerable Population</span>
              <input
                type="number"
                min="0"
                max="200000"
                step="1"
                required
                value={vulnerablePopulation}
                onChange={(e) => setVulnerablePopulation(e.target.value)}
                className="w-full px-3 py-2 bg-[#0B1118] border border-[#233042] rounded font-mono text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Flood Depth (m) &amp; Med Index (1–10)</span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="10"
                  required
                  value={floodDepthMeters}
                  onChange={(e) => setFloodDepthMeters(e.target.value)}
                  className="w-full px-3 py-2 bg-[#0B1118] border border-[#233042] rounded font-mono text-slate-100"
                />
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  max="10"
                  required
                  value={medicalUrgencyIndex}
                  onChange={(e) => setMedicalUrgencyIndex(e.target.value)}
                  className="w-full px-3 py-2 bg-[#0B1118] border border-[#233042] rounded font-mono text-slate-100"
                />
              </div>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <input
              type="text"
              minLength={3}
              maxLength={300}
              required
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Situation notes"
              className="flex-1 min-w-[240px] px-3 py-2 bg-[#0B1118] border border-[#233042] rounded text-xs text-slate-100"
            />
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded transition-colors"
            >
              {submitting ? 'Saving...' : 'Register Incident'}
            </button>
          </div>
        </form>
      )}

      {/* Incidents Operational Table */}
      <div className="border border-[#233042] bg-[#111923] rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#233042] bg-[#151F2B] text-xs text-slate-400">
                <th className="py-3 px-4 font-medium">Rank</th>
                <th className="py-3 px-4 font-medium">Village / ID</th>
                <th className="py-3 px-4 font-medium">Type &amp; Severity</th>
                <th className="py-3 px-4 font-medium text-right">Affected / Total</th>
                <th className="py-3 px-4 font-medium text-right">Vulnerable</th>
                <th className="py-3 px-4 font-medium text-right">Flood Depth</th>
                <th className="py-3 px-4 font-medium">Road Access</th>
                <th className="py-3 px-4 font-medium text-right">Priority Score</th>
                <th className="py-3 px-4 font-medium">Response Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1D2836] text-xs">
              {sortedIncidents.map((inc) => (
                <tr key={inc.id} className="hover:bg-[#16202C] transition-colors">
                  <td className="py-3 px-4 font-mono text-slate-300">
                    {inc.priorityRank !== null ? `#${inc.priorityRank}` : '—'}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-100">{inc.villageName}</div>
                    <div className="font-mono text-slate-500">
                      {inc.id} · {inc.district} ({inc.coordinates.lat.toFixed(3)}°N,{' '}
                      {inc.coordinates.lng.toFixed(3)}°E)
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-slate-300">{inc.incidentType}</div>
                    <SeverityLabel severity={inc.severity} />
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-200">
                    {inc.affectedPopulation.toLocaleString()} /{' '}
                    <span className="text-slate-500">{inc.populationTotal.toLocaleString()}</span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-300">
                    {inc.vulnerablePopulation.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-200">
                    {inc.floodDepthMeters.toFixed(1)} m
                  </td>
                  <td className="py-3 px-4 font-mono text-amber-400">{inc.roadAccessState}</td>
                  <td className="py-3 px-4 text-right font-mono font-semibold text-sky-400">
                    {inc.priorityScore !== null ? (
                      <div>
                        <span>{inc.priorityScore} / 100</span>
                        {inc.priorityLevel && (
                          <div className="text-[11px]">
                            <SeverityLabel severity={inc.priorityLevel} />
                          </div>
                        )}
                      </div>
                    ) : (
                      'Unscored'
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <ConditionLabel condition={inc.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Field Observations & Priority Rationale */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {sortedIncidents.map((inc) => (
          <div key={inc.id} className="border border-[#233042] bg-[#111923] rounded p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-100">{inc.villageName}</span>
              <span className="font-mono text-xs text-slate-400">
                Med Urgency: {inc.medicalUrgencyIndex.toFixed(1)}/10
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">{inc.notes}</p>
            {inc.priorityExplanation && (
              <p className="text-xs text-sky-300/90 leading-relaxed pt-1 border-t border-[#1D2836]">
                {inc.priorityExplanation}
              </p>
            )}
            <div className="font-mono text-[11px] text-slate-500">
              Reported: {new Date(inc.reportedAt).toLocaleString()} · Simulated Field Feed
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
