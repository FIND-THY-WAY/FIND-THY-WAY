export type LngLat = [number, number];
export interface LatLng {
  lat: number;
  lng: number;
}

const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres. */
export function haversine(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function pathLength(coords: LngLat[]): number {
  let m = 0;
  for (let i = 1; i < coords.length; i++) {
    m += haversine({ lng: coords[i - 1][0], lat: coords[i - 1][1] }, { lng: coords[i][0], lat: coords[i][1] });
  }
  return m;
}

/** [west, south, east, north] */
export type Bounds = [number, number, number, number];
export function boundsOf(coords: LngLat[]): Bounds {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of coords) {
    if (x < w) w = x;
    if (x > e) e = x;
    if (y < s) s = y;
    if (y > n) n = y;
  }
  return [w, s, e, n];
}

/** Walking assumptions (estimates, surfaced to users as such). */
export const WALK = {
  /** Streets in Accra are rarely straight; crow-flies distance × detour factor. */
  detour: 1.3,
  /** 4.8 km/h */
  metersPerMinute: 80,
  maxAccessMeters: 1200,
  maxTransferMeters: 400,
} as const;

export function walkEstimate(a: LatLng, b: LatLng) {
  const meters = haversine(a, b) * WALK.detour;
  return { meters, minutes: meters / WALK.metersPerMinute };
}

/** Lowercase, strip accents and punctuation, normalise common transport terms. */
export function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'".,()\-–—/]/g, ' ')
    .replace(/\blorry park\b/g, 'station')
    .replace(/\bstn\b/g, 'station')
    .replace(/\bjxn\b|\bjnc\b|\bjunc\b/g, 'junction')
    .replace(/\bmkt\b/g, 'market')
    .replace(/\bhosp\b/g, 'hospital')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshtein(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}
