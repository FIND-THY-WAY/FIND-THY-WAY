import 'maplibre-gl/dist/maplibre-gl.css';
import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, Map as MLMap, Marker } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { ACCRA_CENTER } from '@/lib/location';
import { useTheme } from '@/theme/theme';
import { DUR } from '@/theme/motion';
import { easeOutCubic, linesToGeoJSON } from './geometry';

import { lineIds, lineLayers, loadBaseStyle, themedStyle, useLineColours, type LineColours } from './style';
import type { MapMarker, MateMapProps } from './types';

// Served from public/ (copied by scripts/copy-maplibre-worker.mjs on install).
maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const ICONS = {
  bus: '<path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>',
  flag: '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>',
  swap: '<path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="m21 8-4-4-4 4"/><path d="M17 4v16"/>',
};
const svg = (paths: string, color: string, size = 16) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

let cssInjected = false;
function injectCss() {
  if (cssInjected || typeof document === 'undefined') return;
  cssInjected = true;
  const s = document.createElement('style');
  s.textContent = `
  @keyframes mate-pop { from { opacity: 0; transform: translateY(-8px) scale(.9); } to { opacity: 1; transform: none; } }
  @keyframes mate-pulse { 0% { transform: scale(.6); opacity: .55; } 100% { transform: scale(2.4); opacity: 0; } }
  .mate-m { cursor: pointer; }
  .mate-m > .in { animation: mate-pop 280ms cubic-bezier(.23,1,.32,1) both; transition: transform 180ms cubic-bezier(.23,1,.32,1); transform-origin: 50% 100%; }
  .mate-m.sel > .in { transform: scale(1.18); }
  .mate-lbl { position:absolute; left:50%; bottom:100%; transform:translate(-50%, -6px); white-space:nowrap; font: 600 12.5px Inter_600SemiBold, Inter, system-ui, sans-serif; padding: 3px 8px; border-radius: 6px; pointer-events:none; }
  .mate-user .ring { position:absolute; inset:-10px; border-radius:50%; animation: mate-pulse 2s cubic-bezier(.23,1,.32,1) infinite; }
  @media (prefers-reduced-motion: reduce) { .mate-m > .in { animation: none; } .mate-user .ring { animation: none; opacity: .25; transform: scale(1.6); } }
  .maplibregl-ctrl-attrib { font: 11px Inter, system-ui, sans-serif; }
  `;
  document.head.appendChild(s);
}

function markerElement(m: MapMarker, c: LineColours, onPress?: (id: string) => void): HTMLElement {
  const el = document.createElement('div');
  el.className = 'mate-m' + (m.selected ? ' sel' : '');
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', m.label ?? m.kind);
  const inner = document.createElement('div');
  inner.className = 'in';
  inner.style.animationDelay = `${m.delay ?? 0}ms`;
  inner.style.position = 'relative';
  let html = '';
  switch (m.kind) {
    case 'destination': {
      // light: dark pin with a white arrow; dark: light pin with a dark dot (as in the mockups)
      const glyph = c.mapPin === '#0F3B33'
        ? `<path d="M22 12 29 26H15z" fill="#FFFFFF"/>`
        : `<circle cx="22" cy="21" r="6" fill="#0B1012"/>`;
      html = `<svg width="44" height="54" viewBox="0 0 44 54" style="filter:drop-shadow(0 4px 8px ${c.shadow})"><path d="M22 53c-1-1.6-18-17-18-31a18 18 0 0 1 36 0c0 14-17 29.4-18 31z" fill="${c.mapPin}"/>${glyph}</svg>`;
      break;
    }
    case 'board':
      html = `<div style="width:22px;height:22px;border-radius:11px;background:${c.tripMarker};border:3.5px solid #FFFFFF;box-shadow:0 2px 8px ${c.shadow}"></div>`;
      break;
    case 'transfer':
    case 'alight':
      html = `<div style="width:24px;height:24px;border-radius:12px;background:${c.ringFill};border:4px solid ${c.ringStroke};box-shadow:0 2px 8px ${c.shadow}"></div>`;
      break;
    case 'origin':
      html = `<div style="width:20px;height:20px;border-radius:10px;background:${c.deep};border:4px solid ${c.surface};box-shadow:0 2px 8px ${c.shadow}"></div>`;
      break;
    case 'terminal':
      html = `<div style="width:28px;height:28px;border-radius:9px;background:${c.trotro};border:2.5px solid ${c.surface};display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px ${c.shadow}">${svg(ICONS.bus, c.onTrotro, 15)}</div>`;
      break;
    case 'stop':
    default:
      html = `<div style="width:16px;height:16px;border-radius:8px;background:${c.trotro};border:3px solid ${c.surface};box-shadow:0 2px 6px ${c.shadow}"></div>`;
  }
  if (m.label && m.kind !== 'stop') {
    html += `<div class="mate-lbl" style="background:${c.labelBg};color:${c.labelText}">${escapeHtml(m.label)}</div>`;
  }
  inner.innerHTML = html;
  el.appendChild(inner);
  if (onPress) el.addEventListener('click', (e) => { e.stopPropagation(); onPress(m.id); });
  return el;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

export default function MateMap({ lines = [], markers = [], camera, user, drawKey, onMarkerPress, onPress, style, initialCenter, initialZoom, accessibilityLabel, attribution, lineAccent }: MateMapProps) {
  const { c: theme, scheme } = useTheme();
  const c = useLineColours(theme, lineAccent);
  const container = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false);
  const markerObjs = useRef(new Map<string, { marker: Marker; sig: string }>());
  const userMarker = useRef<Marker | null>(null);
  const linesRef = useRef(lines);
  const progressRef = useRef(1);
  const handlers = useRef({ onMarkerPress, onPress });
  useEffect(() => {
    linesRef.current = lines;
    handlers.current = { onMarkerPress, onPress };
  });

  // create map
  useEffect(() => {
    injectCss();
    let cancelled = false;
    let map: MLMap | null = null;
    loadBaseStyle()
      .then((base) => {
        if (cancelled || !container.current) return;
        const m = new maplibregl.Map({
          container: container.current,
          style: themedStyle(base, scheme) as never,
          center: initialCenter ?? ACCRA_CENTER,
          zoom: initialZoom ?? 12.6,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
          fadeDuration: 150,
        });
        map = m;
        m.touchZoomRotate.disableRotation();
        m.on('click', (e) => handlers.current.onPress?.([e.lngLat.lng, e.lngLat.lat]));
        m.on('load', () => { mapRef.current = m; setReady(true); });
      })
      .catch(() => setReady(false));
    const markersAtMount = markerObjs.current;
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      markersAtMount.clear();
      userMarker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // theme switch: restyle base, then re-add overlays
  const schemeRef = useRef(scheme);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || schemeRef.current === scheme) return;
    schemeRef.current = scheme;
    loadBaseStyle().then((base) => {
      map.setStyle(themedStyle(base, scheme) as never, { diff: false });
      map.once('styledata', () => { ensureOverlay(map, c, true); setData(map, linesToGeoJSON(linesRef.current, progressRef.current)); });
    });
    // markers carry colours: rebuild them
    for (const { marker } of markerObjs.current.values()) marker.remove();
    markerObjs.current.clear();
    userMarker.current?.remove();
    userMarker.current = null;
  }, [scheme, c]);

  // lines
  const sig = lineIds(lines);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    ensureOverlay(map, c);
    setData(map, linesToGeoJSON(lines, progressRef.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, ready, c]);

  // progressive draw on drawKey change (rAF updates map data only; React never re-renders)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !drawKey) return;
    if (reducedMotion()) { progressRef.current = 1; setData(map, linesToGeoJSON(linesRef.current, 1)); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const x = Math.min(1, (now - t0) / DUR.routeDraw);
      progressRef.current = easeOutCubic(x);
      setData(map, linesToGeoJSON(linesRef.current, progressRef.current));
      if (x < 1) raf = requestAnimationFrame(tick);
    };
    progressRef.current = 0;
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); progressRef.current = 1; };
  }, [drawKey, ready]);

  // markers (diffed by signature so unchanged markers don't re-animate)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const seen = new Set<string>();
    for (const m of markers) {
      seen.add(m.id);
      const s = `${m.kind}|${m.lngLat.join(',')}|${m.label ?? ''}`;
      const existing = markerObjs.current.get(m.id);
      if (existing && existing.sig === s) {
        existing.marker.getElement().classList.toggle('sel', !!m.selected);
        continue;
      }
      existing?.marker.remove();
      const anchor = m.kind === 'destination' ? 'bottom' : 'center';
      const marker = new maplibregl.Marker({ element: markerElement(m, c, (id) => handlers.current.onMarkerPress?.(id)), anchor }).setLngLat(m.lngLat).addTo(map);
      markerObjs.current.set(m.id, { marker, sig: s });
    }
    for (const [id, { marker }] of markerObjs.current) if (!seen.has(id)) { marker.remove(); markerObjs.current.delete(id); }
  }, [markers, ready, c]);

  // attribution: placed per screen so overlays never hide it
  const attrPos = attribution && 'top' in attribution ? 'top-right' : 'bottom-right';
  const attrOffset = attribution ? ('top' in attribution ? attribution.top : attribution.bottom) : 8;
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready) return;
    const ctrl = new maplibregl.AttributionControl({ compact: true });
    m.addControl(ctrl, attrPos);
    const corner = m.getContainer().querySelector<HTMLElement>(`.maplibregl-ctrl-${attrPos}`);
    if (corner) corner.style[attrPos === 'top-right' ? 'top' : 'bottom'] = `${attrOffset}px`;
    // compact attribution opens expanded on load; start collapsed (the "i" still opens it)
    corner?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
    return () => { m.removeControl(ctrl); };
  }, [ready, attrPos, attrOffset]);

  // user location
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (!user) { userMarker.current?.remove(); userMarker.current = null; return; }
    const html = `<div style="position:relative;width:22px;height:22px"><div class="ring" style="background:${c.brand}"></div><div style="position:absolute;inset:0;border-radius:11px;background:${c.userDot};border:4px solid #FFFFFF;box-shadow:0 2px 8px ${c.shadow}"></div></div>`;
    if (!userMarker.current) {
      const el = document.createElement('div');
      el.className = 'mate-user';
      el.setAttribute('aria-label', 'Your location');
      el.innerHTML = html;
      userMarker.current = new maplibregl.Marker({ element: el }).setLngLat([user.lng, user.lat]).addTo(map);
    } else {
      userMarker.current.setLngLat([user.lng, user.lat]);
      const el = userMarker.current.getElement();
      if (el.innerHTML !== html) el.innerHTML = html; // theme changed
    }
  }, [user?.lat, user?.lng, ready, c, user]);

  // camera
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !camera) return;
    const pad = fitPadding({ top: 80, right: 40, bottom: 80, left: 40, ...camera.padding }, map.getContainer().clientHeight);
    const duration = reducedMotion() ? 0 : DUR.camera;
    if ('bounds' in camera) {
      const [w, s, e, n] = camera.bounds;
      map.fitBounds([[w, s], [e, n]], { padding: pad, duration, maxZoom: camera.maxZoom ?? 16, essential: false });
    } else {
      map.easeTo({ center: camera.center, zoom: camera.zoom ?? map.getZoom(), padding: pad, duration, essential: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera?.key, ready]);

  return (
    <View style={[{ flex: 1, backgroundColor: c.bg }, style]} accessibilityLabel={accessibilityLabel} accessibilityRole="image">
      <div ref={container} style={{ position: 'absolute', inset: 0 }} />
    </View>
  );
}

function ensureOverlay(map: MLMap, c: LineColours, force = false) {
  if (!map.getSource('mate-lines')) {
    map.addSource('mate-lines', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, lineMetrics: true });
  }
  for (const layer of lineLayers(c)) {
    if (map.getLayer(layer.id)) {
      if (!force) {
        for (const [k, v] of Object.entries(layer.paint)) map.setPaintProperty(layer.id, k as never, v as never);
        continue;
      }
      map.removeLayer(layer.id);
    }
    // place route lines below place labels so names stay readable
    const firstSymbol = map.getStyle().layers?.find((l) => l.type === 'symbol' && l.id.startsWith('label_'))?.id;
    map.addLayer({ ...layer, source: 'mate-lines' } as never, firstSymbol);
  }
}

function setData(map: MLMap, fc: GeoJSON.FeatureCollection) {
  (map.getSource('mate-lines') as GeoJSONSource | undefined)?.setData(fc);
}

/** Shrink vertical padding proportionally when it would leave less than 120 px of map. */
function fitPadding<P extends { top: number; bottom: number; left: number; right: number }>(p: P, height: number): P {
  const room = height - 120;
  const v = p.top + p.bottom;
  if (height <= 0 || v <= room) return p;
  const k = Math.max(0, room) / v;
  return { ...p, top: Math.round(p.top * k), bottom: Math.round(p.bottom * k) };
}
