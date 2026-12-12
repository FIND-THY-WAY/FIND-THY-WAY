import type { StyleProp, ViewStyle } from 'react-native';
import type { Bounds, LngLat } from '@/lib/types';

export interface MapLine {
  id: string;
  coords: LngLat[];
  kind: 'ride' | 'walk' | 'network';
  /** active = highlighted journey; dim = other alternatives / completed legs */
  state?: 'active' | 'dim' | 'normal';
}

export type MarkerKind = 'origin' | 'destination' | 'board' | 'transfer' | 'alight' | 'stop' | 'terminal';

export interface MapMarker {
  id: string;
  lngLat: LngLat;
  kind: MarkerKind;
  label?: string;
  selected?: boolean;
  /** entrance delay in ms (stagger) */
  delay?: number;
}

export interface Padding { top: number; right: number; bottom: number; left: number }

export type CameraRequest =
  | { key: string | number; bounds: Bounds; padding?: Partial<Padding>; maxZoom?: number }
  | { key: string | number; center: LngLat; zoom?: number; padding?: Partial<Padding> };

export interface MateMapProps {
  lines?: MapLine[];
  markers?: MapMarker[];
  camera?: CameraRequest | null;
  user?: { lat: number; lng: number; accuracy: number | null } | null;
  /** change this to replay the progressive draw of active lines */
  drawKey?: string | null;
  onMarkerPress?: (id: string) => void;
  onPress?: (lngLat: LngLat) => void;
  style?: StyleProp<ViewStyle>;
  initialCenter?: LngLat;
  initialZoom?: number;
  /** accessibility summary of what the map shows */
  accessibilityLabel?: string;
  /** Where the (required) OSM/OpenFreeMap attribution sits, on the right edge, clear of the screen's overlays. */
  attribution?: { top: number } | { bottom: number };
  /** colour active ride lines with the live-ride accent instead of the planning green */
  lineAccent?: 'route' | 'trip';
}
