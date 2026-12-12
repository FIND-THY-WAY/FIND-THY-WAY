import { pathToFileURL } from 'node:url';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_DB_PATH, openDb, tx, type DB } from './db.ts';
import { PLACES, ROUTES, STOPS, TRANSFER_LINKS } from './fixtures.ts';
import { normalize, pathLength, type LngLat } from './geo.ts';

const here = dirname(fileURLToPath(import.meta.url));
export const GEOMETRY_CACHE = resolve(here, '../data/geometry-cache.json');

type GeometryCache = Record<string, LngLat[]>;
export const MAX_DISPLAY_DETOUR = 2.2;
export const segKey = (a: string, b: string) => `${a}>${b}`;

export function routeDefinitions() {
  const out: Array<{ id: string; inscription: string; mateCall: string; stops: string[]; fare?: [number, number] }> = [];
  for (const r of ROUTES) {
    out.push(r);
    out.push({ id: `${r.id}-r`, inscription: r.returnInscription, mateCall: r.returnMateCall, stops: [...r.stops].reverse(), fare: r.fare });
  }
  return out;
}

export function seed(db: DB) {
  const cache: GeometryCache = existsSync(GEOMETRY_CACHE) ? JSON.parse(readFileSync(GEOMETRY_CACHE, 'utf8')) : {};
  const stopById = new Map(STOPS.map((s) => [s.id, s]));

  tx(db, () => {
    const insPlace = db.prepare(
      `INSERT INTO places (id,name,kind,lat,lng,coord_precision,area,data_source) VALUES (?,?,?,?,?,'approximate',?,'reference')`,
    );
    const insAlias = db.prepare(`INSERT INTO place_aliases (place_id,alias,norm,lang,kind) VALUES (?,?,?,?,?)`);
    for (const p of PLACES) {
      insPlace.run(p.id, p.name, p.kind, p.lat, p.lng, p.area ?? null);
      insAlias.run(p.id, p.name, normalize(p.name), 'en', 'official');
      for (const [alias, kind, lang] of p.aliases) {
        if (normalize(alias) === normalize(p.name)) continue;
        insAlias.run(p.id, alias, normalize(alias), lang ?? 'en', kind);
      }
    }

    const insStop = db.prepare(
      `INSERT INTO stops (id,name,kind,lat,lng,place_id,boarding_notes,data_source) VALUES (?,?,?,?,?,?,?,'dev_fixture')`,
    );
    for (const s of STOPS) insStop.run(s.id, s.name, s.kind, s.lat, s.lng, s.placeId ?? null, s.notes ?? null);

    const insRoute = db.prepare(
      `INSERT INTO routes (id,inscription,mate_call,origin_stop_id,destination_stop_id,data_source) VALUES (?,?,?,?,?,'dev_fixture')`,
    );
    const insRS = db.prepare(`INSERT INTO route_stops (route_id,seq,stop_id) VALUES (?,?,?)`);
    const insFare = db.prepare(
      `INSERT INTO fares (route_id,amount_min,amount_max,data_source,observed_at) VALUES (?,?,?,'dev_fixture',?)`,
    );
    const insGeom = db.prepare(
      `INSERT OR IGNORE INTO segment_geometry (from_stop_id,to_stop_id,coords,meters,method) VALUES (?,?,?,?,?)`,
    );
    const seededAt = new Date().toISOString();
    for (const r of routeDefinitions()) {
      insRoute.run(r.id, r.inscription, r.mateCall, r.stops[0], r.stops[r.stops.length - 1]);
      r.stops.forEach((sid, i) => {
        if (!stopById.has(sid)) throw new Error(`route ${r.id}: unknown stop ${sid}`);
        insRS.run(r.id, i, sid);
      });
      if (r.fare) insFare.run(r.id, r.fare[0], r.fare[1], seededAt);
      for (let i = 1; i < r.stops.length; i++) {
        const a = stopById.get(r.stops[i - 1])!;
        const b = stopById.get(r.stops[i])!;
        const straight: LngLat[] = [[a.lng, a.lat], [b.lng, b.lat]];
        let snapped: LngLat[] | undefined = cache[segKey(a.id, b.id)];
        // Approximate stop positions can sit on the wrong carriageway and force U-turn loops.
        // Those lines mislead more than a straight line does, so fall back.
        if (snapped && pathLength(snapped) > pathLength(straight) * MAX_DISPLAY_DETOUR) snapped = undefined;
        const coords: LngLat[] = snapped ?? straight;
        insGeom.run(a.id, b.id, JSON.stringify(coords), pathLength(coords), snapped ? 'road_snapped' : 'straight_line');
      }
    }

    const insLink = db.prepare(
      `INSERT INTO transfer_links (from_stop_id,to_stop_id,walk_minutes,notes,data_source) VALUES (?,?,?,?,'dev_fixture')`,
    );
    for (const l of TRANSFER_LINKS) {
      insLink.run(l.from, l.to, l.minutes, l.notes);
      insLink.run(l.to, l.from, l.minutes, l.notes);
    }
  });
}

export function isEmpty(db: DB): boolean {
  const row = db.prepare('SELECT COUNT(*) AS n FROM places').get() as { n: number };
  return row.n === 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = process.env.MATE_DB_PATH ?? DEFAULT_DB_PATH;
  if (process.argv.includes('--reset')) {
    for (const suffix of ['', '-wal', '-shm']) rmSync(path + suffix, { force: true });
  }
  const db = openDb(path);
  if (!isEmpty(db)) {
    console.log('Database already seeded. Use --reset to rebuild.');
  } else {
    seed(db);
    const counts = db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM places) places, (SELECT COUNT(*) FROM stops) stops,
                (SELECT COUNT(*) FROM routes) routes,
                (SELECT COUNT(*) FROM segment_geometry WHERE method='road_snapped') snapped,
                (SELECT COUNT(*) FROM segment_geometry) segments`,
      )
      .get();
    console.log('Seeded', path, counts);
  }
}
