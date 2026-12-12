import { useEffect } from 'react';
import { api } from './api';
import { createStore, useStore } from './store';

interface HealthState {
  status: 'unknown' | 'ok' | 'down';
  dataMode: 'development' | 'production' | null;
  checkedAt: number | null;
}
export const healthStore = createStore<HealthState>({ status: 'unknown', dataMode: null, checkedAt: null });

let inflight: Promise<void> | null = null;
export function checkHealth(force = false) {
  const s = healthStore.get();
  if (!force && s.checkedAt && Date.now() - s.checkedAt < 60000) return Promise.resolve();
  inflight ??= api
    .health()
    .then((h) => healthStore.set({ status: 'ok', dataMode: h.dataMode, checkedAt: Date.now() }))
    .catch(() => healthStore.set({ status: 'down', checkedAt: Date.now() }))
    .finally(() => { inflight = null; });
  return inflight;
}

export function useHealth() {
  useEffect(() => { checkHealth(); }, []);
  return { status: useStore(healthStore, (s) => s.status), dataMode: useStore(healthStore, (s) => s.dataMode) };
}
