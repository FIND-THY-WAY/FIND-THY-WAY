import { dataMode, type DataMode, type DB } from './db.ts';
import { haversine, type LngLat } from './geo.ts';

export interface Stop {
  id: string;
  name: string;
  kind: 'terminal' | 'roadside';
  lat: number;
  lng: number;
  placeId: string | null;
  boardingNotes: string | null;
  dataSource: string;
  verificationStatus: string;
  lastVerifiedAt: string | null;
}

export interface Fare {
  min: number;
  max: number;
  currency: string;
  /** true when this is a full-route fare applied to a shorter trip */
  partialTrip: boolean;
  dataSource: string;
  verificationStatus: string;
  observedAt: string;
}

export interface Route {
  id: string;
  inscription: string;
  mateCall: string | null;
  status: 'running' | 'reported_stopped' | 'stopped';
  dataSource: string;
  verificationStatus: string;
  lastVerifiedAt: string | null;
  stops: Array<{ stopId: string; canBoard: boolean; canAlight: boolean }>;
  /** cumulative display metres along the route, index-aligned with stops */
  cumMeters: number[];
}

interface FareRow {
  route_id: string;
  from_stop_id: string | null;
  to_stop_id: string | null;
  amount_min: number;
  amount_max: number;
  currency: string;
  data_source: string;
  verification_status: string;
  observed_at: string;
}

/**
 * In-memory snapshot of the trotro graph. Rebuilt whenever a verified change is applied.
 * Small enough for a city (thousands of stops); swap to a persistent index if it grows.
 */
export class Network {
  stops = new Map<string, Stop>();
  routes = new Map<string, Route>();
  routesByStop = new Map<string, Array<{ routeId: string; seq: number }>>();
  segments = new Map<string, { coords: LngLat[]; meters: number; method: string }>();
  links = new Map<string, Array<{ to: string; minutes: number; notes: string | null }>>();
  private fares = new Map<string, FareRow[]>();
  readonly mode: DataMode;
  readonly builtAt = new Date().toISOString();

  constructor(db: DB, mode: DataMode = dataMode()) {
    this.mode = mode;
    const prod = mode === 'production';
    const src = (col = 'data_source') => (prod ? `AND ${col} <> 'dev_fixture'` : '');

    for (const r of db.prepare(`SELECT * FROM stops WHERE active = 1 ${src()}`).all() as any[]) {
      this.stops.set(r.id, {
        id: r.id, name: r.name, kind: r.kind, lat: r.lat, lng: r.lng, placeId: r.place_id,
        boardingNotes: r.boarding_notes, dataSource: r.data_source,
        verificationStatus: r.verification_status, lastVerifiedAt: r.last_verified_at,
      });
    }
    for (const g of db.prepare('SELECT * FROM segment_geometry').all() as any[]) {
      this.segments.set(`${g.from_stop_id}>${g.to_stop_id}`, { coords: JSON.parse(g.coords), meters: g.meters, method: g.method });
    }
    const rs = db.prepare('SELECT * FROM route_stops ORDER BY route_id, seq').all() as any[];
    const byRoute = new Map<string, any[]>();
    for (const row of rs) (byRoute.get(row.route_id) ?? byRoute.set(row.route_id, []).get(row.route_id)!).push(row);

    for (const r of db.prepare(`SELECT * FROM routes WHERE status <> 'stopped' ${src()}`).all() as any[]) {
      const seq = (byRoute.get(r.id) ?? []).filter((x) => this.stops.has(x.stop_id));
      if (seq.length < 2) continue;
      const cum = [0];
      for (let i = 1; i < seq.length; i++) cum.push(cum[i - 1] + this.segmentMeters(seq[i - 1].stop_id, seq[i].stop_id));
      const route: Route = {
        id: r.id, inscription: r.inscription, mateCall: r.mate_call, status: r.status,
        dataSource: r.data_source, verificationStatus: r.verification_status, lastVerifiedAt: r.last_verified_at,
        stops: seq.map((x) => ({ stopId: x.stop_id, canBoard: !!x.can_board, canAlight: !!x.can_alight })),
        cumMeters: cum,
      };
      this.routes.set(r.id, route);
      route.stops.forEach((s, i) => {
        const list = this.routesByStop.get(s.stopId) ?? [];
        list.push({ routeId: r.id, seq: i });
        this.routesByStop.set(s.stopId, list);
      });
    }
    for (const l of db.prepare(`SELECT * FROM transfer_links WHERE 1=1 ${src()}`).all() as any[]) {
      if (!this.stops.has(l.from_stop_id) || !this.stops.has(l.to_stop_id)) continue;
      const list = this.links.get(l.from_stop_id) ?? [];
      list.push({ to: l.to_stop_id, minutes: l.walk_minutes, notes: l.notes });
      this.links.set(l.from_stop_id, list);
    }
    const fareRows = db
      .prepare(
        `SELECT * FROM fares WHERE superseded = 0 AND verification_status <> 'rejected' ${src()} ORDER BY observed_at DESC, id DESC`,
      )
      .all() as unknown as FareRow[];
    for (const f of fareRows) (this.fares.get(f.route_id) ?? this.fares.set(f.route_id, []).get(f.route_id)!).push(f);
  }

  /** Distance used for time estimates: the drawn path, capped at 1.5× the straight distance. */
  segmentMeters(a: string, b: string): number {
    const straight = haversine(this.stops.get(a)!, this.stops.get(b)!);
    const seg = this.segments.get(`${a}>${b}`);
    if (!seg || seg.meters <= 0) return straight * 1.3;
    return Math.min(seg.meters, straight * 1.5);
  }

  segmentCoords(a: string, b: string): LngLat[] {
    const seg = this.segments.get(`${a}>${b}`);
    if (seg) return seg.coords;
    const sa = this.stops.get(a)!;
    const sb = this.stops.get(b)!;
    return [[sa.lng, sa.lat], [sb.lng, sb.lat]];
  }

  routeCoords(route: Route, from = 0, to = route.stops.length - 1): LngLat[] {
    const out: LngLat[] = [];
    for (let i = from + 1; i <= to; i++) {
      const c = this.segmentCoords(route.stops[i - 1].stopId, route.stops[i].stopId);
      out.push(...(out.length ? c.slice(1) : c));
    }
    return out;
  }

  /** Latest fare observation for this exact trip, else the full-route fare (flagged partialTrip). */
  fareFor(routeId: string, fromStop: string, toStop: string): Fare | null {
    const rows = this.fares.get(routeId);
    if (!rows?.length) return null;
    const route = this.routes.get(routeId)!;
    const exact = rows.find((f) => f.from_stop_id === fromStop && f.to_stop_id === toStop);
    const full = rows.find((f) => f.from_stop_id === null && f.to_stop_id === null);
    const row = exact ?? full;
    if (!row) return null;
    const isFullTrip = fromStop === route.stops[0].stopId && toStop === route.stops[route.stops.length - 1].stopId;
    return {
      min: row.amount_min, max: row.amount_max, currency: row.currency,
      partialTrip: !exact && !isFullTrip,
      dataSource: row.data_source, verificationStatus: row.verification_status, observedAt: row.observed_at,
    };
  }

  stopsNear(p: { lat: number; lng: number }, radius: number) {
    const out: Array<{ stop: Stop; meters: number }> = [];
    for (const s of this.stops.values()) {
      const m = haversine(p, s);
      if (m <= radius) out.push({ stop: s, meters: m });
    }
    return out.sort((a, b) => a.meters - b.meters);
  }

  nearestStop(p: { lat: number; lng: number }) {
    let best: { stop: Stop; meters: number } | null = null;
    for (const s of this.stops.values()) {
      const m = haversine(p, s);
      if (!best || m < best.meters) best = { stop: s, meters: m };
    }
    return best;
  }
}
