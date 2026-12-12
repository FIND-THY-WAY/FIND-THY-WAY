import { boundsOf, haversine, walkEstimate, WALK, type Bounds, type LatLng, type LngLat } from './geo.ts';
import type { Fare, Network, Route, Stop } from './network.ts';

/**
 * Journey planner for a schedule-less, informal network.
 *
 * Round-based multi-criteria search (McRAPTOR-style without timetables): round k allows
 * k trotro legs. Labels carry estimated minutes, walking metres, fare range and leg count;
 * Pareto dominance keeps genuinely different alternatives and nothing else.
 *
 * Every number produced here is an ESTIMATE and is labelled as such in the response.
 */
export const PLAN = {
  maxLegs: 3,
  /** 18 km/h average in Accra traffic */
  rideMetersPerMinute: 300,
  /** boarding/alighting at each intermediate stop */
  dwellMinutesPerStop: 0.75,
  /** trotros usually leave when full — an allowance, not a schedule */
  waitMinutes: 8,
  transferPenaltyMinutes: 3,
  bagSize: 8,
  maxResults: 5,
} as const;

export interface PlanEndpoint extends LatLng {
  label: string;
  placeId?: string;
}

interface WalkLeg { kind: 'walk'; fromStop: string | null; toStop: string | null; meters: number; minutes: number; linkNotes?: string | null }
interface RideLeg { kind: 'ride'; routeId: string; board: number; alight: number; minutes: number; waitMinutes: number; fare: Fare | null }
type Leg = WalkLeg | RideLeg;

interface Label {
  stopId: string;
  time: number;
  walk: number;
  fareMin: number;
  fareMax: number;
  fareUnknown: number;
  legs: number;
  leg: Leg;
  prev: Label | null;
}

const fareKey = (l: Pick<Label, 'fareUnknown' | 'fareMax'>) => (l.fareUnknown > 0 ? Infinity : l.fareMax);

function dominates(a: Label, b: Label): boolean {
  const le = a.time <= b.time && a.walk <= b.walk && a.legs <= b.legs && fareKey(a) <= fareKey(b);
  const lt = a.time < b.time || a.walk < b.walk || a.legs < b.legs || fareKey(a) < fareKey(b);
  return le && lt;
}

/**
 * Final-stage pruning with tolerance: an option that is at most 3 minutes faster but makes you
 * walk 900 m more is not a real alternative. Estimates are coarse, so we compare coarsely.
 */
function practicallyDominates(a: Label, b: Label): boolean {
  const noWorse = a.time <= b.time + 3 && a.walk <= b.walk + 50 && a.legs <= b.legs && fareKey(a) <= fareKey(b);
  const better = a.time < b.time - 3 || a.walk < b.walk - 150 || a.legs < b.legs || fareKey(a) < fareKey(b);
  return noWorse && better;
}

function insert(bags: Map<string, Label[]>, label: Label): boolean {
  const bag = bags.get(label.stopId) ?? [];
  for (const other of bag) {
    if (dominates(other, label)) return false;
    if (other.time === label.time && other.walk === label.walk && other.legs === label.legs && fareKey(other) === fareKey(label)) return false;
  }
  const kept = bag.filter((o) => !dominates(label, o));
  kept.push(label);
  kept.sort((x, y) => x.time - y.time);
  bags.set(label.stopId, kept.slice(0, PLAN.bagSize));
  return kept.indexOf(label) < PLAN.bagSize;
}

function chainHas(label: Label | null, pred: (l: Label) => boolean): boolean {
  for (let l = label; l; l = l.prev) if (pred(l)) return true;
  return false;
}

export type NoJourneyReason = 'already_there' | 'no_stops_near_origin' | 'no_stops_near_destination' | 'no_connection';

export interface PlanResult {
  journeys: Journey[];
  reason?: NoJourneyReason;
  detail?: { nearestStop?: { name: string; meters: number } };
  assumptions: typeof PLAN & { walkMetersPerMinute: number; walkDetour: number };
  dataMode: string;
}

export function plan(net: Network, from: PlanEndpoint, to: PlanEndpoint): PlanResult {
  const base = { assumptions: { ...PLAN, walkMetersPerMinute: WALK.metersPerMinute, walkDetour: WALK.detour }, dataMode: net.mode };
  const direct = walkEstimate(from, to);
  if (haversine(from, to) < 150) return { ...base, journeys: [], reason: 'already_there' };

  const access = net.stopsNear(from, WALK.maxAccessMeters);
  const egress = net.stopsNear(to, WALK.maxAccessMeters);
  const walkOnly = direct.meters <= WALK.maxAccessMeters * WALK.detour ? [walkJourney(from, to, direct)] : [];

  if (!access.length) {
    const n = net.nearestStop(from);
    return { ...base, journeys: walkOnly, reason: walkOnly.length ? undefined : 'no_stops_near_origin', detail: n ? { nearestStop: { name: n.stop.name, meters: Math.round(n.meters) } } : undefined };
  }
  if (!egress.length) {
    const n = net.nearestStop(to);
    return { ...base, journeys: walkOnly, reason: walkOnly.length ? undefined : 'no_stops_near_destination', detail: n ? { nearestStop: { name: n.stop.name, meters: Math.round(n.meters) } } : undefined };
  }

  const bags = new Map<string, Label[]>();
  let marked = new Set<string>();
  for (const { stop } of access) {
    const w = walkEstimate(from, stop);
    const l: Label = { stopId: stop.id, time: w.minutes, walk: w.meters, fareMin: 0, fareMax: 0, fareUnknown: 0, legs: 0, prev: null,
      leg: { kind: 'walk', fromStop: null, toStop: stop.id, meters: w.meters, minutes: w.minutes } };
    if (insert(bags, l)) marked.add(stop.id);
  }

  for (let k = 1; k <= PLAN.maxLegs; k++) {
    const reached = new Set<string>();
    for (const stopId of marked) {
      for (const label of [...(bags.get(stopId) ?? [])]) {
        if (label.legs !== k - 1) continue;
        for (const { routeId, seq } of net.routesByStop.get(stopId) ?? []) {
          const route = net.routes.get(routeId)!;
          if (!route.stops[seq].canBoard) continue;
          if (chainHas(label, (l) => l.leg.kind === 'ride' && l.leg.routeId === routeId)) continue;
          for (let j = seq + 1; j < route.stops.length; j++) {
            const target = route.stops[j];
            if (!target.canAlight) continue;
            if (chainHas(label, (l) => l.stopId === target.stopId)) continue; // no loops
            const meters = route.cumMeters[j] - route.cumMeters[seq];
            const minutes = meters / PLAN.rideMetersPerMinute + (j - seq - 1) * PLAN.dwellMinutesPerStop;
            const wait = PLAN.waitMinutes + (k > 1 ? PLAN.transferPenaltyMinutes : 0);
            const fare = net.fareFor(routeId, route.stops[seq].stopId, target.stopId);
            const next: Label = {
              stopId: target.stopId,
              time: label.time + wait + minutes,
              walk: label.walk,
              fareMin: label.fareMin + (fare?.min ?? 0),
              fareMax: label.fareMax + (fare?.max ?? 0),
              fareUnknown: label.fareUnknown + (fare ? 0 : 1),
              legs: k,
              prev: label,
              leg: { kind: 'ride', routeId, board: seq, alight: j, minutes, waitMinutes: wait, fare },
            };
            if (insert(bags, next)) reached.add(target.stopId);
          }
        }
      }
    }
    // One walking hop between nearby stops (explicit links first, then proximity — flagged as estimated).
    const walked = new Set<string>();
    for (const stopId of reached) {
      const s = net.stops.get(stopId)!;
      const explicit = net.links.get(stopId) ?? [];
      const nearby = net.stopsNear(s, WALK.maxTransferMeters).filter((n) => n.stop.id !== stopId && !explicit.some((e) => e.to === n.stop.id));
      const hops = [
        ...explicit.map((e) => ({ to: e.to, minutes: e.minutes, meters: e.minutes * WALK.metersPerMinute, notes: e.notes })),
        ...nearby.map((n) => {
          const w = walkEstimate(s, n.stop);
          return { to: n.stop.id, minutes: w.minutes, meters: w.meters, notes: null };
        }),
      ];
      for (const label of [...(bags.get(stopId) ?? [])]) {
        if (label.legs !== k || label.leg.kind !== 'ride') continue;
        for (const h of hops) {
          if (chainHas(label, (l) => l.stopId === h.to)) continue;
          const next: Label = { ...label, stopId: h.to, time: label.time + h.minutes, walk: label.walk + h.meters, prev: label,
            leg: { kind: 'walk', fromStop: stopId, toStop: h.to, meters: h.meters, minutes: h.minutes, linkNotes: h.notes } };
          if (insert(bags, next)) walked.add(h.to);
        }
      }
    }
    marked = new Set([...reached, ...walked]);
    if (!marked.size) break;
  }

  // Close each candidate with the walk to the destination.
  const finals: Label[] = [];
  for (const { stop } of egress) {
    const w = walkEstimate(stop, to);
    for (const label of bags.get(stop.id) ?? []) {
      if (label.legs === 0) continue;
      finals.push({ ...label, stopId: '__dest', time: label.time + w.minutes, walk: label.walk + w.meters, prev: label,
        leg: { kind: 'walk', fromStop: stop.id, toStop: null, meters: w.meters, minutes: w.minutes } });
    }
  }
  const pareto = finals.filter((a) => !finals.some((b) => b !== a && (dominates(b, a) || practicallyDominates(b, a))));
  const best = Math.min(...pareto.map((l) => l.time));
  const sane = pareto.filter((l) => l.time <= best * 1.6 + 10);

  // More trotros AND a worse overall cost is never a useful alternative.
  const cost = (l: Label) => l.time + 10 * Math.max(0, l.legs - 1) + l.walk / 100;
  const practical = sane.filter((b) => !sane.some((a) => a !== b && a.legs < b.legs && cost(a) < cost(b)));

  let journeys = mergeEquivalent(practical.map((l) => buildJourney(net, from, to, l)));
  journeys.push(...walkOnly.filter((w) => w.totalMinutes <= best * 1.2));
  journeys.sort((a, b) => a.totalMinutes - b.totalMinutes);
  journeys = journeys.slice(0, PLAN.maxResults);
  assignBadges(journeys);

  if (!journeys.length) return { ...base, journeys, reason: 'no_connection' };
  return { ...base, journeys };
}

/* ------------------------------------------------------------------ output shape */

export interface StopRef { id: string; name: string; lat: number; lng: number; kind: string; boardingNotes: string | null; verificationStatus: string; lastVerifiedAt: string | null }
export interface PointRef { name: string; lat: number; lng: number }
export interface RouteOption {
  id: string;
  inscription: string;
  mateCall: string | null;
  status: string;
  verificationStatus: string;
  lastVerifiedAt: string | null;
  dataSource: string;
  fare: Fare | null;
}
export type Step =
  | { type: 'walk'; from: PointRef; to: PointRef; meters: number; minutes: number; estimated: true; notes?: string | null; geometry: LngLat[] }
  | { type: 'ride'; board: StopRef; alight: StopRef; options: RouteOption[]; stopsCount: number; intermediateStops: string[]; path: PointRef[]; minutes: number; waitMinutes: number; meters: number; geometry: LngLat[] };

export type Badge = 'fastest' | 'fewest_transfers' | 'cheapest' | 'least_walking';

export interface Journey {
  id: string;
  totalMinutes: number;
  walkMeters: number;
  transfers: number;
  rides: number;
  fare: { min: number; max: number; currency: 'GHS'; complete: boolean; unknownLegs: number; partialTripLegs: number };
  badges: Badge[];
  reliability: { worstStatus: string; oldestVerifiedAt: string | null; neverVerifiedLegs: number; devFixture: boolean; reportedStopped: boolean };
  transferPoints: string[];
  steps: Step[];
  bounds: Bounds;
}

const stopRef = (s: Stop): StopRef => ({ id: s.id, name: s.name, lat: s.lat, lng: s.lng, kind: s.kind, boardingNotes: s.boardingNotes, verificationStatus: s.verificationStatus, lastVerifiedAt: s.lastVerifiedAt });
const optionOf = (r: Route, fare: Fare | null): RouteOption => ({ id: r.id, inscription: r.inscription, mateCall: r.mateCall, status: r.status, verificationStatus: r.verificationStatus, lastVerifiedAt: r.lastVerifiedAt, dataSource: r.dataSource, fare });

function walkJourney(from: PlanEndpoint, to: PlanEndpoint, w: { meters: number; minutes: number }): Journey {
  const geometry: LngLat[] = [[from.lng, from.lat], [to.lng, to.lat]];
  return {
    id: 'walk', totalMinutes: w.minutes, walkMeters: w.meters, transfers: 0, rides: 0,
    fare: { min: 0, max: 0, currency: 'GHS', complete: true, unknownLegs: 0, partialTripLegs: 0 },
    badges: [], reliability: { worstStatus: 'verified', oldestVerifiedAt: null, neverVerifiedLegs: 0, devFixture: false, reportedStopped: false },
    transferPoints: [],
    steps: [{ type: 'walk', from: { name: from.label, lat: from.lat, lng: from.lng }, to: { name: to.label, lat: to.lat, lng: to.lng }, meters: w.meters, minutes: w.minutes, estimated: true, geometry }],
    bounds: boundsOf(geometry),
  };
}

const STATUS_RANK: Record<string, number> = { verified: 2, community_confirmed: 1, unverified: 0 };

function buildJourney(net: Network, from: PlanEndpoint, to: PlanEndpoint, last: Label): Journey {
  const legs: Leg[] = [];
  for (let l: Label | null = last; l; l = l.prev) legs.unshift(l.leg);

  const point = (stopId: string | null, end: PlanEndpoint): PointRef => {
    if (!stopId) return { name: end.label, lat: end.lat, lng: end.lng };
    const s = net.stops.get(stopId)!;
    return { name: s.name, lat: s.lat, lng: s.lng };
  };

  const steps: Step[] = [];
  for (const leg of legs) {
    if (leg.kind === 'walk') {
      const a = point(leg.fromStop, from);
      const b = point(leg.toStop, to);
      const prev = steps[steps.length - 1];
      if (prev?.type === 'walk') {
        // merge consecutive walks
        prev.to = b; prev.meters += leg.meters; prev.minutes += leg.minutes; prev.geometry.push([b.lng, b.lat]);
        prev.notes = prev.notes ?? leg.linkNotes ?? null;
        continue;
      }
      if (leg.meters < 15) continue;
      steps.push({ type: 'walk', from: a, to: b, meters: leg.meters, minutes: leg.minutes, estimated: true, notes: leg.linkNotes ?? null, geometry: [[a.lng, a.lat], [b.lng, b.lat]] });
    } else {
      const route = net.routes.get(leg.routeId)!;
      const board = net.stops.get(route.stops[leg.board].stopId)!;
      const alight = net.stops.get(route.stops[leg.alight].stopId)!;
      // Every trotro line that runs board → alight is a valid choice for this leg ("look for 37 or MADINA").
      const options = [optionOf(route, leg.fare)];
      for (const { routeId, seq } of net.routesByStop.get(board.id) ?? []) {
        if (routeId === route.id) continue;
        const other = net.routes.get(routeId)!;
        if (!other.stops[seq].canBoard) continue;
        const j = other.stops.findIndex((s, i) => i > seq && s.stopId === alight.id && s.canAlight);
        if (j > 0) options.push(optionOf(other, net.fareFor(other.id, board.id, alight.id)));
      }
      steps.push({
        type: 'ride', board: stopRef(board), alight: stopRef(alight), options,
        stopsCount: leg.alight - leg.board,
        intermediateStops: route.stops.slice(leg.board + 1, leg.alight).map((s) => net.stops.get(s.stopId)!.name),
        path: route.stops.slice(leg.board, leg.alight + 1).map((s) => { const st = net.stops.get(s.stopId)!; return { name: st.name, lat: st.lat, lng: st.lng }; }),
        minutes: leg.minutes, waitMinutes: leg.waitMinutes,
        meters: route.cumMeters[leg.alight] - route.cumMeters[leg.board],
        geometry: net.routeCoords(route, leg.board, leg.alight),
      });
    }
  }

  const rides = steps.filter((s): s is Extract<Step, { type: 'ride' }> => s.type === 'ride');
  const routes = rides.map((r) => net.routes.get(r.options[0].id)!);
  const verifiedDates = routes.map((r) => r.lastVerifiedAt);
  const all = steps.flatMap((s) => s.geometry);

  return {
    id: rides.map((r) => `${r.board.id}~${r.alight.id}`).join('|'),
    totalMinutes: last.time,
    walkMeters: last.walk,
    transfers: Math.max(0, rides.length - 1),
    rides: rides.length,
    fare: {
      min: last.fareMin, max: last.fareMax, currency: 'GHS',
      complete: last.fareUnknown === 0, unknownLegs: last.fareUnknown,
      partialTripLegs: rides.filter((r) => r.options[0].fare?.partialTrip).length,
    },
    badges: [],
    reliability: {
      worstStatus: routes.reduce((w, r) => (STATUS_RANK[r.verificationStatus] < STATUS_RANK[w] ? r.verificationStatus : w), 'verified'),
      oldestVerifiedAt: verifiedDates.includes(null) ? null : verifiedDates.sort()[0] ?? null,
      neverVerifiedLegs: verifiedDates.filter((d) => d === null).length,
      devFixture: routes.some((r) => r.dataSource === 'dev_fixture'),
      reportedStopped: routes.some((r) => r.status === 'reported_stopped'),
    },
    transferPoints: rides.slice(0, -1).map((r) => r.alight.name),
    steps,
    bounds: boundsOf(all),
  };
}

/** Same board/alight stops ⇒ same journey; collect every trotro that serves each leg. */
function mergeEquivalent(journeys: Journey[]): Journey[] {
  const byId = new Map<string, Journey>();
  for (const j of journeys) {
    const existing = byId.get(j.id);
    if (!existing) { byId.set(j.id, j); continue; }
    const keep = j.totalMinutes < existing.totalMinutes ? j : existing;
    const other = keep === j ? existing : j;
    keep.steps.forEach((s, i) => {
      const o = other.steps[i];
      if (s.type === 'ride' && o?.type === 'ride') {
        for (const opt of o.options) if (!s.options.some((x) => x.id === opt.id)) s.options.push(opt);
      }
    });
    byId.set(j.id, keep);
  }
  return [...byId.values()];
}

function assignBadges(js: Journey[]) {
  if (js.length < 2) return;
  const award = (badge: Badge, value: (j: Journey) => number, eligible: (j: Journey) => boolean = () => true) => {
    const pool = js.filter(eligible);
    if (pool.length < 2 || pool.length !== js.length) return; // only claim it when every option is comparable
    const min = Math.min(...pool.map(value));
    const winners = pool.filter((j) => value(j) === min);
    if (winners.length === 1) winners[0].badges.push(badge);
  };
  award('fastest', (j) => Math.round(j.totalMinutes));
  award('fewest_transfers', (j) => j.transfers);
  award('cheapest', (j) => j.fare.max, (j) => j.fare.complete);
  award('least_walking', (j) => Math.round(j.walkMeters / 50));
}
