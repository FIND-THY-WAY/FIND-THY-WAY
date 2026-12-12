import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.NODE_ENV = 'test';
import { buildServer } from '../src/server.ts';
import { openDb } from '../src/db.ts';
import { seed } from '../src/seed.ts';
import { Network } from '../src/network.ts';
import { plan } from '../src/planner.ts';

const KANESHIE = { lat: 5.5653, lng: -0.2370, label: 'Kaneshie Market' };
const DEVICE = { 'x-mate-device': 'test-device-0001' };
const VERIFIER = { authorization: 'Bearer mate-dev-verifier' };

function fresh() {
  const db = openDb(':memory:');
  return { db, app: buildServer(db) };
}

test('Kaneshie → 37 offers several genuinely different journeys', async () => {
  const { app } = fresh();
  const res = await app.inject({ method: 'POST', url: '/plan', payload: { from: KANESHIE, to: { placeId: '37-military-hospital' } } });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.ok(body.journeys.length >= 2, 'expected alternatives');
  const ids = new Set(body.journeys.map((j: any) => j.id));
  assert.equal(ids.size, body.journeys.length, 'journeys are unique');
  const viaCircle = body.journeys.find((j: any) => j.transferPoints.some((t: string) => t.startsWith('Circle')));
  assert.ok(viaCircle, 'a Circle change exists');
  // Circle has two sides; the change must include the explicit walking link.
  assert.ok(viaCircle.steps.some((s: any) => s.type === 'walk' && s.from.name.startsWith('Circle') && s.to.name.startsWith('Circle')));
  for (const j of body.journeys) {
    assert.equal(j.reliability.devFixture, true, 'fixture journeys are flagged');
    assert.ok(j.totalMinutes > 0);
    assert.ok(j.steps[0].type === 'walk' || j.steps[0].type === 'ride');
  }
});

test('legs served by several trotros are merged into one leg with options', async () => {
  const db = openDb(':memory:');
  seed(db);
  const net = new Network(db);
  // Circle (Ring Rd) → 37 Station is served by the 37, Madina and Accra Mall lines.
  const r = plan(net, { lat: 5.5712, lng: -0.2148, label: 'Circle' }, { lat: 5.5885, lng: -0.1852, label: '37' });
  const ride = r.journeys[0].steps.find((s) => s.type === 'ride');
  assert.ok(ride && ride.type === 'ride');
  assert.ok(ride.options.length >= 2, `expected multiple trotro options, got ${ride.options.map((o) => o.inscription)}`);
});

test('unknown fares are reported, never invented', async () => {
  const { app } = fresh();
  // Tema Station → 37 has no fare fixture.
  const res = await app.inject({ method: 'POST', url: '/plan', payload: { from: { lat: 5.5492, lng: -0.2058 }, to: { placeId: '37-military-hospital' } } });
  const j = res.json().journeys.find((x: any) => x.steps.some((s: any) => s.type === 'ride' && s.options.every((o: any) => o.inscription === '37')));
  assert.ok(j);
  assert.equal(j.fare.complete, false);
  assert.ok(j.fare.unknownLegs >= 1);
  assert.ok(!j.badges.includes('cheapest'));
});

test('explains when there are no stops near the destination', async () => {
  const { app } = fresh();
  const res = await app.inject({ method: 'POST', url: '/plan', payload: { from: KANESHIE, to: { placeId: 'labadi-beach' } } });
  const body = res.json();
  assert.equal(body.journeys.length, 0);
  assert.equal(body.reason, 'no_stops_near_destination');
  assert.ok(body.detail.nearestStop.meters > 1200);
});

test('production mode excludes development fixtures entirely', async () => {
  process.env.MATE_DATA_MODE = 'production';
  try {
    const db = openDb(':memory:');
    const app = buildServer(db);
    const res = await app.inject({ method: 'POST', url: '/plan', payload: { from: KANESHIE, to: { placeId: '37-military-hospital' } } });
    const body = res.json();
    assert.equal(body.journeys.length, 0);
    assert.equal(body.reason, 'no_stops_near_origin');
    const health = (await app.inject('/health')).json();
    assert.equal(health.counts.routes, 0);
  } finally {
    delete process.env.MATE_DATA_MODE;
  }
});

test('search understands local names, misspellings and terminology', async () => {
  const { app } = fresh();
  const circle = (await app.inject('/search?q=circle')).json();
  assert.equal(circle.places[0].id, 'circle');
  assert.equal(circle.places[0].matchedAlias, 'Circle');
  const typo = (await app.inject('/search?q=kanishie')).json();
  assert.equal(typo.places[0].id, 'kaneshie');
  const tema = (await app.inject('/search?q=tema%20stn')).json();
  assert.equal(tema.places[0].id, 'accra-central');
  const n37 = (await app.inject('/search?q=37')).json();
  assert.equal(n37.places[0].id, '37-military-hospital');
  assert.ok(n37.stops.some((s: any) => s.id === '37-stn'));
});

test('submission validation gives field-level, commuter-friendly errors', async () => {
  const { app } = fresh();
  const bad = await app.inject({ method: 'POST', url: '/submissions', headers: DEVICE, payload: { type: 'fare_update', routeId: 'kaneshie-circle', payload: { amount: 0 } } });
  assert.equal(bad.statusCode, 422);
  assert.match(bad.json().fields.amount, /fare/i);
  const noRoute = await app.inject({ method: 'POST', url: '/submissions', headers: DEVICE, payload: { type: 'still_running' } });
  assert.equal(noRoute.statusCode, 422);
  assert.ok(noRoute.json().fields.routeId);
});

test('fare update: pending does not change trusted data; verified does, with history', async () => {
  const { app } = fresh();
  const created = await app.inject({ method: 'POST', url: '/submissions', headers: DEVICE, payload: { type: 'fare_update', routeId: 'kaneshie-circle', observedWhen: 'today', payload: { amount: '8.50' } } });
  assert.equal(created.statusCode, 201);
  const sub = created.json();
  assert.equal(sub.status, 'pending');

  const before = (await app.inject('/routes/kaneshie-circle')).json();
  assert.equal(before.fare.min, 600, 'unverified report must not overwrite the fare');

  assert.equal((await app.inject({ method: 'POST', url: `/verify/submissions/${sub.id}/verify`, payload: {} })).statusCode, 401);
  const reviewed = await app.inject({ method: 'POST', url: `/verify/submissions/${sub.id}/review`, headers: VERIFIER, payload: {} });
  assert.equal(reviewed.json().status, 'under_review');
  const verified = await app.inject({ method: 'POST', url: `/verify/submissions/${sub.id}/verify`, headers: VERIFIER, payload: { note: 'Matches two other riders' } });
  assert.equal(verified.json().status, 'verified');
  assert.deepEqual(verified.json().events.map((e: any) => e.status), ['pending', 'under_review', 'verified']);

  const after = (await app.inject('/routes/kaneshie-circle')).json();
  assert.equal(after.fare.min, 850);
  assert.equal(after.fare.verificationStatus, 'verified');
  assert.equal(after.history[0].oldValue, '600-700');
  assert.equal(after.history[0].newValue, '850');

  const again = await app.inject({ method: 'POST', url: `/verify/submissions/${sub.id}/reject`, headers: VERIFIER, payload: { note: 'nope' } });
  assert.equal(again.statusCode, 409, 'a verified report cannot be rejected afterwards');
});

test('route stopped: once verified, the planner stops using it', async () => {
  const { app } = fresh();
  const s = (await app.inject({ method: 'POST', url: '/submissions', headers: DEVICE, payload: { type: 'route_unavailable', routeId: 'kaneshie-circle' } })).json();
  await app.inject({ method: 'POST', url: `/verify/submissions/${s.id}/verify`, headers: VERIFIER, payload: {} });
  const body = (await app.inject({ method: 'POST', url: '/plan', payload: { from: KANESHIE, to: { placeId: '37-military-hospital' } } })).json();
  for (const j of body.journeys) for (const st of j.steps) if (st.type === 'ride') assert.ok(st.options.every((o: any) => o.id !== 'kaneshie-circle'));
});

test('new route needs real stops before it can be verified', async () => {
  const { app } = fresh();
  const s = (await app.inject({ method: 'POST', url: '/submissions', headers: DEVICE, payload: { type: 'new_route', payload: { boardName: 'Lapaz', alightName: 'Osu', inscription: 'osu' } } })).json();
  assert.equal(s.status, 'pending');
  const fail = await app.inject({ method: 'POST', url: `/verify/submissions/${s.id}/verify`, headers: VERIFIER, payload: {} });
  assert.equal(fail.statusCode, 422);
  const ok = await app.inject({ method: 'POST', url: `/verify/submissions/${s.id}/verify`, headers: VERIFIER, payload: { resolution: { boardStopId: 'lapaz-stop', alightStopId: 'osu-stop' } } });
  assert.equal(ok.statusCode, 200);
  const route = (await app.inject(`/routes/community-${s.id}`)).json();
  assert.equal(route.inscription, 'OSU');
  assert.equal(route.dataSource, 'community');
});

test('my submissions are scoped to the device', async () => {
  const { app } = fresh();
  await app.inject({ method: 'POST', url: '/submissions', headers: DEVICE, payload: { type: 'still_running', routeId: 'circle-37' } });
  const mine = (await app.inject({ url: '/submissions/mine', headers: DEVICE })).json();
  const other = (await app.inject({ url: '/submissions/mine', headers: { 'x-mate-device': 'another-device-99' } })).json();
  assert.equal(mine.length, 1);
  assert.equal(other.length, 0);
});
