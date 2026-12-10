import React, { useMemo, useState } from 'react';
import {
  Coordinates,
  Incident,
  ReliefMission,
  RouteSegment,
  Vehicle,
  Warehouse,
} from '../../shared/types.ts';

export type MapSelection =
  | { kind: 'incident'; item: Incident }
  | { kind: 'warehouse'; item: Warehouse }
  | { kind: 'vehicle'; item: Vehicle }
  | { kind: 'route'; item: RouteSegment }
  | null;

interface DeltaTacticalMapProps {
  incidents: Incident[];
  warehouses: Warehouse[];
  vehicles: Vehicle[];
  routes: RouteSegment[];
  missions: ReliefMission[];
  selected: MapSelection;
  onSelect: (selection: MapSelection) => void;
}

// Geographic bounding box for Coastal Andhra Pradesh (Krishna - Godavari Delta)
const BOUNDS = {
  minLat: 15.78,
  maxLat: 17.22,
  minLng: 80.22,
  maxLng: 82.42,
};

const SVG_WIDTH = 920;
const SVG_HEIGHT = 500;
const PAD_X = 48;
const PAD_Y = 36;

function project(coord: Coordinates): { x: number; y: number } {
  const xRatio = (coord.lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng);
  const yRatio = (BOUNDS.maxLat - coord.lat) / (BOUNDS.maxLat - BOUNDS.minLat);
  return {
    x: PAD_X + xRatio * (SVG_WIDTH - PAD_X * 2),
    y: PAD_Y + yRatio * (SVG_HEIGHT - PAD_Y * 2),
  };
}

// Approximate coastline & delta river geometry in lat/lng for authentic AP spatial reference
const AP_COASTLINE: Coordinates[] = [
  { lat: 15.78, lng: 80.32 },
  { lat: 15.86, lng: 80.52 },
  { lat: 15.91, lng: 80.78 },
  { lat: 15.83, lng: 80.94 },
  { lat: 15.96, lng: 81.14 },
  { lat: 16.18, lng: 81.19 },
  { lat: 16.34, lng: 81.36 },
  { lat: 16.41, lng: 81.75 },
  { lat: 16.51, lng: 82.06 },
  { lat: 16.65, lng: 82.31 },
  { lat: 16.95, lng: 82.28 },
  { lat: 17.18, lng: 82.42 },
];

const KRISHNA_RIVER: Coordinates[] = [
  { lat: 16.52, lng: 80.22 },
  { lat: 16.51, lng: 80.62 },
  { lat: 16.29, lng: 80.79 },
  { lat: 16.09, lng: 80.89 },
  { lat: 15.88, lng: 80.96 },
];

const GODAVARI_RIVER: Coordinates[] = [
  { lat: 17.22, lng: 81.62 },
  { lat: 17.0, lng: 81.78 },
  { lat: 16.79, lng: 81.82 },
  { lat: 16.58, lng: 82.05 },
  { lat: 16.51, lng: 82.21 },
];

function toPolylinePoints(coords: Coordinates[]): string {
  return coords
    .map((c) => {
      const p = project(c);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');
}

export const DeltaTacticalMap: React.FC<DeltaTacticalMapProps> = ({
  incidents,
  warehouses,
  vehicles,
  routes,
  missions,
  selected,
  onSelect,
}) => {
  const [showBlockedRoutes, setShowBlockedRoutes] = useState(true);
  const [showVehicles, setShowVehicles] = useState(true);
  const [showGrid, setShowGrid] = useState(true);

  const selectedMissionRouteIds = useMemo(
    () => new Set(missions.map((m) => m.routeId)),
    [missions],
  );

  const landPolygon = useMemo(() => {
    const coastPts = AP_COASTLINE.map((c) => project(c));
    return [
      `0,0`,
      `${coastPts[0].x.toFixed(1)},${SVG_HEIGHT}`,
      ...coastPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`),
      `${SVG_WIDTH},0`,
    ].join(' ');
  }, []);

  const latGridLines = [16.0, 16.5, 17.0];
  const lngGridLines = [80.5, 81.0, 81.5, 82.0];

  return (
    <div className="flex flex-col border border-[#233042] bg-[#0F1722] rounded">
      {/* Map Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-[#233042] bg-[#111923]">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-slate-200 tracking-wide">
            Krishna–Godavari Delta Sector
          </span>
          <span className="text-slate-500" aria-hidden="true">
            ·
          </span>
          <span className="font-mono text-slate-400">
            15.8°N–17.2°N / 80.2°E–82.4°E · Simulated Geospatial Overlay
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={showBlockedRoutes}
            onClick={() => setShowBlockedRoutes((v) => !v)}
            className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
              showBlockedRoutes
                ? 'bg-[#1A2636] border-[#33465E] text-slate-200'
                : 'bg-transparent border-[#233042] text-slate-400 hover:text-slate-200'
            }`}
          >
            {showBlockedRoutes ? 'Hide Blocked Roads' : 'Show Blocked Roads'}
          </button>
          <button
            type="button"
            aria-pressed={showVehicles}
            onClick={() => setShowVehicles((v) => !v)}
            className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
              showVehicles
                ? 'bg-[#1A2636] border-[#33465E] text-slate-200'
                : 'bg-transparent border-[#233042] text-slate-400 hover:text-slate-200'
            }`}
          >
            {showVehicles ? 'Hide Fleet' : 'Show Fleet'}
          </button>
          <button
            type="button"
            aria-pressed={showGrid}
            onClick={() => setShowGrid((v) => !v)}
            className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
              showGrid
                ? 'bg-[#1A2636] border-[#33465E] text-slate-200'
                : 'bg-transparent border-[#233042] text-slate-400 hover:text-slate-200'
            }`}
          >
            Grid
          </button>
        </div>
      </div>

      {/* SVG Tactical Viewport */}
      <div className="relative w-full overflow-hidden bg-[#091019]">
        <svg
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label="Simulated Andhra Pradesh emergency logistics map"
        >
          {/* Bay of Bengal Sea Surface */}
          <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} fill="#08121E" />

          {/* Coastal Landmass */}
          <polygon points={landPolygon} fill="#101A26" stroke="#1E3044" strokeWidth={1.2} />

          {/* Coordinate Graticule */}
          {showGrid && (
            <g>
              {latGridLines.map((lat) => {
                const p = project({ lat, lng: BOUNDS.minLng });
                return (
                  <g key={`lat-${lat}`}>
                    <line
                      x1={0}
                      y1={p.y}
                      x2={SVG_WIDTH}
                      y2={p.y}
                      stroke="#182433"
                      strokeWidth={0.8}
                      strokeDasharray="3 5"
                    />
                    <text
                      x={10}
                      y={p.y - 4}
                      fill="#475569"
                      fontSize="10"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {lat.toFixed(1)}°N
                    </text>
                  </g>
                );
              })}
              {lngGridLines.map((lng) => {
                const p = project({ lat: BOUNDS.maxLat, lng });
                return (
                  <g key={`lng-${lng}`}>
                    <line
                      x1={p.x}
                      y1={0}
                      x2={p.x}
                      y2={SVG_HEIGHT}
                      stroke="#182433"
                      strokeWidth={0.8}
                      strokeDasharray="3 5"
                    />
                    <text
                      x={p.x + 4}
                      y={SVG_HEIGHT - 10}
                      fill="#475569"
                      fontSize="10"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {lng.toFixed(1)}°E
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          {/* Bay of Bengal Label */}
          <text
            x={SVG_WIDTH - 190}
            y={SVG_HEIGHT - 44}
            fill="#1E3A5F"
            fontSize="13"
            fontWeight="600"
            letterSpacing="3"
            fontFamily="Outfit, sans-serif"
          >
            BAY OF BENGAL
          </text>

          {/* Major River Deltas */}
          <polyline
            points={toPolylinePoints(KRISHNA_RIVER)}
            fill="none"
            stroke="#16324F"
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points={toPolylinePoints(GODAVARI_RIVER)}
            fill="none"
            stroke="#16324F"
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Routes */}
          {routes.map((route) => {
            if (!showBlockedRoutes && route.condition !== 'Safe') return null;
            const isSelected = selected?.kind === 'route' && selected.item.id === route.id;
            const isActiveMission = selectedMissionRouteIds.has(route.id);
            const pts = toPolylinePoints(route.waypoints);
            const mid = route.waypoints[Math.floor(route.waypoints.length / 2)];
            const midPt = project(mid);

            const strokeColor =
              route.condition === 'Blocked'
                ? '#EF4444'
                : route.condition === 'Restricted'
                  ? '#F59E0B'
                  : isActiveMission
                    ? '#38BDF8'
                    : '#10B981';

            return (
              <g
                key={route.id}
                role="button"
                tabIndex={0}
                aria-label={`Route ${route.name}, ${route.condition}, ${route.distanceKm} km`}
                onClick={() => onSelect({ kind: 'route', item: route })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect({ kind: 'route', item: route });
                  }
                }}
                className="cursor-pointer"
              >
                {/* Invisible wider hit target */}
                <polyline
                  points={pts}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
                />
                <polyline
                  points={pts}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isSelected ? 3.5 : isActiveMission ? 2.75 : 1.75}
                  strokeDasharray={
                    route.condition === 'Blocked'
                      ? '6 5'
                      : route.condition === 'Restricted'
                        ? '3 4'
                        : undefined
                  }
                  opacity={
                    route.condition === 'Safe'
                      ? isActiveMission || isSelected
                        ? 0.95
                        : 0.55
                      : 0.85
                  }
                />
                {route.condition === 'Blocked' && (
                  <g transform={`translate(${midPt.x}, ${midPt.y})`}>
                    <rect
                      x={-8}
                      y={-8}
                      width={16}
                      height={16}
                      rx={2}
                      fill="#1B0E12"
                      stroke="#EF4444"
                      strokeWidth={1.2}
                    />
                    <line x1={-4} y1={-4} x2={4} y2={4} stroke="#EF4444" strokeWidth={1.6} />
                    <line x1={4} y1={-4} x2={-4} y2={4} stroke="#EF4444" strokeWidth={1.6} />
                  </g>
                )}
              </g>
            );
          })}

          {/* Warehouses (Depots) */}
          {warehouses.map((wh) => {
            const p = project(wh.coordinates);
            const isSelected = selected?.kind === 'warehouse' && selected.item.id === wh.id;
            return (
              <g
                key={wh.id}
                transform={`translate(${p.x}, ${p.y})`}
                role="button"
                tabIndex={0}
                aria-label={`Warehouse ${wh.name}, ${wh.operationalStatus}`}
                onClick={() => onSelect({ kind: 'warehouse', item: wh })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect({ kind: 'warehouse', item: wh });
                  }
                }}
                className="cursor-pointer"
              >
                <rect
                  x={-8}
                  y={-8}
                  width={16}
                  height={16}
                  rx={2}
                  fill="#0B1118"
                  stroke={isSelected ? '#FFFFFF' : '#38BDF8'}
                  strokeWidth={isSelected ? 2.2 : 1.6}
                />
                <rect x={-3} y={-3} width={6} height={6} fill="#38BDF8" />
                <text
                  x={12}
                  y={-4}
                  fill="#CBD5E1"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="Public Sans, sans-serif"
                >
                  {wh.city}
                </text>
                <text
                  x={12}
                  y={9}
                  fill="#64748B"
                  fontSize="9.5"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {wh.id}
                </text>
              </g>
            );
          })}

          {/* Affected Villages (Incidents) */}
          {incidents.map((inc) => {
            const p = project(inc.coordinates);
            const isSelected = selected?.kind === 'incident' && selected.item.id === inc.id;
            const color =
              inc.severity === 'Critical'
                ? '#EF4444'
                : inc.severity === 'High'
                  ? '#F59E0B'
                  : '#38BDF8';
            const radius = inc.severity === 'Critical' ? 11 : inc.severity === 'High' ? 9.5 : 8;

            return (
              <g
                key={inc.id}
                transform={`translate(${p.x}, ${p.y})`}
                role="button"
                tabIndex={0}
                aria-label={`Incident ${inc.villageName}, ${inc.severity} severity, ${inc.affectedPopulation.toLocaleString()} affected`}
                onClick={() => onSelect({ kind: 'incident', item: inc })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect({ kind: 'incident', item: inc });
                  }
                }}
                className="cursor-pointer"
              >
                <circle
                  r={radius + 6}
                  fill={color}
                  opacity={isSelected ? 0.24 : 0.12}
                />
                <circle
                  r={radius}
                  fill="#0B1118"
                  stroke={isSelected ? '#FFFFFF' : color}
                  strokeWidth={2.2}
                />
                <circle r={3.5} fill={color} />
                {inc.priorityRank !== null && (
                  <text
                    x={0}
                    y={-radius - 6}
                    textAnchor="middle"
                    fill="#F8FAFC"
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    P{inc.priorityRank} · {inc.priorityScore}
                  </text>
                )}
                <text
                  x={radius + 6}
                  y={3}
                  fill="#F1F5F9"
                  fontSize="11.5"
                  fontWeight="600"
                  fontFamily="Public Sans, sans-serif"
                >
                  {inc.villageName}
                </text>
                <text
                  x={radius + 6}
                  y={15}
                  fill="#94A3B8"
                  fontSize="9.5"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {inc.floodDepthMeters.toFixed(1)}m · {inc.affectedPopulation.toLocaleString()} aff.
                </text>
              </g>
            );
          })}

          {/* Vehicles (Simulated Positions) */}
          {showVehicles &&
            vehicles.map((veh, idx) => {
              const p = project(veh.simulatedCoordinates);
              // Slight deterministic offset so stacked vehicles at same depot remain clickable
              const offsetX = ((idx % 3) - 1) * 14;
              const offsetY = Math.floor(idx / 3) * 14 + 18;
              const isSelected = selected?.kind === 'vehicle' && selected.item.id === veh.id;
              const vColor =
                veh.status === 'Maintenance'
                  ? '#64748B'
                  : veh.status === 'Assigned' || veh.status === 'In Transit'
                    ? '#38BDF8'
                    : '#10B981';

              return (
                <g
                  key={veh.id}
                  transform={`translate(${p.x + offsetX}, ${p.y + offsetY})`}
                  role="button"
                  tabIndex={0}
                  aria-label={`Vehicle ${veh.callsign}, ${veh.status}`}
                  onClick={() => onSelect({ kind: 'vehicle', item: veh })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelect({ kind: 'vehicle', item: veh });
                    }
                  }}
                  className="cursor-pointer"
                >
                  <polygon
                    points="0,-6 6,5 -6,5"
                    fill={vColor}
                    stroke={isSelected ? '#FFFFFF' : '#0B1118'}
                    strokeWidth={isSelected ? 1.8 : 1}
                  />
                </g>
              );
            })}
        </svg>
      </div>

      {/* Map Legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-2 border-t border-[#233042] bg-[#111923] text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-5">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full border-2 border-[#EF4444] bg-[#0B1118]" />
            Critical Village
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full border-2 border-[#F59E0B] bg-[#0B1118]" />
            High / Elevated Village
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 border border-[#38BDF8] bg-[#0B1118]" />
            Relief Warehouse
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-[#38BDF8]" />
            Active Mission Route
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-[#10B981]" />
            Safe Alternate
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-[#EF4444]" />
            Blocked Road
          </span>
        </div>
        <span className="text-slate-500">Click any node or corridor to inspect details</span>
      </div>
    </div>
  );
};
