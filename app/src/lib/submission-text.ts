import type { Submission } from './types';
import { cedis } from './format';

/** One-line human summary of a report. */
export function submissionSummary(s: Submission): string {
  const p = s.payload as Record<string, string | number | undefined>;
  switch (s.type) {
    case 'fare_update': return `Fare GH₵ ${cedis(Number(p.amountPesewas))} on ${s.routeLabel ?? 'a trotro'}`;
    case 'still_running': return `${s.routeLabel ?? 'Trotro'} is still running`;
    case 'route_unavailable': return `${s.routeLabel ?? 'Trotro'} has stopped running`;
    case 'destination_change': return `${s.routeLabel ?? 'Trotro'} now shows “${p.newInscription}”`;
    case 'boarding_point_moved': return `${s.stopName ?? 'Boarding point'} moved: ${p.description}`;
    case 'new_route': return `New trotro “${p.inscription}” from ${p.boardName ?? p.boardStopId} to ${p.alightName ?? p.alightStopId}`;
  }
}
