import { Camera, GeoJSONSource, Layer, Map as MLMap, Marker, type CameraRef, type StyleSpecification } from '@maplibre/maplibre-react-native';
import { BusFront, Navigation2 } from 'lucide-react-native';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion, ZoomIn } from 'react-native-reanimated';
import { Text } from '@/components/ui/Text';
import { ACCRA_CENTER } from '@/lib/location';
import { useTheme } from '@/theme/theme';
import { CSS_EASE_OUT, DUR, EASE_OUT } from '@/theme/motion';
import type { Palette } from '@/theme/tokens';
import { easeOutCubic, linesToGeoJSON } from './geometry';
import { lineIds, lineLayers, loadBaseStyle, themedStyle, useLineColours, type LineColours } from './style';
import type { MapMarker, MateMapProps } from './types';

function MarkerBody({ m, c, reduced }: { m: MapMarker; c: LineColours; reduced: boolean }) {
  const entering = useMemo(() => (reduced ? FadeIn.duration(150) : ZoomIn.duration(280).easing(EASE_OUT).delay(m.delay ?? 0)), [reduced, m.delay]);
  const scale = m.selected ? 1.18 : 1;
  let body;
  switch (m.kind) {
    case 'destination':
      body = (
        <View style={{ alignItems: 'center' }}>
          <View style={[s.pin, { backgroundColor: c.mapPin, borderColor: c.mapPin }]}>
            {c.mapPin === '#0F3B33' ? <Navigation2 size={16} color="#FFFFFF" fill="#FFFFFF" /> : <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: '#0B1012' }} />}
          </View>
          <View style={[s.pinTip, { borderTopColor: c.mapPin }]} />
        </View>
      );
      break;
    case 'board':
      body = <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c.tripMarker, borderWidth: 3.5, borderColor: '#FFFFFF' }} />;
      break;
    case 'terminal':
      body = <View style={[s.circle, { width: 28, height: 28, borderRadius: 9, backgroundColor: c.trotro, borderColor: c.surface }]}><BusFront size={15} color={c.onTrotro} strokeWidth={2.3} /></View>;
      break;
    case 'transfer':
    case 'alight':
      body = <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c.ringFill, borderWidth: 4, borderColor: c.ringStroke }} />;
      break;
    case 'origin':
      body = <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: c.userDot, borderWidth: 4, borderColor: '#FFFFFF' }} />;
      break;
    default:
      body = <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: c.trotro, borderWidth: 3, borderColor: c.surface }} />;
  }
  return (
    <Animated.View entering={entering} style={{ alignItems: 'center', transform: [{ scale }], transitionProperty: 'transform', transitionDuration: 180 }} accessibilityLabel={m.label ?? m.kind}>
      {m.label && m.kind !== 'stop' ? (
        <View style={[s.label, { backgroundColor: c.labelBg }]}><Text variant="caption" style={{ fontFamily: 'Inter_600SemiBold', fontSize: 12.5, color: c.labelText }}>{m.label}</Text></View>
      ) : null}
      {body}
    </Animated.View>
  );
}

function UserDot({ c, reduced }: { c: Palette; reduced: boolean }) {
  return (
    <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Your location">
      <Animated.View
        style={[
          { position: 'absolute', width: 22, height: 22, borderRadius: 11, backgroundColor: c.brand },
          reduced
            ? { opacity: 0.25, transform: [{ scale: 1.6 }] }
            : { animationName: { from: { transform: [{ scale: 0.6 }], opacity: 0.55 }, to: { transform: [{ scale: 2.2 }], opacity: 0 } }, animationDuration: '2000ms', animationIterationCount: 'infinite', animationTimingFunction: CSS_EASE_OUT },
        ]}
      />
      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c.userDot, borderWidth: 4, borderColor: '#FFFFFF' }} />
    </View>
  );
}

function MateMap({ lines = [], markers = [], camera, user, drawKey, onMarkerPress, onPress, style, initialCenter, initialZoom, accessibilityLabel, attribution, lineAccent }: MateMapProps) {
  const { c: theme, scheme } = useTheme();
  const c = useLineColours(theme, lineAccent);
  const reduced = useReducedMotion();
  const cam = useRef<CameraRef>(null);
  const [mapStyle, setMapStyle] = useState<StyleSpecification | null>(null);
  const [anim, setAnim] = useState<{ key: string | null; p: number }>({ key: null, p: 1 });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    loadBaseStyle().then((b) => alive && setMapStyle(themedStyle(b, scheme) as unknown as StyleSpecification)).catch(() => {});
    return () => { alive = false; };
  }, [scheme]);

  // Progressive route draw — a rare, explanatory animation; ~30 source updates over 800 ms.
  useEffect(() => {
    if (!drawKey || reduced) return;
    const t0 = Date.now();
    const id = setInterval(() => {
      const x = Math.min(1, (Date.now() - t0) / DUR.routeDraw);
      setAnim({ key: drawKey, p: easeOutCubic(x) });
      if (x >= 1) clearInterval(id);
    }, 33);
    return () => clearInterval(id);
  }, [drawKey, reduced]);
  // a new drawKey starts hidden until the first tick; reduced motion shows the full line at once
  const progress = !drawKey || reduced ? 1 : anim.key === drawKey ? anim.p : 0;

  const sig = lineIds(lines);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => linesToGeoJSON(lines, progress), [sig, progress]);
  const layers = useMemo(() => lineLayers(c), [c]);

  useEffect(() => {
    if (!camera || !loaded) return;
    const pad = { top: 80, right: 40, bottom: 80, left: 40, ...camera.padding };
    const duration = reduced ? 0 : DUR.camera;
    if ('bounds' in camera) cam.current?.fitBounds(camera.bounds, { padding: pad, duration, easing: 'ease' });
    else cam.current?.easeTo({ center: camera.center, zoom: camera.zoom, padding: pad, duration, easing: 'ease' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera?.key, loaded]);

  if (!mapStyle) return <View style={[{ flex: 1, backgroundColor: c.bg }, style]} />;

  return (
    <View style={[{ flex: 1 }, style]} accessibilityLabel={accessibilityLabel}>
      <MLMap
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyle}
        logo={false}
        compass={false}
        touchRotate={false}
        touchPitch={false}
        attributionPosition={attribution && 'top' in attribution ? { top: attribution.top, right: 8 } : { bottom: attribution?.bottom ?? 8, right: 8 }}
        onDidFinishLoadingMap={() => setLoaded(true)}
        onPress={(e) => {
          const ev = e.nativeEvent as unknown as { lngLat?: [number, number] };
          if (ev.lngLat) onPress?.(ev.lngLat);
        }}
      >
        <Camera ref={cam} initialViewState={{ center: initialCenter ?? ACCRA_CENTER, zoom: initialZoom ?? 12.6 }} />
        <GeoJSONSource id="mate-lines" data={data} lineMetrics>
          {layers.map((l) => <Layer key={l.id} {...(l as object as Parameters<typeof Layer>[0])} />)}
        </GeoJSONSource>
        {markers.map((m) => (
          <Marker key={m.id} id={m.id} lngLat={m.lngLat} anchor={m.kind === 'destination' ? 'bottom' : 'center'} onPress={() => onMarkerPress?.(m.id)}>
            <MarkerBody m={m} c={c} reduced={reduced} />
          </Marker>
        ))}
        {user ? (
          <Marker id="user" lngLat={[user.lng, user.lat]} anchor="center">
            <UserDot c={c} reduced={reduced} />
          </Marker>
        ) : null}
      </MLMap>
    </View>
  );
}

export default memo(MateMap);

const s = StyleSheet.create({
  pin: { width: 40, height: 40, borderRadius: 20, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  pinTip: { width: 0, height: 0, borderLeftWidth: 7, borderRightWidth: 7, borderTopWidth: 10, borderLeftColor: 'transparent', borderRightColor: 'transparent', marginTop: -2 },
  circle: { borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  label: { marginBottom: 6, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
});
