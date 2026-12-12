/**
 * Builds road-snapped DISPLAY geometry for each consecutive stop pair of every route and
 * caches it in data/geometry-cache.json (committed, so seeding works offline).
 *
 * This only makes lines on the map follow streets. It never decides connectivity:
 * whether a trotro runs between two stops comes solely from route_stops.
 *
 * Uses the public OSRM demo server (≤1 request/second, per its usage policy).
 * Set OSRM_URL to use your own instance.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { STOPS } from './fixtures.ts';
import { GEOMETRY_CACHE, routeDefinitions, segKey } from './seed.ts';
import type { LngLat } from './geo.ts';

const OSRM = process.env.OSRM_URL ?? 'https://router.project-osrm.org';
const cache: Record<string, LngLat[]> = existsSync(GEOMETRY_CACHE) ? JSON.parse(readFileSync(GEOMETRY_CACHE, 'utf8')) : {};
const stop = new Map(STOPS.map((s) => [s.id, s]));

const pairs = new Set<string>();
for (const r of routeDefinitions()) for (let i = 1; i < r.stops.length; i++) pairs.add(segKey(r.stops[i - 1], r.stops[i]));

let fetched = 0;
for (const key of pairs) {
  if (cache[key] && !process.argv.includes('--refresh')) continue;
  const [a, b] = key.split('>').map((id) => stop.get(id)!);
  const url = `${OSRM}/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'mate-trotro-dev/0.1' } });
    const json = (await res.json()) as { code: string; routes?: Array<{ geometry: { coordinates: LngLat[] } }> };
    if (json.code === 'Ok' && json.routes?.[0]) {
      const coords = json.routes[0].geometry.coordinates.map(([x, y]) => [+x.toFixed(6), +y.toFixed(6)] as LngLat);
      // Make the line start/end exactly on the stops.
      cache[key] = [[a.lng, a.lat], ...coords, [b.lng, b.lat]];
      fetched++;
      console.log('ok  ', key, coords.length, 'pts');
    } else {
      console.warn('skip', key, json.code);
    }
  } catch (e) {
    console.warn('fail', key, (e as Error).message);
  }
  await new Promise((r) => setTimeout(r, 1100));
}
writeFileSync(GEOMETRY_CACHE, JSON.stringify(cache));
console.log(`Fetched ${fetched}; cache has ${Object.keys(cache).length}/${pairs.size} segments.`);
