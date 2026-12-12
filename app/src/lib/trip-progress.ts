import { meters } from '@/components/map/geometry';
import type { Instruction } from './instructions';
import type { Journey, LngLat, RideStep } from './types';

export const ARRIVE_RADIUS = 60; // m — "you're at the boarding point / destination"
export const ALERT_RADIUS = 450; // m — "get off at the next stop"
export const BOARDED_DEPARTURE = 250; // m along the route away from the boarding point

const ll = (p: { lat: number; lng: number }): LngLat => [p.lng, p.lat];

/** Stops remaining on a ride given the rider's position (nearest stop on the path, biased forward). */
export function stopsLeft(ride: RideStep, user: { lat: number; lng: number } | null): number {
  if (!user || !ride.path?.length) return ride.stopsCount;
  const u = ll(user);
  let k = 0;
  let best = Infinity;
  ride.path.forEach((p, i) => {
    const d = meters(u, ll(p));
    if (d < best) { best = d; k = i; }
  });
  const last = ride.path.length - 1;
  const next = ride.path[k + 1];
  // At stop k, or already between k and k+1 (closer to k+1 than k is) ⇒ k is behind us.
  const passed = best < ARRIVE_RADIUS || (!!next && meters(u, ll(next)) < meters(ll(ride.path[k]), ll(next)));
  const ahead = passed ? last - k : last - k + (k > 0 ? 1 : 0);
  return Math.max(0, Math.min(last, ahead));
}

export type Advance = { advance: boolean; alert?: 'next_stop' };

/**
 * Decides whether GPS shows the rider has completed the current instruction.
 * GPS is a helper, not a requirement: every step also has a manual button.
 */
export function evaluate(step: Instruction, journey: Journey, user: { lat: number; lng: number } | null): Advance {
  if (!user) return { advance: false };
  const u = ll(user);
  const toTarget = meters(u, step.target);
  switch (step.kind) {
    case 'walk':
      return { advance: toTarget < ARRIVE_RADIUS };
    case 'board': {
      const ride = journey.steps[step.rideStepIndex!] as RideStep;
      // moved away from the boarding point while staying near the trotro's path ⇒ on board
      const fromBoard = meters(u, ll(ride.board));
      const nearPath = ride.path.some((p) => meters(u, ll(p)) < 600);
      return { advance: fromBoard > BOARDED_DEPARTURE && nearPath };
    }
    case 'alight':
    case 'change': {
      if (toTarget < ARRIVE_RADIUS) return { advance: true };
      return { advance: false, alert: toTarget < ALERT_RADIUS ? 'next_stop' : undefined };
    }
    case 'arrive':
      return { advance: false };
  }
}

export function remainingMinutes(steps: Instruction[], current: number) {
  return steps.slice(current).reduce((s, x) => s + x.minutes, 0);
}

export function distanceToTarget(step: Instruction, user: { lat: number; lng: number } | null) {
  return user ? meters(ll(user), step.target) : null;
}
