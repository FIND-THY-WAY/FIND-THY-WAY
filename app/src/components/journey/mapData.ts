import type { MapLine, MapMarker } from '@/components/map/types';
import type { Journey } from '@/lib/types';

/** Lines + markers for one journey. Alternatives are rendered dim underneath the selected one. */
export function journeyLines(j: Journey, state: 'active' | 'dim', completedSteps = 0): MapLine[] {
  return j.steps.map((s, i) => ({
    id: `${state}:${j.id}:${i}`,
    coords: s.geometry,
    kind: s.type === 'ride' ? 'ride' : 'walk',
    state: state === 'active' && i < completedSteps ? 'dim' : state,
  }));
}

export function journeyMarkers(j: Journey, destinationLabel: string, opts: { showOrigin?: boolean; selectedId?: string | null } = {}): MapMarker[] {
  const out: MapMarker[] = [];
  const rides = j.steps.filter((s) => s.type === 'ride');
  const first = j.steps[0];
  if (opts.showOrigin && first) {
    const p = first.type === 'walk' ? first.from : first.board;
    out.push({ id: 'origin', lngLat: [p.lng, p.lat], kind: 'origin' });
  }
  rides.forEach((r, i) => {
    if (r.type !== 'ride') return;
    out.push({ id: `board:${r.board.id}`, lngLat: [r.board.lng, r.board.lat], kind: i === 0 ? 'board' : 'board', label: r.board.name, delay: 120 + i * 120 });
    const isLast = i === rides.length - 1;
    out.push({ id: `alight:${r.alight.id}`, lngLat: [r.alight.lng, r.alight.lat], kind: isLast ? 'alight' : 'transfer', label: isLast ? r.alight.name : undefined, delay: 180 + i * 120 });
  });
  const last = j.steps[j.steps.length - 1];
  const end = last.type === 'walk' ? last.to : last.alight;
  out.push({ id: 'destination', lngLat: [end.lng, end.lat], kind: 'destination', label: destinationLabel, delay: 300 });
  // de-duplicate positions (e.g. transfer walk ends at the next boarding point)
  const seen = new Map<string, MapMarker>();
  for (const m of out) {
    const key = m.lngLat.map((x) => x.toFixed(5)).join(',');
    const prev = seen.get(key);
    if (!prev || rank(m) > rank(prev)) seen.set(key, m);
  }
  return [...seen.values()].map((m) => ({ ...m, selected: m.id === opts.selectedId }));
}

const rank = (m: MapMarker) => ({ destination: 5, board: 4, transfer: 3, alight: 2, origin: 1, stop: 0, terminal: 0 })[m.kind];
