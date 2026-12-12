import type { Fare, Journey } from './types';

export const cedis = (pesewas: number) => (pesewas / 100).toFixed(pesewas % 100 === 0 ? 0 : 2);

export function fareRange(min: number, max: number): string {
  return min === max ? cedis(min) : `${cedis(min)}–${cedis(max)}`;
}

export function fareText(f: Fare | null): string | null {
  return f ? fareRange(f.min, f.max) : null;
}

/** "~50 min", "1 h 05" — rounded to 5 min above 20 min: these are estimates. */
export function minutes(m: number): string {
  const r = roundedMinutes(m);
  if (r < 60) return `${r}`;
  const h = Math.floor(r / 60);
  return r % 60 ? `${h} h ${r % 60}` : `${h} h`;
}

/** The unit that follows minutes(): "min" below an hour, nothing once the value carries "h". */
export function minutesUnit(m: number, minLabel: string): string {
  return roundedMinutes(m) < 60 ? minLabel : '';
}

function roundedMinutes(m: number) {
  return m < 20 ? Math.max(1, Math.round(m)) : Math.round(m / 5) * 5;
}

export function distance(m: number): string {
  if (m < 950) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  return `${(m / 1000).toFixed(1)} km`;
}

export function relativeDate(iso: string | null, now = Date.now()): string | null {
  if (!iso) return null;
  const d = new Date(iso).getTime();
  const days = Math.floor((now - d) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function journeyFare(j: Journey): { text: string | null; partial: boolean } {
  if (j.rides === 0) return { text: '0', partial: false };
  if (j.fare.unknownLegs === j.rides) return { text: null, partial: false };
  return { text: fareRange(j.fare.min, j.fare.max), partial: !j.fare.complete };
}

export function arrivalClock(minutesFromNow: number, now = new Date()): string {
  const t = new Date(now.getTime() + minutesFromNow * 60000);
  return t.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** Compact duration for option cards: "50m", "1h 25m" (minutes rounded as in minutes()). */
export function compactDuration(m: number): string {
  const r = m < 20 ? Math.max(1, Math.round(m)) : Math.round(m / 5) * 5;
  if (r < 60) return `${r}m`;
  return r % 60 ? `${Math.floor(r / 60)}h ${r % 60}m` : `${r / 60}h`;
}
