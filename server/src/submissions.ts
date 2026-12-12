import { tx, type DB } from './db.ts';

export const SUBMISSION_TYPES = ['new_route', 'destination_change', 'fare_update', 'route_unavailable', 'still_running', 'boarding_point_moved'] as const;
export type SubmissionType = (typeof SUBMISSION_TYPES)[number];
export const STATUSES = ['pending', 'under_review', 'verified', 'rejected'] as const;
export type SubmissionStatus = (typeof STATUSES)[number];
const WHEN = ['today', 'this_week', 'earlier'] as const;

export class ValidationError extends Error {
  fields: Record<string, string>;
  constructor(fields: Record<string, string>) {
    super('validation');
    this.fields = fields;
  }
}
export class NotFoundError extends Error {}
export class ConflictError extends Error {}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);

interface Input {
  type?: unknown;
  observedWhen?: unknown;
  routeId?: unknown;
  stopId?: unknown;
  payload?: Record<string, unknown>;
}

/** Validates and normalises a submission. Messages are written for commuters, not developers. */
export function validateSubmission(db: DB, input: Input) {
  const f: Record<string, string> = {};
  const type = str(input.type) as SubmissionType;
  if (!SUBMISSION_TYPES.includes(type)) f.type = 'Choose what changed.';
  const observedWhen = str(input.observedWhen) || 'today';
  if (!WHEN.includes(observedWhen as (typeof WHEN)[number])) f.observedWhen = 'Tell us when you saw this.';
  const p = input.payload ?? {};
  const routeId = str(input.routeId) || null;
  const stopId = str(input.stopId) || null;
  const routeExists = (id: string | null) => !!id && !!db.prepare('SELECT 1 FROM routes WHERE id = ?').get(id);
  const stopExists = (id: string | null) => !!id && !!db.prepare('SELECT 1 FROM stops WHERE id = ?').get(id);
  const payload: Record<string, unknown> = {};
  const details = str(p.details);
  if (details.length > 500) f.details = 'Please keep details under 500 characters.';
  if (details) payload.details = details;

  const needsRoute = ['destination_change', 'fare_update', 'route_unavailable', 'still_running'].includes(type);
  if (needsRoute && !routeExists(routeId)) f.routeId = 'Pick the trotro this is about.';

  switch (type) {
    case 'fare_update': {
      const amount = num(p.amount);
      if (!Number.isFinite(amount) || amount <= 0) f.amount = 'Enter the fare you paid, e.g. 7.50.';
      else if (amount > 200) f.amount = 'That looks too high for a trotro fare. Check the amount.';
      else if (Math.round(amount * 100) % 10 !== 0) f.amount = 'Fares are usually in 10-pesewa steps, e.g. 7.50.';
      else payload.amountPesewas = Math.round(amount * 100);
      for (const k of ['boardStopId', 'alightStopId'] as const) {
        const v = str(p[k]);
        if (v && !stopExists(v)) f[k] = 'Unknown stop.';
        else if (v) payload[k] = v;
      }
      break;
    }
    case 'destination_change': {
      const ins = str(p.newInscription);
      if (ins.length < 2 || ins.length > 40) f.newInscription = 'Write the new destination shown on the trotro (2–40 letters).';
      else payload.newInscription = ins.toUpperCase();
      break;
    }
    case 'boarding_point_moved': {
      if (!stopExists(stopId)) f.stopId = 'Pick the boarding point that moved.';
      const desc = str(p.description);
      if (desc.length < 5) f.description = 'Describe where to board now, e.g. "opposite the Shell station".';
      else if (desc.length > 280) f.description = 'Please keep this under 280 characters.';
      else payload.description = desc;
      const lat = num(p.lat), lng = num(p.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        if (lat < 4.5 || lat > 11.5 || lng < -3.5 || lng > 1.5) f.location = 'That location is outside Ghana.';
        else { payload.lat = lat; payload.lng = lng; }
      }
      break;
    }
    case 'new_route': {
      for (const end of ['board', 'alight'] as const) {
        const id = str(p[`${end}StopId`]);
        const name = str(p[`${end}Name`]);
        if (id) {
          if (!stopExists(id)) f[`${end}StopId`] = 'Unknown stop.';
          else payload[`${end}StopId`] = id;
        } else if (name.length >= 2 && name.length <= 80) payload[`${end}Name`] = name;
        else f[`${end}StopId`] = end === 'board' ? 'Where do you board?' : 'Where does it go to?';
      }
      const ins = str(p.inscription);
      if (ins.length < 2 || ins.length > 40) f.inscription = 'What does the trotro show or the mate call out?';
      else payload.inscription = ins.toUpperCase();
      const amount = num(p.amount);
      if (str(p.amount) || typeof p.amount === 'number') {
        if (!Number.isFinite(amount) || amount <= 0 || amount > 200) f.amount = 'Enter a fare between 0.10 and 200, or leave it empty.';
        else payload.amountPesewas = Math.round(amount * 100);
      }
      break;
    }
    case 'route_unavailable':
    case 'still_running':
      break;
  }
  if (Object.keys(f).length) throw new ValidationError(f);
  return { type, observedWhen, routeId: needsRoute ? routeId : type === 'new_route' ? null : routeId, stopId, payload };
}

export function createSubmission(db: DB, deviceId: string, input: Input) {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(deviceId)) throw new ValidationError({ device: 'Missing device id.' });
  const recent = db.prepare(`SELECT COUNT(*) AS n FROM submissions WHERE device_id = ? AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day')`).get(deviceId) as { n: number };
  if (recent.n >= 30) throw new ValidationError({ rate: 'You have sent many reports today. Please try again tomorrow.' });
  const v = validateSubmission(db, input);
  return tx(db, () => {
    const r = db
      .prepare('INSERT INTO submissions (type, route_id, stop_id, payload, observed_when, device_id) VALUES (?,?,?,?,?,?)')
      .run(v.type, v.routeId, v.stopId, JSON.stringify(v.payload), v.observedWhen, deviceId);
    const id = Number(r.lastInsertRowid);
    db.prepare('INSERT INTO submission_events (submission_id, status, actor) VALUES (?,?,?)').run(id, 'pending', 'commuter');
    return getSubmission(db, id)!;
  });
}

export function getSubmission(db: DB, id: number) {
  const row = db
    .prepare(
      `SELECT s.*, r.inscription AS route_inscription, ro.name AS route_from, rd.name AS route_to, st.name AS stop_name
         FROM submissions s
         LEFT JOIN routes r ON r.id = s.route_id
         LEFT JOIN stops ro ON ro.id = r.origin_stop_id
         LEFT JOIN stops rd ON rd.id = r.destination_stop_id
         LEFT JOIN stops st ON st.id = s.stop_id
        WHERE s.id = ?`,
    )
    .get(id) as any;
  if (!row) return null;
  const events = db.prepare('SELECT status, actor, note, at FROM submission_events WHERE submission_id = ? ORDER BY id').all(id);
  return {
    id: row.id, type: row.type, status: row.status, observedWhen: row.observed_when,
    routeId: row.route_id, stopId: row.stop_id,
    routeLabel: row.route_id ? `${row.route_from} → ${row.route_to}` : null,
    routeInscription: row.route_inscription, stopName: row.stop_name,
    payload: JSON.parse(row.payload), createdAt: row.created_at,
    reviewNote: row.review_note, reviewedAt: row.reviewed_at,
    events,
  };
}

export function listSubmissions(db: DB, filter: { deviceId?: string; status?: string; limit?: number }) {
  const where: string[] = [];
  const args: string[] = [];
  if (filter.deviceId) { where.push('device_id = ?'); args.push(filter.deviceId); }
  if (filter.status && STATUSES.includes(filter.status as SubmissionStatus)) { where.push('status = ?'); args.push(filter.status); }
  const sql = `SELECT id FROM submissions ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC, id DESC LIMIT ${Math.min(filter.limit ?? 50, 200)}`;
  return (db.prepare(sql).all(...args) as Array<{ id: number }>).map((r) => getSubmission(db, r.id)!);
}

/** Commuter confirmations in the last 30 days (unverified signal, shown as such). */
export function recentConfirmations(db: DB, routeId: string) {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS n, MAX(created_at) AS latest FROM submissions
        WHERE route_id = ? AND type = 'still_running' AND status <> 'rejected'
          AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days')`,
    )
    .get(routeId) as { n: number; latest: string | null };
  return { count: row.n, latest: row.latest };
}

/* ------------------------------------------------------------------ verification */

function log(db: DB, entity: string, id: string, field: string, oldV: unknown, newV: unknown, subId: number | null, by: string) {
  db.prepare('INSERT INTO change_log (entity_type, entity_id, field, old_value, new_value, submission_id, changed_by) VALUES (?,?,?,?,?,?,?)')
    .run(entity, id, field, oldV == null ? null : String(oldV), newV == null ? null : String(newV), subId, by);
}

function transition(db: DB, id: number, to: SubmissionStatus, verifier: string, note: string | null) {
  const sub = db.prepare('SELECT status FROM submissions WHERE id = ?').get(id) as { status: SubmissionStatus } | undefined;
  if (!sub) throw new NotFoundError('submission');
  const allowed: Record<SubmissionStatus, SubmissionStatus[]> = {
    pending: ['under_review', 'verified', 'rejected'],
    under_review: ['verified', 'rejected', 'pending'],
    verified: [],
    rejected: [],
  };
  if (!allowed[sub.status].includes(to)) throw new ConflictError(`Cannot move a ${sub.status} report to ${to}.`);
  const reviewed = to === 'verified' || to === 'rejected';
  db.prepare(`UPDATE submissions SET status = ?, reviewed_by = COALESCE(?, reviewed_by), review_note = COALESCE(?, review_note), reviewed_at = CASE WHEN ? THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE reviewed_at END WHERE id = ?`)
    .run(to, verifier, note, reviewed ? 1 : 0, id);
  db.prepare('INSERT INTO submission_events (submission_id, status, actor, note) VALUES (?,?,?,?)').run(id, to, `verifier:${verifier}`, note);
}

export function startReview(db: DB, id: number, verifier: string) {
  tx(db, () => transition(db, id, 'under_review', verifier, null));
  return getSubmission(db, id)!;
}

export function reject(db: DB, id: number, verifier: string, note: string) {
  if (str(note).length < 3) throw new ValidationError({ note: 'Give the commuter a short reason.' });
  tx(db, () => transition(db, id, 'rejected', verifier, str(note)));
  return getSubmission(db, id)!;
}

/**
 * Verifying applies the change to trusted data, inside one transaction, with history.
 * `resolution` lets the verifier fill gaps (e.g. map a free-text stop name to a real stop).
 */
export function verify(db: DB, id: number, verifier: string, note: string | null, resolution: Record<string, unknown> = {}) {
  tx(db, () => {
    const s = db.prepare('SELECT * FROM submissions WHERE id = ?').get(id) as any;
    if (!s) throw new NotFoundError('submission');
    const p = JSON.parse(s.payload);
    const now = new Date().toISOString();
    const route = s.route_id ? (db.prepare('SELECT * FROM routes WHERE id = ?').get(s.route_id) as any) : null;

    switch (s.type as SubmissionType) {
      case 'fare_update': {
        const from = p.boardStopId ?? null;
        const to = p.alightStopId ?? null;
        const old = db
          .prepare(`SELECT id, amount_min, amount_max FROM fares WHERE route_id = ? AND superseded = 0 AND from_stop_id IS ? AND to_stop_id IS ? ORDER BY observed_at DESC LIMIT 1`)
          .get(s.route_id, from, to) as any;
        db.prepare(`UPDATE fares SET superseded = 1 WHERE route_id = ? AND superseded = 0 AND from_stop_id IS ? AND to_stop_id IS ?`).run(s.route_id, from, to);
        db.prepare(`INSERT INTO fares (route_id, from_stop_id, to_stop_id, amount_min, amount_max, data_source, verification_status, observed_at, submission_id) VALUES (?,?,?,?,?, 'community', 'verified', ?, ?)`)
          .run(s.route_id, from, to, p.amountPesewas, p.amountPesewas, s.created_at, id);
        log(db, 'route', s.route_id, `fare${from ? `:${from}>${to}` : ''}`, old ? `${old.amount_min}-${old.amount_max}` : null, p.amountPesewas, id, verifier);
        break;
      }
      case 'still_running': {
        const nextStatus = route.verification_status === 'verified' ? 'verified' : 'community_confirmed';
        db.prepare(`UPDATE routes SET last_verified_at = ?, verification_status = ?, status = CASE WHEN status = 'reported_stopped' THEN 'running' ELSE status END WHERE id = ?`).run(now, nextStatus, s.route_id);
        log(db, 'route', s.route_id, 'last_verified_at', route.last_verified_at, now, id, verifier);
        if (route.verification_status !== nextStatus) log(db, 'route', s.route_id, 'verification_status', route.verification_status, nextStatus, id, verifier);
        if (route.status === 'reported_stopped') log(db, 'route', s.route_id, 'status', route.status, 'running', id, verifier);
        break;
      }
      case 'route_unavailable': {
        db.prepare(`UPDATE routes SET status = 'stopped', last_verified_at = ? WHERE id = ?`).run(now, s.route_id);
        log(db, 'route', s.route_id, 'status', route.status, 'stopped', id, verifier);
        break;
      }
      case 'destination_change': {
        db.prepare('UPDATE routes SET inscription = ?, last_verified_at = ? WHERE id = ?').run(p.newInscription, now, s.route_id);
        log(db, 'route', s.route_id, 'inscription', route.inscription, p.newInscription, id, verifier);
        break;
      }
      case 'boarding_point_moved': {
        const stop = db.prepare('SELECT * FROM stops WHERE id = ?').get(s.stop_id) as any;
        if (p.lat != null) {
          db.prepare('UPDATE stops SET lat = ?, lng = ? WHERE id = ?').run(p.lat, p.lng, s.stop_id);
          log(db, 'stop', s.stop_id, 'location', `${stop.lat},${stop.lng}`, `${p.lat},${p.lng}`, id, verifier);
        }
        db.prepare(`UPDATE stops SET boarding_notes = ?, last_verified_at = ?, verification_status = 'verified' WHERE id = ?`).run(p.description, now, s.stop_id);
        log(db, 'stop', s.stop_id, 'boarding_notes', stop.boarding_notes, p.description, id, verifier);
        break;
      }
      case 'new_route': {
        const board = str(resolution.boardStopId) || p.boardStopId;
        const alight = str(resolution.alightStopId) || p.alightStopId;
        const fields: Record<string, string> = {};
        if (!board || !db.prepare('SELECT 1 FROM stops WHERE id = ?').get(board)) fields.boardStopId = `Map "${p.boardName ?? '?'}" to an existing stop first.`;
        if (!alight || !db.prepare('SELECT 1 FROM stops WHERE id = ?').get(alight)) fields.alightStopId = `Map "${p.alightName ?? '?'}" to an existing stop first.`;
        if (board && board === alight) fields.alightStopId = 'Board and alight stops must differ.';
        if (Object.keys(fields).length) throw new ValidationError(fields);
        const rid = `community-${id}`;
        db.prepare(`INSERT INTO routes (id, inscription, mate_call, origin_stop_id, destination_stop_id, data_source, verification_status, last_verified_at) VALUES (?,?,?,?,?, 'community', 'verified', ?)`)
          .run(rid, p.inscription, null, board, alight, now);
        db.prepare('INSERT INTO route_stops (route_id, seq, stop_id) VALUES (?,?,?), (?,?,?)').run(rid, 0, board, rid, 1, alight);
        if (p.amountPesewas) {
          db.prepare(`INSERT INTO fares (route_id, amount_min, amount_max, data_source, verification_status, observed_at, submission_id) VALUES (?,?,?, 'community', 'verified', ?, ?)`)
            .run(rid, p.amountPesewas, p.amountPesewas, s.created_at, id);
        }
        const a = db.prepare('SELECT lat, lng FROM stops WHERE id = ?').get(board) as any;
        const b = db.prepare('SELECT lat, lng FROM stops WHERE id = ?').get(alight) as any;
        db.prepare(`INSERT OR IGNORE INTO segment_geometry (from_stop_id, to_stop_id, coords, meters, method) VALUES (?,?,?,?, 'straight_line')`)
          .run(board, alight, JSON.stringify([[a.lng, a.lat], [b.lng, b.lat]]), 0);
        log(db, 'route', rid, 'created', null, `${board}→${alight} "${p.inscription}"`, id, verifier);
        db.prepare('UPDATE submissions SET route_id = ? WHERE id = ?').run(rid, id);
        break;
      }
    }
    transition(db, id, 'verified', verifier, note);
  });
  return getSubmission(db, id)!;
}

/** Direct verification of an existing route by a field verifier (e.g. after a survey ride). */
export function verifyRoute(db: DB, routeId: string, verifier: string) {
  return tx(db, () => {
    const r = db.prepare('SELECT * FROM routes WHERE id = ?').get(routeId) as any;
    if (!r) throw new NotFoundError('route');
    const now = new Date().toISOString();
    db.prepare(`UPDATE routes SET verification_status = 'verified', last_verified_at = ? WHERE id = ?`).run(now, routeId);
    log(db, 'route', routeId, 'verification_status', r.verification_status, 'verified', null, verifier);
    return { id: routeId, verificationStatus: 'verified', lastVerifiedAt: now };
  });
}

export function history(db: DB, entityType: string, entityId: string) {
  return db.prepare('SELECT field, old_value AS oldValue, new_value AS newValue, submission_id AS submissionId, changed_by AS changedBy, changed_at AS changedAt FROM change_log WHERE entity_type = ? AND entity_id = ? ORDER BY id DESC').all(entityType, entityId);
}
