import { createStore, useStore } from './store';
import type { Endpoint, Journey, PlanResponse } from './types';

/* ------------------------------------------------------------------ planning */

export interface PlanningState {
  /** null = use current GPS location */
  origin: Endpoint | null;
  destination: Endpoint | null;
  result: PlanResponse | null;
  stale: boolean;
  selectedId: string | null;
}

export const planning = createStore<PlanningState>({ origin: null, destination: null, result: null, stale: false, selectedId: null });
export const usePlanning = <S,>(sel: (s: PlanningState) => S) => useStore(planning, sel);

export function setDestination(d: Endpoint) {
  planning.set({ destination: d, result: null, selectedId: null });
  recents.set((s) => ({
    places: [d, ...s.places.filter((p) => !(p.placeId && p.placeId === d.placeId) && p.label !== d.label)].slice(0, 8),
  }));
}

/* ------------------------------------------------------------------ active trip */

export interface TripState {
  journey: Journey | null;
  destinationLabel: string | null;
  /** index into the flattened instruction list (see buildInstructions) */
  current: number;
  startedAt: number | null;
  alertsOn: boolean;
}

export const trip = createStore<TripState>(
  { journey: null, destinationLabel: null, current: 0, startedAt: null, alertsOn: true },
  { key: 'mate.trip.v1' },
);
export const useTrip = <S,>(sel: (s: TripState) => S) => useStore(trip, sel);

export function startTrip(j: Journey, destinationLabel: string) {
  trip.set({ journey: j, destinationLabel, current: 0, startedAt: Date.now() });
  recents.set((s) => ({
    journeys: [{ journey: j, destinationLabel, at: Date.now() }, ...s.journeys.filter((x) => x.journey.id !== j.id || x.destinationLabel !== destinationLabel)].slice(0, 10),
  }));
}
export const endTrip = () => trip.set({ journey: null, destinationLabel: null, current: 0, startedAt: null });

/* ------------------------------------------------------------------ saved & recent */

export interface SavedPlace extends Endpoint { id: string; slot?: 'home' | 'work' }

export const saved = createStore<{ places: SavedPlace[] }>({ places: [] }, { key: 'mate.saved.v1' });
export const useSaved = <S,>(sel: (s: { places: SavedPlace[] }) => S) => useStore(saved, sel);

export function toggleSaved(p: Endpoint, slot?: 'home' | 'work') {
  saved.set((s) => {
    const id = p.placeId ?? `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
    const exists = s.places.find((x) => x.id === id);
    if (exists && !slot) return { places: s.places.filter((x) => x.id !== id) };
    const others = s.places.filter((x) => x.id !== id && (!slot || x.slot !== slot));
    return { places: [{ ...p, id, slot }, ...others] };
  });
}

export interface RecentsState {
  places: Endpoint[];
  journeys: { journey: Journey; destinationLabel: string; at: number }[];
}
export const recents = createStore<RecentsState>({ places: [], journeys: [] }, { key: 'mate.recents.v1' });
export const useRecents = <S,>(sel: (s: RecentsState) => S) => useStore(recents, sel);
