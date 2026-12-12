import type { LngLat } from '@/lib/types';
import type { MapLine } from './types';

const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;
export function meters(a: LngLat, b: LngLat) {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function lengthOf(coords: LngLat[]) {
  let m = 0;
  for (let i = 1; i < coords.length; i++) m += meters(coords[i - 1], coords[i]);
  return m;
}

function slice(coords: LngLat[], m: number): LngLat[] {
  if (m <= 0) return [coords[0]];
  const out: LngLat[] = [coords[0]];
  let acc = 0;
  for (let i = 1; i < coords.length; i++) {
    const seg = meters(coords[i - 1], coords[i]);
    if (acc + seg >= m) {
      const f = (m - acc) / seg;
      out.push([coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * f, coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * f]);
      return out;
    }
    out.push(coords[i]);
    acc += seg;
  }
  return out;
}

/**
 * Builds the GeoJSON for the line layers. Active lines are drawn progressively in journey order
 * (walk → ride → walk …) up to `progress` ∈ [0,1] of their combined length — the route
 * "draws itself" from the rider's position to the destination.
 */
export function linesToGeoJSON(lines: MapLine[], progress = 1): GeoJSON.FeatureCollection {
  const active = lines.filter((l) => l.state === 'active' && l.coords.length > 1);
  const total = active.reduce((s, l) => s + lengthOf(l.coords), 0);
  let budget = total * progress;
  const features: GeoJSON.Feature[] = [];
  for (const l of lines) {
    if (l.coords.length < 2) continue;
    let coords = l.coords;
    if (l.state === 'active' && progress < 1) {
      const len = lengthOf(l.coords);
      if (budget <= 0) continue;
      if (budget < len) coords = slice(l.coords, budget);
      budget -= len;
      if (coords.length < 2) continue;
    }
    features.push({ type: 'Feature', id: l.id, properties: { id: l.id, kind: l.kind, state: l.state ?? 'normal' }, geometry: { type: 'LineString', coordinates: coords } });
  }
  return { type: 'FeatureCollection', features };
}

export const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
