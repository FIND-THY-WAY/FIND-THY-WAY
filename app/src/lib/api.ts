import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { getDeviceId } from './device';
import type {
  Endpoint, Health, NearestStopResponse, NetworkResponse, PlanResponse, RouteSummary, SearchResponse, StopDetail, Submission,
} from './types';

/**
 * API base URL resolution:
 *  1. EXPO_PUBLIC_API_URL (set this for real deployments; '/api' when the API server also hosts the web build)
 *  2. web: same host as the page, port 4000
 *  3. native dev: the Metro host's LAN IP, port 4000 (so a phone on the same Wi-Fi works)
 *  4. Android emulator fallback: 10.0.2.2
 */
function resolveBaseUrl(): string {
  const env = process.env.EXPO_PUBLIC_API_URL;
  if (env) return env.replace(/\/$/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.protocol}//${window.location.hostname}:4000`;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:4000`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000';
}
export const API_URL = resolveBaseUrl();

export class ApiError extends Error {
  status: number;
  fields?: Record<string, string>;
  kind: 'network' | 'timeout' | 'validation' | 'not_found' | 'conflict' | 'server' | 'unauthorized';
  constructor(kind: ApiError['kind'], message: string, status = 0, fields?: Record<string, string>) {
    super(message);
    this.kind = kind;
    this.status = status;
    this.fields = fields;
  }
}

async function request<T>(path: string, init: RequestInit & { timeoutMs?: number; auth?: string | null } = {}): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), init.timeoutMs ?? 12000);
  const headers: Record<string, string> = { 'x-mate-device': await getDeviceId() };
  if (init.body) headers['content-type'] = 'application/json';
  if (init.auth) headers.authorization = `Bearer ${init.auth}`;
  let res: Response;
  try {
    res = await fetch(API_URL + path, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) }, signal: ctrl.signal });
  } catch (e) {
    throw new ApiError((e as Error).name === 'AbortError' ? 'timeout' : 'network', 'Network request failed');
  } finally {
    clearTimeout(timer);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const kind = res.status === 422 ? 'validation' : res.status === 404 ? 'not_found' : res.status === 409 ? 'conflict' : res.status === 401 ? 'unauthorized' : 'server';
    throw new ApiError(kind, json.message ?? json.error ?? 'Request failed', res.status, json.fields);
  }
  return json as T;
}

/* ------------------------------------------------------------------ offline cache */
const CACHE_PREFIX = 'mate.cache.v1:';
export type Cached<T> = { data: T; stale: boolean; savedAt: string | null };

/** Network first; on network failure fall back to the last good response (flagged stale). */
async function cached<T>(key: string, fetcher: () => Promise<T>): Promise<Cached<T>> {
  try {
    const data = await fetcher();
    AsyncStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ data, savedAt: new Date().toISOString() })).catch(() => {});
    return { data, stale: false, savedAt: null };
  } catch (e) {
    if (e instanceof ApiError && (e.kind === 'network' || e.kind === 'timeout')) {
      const raw = await AsyncStorage.getItem(CACHE_PREFIX + key).catch(() => null);
      if (raw) {
        const { data, savedAt } = JSON.parse(raw);
        return { data, stale: true, savedAt };
      }
    }
    throw e;
  }
}

const round = (n: number) => n.toFixed(3); // ~100 m cache granularity

export const api = {
  health: () => request<Health>('/health', { timeoutMs: 5000 }),

  search: (q: string, opts: { lang?: string; category?: string; near?: { lat: number; lng: number }; signal?: AbortSignal } = {}) => {
    const p = new URLSearchParams({ q });
    if (opts.lang) p.set('lang', opts.lang);
    if (opts.category) p.set('category', opts.category);
    if (opts.near) { p.set('lat', String(opts.near.lat)); p.set('lng', String(opts.near.lng)); }
    return cached(`search:${q.toLowerCase()}:${opts.lang ?? ''}:${opts.category ?? ''}`, () => request<SearchResponse>(`/search?${p}`, { signal: opts.signal }));
  },

  plan: (from: Endpoint, to: Endpoint) =>
    cached(`plan:${round(from.lat)},${round(from.lng)}>${to.placeId ?? `${round(to.lat)},${round(to.lng)}`}`, () =>
      request<PlanResponse>('/plan', { method: 'POST', body: JSON.stringify({ from, to: to.placeId ? { placeId: to.placeId } : to }), timeoutMs: 15000 }),
    ),

  nearestStop: (lat: number, lng: number) => cached(`nearest:${round(lat)},${round(lng)}`, () => request<NearestStopResponse>(`/stops/nearest?lat=${lat}&lng=${lng}`)),
  network: () => cached('network', () => request<NetworkResponse>('/network')),
  stop: (id: string) => cached(`stop:${id}`, () => request<StopDetail>(`/stops/${encodeURIComponent(id)}`)),
  routes: () => cached('routes', () => request<RouteSummary[]>('/routes')),

  submit: (body: { type: string; routeId?: string | null; stopId?: string | null; observedWhen: string; payload: Record<string, unknown> }) =>
    request<Submission>('/submissions', { method: 'POST', body: JSON.stringify(body) }),
  mySubmissions: () => cached('mine', () => request<Submission[]>('/submissions/mine')),
  submission: (id: number) => request<Submission>(`/submissions/${id}`),

  verifier: {
    whoami: (token: string) => request<{ verifier: string }>('/verify/whoami', { auth: token }),
    list: (token: string, status?: string) => request<Submission[]>(`/verify/submissions${status ? `?status=${status}` : ''}`, { auth: token }),
    act: (token: string, id: number, action: 'review' | 'verify' | 'reject', body: { note?: string; resolution?: Record<string, string> } = {}) =>
      request<Submission>(`/verify/submissions/${id}/${action}`, { method: 'POST', body: JSON.stringify(body), auth: token }),
  },
};
