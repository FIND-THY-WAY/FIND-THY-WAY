import { cubicBezier, Easing } from 'react-native-reanimated';

/**
 * Motion tokens (Emil Kowalski / animate-expo).
 * - ease-out for enter/exit, ease-in-out for on-screen movement, never ease-in.
 * - press 120 ms, small state 180 ms, UI ≤ 300 ms; springs only when a finger released something.
 */
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
export const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);
export const EASE_SHEET = Easing.bezier(0.32, 0.72, 0, 1);

export const CSS_EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);
export const CSS_EASE_IN_OUT = cubicBezier(0.77, 0, 0.175, 1);

export const DUR = { press: 120, small: 180, medium: 240, large: 300, routeDraw: 800, camera: 650 } as const;

export const SPRING = {
  settle: { duration: 400, dampingRatio: 1 },
  sheet: { duration: 300, dampingRatio: 0.8 },
  snapBack: { duration: 400, dampingRatio: 0.8 },
} as const;

/** Momentum projection (Apple's exponential decay). */
export function project(velocity: number, decelerationRate = 0.998) {
  'worklet';
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/** Rubber-band resistance past an edge. */
export function rubberband(overshoot: number, dimension: number, constant = 0.55) {
  'worklet';
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export const STAGGER = 40;
