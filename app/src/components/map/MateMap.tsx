/**
 * Platform split: Metro resolves MateMap.native.tsx (MapLibre Native) on Android/iOS and
 * MateMap.web.tsx (maplibre-gl) on web. This file only provides types for TypeScript.
 */
export { default } from './MateMap.web';
export type { MateMapProps, MapLine, MapMarker, CameraRequest } from './types';
