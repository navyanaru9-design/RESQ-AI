import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { LocateFixed, Maximize2, Minus, Plus, RefreshCw } from 'lucide-react';
import {
  Coordinates,
  Incident,
  ReliefMission,
  RouteSegment,
  Vehicle,
  Warehouse,
} from '../../shared/types.ts';
import { DisasterEpicenter, MapSelection } from './MapEntityInspector.tsx';

interface LiveIncidentMapProps {
  incidents: Incident[];
  warehouses: Warehouse[];
  vehicles: Vehicle[];
  routes: RouteSegment[];
  missions: ReliefMission[];
  selected: MapSelection;
  onSelect: (selection: MapSelection) => void;
  heightClassName?: string;
  headerAction?: React.ReactNode;
}

// Approximate coastline & delta river geometry for offline cartographic fallback when OSM tiles are unreachable
const AP_COASTLINE_POLY: [number, number][] = [
  [17.35, 80.1],
  [17.35, 82.65],
  [17.18, 82.42],
  [16.95, 82.28],
  [16.65, 82.31],
  [16.51, 82.06],
  [16.41, 81.75],
  [16.34, 81.36],
  [16.18, 81.19],
  [15.96, 81.14],
  [15.83, 80.94],
  [15.91, 80.78],
  [15.86, 80.52],
  [15.72, 80.25],
  [15.72, 80.1],
];

const KRISHNA_RIVER_COORDS: [number, number][] = [
  [16.52, 80.22],
  [16.51, 80.62],
  [16.29, 80.79],
  [16.09, 80.89],
  [15.88, 80.96],
];

const GODAVARI_RIVER_COORDS: [number, number][] = [
  [17.22, 81.62],
  [17.0, 81.78],
  [16.79, 81.82],
  [16.58, 82.05],
  [16.51, 82.21],
];

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function interpolateAlongRoute(waypoints: Coordinates[], ratio: number): Coordinates {
  if (waypoints.length === 0) return { lat: 16.35, lng: 80.85 };
  if (waypoints.length === 1) return waypoints[0];
  const clamped = Math.min(0.92, Math.max(0.1, ratio));
  const scaled = clamped * (waypoints.length - 1);
  const idx = Math.min(waypoints.length - 2, Math.floor(scaled));
  const localT = scaled - idx;
  const a = waypoints[idx];
  const b = waypoints[idx + 1];
  return {
    lat: a.lat + (b.lat - a.lat) * localT,
    lng: a.lng + (b.lng - a.lng) * localT,
  };
}

function createPopupElement(
  title: string,
  badgeText: string,
  badgeColor: string,
  lines: string[],
  footer = 'Simulated Demonstration Data · No Live GPS',
): HTMLElement {
  const root = document.createElement('div');
  root.style.minWidth = '195px';
  root.style.maxWidth = '255px';
  root.style.fontSize = '11.5px';
  root.style.lineHeight = '1.45';
  root.style.color = '#39312C';

  const header = document.createElement('div');
  header.style.fontWeight = '700';
  header.style.fontSize = '12.5px';
  header.style.marginBottom = '2px';
  header.textContent = title;
  root.appendChild(header);

  const badge = document.createElement('div');
  badge.style.fontFamily = 'IBM Plex Mono, monospace';
  badge.style.fontSize = '10.5px';
  badge.style.fontWeight = '600';
  badge.style.color = badgeColor;
  badge.style.marginBottom = '5px';
  badge.textContent = badgeText;
  root.appendChild(badge);

  lines.forEach((text) => {
    const row = document.createElement('div');
    row.style.color = '#39312C';
    row.style.marginBottom = '2px';
    row.textContent = text;
    root.appendChild(row);
  });

  const foot = document.createElement('div');
  foot.style.marginTop = '6px';
  foot.style.paddingTop = '4px';
  foot.style.borderTop = '1px solid #EBD5C7';
  foot.style.fontFamily = 'IBM Plex Mono, monospace';
  foot.style.fontSize = '9.5px';
  foot.style.color = '#8A7567';
  foot.textContent = footer;
  root.appendChild(foot);

  return root;
}

export function buildPrimaryEpicenter(incidents: Incident[]): DisasterEpicenter {
  const primaryCritical =
    incidents.find((i) => i.id === 'VIL-AP-01') ??
    incidents.find((i) => i.severity === 'Critical') ??
    incidents[0];

  const coords = primaryCritical
    ? {
        lat: Number((primaryCritical.coordinates.lat + 0.0635).toFixed(4)),
        lng: Number((primaryCritical.coordinates.lng + 0.0165).toFixed(4)),
      }
    : { lat: 16.085, lng: 80.935 };

  return {
    id: 'EPICENTER-AP-KRISHNA',
    name: 'Krishna–Godavari Cyclonic Flood Epicenter',
    locationLabel: 'Challapalli–Avanigadda Left-Bank Breach Sector, Krishna District',
    coordinates: coords,
    severity: 'Critical',
    status: 'Active Embankment Breach & Surge',
    impactRadiusKm: 12,
    summary:
      'Simulated primary cyclonic surge and embankment breach zone driving critical flooding across Avanigadda and neighboring Krishna–Bapatla–Konaseema delta villages.',
    isSimulated: true,
  };
}

export const LiveIncidentMap: React.FC<LiveIncidentMapProps> = ({
  incidents,
  warehouses,
  vehicles,
  routes,
  missions,
  selected,
  onSelect,
  heightClassName = 'h-[430px] lg:h-[490px]',
  headerAction,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const fallbackLayerRef = useRef<L.LayerGroup | null>(null);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const [showVillages, setShowVillages] = useState(true);
  const [showWarehouses, setShowWarehouses] = useState(true);
  const [showVehicles, setShowVehicles] = useState(true);
  const [showRoutes, setShowRoutes] = useState(true);
  const [tileMode, setTileMode] = useState<'loading' | 'osm' | 'fallback'>(() =>
    typeof navigator !== 'undefined' && navigator.onLine === false ? 'fallback' : 'loading',
  );

  const tileStatsRef = useRef({ loaded: 0, errors: 0 });
  const tileTimeoutRef = useRef<number | null>(null);
  const tileProbeAbortRef = useRef<AbortController | null>(null);
  const hasFittedInitialRef = useRef(false);

  const epicenter = useMemo(() => buildPrimaryEpicenter(incidents), [incidents]);
  const selectedMissionRouteIds = useMemo(
    () => new Set(missions.map((m) => m.routeId)),
    [missions],
  );

  const attachOsmTileLayer = useCallback((map: L.Map) => {
    if (tileTimeoutRef.current !== null) {
      window.clearTimeout(tileTimeoutRef.current);
      tileTimeoutRef.current = null;
    }
    if (tileProbeAbortRef.current) {
      tileProbeAbortRef.current.abort();
      tileProbeAbortRef.current = null;
    }
    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
      tileLayerRef.current = null;
    }

    tileStatsRef.current = { loaded: 0, errors: 0 };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setTileMode('fallback');
      return;
    }

    setTileMode('loading');

    const osmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      maxZoom: 18,
      referrerPolicy: 'strict-origin-when-cross-origin',
    });

    let blockedByTilePolicy = false;

    const activateFallback = () => {
      if (tileTimeoutRef.current !== null) {
        window.clearTimeout(tileTimeoutRef.current);
        tileTimeoutRef.current = null;
      }
      osmLayer.setOpacity(0);
      setTileMode('fallback');
    };

    tileTimeoutRef.current = window.setTimeout(() => {
      if (tileStatsRef.current.loaded === 0 || blockedByTilePolicy) {
        activateFallback();
      }
    }, 4000);

    osmLayer.on('tileload', () => {
      if (blockedByTilePolicy) return;
      tileStatsRef.current.loaded += 1;
      if (tileTimeoutRef.current !== null) {
        window.clearTimeout(tileTimeoutRef.current);
        tileTimeoutRef.current = null;
      }
      osmLayer.setOpacity(1);
      setTileMode('osm');
    });

    osmLayer.on('tileerror', () => {
      tileStatsRef.current.errors += 1;
      if (tileStatsRef.current.loaded === 0 && tileStatsRef.current.errors >= 3) {
        activateFallback();
      }
    });

    osmLayer.addTo(map);
    tileLayerRef.current = osmLayer;

    // Probe a single OpenStreetMap tile to detect HTTP 200 "Access blocked" PNG responses
    // (OSM Varnish sets Cache-Control: no-cache on blocked tiles when a client strips Referer).
    const controller = new AbortController();
    tileProbeAbortRef.current = controller;
    fetch('https://tile.openstreetmap.org/9/371/233.png', {
      method: 'HEAD',
      referrerPolicy: 'strict-origin-when-cross-origin',
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        const cacheControl = (res.headers.get('cache-control') ?? '').toLowerCase();
        if (!res.ok || cacheControl.includes('no-cache')) {
          blockedByTilePolicy = true;
          activateFallback();
        }
      })
      .catch(() => {
        // Ignore abort or probe-only CORS block if tile <img> elements load normally;
        // genuine network failures will still trigger tileerror / timeout fallback.
      });
  }, []);

  const fitMapToIncidents = useCallback(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const pts: L.LatLngExpression[] = [
      [epicenter.coordinates.lat, epicenter.coordinates.lng],
      ...incidents.map((i): L.LatLngExpression => [i.coordinates.lat, i.coordinates.lng]),
    ];
    if (pts.length === 0) return;
    const bounds = L.latLngBounds(pts);
    map.fitBounds(bounds, { padding: [46, 46], maxZoom: 11, animate: true });
  }, [epicenter, incidents]);

  const fitMapToAll = useCallback(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const pts: L.LatLngExpression[] = [
      [epicenter.coordinates.lat, epicenter.coordinates.lng],
      ...incidents.map((i): L.LatLngExpression => [i.coordinates.lat, i.coordinates.lng]),
      ...warehouses.map((w): L.LatLngExpression => [w.coordinates.lat, w.coordinates.lng]),
      ...vehicles.map((v): L.LatLngExpression => [
        v.simulatedCoordinates.lat,
        v.simulatedCoordinates.lng,
      ]),
    ];
    if (pts.length === 0) return;
    const bounds = L.latLngBounds(pts);
    map.fitBounds(bounds, { padding: [42, 42], maxZoom: 11, animate: true });
  }, [epicenter, incidents, warehouses, vehicles]);

  const handleShowAllAffected = useCallback(() => {
    setShowVillages(true);
    setShowWarehouses(true);
    setShowVehicles(true);
    setShowRoutes(true);
    fitMapToAll();
  }, [fitMapToAll]);

  // Initialize single Leaflet map instance cleanly
  useEffect(() => {
    const container = mapContainerRef.current as (HTMLDivElement & { _leaflet_id?: number }) | null;
    if (!container || mapInstanceRef.current || container._leaflet_id) return;

    const map = L.map(container, {
      center: [16.46, 81.18],
      zoom: 9,
      minZoom: 7,
      maxZoom: 16,
      zoomControl: false,
      attributionControl: true,
    });

    const fallbackGroup = L.layerGroup().addTo(map);
    const overlayGroup = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    fallbackLayerRef.current = fallbackGroup;
    overlayLayerRef.current = overlayGroup;

    attachOsmTileLayer(map);
    const rafId = window.requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
    });

    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    observer.observe(container);

    const handleOnline = () => attachOsmTileLayer(map);
    const handleOffline = () => {
      tileLayerRef.current?.setOpacity(0);
      setTileMode('fallback');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (tileTimeoutRef.current !== null) {
        window.clearTimeout(tileTimeoutRef.current);
        tileTimeoutRef.current = null;
      }
      if (tileProbeAbortRef.current) {
        tileProbeAbortRef.current.abort();
        tileProbeAbortRef.current = null;
      }
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      observer.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
      fallbackLayerRef.current = null;
      overlayLayerRef.current = null;
      hasFittedInitialRef.current = false;
    };
  }, [attachOsmTileLayer]);

  // Render offline vector geography fallback harmonized with Terracotta & Sand whenever OSM tiles are unavailable
  useEffect(() => {
    const group = fallbackLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (tileMode !== 'fallback') {
      return;
    }

    L.polygon(AP_COASTLINE_POLY, {
      color: '#CBB7A9',
      weight: 1.5,
      fillColor: '#F4EDE3',
      fillOpacity: 1,
      interactive: false,
    }).addTo(group);

    L.polyline(KRISHNA_RIVER_COORDS, {
      color: '#9FB5AC',
      weight: 3.5,
      opacity: 0.9,
      interactive: false,
    }).addTo(group);

    L.polyline(GODAVARI_RIVER_COORDS, {
      color: '#9FB5AC',
      weight: 3.5,
      opacity: 0.9,
      interactive: false,
    }).addTo(group);

    [16.0, 16.5, 17.0].forEach((lat) => {
      L.polyline(
        [
          [lat, 80.0],
          [lat, 82.7],
        ],
        {
          color: '#E2CFC2',
          weight: 0.8,
          dashArray: '4 5',
          interactive: false,
        },
      ).addTo(group);
    });

    [80.5, 81.0, 81.5, 82.0].forEach((lng) => {
      L.polyline(
        [
          [15.65, lng],
          [17.4, lng],
        ],
        {
          color: '#E2CFC2',
          weight: 0.8,
          dashArray: '4 5',
          interactive: false,
        },
      ).addTo(group);
    });

    const seaLabel = L.marker([15.88, 81.75], {
      interactive: false,
      icon: L.divIcon({
        className: 'resq-leaflet-div-icon',
        html: '<div style="font-family:Outfit,sans-serif;font-size:12px;font-weight:600;letter-spacing:3px;color:#6D8078;white-space:nowrap;">BAY OF BENGAL</div>',
        iconSize: [140, 20],
        iconAnchor: [70, 10],
      }),
    });
    seaLabel.addTo(group);
  }, [tileMode]);

  // Fit bounds on initial data availability
  useEffect(() => {
    if (!hasFittedInitialRef.current && mapInstanceRef.current && incidents.length > 0) {
      hasFittedInitialRef.current = true;
      fitMapToAll();
    }
  }, [incidents, fitMapToAll]);

  // Render live operational overlays connected to all five agents without duplicate markers
  useEffect(() => {
    const group = overlayLayerRef.current;
    if (!group) return;
    group.clearLayers();

    // 1. Disaster Epicenter impact zone & Village warning circles
    if (showVillages) {
      L.circle([epicenter.coordinates.lat, epicenter.coordinates.lng], {
        radius: epicenter.impactRadiusKm * 1000,
        color: '#DC2626',
        weight: 1.5,
        dashArray: '5 5',
        fillColor: '#DC2626',
        fillOpacity: 0.08,
        interactive: false,
      }).addTo(group);

      incidents.forEach((inc) => {
        L.circle([inc.coordinates.lat, inc.coordinates.lng], {
          radius: 7000,
          color: '#EA580C',
          weight: 1.25,
          dashArray: '4 4',
          fillColor: '#EA580C',
          fillOpacity: 0.08,
          interactive: false,
        }).addTo(group);
      });
    }

    // 2. Route Intelligence & Mission Coordination Corridors
    //    Red dashed = Blocked road | Orange dashed = Restricted/Dangerous | Green = Recommended Safe / Selected Mission Route
    if (showRoutes) {
      const orderedRoutes = [...routes].sort((a, b) => {
        const aScore = selectedMissionRouteIds.has(a.id) ? 3 : a.condition === 'Blocked' ? 2 : 1;
        const bScore = selectedMissionRouteIds.has(b.id) ? 3 : b.condition === 'Blocked' ? 2 : 1;
        return aScore - bScore;
      });

      orderedRoutes.forEach((route) => {
        const latlngs = route.waypoints.map((w): [number, number] => [w.lat, w.lng]);
        const isSelected = selected?.kind === 'route' && selected.item.id === route.id;
        const activeMission = missions.find((m) => m.routeId === route.id) ?? null;
        const isActiveMission = activeMission !== null;

        const color =
          route.condition === 'Blocked'
            ? '#DC2626'
            : route.condition === 'Restricted'
              ? '#EA580C'
              : isActiveMission
                ? '#15803D'
                : '#22C55E';

        const line = L.polyline(latlngs, {
          color,
          weight: isSelected ? 6.5 : isActiveMission ? 5 : route.condition === 'Blocked' ? 4 : 3,
          dashArray:
            route.condition === 'Blocked'
              ? '8 6'
              : route.condition === 'Restricted'
                ? '4 6'
                : undefined,
          opacity: isSelected ? 1 : isActiveMission ? 0.96 : 0.85,
        });

        const hitLine = L.polyline(latlngs, {
          color: 'transparent',
          weight: 16,
          opacity: 0,
        });

        const tooltipEl = document.createElement('div');
        tooltipEl.textContent = `${route.name} · ${route.condition}${
          isActiveMission ? ` (${activeMission.missionCode})` : ''
        } · ${route.distanceKm} km`;
        hitLine.bindTooltip(tooltipEl, { sticky: true, className: 'resq-map-tooltip' });

        const routePopup = createPopupElement(
          route.name,
          `${route.condition}${isActiveMission ? ` · Active Mission ${activeMission.missionCode}` : ''}`,
          color,
          [
            `Corridor: ${route.corridorDescription}`,
            `Distance & ETA: ${route.distanceKm} km · ${route.estimatedMinutes} min`,
            `Surface Water: ${route.surfaceWaterMeters.toFixed(2)} m · Risk: ${route.riskScore}/100`,
            activeMission
              ? `Dispatched Convoy: ${activeMission.vehicleCallsign ?? 'Unassigned'} → ${activeMission.villageName}`
              : route.conditionReason,
          ],
        );
        hitLine.bindPopup(routePopup);
        hitLine.on('click', () => onSelectRef.current({ kind: 'route', item: route }));

        line.addTo(group);
        hitLine.addTo(group);

        // Midpoint badge for Blocked / Restricted corridors
        const midPt = route.waypoints[Math.floor(route.waypoints.length / 2)];
        if (midPt && (route.condition === 'Blocked' || route.condition === 'Restricted')) {
          const isBlocked = route.condition === 'Blocked';
          const badgeHtml = isBlocked
            ? `<div style="width:18px;height:18px;border-radius:3px;background:#FFFCF7;border:1.5px solid #DC2626;display:flex;align-items:center;justify-content:center;color:#DC2626;font-family:IBM Plex Mono,monospace;font-size:11px;font-weight:700;box-shadow:0 1px 3px rgba(57,49,44,0.18);">✕</div>`
            : `<div style="width:18px;height:18px;border-radius:3px;background:#FFFCF7;border:1.5px solid #EA580C;display:flex;align-items:center;justify-content:center;color:#EA580C;font-family:IBM Plex Mono,monospace;font-size:11px;font-weight:700;box-shadow:0 1px 3px rgba(57,49,44,0.18);">!</div>`;

          const midMarker = L.marker([midPt.lat, midPt.lng], {
            icon: L.divIcon({
              className: 'resq-leaflet-div-icon',
              html: badgeHtml,
              iconSize: [18, 18],
              iconAnchor: [9, 9],
            }),
          });
          midMarker.bindTooltip(tooltipEl, { className: 'resq-map-tooltip' });
          midMarker.bindPopup(routePopup);
          midMarker.on('click', () => onSelectRef.current({ kind: 'route', item: route }));
          midMarker.addTo(group);
        }

        // Mission badge along active safe green corridor
        if (midPt && isActiveMission && activeMission) {
          const safeLabel = escapeHtml(`${activeMission.missionCode}`);
          const msnBadge = L.marker([midPt.lat, midPt.lng], {
            zIndexOffset: 210,
            icon: L.divIcon({
              className: 'resq-leaflet-div-icon',
              html: `<div style="background:#15803D;color:#FFFCF7;border:1.5px solid #FFFCF7;border-radius:4px;padding:1px 5px;font-family:IBM Plex Mono,monospace;font-size:9px;font-weight:700;white-space:nowrap;box-shadow:0 1px 3px rgba(57,49,44,0.22);">${safeLabel}</div>`,
              iconSize: [54, 18],
              iconAnchor: [27, 9],
            }),
          });
          msnBadge.bindTooltip(tooltipEl, { className: 'resq-map-tooltip' });
          msnBadge.bindPopup(routePopup);
          msnBadge.on('click', () => onSelectRef.current({ kind: 'route', item: route }));
          msnBadge.addTo(group);
        }
      });
    }

    // 3. Supply Chain Agent: Emergency Warehouses (Green Markers)
    if (showWarehouses) {
      warehouses.forEach((wh) => {
        const isSelected = selected?.kind === 'warehouse' && selected.item.id === wh.id;
        const borderStroke = isSelected ? '#39312C' : '#FFFCF7';
        const outlineStroke =
          wh.operationalStatus === 'Depleted'
            ? '#DC2626'
            : wh.operationalStatus === 'Low Stock'
              ? '#D9A441'
              : '#15803D';
        const safeCity = escapeHtml(wh.city);
        const safeId = escapeHtml(wh.id);

        const iconHtml = `
          <div style="display:flex;align-items:center;gap:6px;pointer-events:auto;">
            <div style="width:24px;height:24px;border-radius:5px;background:#15803D;border:2px solid ${borderStroke};outline:1.5px solid ${outlineStroke};display:flex;align-items:center;justify-content:center;box-shadow:0 1px 3px rgba(57,49,44,0.25);">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFCF7" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/>
                <path d="M6 18h12"/>
                <path d="M6 14h12"/>
              </svg>
            </div>
            <div style="background:rgba(255,252,247,0.95);border:1px solid ${isSelected ? '#39312C' : '#EBD5C7'};border-radius:4px;padding:1.5px 6px;line-height:1.15;box-shadow:0 1px 3px rgba(57,49,44,0.10);">
              <div style="font-size:10.5px;font-weight:600;color:#39312C;white-space:nowrap;">${safeCity}</div>
              <div style="font-family:IBM Plex Mono,monospace;font-size:9px;color:#8A7567;white-space:nowrap;">${safeId}</div>
            </div>
          </div>
        `;

        const marker = L.marker([wh.coordinates.lat, wh.coordinates.lng], {
          zIndexOffset: 220,
          icon: L.divIcon({
            className: 'resq-leaflet-div-icon',
            html: iconHtml,
            iconSize: [126, 28],
            iconAnchor: [12, 14],
          }),
        });

        const tt = document.createElement('div');
        tt.textContent = `${wh.name} · ${wh.operationalStatus} · ${wh.availableStock.waterLiters.toLocaleString()}L water`;
        marker.bindTooltip(tt, { className: 'resq-map-tooltip', offset: [0, -14] });
        marker.bindPopup(
          createPopupElement(
            wh.name,
            `${wh.id} · ${wh.city} · ${wh.operationalStatus}`,
            '#15803D',
            [
              `Water: ${wh.availableStock.waterLiters.toLocaleString()} L avail (${wh.allocatedStock.waterLiters.toLocaleString()} L alloc)`,
              `Food: ${wh.availableStock.foodPackets.toLocaleString()} pkts (${wh.allocatedStock.foodPackets.toLocaleString()} alloc)`,
              `Medical: ${wh.availableStock.medicalKits.toLocaleString()} kits · Emergency: ${wh.availableStock.emergencySupplyKits.toLocaleString()} kits`,
            ],
          ),
        );
        marker.on('click', () => onSelectRef.current({ kind: 'warehouse', item: wh }));
        marker.addTo(group);
      });
    }

    // 4. Disaster Intelligence Agent: Primary Disaster Incident (Red) & Affected Villages (Orange)
    if (showVillages) {
      const isEpicenterSelected = selected?.kind === 'epicenter';
      const epicenterHtml = `
        <div style="display:flex;align-items:center;gap:5px;">
          <div style="width:26px;height:26px;border-radius:9999px;background:#DC2626;border:2.5px solid ${isEpicenterSelected ? '#39312C' : '#FFFCF7'};box-shadow:0 0 0 3px rgba(220,38,38,0.28),0 2px 4px rgba(57,49,44,0.24);display:flex;align-items:center;justify-content:center;">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFCF7" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 9v4"/>
              <path d="M12 17h.01"/>
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            </svg>
          </div>
          <div style="background:#FFFCF7;border:1px solid #DC2626;border-radius:4px;padding:1.5px 6px;font-family:IBM Plex Mono,monospace;font-size:9.5px;font-weight:700;color:#DC2626;white-space:nowrap;box-shadow:0 1px 3px rgba(57,49,44,0.12);">
            DISASTER INCIDENT
          </div>
        </div>
      `;

      const epiMarker = L.marker([epicenter.coordinates.lat, epicenter.coordinates.lng], {
        zIndexOffset: 320,
        icon: L.divIcon({
          className: 'resq-leaflet-div-icon',
          html: epicenterHtml,
          iconSize: [165, 28],
          iconAnchor: [13, 14],
        }),
      });
      const epiTooltip = document.createElement('div');
      epiTooltip.textContent = `${epicenter.name} (Simulated Disaster Incident)`;
      epiMarker.bindTooltip(epiTooltip, { className: 'resq-map-tooltip', offset: [0, -14] });
      epiMarker.bindPopup(
        createPopupElement(
          epicenter.name,
          `${epicenter.severity} · ${epicenter.status}`,
          '#DC2626',
          [
            epicenter.locationLabel,
            `Coordinates: ${epicenter.coordinates.lat.toFixed(4)}°N, ${epicenter.coordinates.lng.toFixed(4)}°E`,
            `Simulated Impact Radius: ${epicenter.impactRadiusKm} km`,
          ],
        ),
      );
      epiMarker.on('click', () => onSelectRef.current({ kind: 'epicenter', item: epicenter }));
      epiMarker.addTo(group);

      incidents.forEach((inc) => {
        const isSelected = selected?.kind === 'incident' && selected.item.id === inc.id;
        const villageMission = missions.find((m) => m.incidentId === inc.id) ?? null;
        const villageOrange = '#EA580C';
        const safeName = escapeHtml(inc.villageName);
        const rankBadge = inc.priorityRank !== null ? `P${inc.priorityRank} · ` : '';

        const incHtml = `
          <div style="display:flex;align-items:center;gap:6px;">
            <div style="width:22px;height:22px;border-radius:9999px;background:#FFFCF7;border:3px solid ${isSelected ? '#39312C' : villageOrange};box-shadow:0 1px 4px rgba(57,49,44,0.25);display:flex;align-items:center;justify-content:center;">
              <div style="width:8px;height:8px;border-radius:9999px;background:${villageOrange};"></div>
            </div>
            <div style="background:rgba(255,252,247,0.95);border:1px solid ${isSelected ? '#39312C' : '#EBD5C7'};border-radius:4px;padding:1.5px 6px;line-height:1.15;box-shadow:0 1px 3px rgba(57,49,44,0.10);">
              <div style="font-size:11px;font-weight:600;color:#39312C;white-space:nowrap;">${escapeHtml(rankBadge)}${safeName}</div>
              <div style="font-family:IBM Plex Mono,monospace;font-size:9px;color:#8A7567;white-space:nowrap;">${inc.floodDepthMeters.toFixed(1)}m · ${inc.affectedPopulation.toLocaleString()} aff.</div>
            </div>
          </div>
        `;

        const incMarker = L.marker([inc.coordinates.lat, inc.coordinates.lng], {
          zIndexOffset: 260,
          icon: L.divIcon({
            className: 'resq-leaflet-div-icon',
            html: incHtml,
            iconSize: [152, 30],
            iconAnchor: [11, 15],
          }),
        });

        const tt = document.createElement('div');
        tt.textContent = `${inc.villageName} · ${inc.severity} · ${inc.status}`;
        incMarker.bindTooltip(tt, { className: 'resq-map-tooltip', offset: [0, -14] });
        incMarker.bindPopup(
          createPopupElement(
            `${inc.villageName} (${inc.id})`,
            `${inc.severity} · ${inc.status}`,
            '#EA580C',
            [
              `${inc.district} District · Flood ${inc.floodDepthMeters.toFixed(1)} m`,
              `Affected Population: ${inc.affectedPopulation.toLocaleString()} · Road: ${inc.roadAccessState}`,
              inc.priorityScore !== null
                ? `Swarm Priority: Rank #${inc.priorityRank} (${inc.priorityScore}/100 · ${inc.priorityLevel})`
                : 'Swarm Priority: Pending Execution',
              villageMission
                ? `Mission: ${villageMission.missionCode} via ${villageMission.routeName} (${villageMission.vehicleCallsign ?? 'Hold'})`
                : 'Mission: Awaiting Swarm Coordination',
            ],
          ),
        );
        incMarker.on('click', () => onSelectRef.current({ kind: 'incident', item: inc }));
        incMarker.addTo(group);
      });
    }

    // 5. Fleet Management Agent: Five Emergency Vehicles (Purple Markers)
    if (showVehicles) {
      vehicles.forEach((veh, idx) => {
        const isSelected = selected?.kind === 'vehicle' && selected.item.id === veh.id;

        let displayCoords = veh.simulatedCoordinates;
        let transitNote = '';
        const assignedMission = veh.assignedMissionId
          ? missions.find((ms) => ms.id === veh.assignedMissionId) ?? null
          : null;

        if (veh.status === 'In Transit' && assignedMission) {
          const r = routes.find((rt) => rt.id === assignedMission.routeId);
          if (r && r.waypoints.length >= 2) {
            displayCoords = interpolateAlongRoute(
              r.waypoints,
              (assignedMission.progressPercent ?? 55) / 100,
            );
            transitNote = `Simulated transit along ${r.name}`;
          }
        } else {
          // Small deterministic geo-offset when vehicles share a depot so all 5 remain distinct and clickable
          const offsetLat = (Math.floor(idx / 3) - 0.5) * 0.018;
          const offsetLng = ((idx % 3) - 1) * 0.022;
          displayCoords = {
            lat: veh.simulatedCoordinates.lat + offsetLat,
            lng: veh.simulatedCoordinates.lng + offsetLng,
          };
        }

        const purpleBg = '#7C3AED';
        const statusRing = isSelected
          ? '#39312C'
          : veh.status === 'Maintenance'
            ? '#D9A441'
            : '#FFFCF7';

        const vehHtml = `
          <div style="width:24px;height:24px;border-radius:9999px;background:${purpleBg};border:2px solid ${statusRing};box-shadow:0 1px 4px rgba(57,49,44,0.28);display:flex;align-items:center;justify-content:center;opacity:${veh.status === 'Maintenance' ? '0.82' : '1'};">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFCF7" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/>
              <path d="M15 18H9"/>
              <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/>
              <circle cx="17" cy="18" r="2"/>
              <circle cx="7" cy="18" r="2"/>
            </svg>
          </div>
        `;

        const vMarker = L.marker([displayCoords.lat, displayCoords.lng], {
          zIndexOffset: 290,
          icon: L.divIcon({
            className: 'resq-leaflet-div-icon',
            html: vehHtml,
            iconSize: [24, 24],
            iconAnchor: [12, 12],
          }),
        });

        const tt = document.createElement('div');
        tt.textContent = `${veh.callsign} · ${veh.status}${
          veh.assignedMissionId ? ` · ${veh.assignedMissionId}` : ''
        }${transitNote ? ` (${transitNote})` : ''}`;
        vMarker.bindTooltip(tt, { className: 'resq-map-tooltip', offset: [0, -12] });
        vMarker.bindPopup(
          createPopupElement(
            `${veh.callsign} (${veh.id})`,
            `${veh.status} · ${veh.type}`,
            '#7C3AED',
            [
              `Location: ${veh.currentLocationLabel}`,
              `Payload: ${veh.capacity.maxPayloadKg.toLocaleString()} kg · Clearance: ${veh.maxFloodDepthMeters.toFixed(2)} m · Fuel: ${veh.fuelPercent}%`,
              assignedMission
                ? `Assigned Mission: ${assignedMission.missionCode} → ${assignedMission.villageName} via ${assignedMission.routeName}`
                : `Assignment: ${veh.assignedMissionId ?? 'Standby'}`,
              transitNote || veh.operationalCondition,
            ],
          ),
        );
        vMarker.on('click', () => onSelectRef.current({ kind: 'vehicle', item: veh }));
        vMarker.addTo(group);
      });
    }
  }, [
    epicenter,
    incidents,
    warehouses,
    vehicles,
    routes,
    missions,
    selected,
    selectedMissionRouteIds,
    showVillages,
    showWarehouses,
    showVehicles,
    showRoutes,
  ]);

  return (
    <div className="flex flex-col border border-[#EBD5C7] bg-[#FFFCF7] rounded-lg overflow-hidden shadow-[0_1px_3px_rgba(57,49,44,0.06)]">
      {/* Map Header & Layer Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#EBD5C7] bg-[#EBD5C7]/35">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-[#39312C]">Live Incident Map</h3>
            <span className="text-[#8A7567]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-xs text-[#8A7567]">
              OpenStreetMap · Simulated Demonstration Data
            </span>
          </div>
          <p className="text-[11px] text-[#8A7567] mt-0.5">
            Simulated geospatial coordinates for Krishna, Bapatla &amp; Konaseema · No live GPS
            tracking
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {headerAction}
          <button
            type="button"
            onClick={handleShowAllAffected}
            className="px-2.5 py-1.5 text-xs font-medium rounded-md border bg-[#FFFCF7] border-[#D9C0B0] text-[#39312C] hover:bg-[#EBD5C7]/60 transition-colors whitespace-nowrap shrink-0"
          >
            Show All Locations
          </button>
          <button
            type="button"
            aria-pressed={showVillages}
            onClick={() => setShowVillages((v) => !v)}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              showVillages
                ? 'bg-[#EBD5C7] border-[#B96548]/45 text-[#914B37] font-semibold'
                : 'bg-[#FFFCF7] border-[#D9C0B0] text-[#8A7567] hover:text-[#39312C]'
            }`}
          >
            Villages ({incidents.length})
          </button>
          <button
            type="button"
            aria-pressed={showWarehouses}
            onClick={() => setShowWarehouses((v) => !v)}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              showWarehouses
                ? 'bg-[#EBD5C7] border-[#B96548]/45 text-[#914B37] font-semibold'
                : 'bg-[#FFFCF7] border-[#D9C0B0] text-[#8A7567] hover:text-[#39312C]'
            }`}
          >
            Warehouses ({warehouses.length})
          </button>
          <button
            type="button"
            aria-pressed={showVehicles}
            onClick={() => setShowVehicles((v) => !v)}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              showVehicles
                ? 'bg-[#EBD5C7] border-[#B96548]/45 text-[#914B37] font-semibold'
                : 'bg-[#FFFCF7] border-[#D9C0B0] text-[#8A7567] hover:text-[#39312C]'
            }`}
          >
            Vehicles ({vehicles.length})
          </button>
          <button
            type="button"
            aria-pressed={showRoutes}
            onClick={() => setShowRoutes((v) => !v)}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              showRoutes
                ? 'bg-[#EBD5C7] border-[#B96548]/45 text-[#914B37] font-semibold'
                : 'bg-[#FFFCF7] border-[#D9C0B0] text-[#8A7567] hover:text-[#39312C]'
            }`}
          >
            Routes ({routes.length})
          </button>
        </div>
      </div>

      {/* Interactive Leaflet Map Viewport */}
      <div className={`relative w-full ${heightClassName}`}>
        <div
          ref={mapContainerRef}
          className="w-full h-full z-0"
          role="region"
          aria-label="Interactive OpenStreetMap Andhra Pradesh disaster incident and logistics map"
        />

        {/* Clean Fallback Panel + Offline Vector Map if OpenStreetMap Tiles Cannot Load */}
        {tileMode === 'fallback' && (
          <div
            role="status"
            className="absolute top-3 left-3 z-[450] w-[calc(100%-7.5rem)] max-w-sm bg-[#FFFCF7]/95 border border-[#D9A441] rounded-md px-3 py-2.5 text-xs text-[#39312C] shadow-sm space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#39312C]">
                External map tiles unavailable — offline vector view active
              </span>
              <button
                type="button"
                onClick={() => {
                  if (mapInstanceRef.current) attachOsmTileLayer(mapInstanceRef.current);
                }}
                className="inline-flex items-center gap-1 text-[#B96548] hover:text-[#914B37] font-semibold whitespace-nowrap"
              >
                <RefreshCw className="w-3 h-3" />
                Retry Tiles
              </button>
            </div>
            <div className="border-t border-[#EBD5C7] pt-1.5 space-y-1 text-[11px]">
              <div className="font-mono text-[#8A7567]">
                Epicenter: {epicenter.coordinates.lat.toFixed(3)}°N, {epicenter.coordinates.lng.toFixed(3)}°E ·{' '}
                {missions.length > 0 ? `${missions.length} active mission(s)` : 'Awaiting swarm dispatch'}
              </div>
              {incidents.slice(0, 4).map((inc) => (
                <div key={inc.id} className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-[#39312C]">
                    {inc.priorityRank ? `P${inc.priorityRank} ` : ''}
                    {inc.villageName} ({inc.district})
                  </span>
                  <span className="font-mono text-[#8A7567] whitespace-nowrap">
                    {inc.floodDepthMeters.toFixed(1)}m · {inc.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Zoom & Fit Controls */}
        <div className="absolute top-3 right-3 z-[450] flex flex-col gap-1.5">
          <div className="flex flex-col border border-[#D9C0B0] bg-[#FFFCF7] rounded-md shadow-xs overflow-hidden divide-y divide-[#EBD5C7]">
            <button
              type="button"
              aria-label="Zoom in"
              title="Zoom in"
              onClick={() => mapInstanceRef.current?.zoomIn()}
              className="w-9 h-9 flex items-center justify-center text-[#39312C] hover:bg-[#EBD5C7]/60 transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Zoom out"
              title="Zoom out"
              onClick={() => mapInstanceRef.current?.zoomOut()}
              className="w-9 h-9 flex items-center justify-center text-[#39312C] hover:bg-[#EBD5C7]/60 transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            aria-label="Fit map to all incident locations"
            title="Fit map to all incident locations"
            onClick={fitMapToIncidents}
            className="px-2.5 h-9 inline-flex items-center gap-1.5 border border-[#D9C0B0] bg-[#FFFCF7] hover:bg-[#EBD5C7]/60 text-[#39312C] rounded-md shadow-xs text-[11px] font-medium whitespace-nowrap transition-colors"
          >
            <LocateFixed className="w-3.5 h-3.5 text-[#DC2626]" />
            <span>Fit Incidents</span>
          </button>

          <button
            type="button"
            aria-label="Fit all locations into view"
            title="Fit all locations into view"
            onClick={fitMapToAll}
            className="px-2.5 h-9 inline-flex items-center gap-1.5 border border-[#D9C0B0] bg-[#FFFCF7] hover:bg-[#EBD5C7]/60 text-[#39312C] rounded-md shadow-xs text-[11px] font-medium whitespace-nowrap transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5 text-[#B96548]" />
            <span>Fit All</span>
          </button>
        </div>
      </div>

      {/* Map Legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-2.5 border-t border-[#EBD5C7] bg-[#EBD5C7]/35 text-xs text-[#8A7567]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" />
            Disaster Incident
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#EA580C]" />
            Affected Villages
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#15803D]" />
            Warehouses
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#7C3AED]" />
            Emergency Vehicles
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-[#15803D]" />
            Safe / Mission Route
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-[#DC2626]" />
            Blocked Road
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-[#EA580C]" />
            Restricted Route
          </span>
        </div>
        <span className="text-[#8A7567]">Click any marker or route for popup &amp; details</span>
      </div>
    </div>
  );
};
