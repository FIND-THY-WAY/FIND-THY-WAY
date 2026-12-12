import { useMemo } from 'react';
import type { Palette, Scheme } from '@/theme/tokens';
import type { MapLine } from './types';

/**
 * Base map: OpenFreeMap "positron" vector style (OpenStreetMap data, no API key),
 * recoloured to the Mate palette for light and dark. Labels use the style's own fonts.
 */
export const BASE_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

type AnyStyle = { layers: { id: string; type: string; paint?: Record<string, unknown>; layout?: Record<string, unknown> }[] } & Record<string, unknown>;

let basePromise: Promise<AnyStyle> | null = null;
export function loadBaseStyle(): Promise<AnyStyle> {
  basePromise ??= fetch(BASE_STYLE_URL).then((r) => {
    if (!r.ok) throw new Error('style');
    return r.json();
  }).catch((e) => {
    basePromise = null;
    throw e;
  });
  return basePromise;
}

const MAP_COLORS = {
  light: {
    background: '#EEF1EE', park: '#D5EEDC', wood: '#D2EAD7', water: '#C3DCE8', residential: '#EAEDEA',
    building: '#E2E6E2', buildingOutline: '#D6DBD7', minor: '#FFFFFF', major: '#FFFFFF', majorCasing: '#D3DAD6',
    motorway: '#FFFFFF', motorwayCasing: '#C9D2CD', rail: '#D2D8D4', label: '#5B6B66', labelStrong: '#2E3B37', halo: '#F4F7F5',
    waterLabel: '#5C7F94', boundary: '#B9C3BF',
  },
  dark: {
    background: '#10171A', park: '#142721', wood: '#13241F', water: '#0B2230', residential: '#121B1E',
    building: '#18232A', buildingOutline: '#1F2C33', minor: '#1D282C', major: '#263439', majorCasing: '#1A2428',
    motorway: '#2E3E44', motorwayCasing: '#1A2428', rail: '#24323A', label: '#8D9C98', labelStrong: '#C9D4D0', halo: '#10171A',
    waterLabel: '#6F93A8', boundary: '#34433F',
  },
};

export function themedStyle(base: AnyStyle, scheme: Scheme) {
  const m = MAP_COLORS[scheme];
  const style = structuredClone(base);
  style.layers = style.layers
    .filter((l) => !/shield|road_shield|aeroway-taxiway|landcover_ice|landcover_glacier/.test(l.id))
    .map((l) => {
      const p = { ...(l.paint ?? {}) };
      const id = l.id;
      const set = (k: string, v: unknown) => { if (k in p || l.type !== 'symbol') p[k] = v; };
      if (id === 'background') p['background-color'] = m.background;
      else if (id === 'park') { p['fill-color'] = m.park; p['fill-opacity'] = 1; }
      else if (id === 'landcover_wood') p['fill-color'] = m.wood;
      else if (id === 'water') p['fill-color'] = m.water;
      else if (id === 'waterway') p['line-color'] = m.water;
      else if (id === 'landuse_residential') p['fill-color'] = m.residential;
      else if (id === 'building') { p['fill-color'] = m.building; p['fill-outline-color'] = m.buildingOutline; }
      else if (id.includes('motorway') && id.includes('casing')) p['line-color'] = m.motorwayCasing;
      else if (id.includes('motorway')) p['line-color'] = m.motorway;
      else if (id.includes('major_casing')) p['line-color'] = m.majorCasing;
      else if (id.includes('major')) p['line-color'] = m.major;
      else if (id === 'highway_minor' || id === 'highway_path' || id.startsWith('road_')) { if (l.type === 'line') p['line-color'] = m.minor; else p['fill-color'] = m.background; }
      else if (id.startsWith('railway') || id.startsWith('aeroway')) { if (l.type === 'line') p['line-color'] = m.rail; else p['fill-color'] = m.residential; }
      else if (id.startsWith('boundary')) p['line-color'] = m.boundary;
      else if (l.type === 'symbol') {
        const strong = /label_(city|town|village|country|state)/.test(id);
        set('text-color', id.startsWith('water') ? m.waterLabel : strong ? m.labelStrong : m.label);
        p['text-halo-color'] = m.halo;
        p['text-halo-width'] = 1.4;
      }
      // Rules above match by id; drop any key that doesn't belong to this layer's type
      // (e.g. a fill layer whose id contains "motorway").
      const prefix = l.type === 'symbol' ? 'text-' : `${l.type}-`;
      for (const k of Object.keys(p)) if (!k.startsWith(prefix) && !(l.type === 'symbol' && k.startsWith('icon-'))) delete p[k];
      return { ...l, paint: p };
    });
  return style;
}

export type LineColours = Palette & { tripMarker: string; ringFill: string; ringStroke: string; labelBg: string; labelText: string };

/**
 * Colours for overlays. Planning uses the brand green; the live ride ('trip') swaps in the
 * trip accent (orange in dark mode) for the route, boarding dots and stop rings.
 */
export function lineColours(c: Palette, accent: 'route' | 'trip' = 'route'): LineColours {
  const dark = c.mapPin !== '#0F3B33';
  const trip = accent === 'trip';
  return {
    ...c,
    routeLine: trip ? c.tripLine : c.routeLine,
    routeHalo: trip ? c.tripHalo : c.routeHalo,
    tripMarker: trip && dark ? c.tripAccent : c.trotro,
    ringFill: trip && dark ? '#0B1012' : '#FFFFFF',
    ringStroke: trip && dark ? c.tripLine : c.deep,
    labelBg: dark ? 'rgba(20,27,30,0.86)' : 'rgba(233,238,236,0.92)',
    labelText: dark ? '#C9D3D0' : '#2B3835',
  };
}

export function useLineColours(c: Palette, accent?: 'route' | 'trip') {
  return useMemo(() => lineColours(c, accent), [c, accent]);
}

/** Overlay layers for Mate lines; shared by web and native implementations. */
export function lineLayers(c: Palette) {
  return [
    {
      id: 'mate-network', type: 'line' as const,
      filter: ['==', ['get', 'kind'], 'network'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': c.routeLine, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2, 15, 4], 'line-opacity': 0.55 },
    },
    {
      id: 'mate-dim', type: 'line' as const,
      filter: ['all', ['==', ['get', 'state'], 'dim'], ['!=', ['get', 'kind'], 'walk']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': c.routeDim, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3, 15, 5], 'line-opacity': 0.9 },
    },
    {
      id: 'mate-ride-halo', type: 'line' as const,
      filter: ['all', ['==', ['get', 'kind'], 'ride'], ['==', ['get', 'state'], 'active']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': c.routeHalo, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 10, 15, 18] },
    },
    {
      id: 'mate-ride', type: 'line' as const,
      filter: ['all', ['==', ['get', 'kind'], 'ride'], ['==', ['get', 'state'], 'active']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': c.routeLine, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 4, 15, 7] },
    },
    {
      id: 'mate-walk', type: 'line' as const,
      filter: ['all', ['==', ['get', 'kind'], 'walk'], ['!=', ['get', 'state'], 'dim']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': c.walk, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3, 15, 5], 'line-dasharray': [0.1, 2] },
    },
  ];
}

export function lineIds(lines: MapLine[]) {
  return lines.map((l) => `${l.id}:${l.state}:${l.coords.length}`).join('|');
}
