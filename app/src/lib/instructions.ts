import type { MessageKey } from '@/i18n';
import { distance, fareText, minutes } from './format';
import type { Bounds, Journey, LngLat, RideStep, RouteOption, VerificationStatus } from './types';

export type InstructionKind = 'walk' | 'board' | 'alight' | 'change' | 'arrive';

export interface Instruction {
  key: string;
  kind: InstructionKind;
  title: string;
  lines: string[];
  /** route options for board steps (any of these trotros works) */
  options?: RouteOption[];
  fare?: string | null;
  farePartial?: boolean;
  verification?: VerificationStatus;
  lastVerifiedAt?: string | null;
  boardingNotes?: string | null;
  reportedStopped?: boolean;
  /** where the map should look when this step is selected */
  focus: { bounds?: Bounds; center?: LngLat };
  /** a point that, when reached by GPS, completes this step */
  target: LngLat;
  /** stops remaining on a ride (alight/change steps) */
  stopsCount?: number;
  minutes: number;
  rideStepIndex?: number;
}

type T = (k: MessageKey, p?: Record<string, string | number>) => string;

const boundsOf = (coords: LngLat[]): Bounds => {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of coords) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
  return [w, s, e, n];
};

const listOf = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`);

export function buildInstructions(j: Journey, destinationLabel: string, t: T): Instruction[] {
  const out: Instruction[] = [];
  const rides = j.steps.filter((s): s is RideStep => s.type === 'ride');

  j.steps.forEach((s, i) => {
    if (s.type === 'walk') {
      out.push({
        key: `w${i}`, kind: 'walk',
        title: t('step.walkTo', { place: i === j.steps.length - 1 ? destinationLabel : s.to.name }),
        lines: [t('step.walkAbout', { min: minutes(s.minutes), dist: distance(s.meters) }), ...(s.notes ? [s.notes] : [])],
        focus: { bounds: boundsOf(s.geometry) },
        target: [s.to.lng, s.to.lat],
        minutes: s.minutes,
      });
      return;
    }
    const primary = s.options[0];
    const inscriptions = [...new Set(s.options.map((o) => `“${o.inscription}”`))];
    const fare = fareText(primary.fare);
    const isLastRide = s === rides[rides.length - 1];
    out.push({
      key: `b${i}`, kind: 'board',
      title: t('step.board', { dest: titleCase(primary.inscription) }),
      lines: [
        inscriptions.length > 1 ? t('step.boardAny', { list: listOf(inscriptions) }) : t('step.listen', { call: primary.mateCall ?? primary.inscription }),
        t('step.wait', { min: Math.round(s.waitMinutes) }),
      ],
      options: s.options,
      fare, farePartial: primary.fare?.partialTrip ?? false,
      verification: primary.verificationStatus, lastVerifiedAt: primary.lastVerifiedAt,
      boardingNotes: s.board.boardingNotes,
      reportedStopped: s.options.every((o) => o.status === 'reported_stopped'),
      focus: { center: [s.board.lng, s.board.lat] },
      target: [s.board.lng, s.board.lat],
      minutes: s.waitMinutes,
      rideStepIndex: i,
    });
    out.push({
      key: `a${i}`, kind: isLastRide ? 'alight' : 'change',
      title: isLastRide ? t('step.alight', { stop: s.alight.name }) : t('step.change', { stop: s.alight.name }),
      lines: [
        s.stopsCount === 1 ? t('step.ride1', { min: minutes(s.minutes) }) : t('step.ride', { n: s.stopsCount, min: minutes(s.minutes) }),
        ...(s.intermediateStops.length ? [t('step.via', { list: s.intermediateStops.join(', ') })] : []),
        t('step.alightHow'),
      ],
      focus: { bounds: boundsOf(s.geometry) },
      target: [s.alight.lng, s.alight.lat],
      stopsCount: s.stopsCount,
      minutes: s.minutes,
      rideStepIndex: i,
    });
  });

  const last = j.steps[j.steps.length - 1];
  const end: LngLat = last.type === 'walk' ? [last.to.lng, last.to.lat] : [last.alight.lng, last.alight.lat];
  out.push({ key: 'arrive', kind: 'arrive', title: t('step.arrive', { place: destinationLabel }), lines: [], focus: { center: end }, target: end, minutes: 0 });
  return out;
}

export function titleCase(s: string) {
  if (/^\d/.test(s)) return s;
  return s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}

/** "Circle (Ring Road side)" -> "Circle", "Kaneshie Station" -> "Kaneshie". */
export function shortName(name: string) {
  return name.replace(/\s*\(.*\)\s*$/, '').replace(/\s+(Station|Stn|Stop|Terminal|Lorry Park)$/i, '').trim();
}

/**
 * Planning preview of the steps, shaped like the mockup: a transfer walk folds into its
 * "change" step, and the last alight + walk + arrive become one closing step. The trip screen
 * keeps the full list, because GPS progress needs every target.
 */
export function previewInstructions(steps: Instruction[], j: Journey, destinationLabel: string, t: T): Instruction[] {
  const out: Instruction[] = [];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    const next = steps[i + 1];
    if (s.kind === 'change' && next?.kind === 'walk' && steps[i + 2]?.kind === 'board') {
      const nextBoard = steps[i + 2];
      const dest = nextBoard.options?.[0] ? titleCase(nextBoard.options[0].inscription) : '';
      out.push({ ...s, lines: [`${t('step.alightHow')} ${t('step.changeWalk', { dest })}`, ...s.lines.filter((l) => l !== t('step.alightHow'))] });
      i++; // skip the transfer walk
      continue;
    }
    if (s.kind === 'change') {
      out.push({ ...s, lines: [t('step.alightHow'), ...s.lines.filter((l) => l !== t('step.alightHow'))] });
      continue;
    }
    if (s.kind === 'alight') {
      const ride = j.steps[s.rideStepIndex!] as RideStep;
      const stop = shortName(ride.alight.name);
      if (next?.kind === 'walk' && steps[i + 2]?.kind === 'arrive') {
        out.push({ ...s, key: 'arrive', kind: 'arrive', title: t('step.alightWalk', { stop, min: Math.max(1, Math.round(next.minutes)) }), lines: [t('step.arrive', { place: destinationLabel })], focus: steps[i + 2].focus });
        i += 2;
        continue;
      }
      if (next?.kind === 'arrive') {
        out.push({ ...s, key: 'arrive', kind: 'arrive', title: t('step.alight', { stop: ride.alight.name }), lines: [t('step.arrive', { place: destinationLabel })] });
        i += 1;
        continue;
      }
    }
    out.push(s);
  }
  return out;
}
