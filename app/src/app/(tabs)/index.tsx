import { router } from 'expo-router';
import { WifiOff, BusFront, GraduationCap, Hospital, LocateFixed, MapPinOff, Moon, Navigation, Search, Settings2, ShoppingBag, Sun } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MateMap from '@/components/map/MateMap';
import type { CameraRequest, MapMarker } from '@/components/map/types';
import { VerificationBadge } from '@/components/ui/Badge';
import { Button, IconButton } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { OfflineBanner, Skeleton } from '@/components/ui/Feedback';
import { PressableScale } from '@/components/ui/PressableScale';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { api } from '@/lib/api';
import { distance } from '@/lib/format';
import { useHealth } from '@/lib/health';
import { locate, useLocation } from '@/lib/location';
import { setSetting } from '@/lib/settings';
import type { NearestStopResponse, NetworkStop } from '@/lib/types';
import { useTheme } from '@/theme/theme';
import { EASE_OUT } from '@/theme/motion';
import { radius } from '@/theme/tokens';

const CARD_IN = FadeInDown.duration(300).easing(EASE_OUT);
const LAYOUT = LinearTransition.duration(220).easing(EASE_OUT);

export default function PlanScreen() {
  const insets = useSafeAreaInsets();
  const { c, scheme } = useTheme();
  const t = useT();
  const { status, coords, outsideArea } = useLocation();
  const { dataMode } = useHealth();
  // undefined = loading, null = none within walking distance, 'error' = couldn't ask the server
  const [nearest, setNearest] = useState<NearestStopResponse['stop'] | null | undefined | 'error'>(undefined);
  const [retry, setRetry] = useState(0);
  const [stops, setStops] = useState<NetworkStop[]>([]);
  const [recenter, setRecenter] = useState(0);

  useEffect(() => { if (status === 'idle') locate(); }, [status]);

  // centre on the user once we know where they are (and whenever they tap "show my location")
  const camera = useMemo<CameraRequest | null>(
    () => (coords && !outsideArea ? { key: `me-${coords.lat.toFixed(4)},${coords.lng.toFixed(4)}-${recenter}`, center: [coords.lng, coords.lat], zoom: recenter ? 15 : 14.2, padding: { bottom: 220 } } : null),
    [coords, outsideArea, recenter],
  );

  useEffect(() => {
    if (!coords || outsideArea) return;
    let alive = true;
    api.nearestStop(coords.lat, coords.lng)
      .then((r) => alive && setNearest(r.data.withinWalkingDistance ? r.data.stop : null))
      .catch(() => alive && setNearest('error'));
    return () => { alive = false; };
  }, [coords?.lat, coords?.lng, outsideArea, coords, retry]);

  useEffect(() => {
    api.network().then((r) => setStops(r.data.stops)).catch(() => {});
  }, []);

  const markers = useMemo<MapMarker[]>(
    () => stops.map((s, i) => ({ id: s.id, lngLat: [s.lng, s.lat], kind: s.kind === 'terminal' ? 'terminal' : 'stop', label: s.name, selected: nearest && nearest !== 'error' ? nearest.id === s.id : false, delay: Math.min(i * 15, 300) })),
    [stops, nearest],
  );

  const goSearch = (params?: Record<string, string>) => router.push({ pathname: '/search', params });
  const bottomSpace = Math.max(insets.bottom, 12) + 68 + 18;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <MateMap
        attribution={{ top: insets.top + 150 }}
        markers={markers}
        user={coords}
        camera={camera}
        onMarkerPress={(id) => router.push({ pathname: '/stop/[id]', params: { id } })}
        accessibilityLabel="Map of Accra with trotro stops near you"
      />

      {/* top: search + categories */}
      <View style={[styles.top, { paddingTop: insets.top + 10 }]} pointerEvents="box-none">
        {/* one pill, as in the mockup: search on the left, a divider, then settings */}
        <View style={[styles.search, { backgroundColor: c.surface, boxShadow: `0 8px 24px ${c.shadow}` }]}>
          <PressableScale onPress={() => goSearch()} accessibilityLabel={t('home.searchPlaceholder')} accessibilityRole="search" pressedScale={0.985}
            style={styles.searchHit}>
            <Search size={22} color={c.text} strokeWidth={2.3} />
            <Text variant="headline" color="textMuted" style={{ flex: 1, fontSize: 17, fontFamily: 'Inter_500Medium' }} numberOfLines={1}>
              {t('home.searchPlaceholder')}
            </Text>
          </PressableScale>
          <View style={{ width: StyleSheet.hairlineWidth * 2, height: 26, backgroundColor: c.border }} />
          <PressableScale onPress={() => router.push('/settings')} accessibilityLabel={t('home.settings')} pressedScale={0.9} style={styles.searchAction}>
            <Settings2 size={21} color={c.brandInk} strokeWidth={2.2} />
          </PressableScale>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cats} style={{ flexGrow: 0 }}>
          <Chip size="sm" label={t('cat.stations')} icon={BusFront} elevated onPress={() => goSearch({ category: 'stations' })} />
          <Chip size="sm" label={t('cat.markets')} icon={ShoppingBag} elevated onPress={() => goSearch({ category: 'markets' })} />
          <Chip size="sm" label={t('cat.hospitals')} icon={Hospital} elevated onPress={() => goSearch({ category: 'hospitals' })} />
          <Chip size="sm" label={t('cat.schools')} icon={GraduationCap} elevated onPress={() => goSearch({ category: 'schools' })} />
        </ScrollView>
        <OfflineBanner style={{ marginHorizontal: 16, marginTop: 4 }} />
      </View>

      {/* bottom: map controls + nearest boarding card */}
      <View style={[styles.bottom, { bottom: bottomSpace }]} pointerEvents="box-none">
        <View style={styles.controls} pointerEvents="box-none">
          <IconButton icon={LocateFixed} label={t('home.recenter')} onPress={() => { locate(); setRecenter((n) => n + 1); }} />
          <IconButton icon={scheme === 'dark' ? Sun : Moon} label={t('home.theme')} onPress={() => setSetting('themePref', scheme === 'dark' ? 'light' : 'dark')} />
        </View>

        <Animated.View entering={CARD_IN} layout={LAYOUT} style={[styles.card, { backgroundColor: c.surface, boxShadow: `0 12px 32px ${c.shadow}` }]}>
          <NearestCard status={status} outsideArea={outsideArea} nearest={nearest} devData={dataMode === 'development'} onRetry={() => { setNearest(undefined); setRetry((n) => n + 1); }} />
          <Button label={t('home.findTrotro')} icon={Navigation} onPress={() => goSearch()} glow />
        </Animated.View>
      </View>
    </View>
  );
}

function NearestCard({ status, outsideArea, nearest, devData, onRetry }: { status: string; outsideArea: boolean; nearest: NearestStopResponse['stop'] | null | undefined | 'error'; devData: boolean; onRetry: () => void }) {
  const { c } = useTheme();
  const t = useT();
  const chooseStart = () => router.push({ pathname: '/search', params: { mode: 'origin' } });

  if (status === 'denied' || status === 'unavailable' || outsideArea) {
    const msg = outsideArea ? t('home.outsideArea') : status === 'denied' ? t('home.locationDenied') : t('home.locationUnavailable');
    return (
      <PressableScale onPress={chooseStart} style={styles.nearRow} accessibilityLabel={msg}>
        <View style={[styles.nearIcon, { backgroundColor: c.surfaceAlt }]}><MapPinOff size={26} color={c.textMuted} /></View>
        <Text variant="body" color="textMuted" style={{ flex: 1 }}>{msg}</Text>
      </PressableScale>
    );
  }
  if (status === 'locating' || status === 'idle' || nearest === undefined) {
    return (
      <View style={styles.nearRow} accessibilityLabel={t('home.locating')}>
        <Skeleton width={60} height={60} r={18} />
        <View style={{ flex: 1, gap: 8 }}><Skeleton width="45%" height={14} /><Skeleton width="75%" height={20} /></View>
      </View>
    );
  }
  if (nearest === 'error') {
    return (
      <PressableScale onPress={onRetry} style={styles.nearRow} accessibilityLabel={`${t('common.serverDown')} ${t('common.retry')}`}>
        <View style={[styles.nearIcon, { backgroundColor: c.surfaceAlt }]}><WifiOff size={26} color={c.textMuted} /></View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="body" color="textMuted">{t('common.serverDown')}</Text>
          <Text variant="label" color="brandInk">{t('common.retry')}</Text>
        </View>
      </PressableScale>
    );
  }
  if (nearest === null) {
    return (
      <View style={styles.nearRow}>
        <View style={[styles.nearIcon, { backgroundColor: c.surfaceAlt }]}><BusFront size={26} color={c.textMuted} /></View>
        <Text variant="body" color="textMuted" style={{ flex: 1 }}>{t('home.noStopNear')}</Text>
      </View>
    );
  }
  return (
    <PressableScale onPress={() => router.push({ pathname: '/stop/[id]', params: { id: nearest.id } })} style={styles.nearRow} accessibilityLabel={`${t('home.nearestBoarding')}: ${nearest.name}, ${t('home.walkMin', { n: nearest.walkMinutes })}`}>
      <View style={[styles.nearIcon, { backgroundColor: c.trotro }]}><BusFront size={26} color={c.onTrotro} strokeWidth={2.3} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        {/* fixtures stay labelled, compactly, so the card keeps the mockup's shape */}
        <Text variant="caption" color="textMuted" numberOfLines={1}>{devData && nearest.dataSource === 'dev_fixture' ? t('home.nearestSample') : t('home.nearestBoarding')}</Text>
        <Text variant="title" numberOfLines={2} style={{ fontSize: 20, lineHeight: 25 }}>{nearest.name}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 6 }}>
        <Text variant="numeral" accessibilityLabel={`${t('home.walkMin', { n: nearest.walkMinutes })}, ${distance(nearest.meters * 1.3)}`}>{nearest.walkMinutes}<Text variant="label" style={{ fontFamily: 'Sora_700Bold', fontSize: 18 }}> {t('common.min')}</Text></Text>
        <VerificationBadge status={nearest.verificationStatus} size="sm" />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 0, right: 0, top: 0, gap: 10 },
  search: { marginHorizontal: 16, height: 60, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', paddingRight: 6 },
  searchHit: { flex: 1, height: 60, flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 20, paddingRight: 12 },
  searchAction: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  cats: { gap: 10, paddingHorizontal: 16, paddingVertical: 6 },
  bottom: { position: 'absolute', left: 16, right: 16, gap: 12 },
  controls: { alignSelf: 'flex-end', gap: 12 },
  card: { borderRadius: radius.xl, padding: 16, paddingTop: 18, gap: 16, maxWidth: 560, width: '100%', alignSelf: 'center' },
  nearRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64 },
  nearIcon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
