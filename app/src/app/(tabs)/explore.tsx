import { router } from 'expo-router';
import { BusFront, Flag, Info, Navigation, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Departures } from '@/components/journey/Departures';
import MateMap from '@/components/map/MateMap';
import type { CameraRequest, MapLine, MapMarker } from '@/components/map/types';
import { SampleBadge, VerificationBadge } from '@/components/ui/Badge';
import { Button, IconButton } from '@/components/ui/Button';
import { ErrorState, OfflineBanner, SampleDataBanner, Skeleton } from '@/components/ui/Feedback';
import { Segmented } from '@/components/ui/Segmented';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { api } from '@/lib/api';
import { planning, setDestination } from '@/lib/journey-store';
import { useLocation } from '@/lib/location';
import type { NetworkResponse, StopDetail } from '@/lib/types';
import { useTheme } from '@/theme/theme';
import { EASE_OUT } from '@/theme/motion';
import { radius } from '@/theme/tokens';

const POP_IN = FadeInDown.duration(260).easing(EASE_OUT);
const POP_OUT = FadeOutDown.duration(200);

export default function ExploreScreen() {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const t = useT();
  const { coords } = useLocation();
  const [net, setNet] = useState<NetworkResponse | null>(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<'all' | 'verified'>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const [detailState, setDetail] = useState<{ id: string; data: StopDetail } | null>(null);
  const [camera, setCamera] = useState<CameraRequest | null>(null);

  const load = () => api.network().then((r) => { setNet(r.data); setError(false); }).catch(() => setError(true));
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!selected) return;
    let alive = true;
    api.stop(selected).then((r) => alive && setDetail({ id: selected, data: r.data })).catch(() => {});
    return () => { alive = false; };
  }, [selected]);
  const detail = detailState?.id === selected ? detailState.data : null;

  const visibleRoutes = useMemo(() => (net?.routes ?? []).filter((r) => filter === 'all' || r.verificationStatus !== 'unverified'), [net, filter]);
  const lines: MapLine[] = useMemo(() => visibleRoutes.map((r) => ({ id: r.id, coords: r.geometry, kind: 'network', state: 'normal' })), [visibleRoutes]);
  const markers: MapMarker[] = useMemo(() => {
    const stops = (net?.stops ?? []).filter((s) => filter === 'all' || s.verificationStatus !== 'unverified');
    return stops.map((s, i) => ({ id: s.id, lngLat: [s.lng, s.lat], kind: s.kind === 'terminal' ? 'terminal' : 'stop', label: s.name, selected: s.id === selected, delay: Math.min(i * 12, 240) }));
  }, [net, filter, selected]);

  const selectStop = (id: string) => {
    setSelected(id);
    const s = net?.stops.find((x) => x.id === id);
    if (s) setCamera({ key: `st:${id}:${Date.now()}`, center: [s.lng, s.lat], zoom: 15, padding: { bottom: 360, top: insets.top + 120 } });
  };

  const s = net?.stops.find((x) => x.id === selected);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <MateMap lines={lines} markers={markers} user={coords} camera={camera} onMarkerPress={selectStop} onPress={() => setSelected(null)} initialZoom={12.2} attribution={{ bottom: Math.max(insets.bottom, 12) + 80 }}
        accessibilityLabel={`Map of ${visibleRoutes.length} trotro lines`} />

      <View style={[styles.top, { paddingTop: insets.top + 10 }]} pointerEvents="box-none">
        <View style={[styles.header, { backgroundColor: c.surface, boxShadow: `0 8px 24px ${c.shadow}` }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="title">{t('explore.title')}</Text>
            {net ? <Text variant="caption" color="textMuted">{t('explore.stops', { n: net.stops.length })} · {t('explore.routes', { n: net.routes.length })}</Text> : <Skeleton width={90} height={14} />}
          </View>
          <Segmented label="Filter lines" value={filter} onChange={setFilter} options={[{ value: 'all', label: t('explore.allLines') }, { value: 'verified', label: t('explore.onlyVerified') }]} />
          {!selected ? <Text variant="caption" color="textMuted">{t('explore.tapStop')}</Text> : null}
        </View>
        <OfflineBanner />
        {net?.dataMode === 'development' ? <SampleDataBanner /> : null}
        {error ? <View style={{ backgroundColor: c.surface, borderRadius: radius.lg }}><ErrorState message={t('common.serverDown')} onRetry={load} /></View> : null}
      </View>

      {s ? (
        <Animated.View key={s.id} entering={POP_IN} exiting={POP_OUT} style={[styles.pop, { bottom: Math.max(insets.bottom, 12) + 96, backgroundColor: c.surface, boxShadow: `0 12px 32px ${c.shadow}` }]}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View style={{ width: 48, height: 48, borderRadius: s.kind === 'terminal' ? 14 : 24, backgroundColor: c.trotro, alignItems: 'center', justifyContent: 'center' }}>
              <BusFront size={24} color={c.onTrotro} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant="title" numberOfLines={1}>{s.name}</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <VerificationBadge status={s.verificationStatus} size="sm" />
                {s.dataSource === 'dev_fixture' ? <SampleBadge /> : null}
              </View>
            </View>
            <IconButton icon={Info} label="Stop details" tone="clear" size={44} onPress={() => router.push({ pathname: '/stop/[id]', params: { id: s.id } })} />
            <IconButton icon={X} label={t('common.close')} tone="clear" size={44} onPress={() => setSelected(null)} />
          </View>
          <Text variant="overline" color="textMuted">{t('explore.departures')}</Text>
          {detail ? <Departures items={detail.departures} limit={3} /> : <View style={{ gap: 8 }}><Skeleton height={56} r={12} /><Skeleton height={56} r={12} /></View>}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label={t('explore.planFrom')} icon={Navigation} variant="secondary" size="md" style={{ flex: 1 }}
              onPress={() => { planning.set({ origin: { lat: s.lat, lng: s.lng, label: s.name }, result: null }); router.push('/search'); }} />
            <Button label={t('explore.planTo')} icon={Flag} size="md" style={{ flex: 1 }}
              onPress={() => { setDestination({ lat: s.lat, lng: s.lng, label: s.name }); router.push('/journeys'); }} />
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 16, right: 16, gap: 10 },
  header: { borderRadius: radius.xl, padding: 16, gap: 12 },
  pop: { position: 'absolute', left: 16, right: 16, borderRadius: radius.xl, padding: 16, gap: 12, maxWidth: 560, alignSelf: 'center' },
});
