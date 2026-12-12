import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * Tiny external store (no extra dependency). Optional AsyncStorage persistence with
 * hydration; components subscribe with a selector so unrelated updates don't re-render them.
 */
export interface Store<T> {
  get: () => T;
  set: (patch: Partial<T> | ((s: T) => Partial<T>)) => void;
  subscribe: (fn: () => void) => () => void;
  hydrated: Promise<void>;
}

export function createStore<T extends object>(initial: T, persist?: { key: string; pick?: (s: T) => Partial<T> }): Store<T> {
  let state = initial;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  const hydrated = (async () => {
    if (!persist) return;
    try {
      const raw = await AsyncStorage.getItem(persist.key);
      if (raw) {
        state = { ...state, ...JSON.parse(raw) };
        emit();
      }
    } catch {
      // corrupt storage should never block the app
    }
  })();

  let writeTimer: ReturnType<typeof setTimeout> | null = null;
  const save = () => {
    if (!persist) return;
    if (writeTimer) clearTimeout(writeTimer);
    writeTimer = setTimeout(() => {
      const data = persist.pick ? persist.pick(state) : state;
      AsyncStorage.setItem(persist.key, JSON.stringify(data)).catch(() => {});
    }, 150);
  };

  return {
    get: () => state,
    set: (patch) => {
      const next = typeof patch === 'function' ? patch(state) : patch;
      state = { ...state, ...next };
      emit();
      save();
    },
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    hydrated,
  };
}

export function useStore<T extends object, S>(store: Store<T>, selector: (s: T) => S): S {
  return useSyncExternalStore(store.subscribe, () => selector(store.get()), () => selector(store.get()));
}
