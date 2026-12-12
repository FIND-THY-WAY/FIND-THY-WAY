import type { DB } from './db.ts';
import { haversine, levenshtein, normalize } from './geo.ts';
import type { Network } from './network.ts';

export interface PlaceHit {
  id: string;
  name: string;
  kind: string;
  area: string | null;
  lat: number;
  lng: number;
  coordPrecision: string;
  /** the alias that matched, when it is not the official name ("locals say …") */
  matchedAlias: string | null;
  aliasKind: string | null;
  localNames: string[];
  distanceMeters: number | null;
  nearbyStops: number;
  score: number;
}

export interface StopHit {
  id: string;
  name: string;
  kind: string;
  lat: number;
  lng: number;
  verificationStatus: string;
  lastVerifiedAt: string | null;
  dataSource: string;
  routesCount: number;
  destinations: string[];
  distanceMeters: number | null;
  score: number;
}

export interface AliasHint { alias: string; officialName: string; placeId: string; lang: string }

interface AliasRow { place_id: string; alias: string; norm: string; lang: string; kind: string }
interface PlaceRow { id: string; name: string; kind: string; area: string | null; lat: number; lng: number; coord_precision: string }

/** Ranks a candidate string against the query. 0 = no match. */
function matchScore(q: string, candidate: string): number {
  if (!q) return 0;
  if (candidate === q) return 100;
  if (candidate.startsWith(q)) return 80 - Math.min(20, candidate.length - q.length);
  const words = candidate.split(' ');
  if (words.some((w) => w.startsWith(q))) return 65;
  if (candidate.includes(q)) return 50;
  if (q.length >= 4) {
    const tol = q.length >= 7 ? 2 : 1;
    // compare against the candidate's prefix of equal length and against each word
    const pref = candidate.slice(0, q.length);
    const d = Math.min(levenshtein(q, pref, tol), ...words.map((w) => levenshtein(q, w, tol)));
    if (d <= tol) return 40 - d * 10;
  }
  return 0;
}

export const CATEGORIES: Record<string, string[]> = {
  stations: ['transport_hub', 'station', 'junction'],
  markets: ['market'],
  hospitals: ['hospital'],
  schools: ['school'],
};

export function search(db: DB, net: Network, rawQuery: string, opts: { lang?: string; near?: { lat: number; lng: number }; category?: string } = {}) {
  const q = normalize(rawQuery);
  const kinds = opts.category ? CATEGORIES[opts.category] : undefined;
  const places = db.prepare('SELECT * FROM places').all() as unknown as PlaceRow[];
  const aliases = db.prepare('SELECT place_id, alias, norm, lang, kind FROM place_aliases').all() as unknown as AliasRow[];
  const aliasByPlace = new Map<string, AliasRow[]>();
  for (const a of aliases) (aliasByPlace.get(a.place_id) ?? aliasByPlace.set(a.place_id, []).get(a.place_id)!).push(a);

  const distance = (p: { lat: number; lng: number }) => (opts.near ? haversine(opts.near, p) : null);
  // Gentle preference for nearby results: up to +8 inside 2 km, fading to 0 at 20 km.
  const proximityBoost = (m: number | null) => (m === null ? 0 : Math.max(0, 8 - (m / 20000) * 8));

  const placeHits: PlaceHit[] = [];
  for (const p of places) {
    if (kinds && !kinds.includes(p.kind)) continue;
    const list = aliasByPlace.get(p.id) ?? [];
    let best = kinds && !q ? 50 : 0;
    let bestAlias: AliasRow | null = null;
    for (const a of list) {
      let s = matchScore(q, a.norm);
      if (s && opts.lang && a.lang === opts.lang) s += 5;
      if (s > best) { best = s; bestAlias = a; }
    }
    if (!best) continue;
    const d = distance(p);
    placeHits.push({
      id: p.id, name: p.name, kind: p.kind, area: p.area, lat: p.lat, lng: p.lng, coordPrecision: p.coord_precision,
      matchedAlias: bestAlias && bestAlias.kind !== 'official' && bestAlias.kind !== 'misspelling' ? bestAlias.alias : null,
      aliasKind: bestAlias?.kind ?? null,
      localNames: list.filter((a) => a.kind === 'local').map((a) => a.alias),
      distanceMeters: d,
      nearbyStops: net.stopsNear(p, 1200).length,
      score: best + proximityBoost(d),
    });
  }
  placeHits.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

  const stopHits: StopHit[] = [];
  for (const s of net.stops.values()) {
    if (kinds && opts.category !== 'stations' && !(s.placeId && placeHits.some((p) => p.id === s.placeId))) continue;
    const sc = kinds && !q && opts.category === 'stations' ? (s.kind === 'terminal' ? 50 : 0) : matchScore(q, normalize(s.name));
    const viaPlace = s.placeId ? placeHits.find((p) => p.id === s.placeId) : undefined;
    const score = Math.max(sc, viaPlace ? viaPlace.score - 15 : 0);
    if (!score) continue;
    const serving = net.routesByStop.get(s.id) ?? [];
    const destinations = [...new Set(serving.map((x) => net.routes.get(x.routeId)!).filter((r) => r.stops[r.stops.length - 1].stopId !== s.id).map((r) => r.inscription))];
    const d = distance(s);
    stopHits.push({
      id: s.id, name: s.name, kind: s.kind, lat: s.lat, lng: s.lng,
      verificationStatus: s.verificationStatus, lastVerifiedAt: s.lastVerifiedAt, dataSource: s.dataSource,
      routesCount: serving.length, destinations, distanceMeters: d, score: score + proximityBoost(d),
    });
  }
  stopHits.sort((a, b) => b.score - a.score);

  // "Locals say X → Official name" hints for the matched places (or popular ones when the query is empty).
  const hints: AliasHint[] = [];
  const hintSource = q ? placeHits.slice(0, 6).map((p) => p.id) : places.map((p) => p.id);
  for (const id of hintSource) {
    const p = places.find((x) => x.id === id)!;
    for (const a of aliasByPlace.get(id) ?? []) {
      if (a.kind !== 'local') continue;
      if (q && !matchScore(q, a.norm) && !matchScore(q, normalize(p.name))) continue;
      hints.push({ alias: a.alias, officialName: p.name, placeId: p.id, lang: a.lang });
      break;
    }
  }

  return {
    query: rawQuery,
    places: placeHits.slice(0, kinds ? 20 : 8),
    stops: stopHits.slice(0, 6),
    aliasHints: hints.slice(0, q ? 4 : 6),
    langCoverage: languageCoverage(db),
  };
}

/** How many aliases exist per language, so the app can be honest about coverage. */
export function languageCoverage(db: DB): Record<string, number> {
  const rows = db.prepare('SELECT lang, COUNT(*) AS n FROM place_aliases GROUP BY lang').all() as Array<{ lang: string; n: number }>;
  return Object.fromEntries(rows.map((r) => [r.lang, r.n]));
}
