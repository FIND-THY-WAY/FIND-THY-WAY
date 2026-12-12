import * as Location from 'expo-location';
import { createStore, useStore } from './store';

export type LocationStatus = 'idle' | 'locating' | 'ok' | 'denied' | 'unavailable';

export interface LocationState {
  status: LocationStatus;
  coords: { lat: number; lng: number; accuracy: number | null } | null;
  updatedAt: number | null;
  /** true when the fix is outside the area Mate currently covers */
  outsideArea: boolean;
}

/** Greater Accra, generously bounded. */
export const SERVICE_AREA = { south: 5.45, north: 5.85, west: -0.45, east: 0.1 };
export const ACCRA_CENTER: [number, number] = [-0.205, 5.585];

const inArea = (lat: number, lng: number) =>
  lat >= SERVICE_AREA.south && lat <= SERVICE_AREA.north && lng >= SERVICE_AREA.west && lng <= SERVICE_AREA.east;

export const locationStore = createStore<LocationState>({ status: 'idle', coords: null, updatedAt: null, outsideArea: false });

function apply(pos: Location.LocationObject) {
  const { latitude: lat, longitude: lng, accuracy } = pos.coords;
  locationStore.set({ status: 'ok', coords: { lat, lng, accuracy: accuracy ?? null }, updatedAt: pos.timestamp, outsideArea: !inArea(lat, lng) });
}

/** Ask permission (once) and get a fix: last-known first for speed, then a fresh one. */
export async function locate(): Promise<void> {
  if (locationStore.get().status === 'locating') return;
  locationStore.set({ status: 'locating' });
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') {
      locationStore.set({ status: 'denied' });
      return;
    }
    const last = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60000 }).catch(() => null);
    if (last) apply(last);
    const fresh = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((r) => setTimeout(() => r(null), 15000)),
    ]);
    if (fresh) apply(fresh);
    else if (!last) locationStore.set({ status: 'unavailable' });
  } catch {
    locationStore.set({ status: locationStore.get().coords ? 'ok' : 'unavailable' });
  }
}

let watcher: Location.LocationSubscription | null = null;
let watchers = 0;
/** Continuous updates while a trip is active. Ref-counted. */
export async function startWatching() {
  watchers++;
  if (watcher) return;
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (perm.status !== 'granted') return;
    watcher = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, distanceInterval: 15, timeInterval: 5000 }, apply);
  } catch {
    // GPS can fail mid-trip; the trip screen falls back to manual progress buttons
  }
}
export function stopWatching() {
  watchers = Math.max(0, watchers - 1);
  if (watchers === 0 && watcher) {
    watcher.remove();
    watcher = null;
  }
}

export const useLocation = () => ({
  status: useStore(locationStore, (s) => s.status),
  coords: useStore(locationStore, (s) => s.coords),
  outsideArea: useStore(locationStore, (s) => s.outsideArea),
});
