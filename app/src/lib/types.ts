/** Mirrors the Mate API response shapes (server/src). */
export type LngLat = [number, number];
export type Bounds = [number, number, number, number];
export type VerificationStatus = 'unverified' | 'community_confirmed' | 'verified';

export interface Fare {
  min: number;
  max: number;
  currency: string;
  partialTrip: boolean;
  dataSource: string;
  verificationStatus: string;
  observedAt: string;
}

export interface StopRef {
  id: string;
  name: string;
  lat: number;
  lng: number;
  kind: string;
  boardingNotes: string | null;
  verificationStatus: VerificationStatus;
  lastVerifiedAt: string | null;
}
export interface PointRef { name: string; lat: number; lng: number }

export interface RouteOption {
  id: string;
  inscription: string;
  mateCall: string | null;
  status: string;
  verificationStatus: VerificationStatus;
  lastVerifiedAt: string | null;
  dataSource: string;
  fare: Fare | null;
}

export type WalkStep = { type: 'walk'; from: PointRef; to: PointRef; meters: number; minutes: number; estimated: true; notes?: string | null; geometry: LngLat[] };
export type RideStep = { type: 'ride'; board: StopRef; alight: StopRef; options: RouteOption[]; stopsCount: number; intermediateStops: string[]; path: PointRef[]; minutes: number; waitMinutes: number; meters: number; geometry: LngLat[] };
export type Step = WalkStep | RideStep;

export type Badge = 'fastest' | 'fewest_transfers' | 'cheapest' | 'least_walking';

export interface Journey {
  id: string;
  totalMinutes: number;
  walkMeters: number;
  transfers: number;
  rides: number;
  fare: { min: number; max: number; currency: 'GHS'; complete: boolean; unknownLegs: number; partialTripLegs: number };
  badges: Badge[];
  reliability: { worstStatus: VerificationStatus; oldestVerifiedAt: string | null; neverVerifiedLegs: number; devFixture: boolean; reportedStopped: boolean };
  transferPoints: string[];
  steps: Step[];
  bounds: Bounds;
}

export type NoJourneyReason = 'already_there' | 'no_stops_near_origin' | 'no_stops_near_destination' | 'no_connection';

export interface Endpoint { lat: number; lng: number; label: string; placeId?: string }

export interface PlanResponse {
  from: Endpoint;
  to: Endpoint;
  journeys: Journey[];
  reason?: NoJourneyReason;
  detail?: { nearestStop?: { name: string; meters: number } };
  dataMode: 'development' | 'production';
}

export interface PlaceHit {
  id: string;
  name: string;
  kind: string;
  area: string | null;
  lat: number;
  lng: number;
  coordPrecision: string;
  matchedAlias: string | null;
  aliasKind: string | null;
  localNames: string[];
  distanceMeters: number | null;
  nearbyStops: number;
}

export interface StopHit {
  id: string;
  name: string;
  kind: string;
  lat: number;
  lng: number;
  verificationStatus: VerificationStatus;
  lastVerifiedAt: string | null;
  dataSource: string;
  routesCount: number;
  destinations: string[];
  distanceMeters: number | null;
}

export interface SearchResponse {
  query: string;
  places: PlaceHit[];
  stops: StopHit[];
  aliasHints: { alias: string; officialName: string; placeId: string; lang: string }[];
  langCoverage: Record<string, number>;
}

export interface NetworkStop {
  id: string;
  name: string;
  kind: 'terminal' | 'roadside';
  lat: number;
  lng: number;
  placeId: string | null;
  boardingNotes: string | null;
  dataSource: string;
  verificationStatus: VerificationStatus;
  lastVerifiedAt: string | null;
  routesCount: number;
}
export interface NetworkResponse {
  dataMode: string;
  stops: NetworkStop[];
  routes: { id: string; inscription: string; status: string; verificationStatus: VerificationStatus; dataSource: string; from: string; to: string; geometry: LngLat[] }[];
}

export interface StopDetail extends NetworkStop {
  departures: { routeId: string; inscription: string; mateCall: string | null; to: string; fare: Fare | null; verificationStatus: VerificationStatus; lastVerifiedAt: string | null; status: string; dataSource: string }[];
  transfers: { to: string; minutes: number; notes: string | null }[];
  history: { field: string; oldValue: string | null; newValue: string | null; changedAt: string }[];
}

export interface RouteSummary {
  id: string;
  inscription: string;
  from: string;
  to: string;
  fromStopId: string;
  toStopId: string;
  stopIds: string[];
  verificationStatus: VerificationStatus;
  dataSource: string;
  status: string;
}

export type SubmissionType = 'new_route' | 'destination_change' | 'fare_update' | 'route_unavailable' | 'still_running' | 'boarding_point_moved';
export type SubmissionStatus = 'pending' | 'under_review' | 'verified' | 'rejected';

export interface Submission {
  id: number;
  type: SubmissionType;
  status: SubmissionStatus;
  observedWhen: 'today' | 'this_week' | 'earlier';
  routeId: string | null;
  stopId: string | null;
  routeLabel: string | null;
  routeInscription: string | null;
  stopName: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
  reviewNote: string | null;
  reviewedAt: string | null;
  events: { status: SubmissionStatus; actor: string; note: string | null; at: string }[];
}

export interface NearestStopResponse {
  stop: (NetworkStop & { meters: number; walkMinutes: number }) | null;
  withinWalkingDistance?: boolean;
}

export interface Health {
  ok: boolean;
  dataMode: 'development' | 'production';
  counts: { stops: number; routes: number };
}
