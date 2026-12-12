import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DB_PATH = resolve(here, '../data/mate.sqlite');

/**
 * The trotro network is its own graph. Nothing here is derived from road routing.
 *
 * Provenance columns on every network row:
 *   data_source          dev_fixture | field_survey | community | operator | reference
 *   verification_status  unverified | community_confirmed | verified
 *   last_verified_at     ISO timestamp or NULL (never verified)
 *
 * History: fares are append-only observations; every change applied from a verified
 * community submission is written to change_log with old and new values.
 */
export const SCHEMA = /* sql */ `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS places (
  id               TEXT PRIMARY KEY,
  name             TEXT NOT NULL,
  kind             TEXT NOT NULL CHECK (kind IN ('landmark','neighbourhood','market','hospital','school','station','junction','transport_hub')),
  lat              REAL NOT NULL,
  lng              REAL NOT NULL,
  coord_precision  TEXT NOT NULL DEFAULT 'approximate' CHECK (coord_precision IN ('surveyed','approximate')),
  area             TEXT,
  data_source      TEXT NOT NULL,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS place_aliases (
  id        INTEGER PRIMARY KEY,
  place_id  TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  alias     TEXT NOT NULL,
  norm      TEXT NOT NULL,
  lang      TEXT NOT NULL DEFAULT 'en',
  kind      TEXT NOT NULL CHECK (kind IN ('official','local','abbreviation','misspelling'))
);
CREATE INDEX IF NOT EXISTS idx_alias_norm ON place_aliases(norm);

CREATE TABLE IF NOT EXISTS stops (
  id                   TEXT PRIMARY KEY,
  name                 TEXT NOT NULL,
  kind                 TEXT NOT NULL CHECK (kind IN ('terminal','roadside')),
  lat                  REAL NOT NULL,
  lng                  REAL NOT NULL,
  place_id             TEXT REFERENCES places(id),
  boarding_notes       TEXT,
  data_source          TEXT NOT NULL,
  verification_status  TEXT NOT NULL DEFAULT 'unverified',
  last_verified_at     TEXT,
  active               INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS routes (
  id                   TEXT PRIMARY KEY,
  inscription          TEXT NOT NULL,          -- destination written/shown on the vehicle
  mate_call            TEXT,                   -- what the mate shouts
  origin_stop_id       TEXT NOT NULL REFERENCES stops(id),
  destination_stop_id  TEXT NOT NULL REFERENCES stops(id),
  data_source          TEXT NOT NULL,
  verification_status  TEXT NOT NULL DEFAULT 'unverified',
  last_verified_at     TEXT,
  status               TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running','reported_stopped','stopped')),
  created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS route_stops (
  route_id   TEXT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  seq        INTEGER NOT NULL,
  stop_id    TEXT NOT NULL REFERENCES stops(id),
  can_board  INTEGER NOT NULL DEFAULT 1,
  can_alight INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (route_id, seq)
);
CREATE INDEX IF NOT EXISTS idx_route_stops_stop ON route_stops(stop_id);

-- Display geometry between consecutive stops of a route (road-snapped where available).
-- Used for drawing only; connectivity always comes from route_stops.
CREATE TABLE IF NOT EXISTS segment_geometry (
  from_stop_id TEXT NOT NULL,
  to_stop_id   TEXT NOT NULL,
  coords       TEXT NOT NULL,         -- JSON [[lng,lat],...]
  meters       REAL NOT NULL,
  method       TEXT NOT NULL CHECK (method IN ('road_snapped','straight_line')),
  PRIMARY KEY (from_stop_id, to_stop_id)
);

-- Fare observations: append-only. The current fare is the latest non-rejected one.
CREATE TABLE IF NOT EXISTS fares (
  id                  INTEGER PRIMARY KEY,
  route_id            TEXT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  from_stop_id        TEXT,            -- NULL = applies to the full route
  to_stop_id          TEXT,
  amount_min          INTEGER NOT NULL, -- pesewas
  amount_max          INTEGER NOT NULL,
  currency            TEXT NOT NULL DEFAULT 'GHS',
  data_source         TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'unverified',
  observed_at         TEXT NOT NULL,
  submission_id       INTEGER,
  superseded          INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_fares_route ON fares(route_id);

-- Explicit walking links between stops (e.g. two sides of an interchange).
CREATE TABLE IF NOT EXISTS transfer_links (
  from_stop_id  TEXT NOT NULL REFERENCES stops(id),
  to_stop_id    TEXT NOT NULL REFERENCES stops(id),
  walk_minutes  REAL NOT NULL,
  notes         TEXT,
  data_source   TEXT NOT NULL,
  PRIMARY KEY (from_stop_id, to_stop_id)
);

CREATE TABLE IF NOT EXISTS submissions (
  id            INTEGER PRIMARY KEY,
  type          TEXT NOT NULL CHECK (type IN ('new_route','destination_change','fare_update','route_unavailable','still_running','boarding_point_moved')),
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','under_review','verified','rejected')),
  route_id      TEXT REFERENCES routes(id),
  stop_id       TEXT REFERENCES stops(id),
  payload       TEXT NOT NULL,   -- JSON, shape depends on type
  observed_when TEXT NOT NULL CHECK (observed_when IN ('today','this_week','earlier')),
  device_id     TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  reviewed_by   TEXT,
  review_note   TEXT,
  reviewed_at   TEXT
);
CREATE INDEX IF NOT EXISTS idx_sub_status ON submissions(status);
CREATE INDEX IF NOT EXISTS idx_sub_device ON submissions(device_id);

CREATE TABLE IF NOT EXISTS submission_events (
  id            INTEGER PRIMARY KEY,
  submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  status        TEXT NOT NULL,
  actor         TEXT NOT NULL,
  note          TEXT,
  at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS change_log (
  id            INTEGER PRIMARY KEY,
  entity_type   TEXT NOT NULL,
  entity_id     TEXT NOT NULL,
  field         TEXT NOT NULL,
  old_value     TEXT,
  new_value     TEXT,
  submission_id INTEGER REFERENCES submissions(id),
  changed_by    TEXT NOT NULL,
  changed_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_change_entity ON change_log(entity_type, entity_id);
`;

export type DB = DatabaseSync;

export function openDb(path: string = process.env.MATE_DB_PATH ?? DEFAULT_DB_PATH): DB {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(SCHEMA);
  return db;
}

/** Run fn inside a transaction; rolls back on throw. */
export function tx<T>(db: DB, fn: () => T): T {
  db.exec('BEGIN');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export type DataMode = 'development' | 'production';
export function dataMode(): DataMode {
  return process.env.MATE_DATA_MODE === 'production' ? 'production' : 'development';
}

/** SQL predicate excluding development fixtures in production mode. */
export function sourceFilter(alias: string, mode: DataMode = dataMode()): string {
  return mode === 'production' ? `${alias}.data_source <> 'dev_fixture'` : '1=1';
}
