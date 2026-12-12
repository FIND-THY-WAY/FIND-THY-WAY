import { router } from 'expo-router';
import { ArrowDownUp, BusFront, ChevronLeft, ChevronRight, MapPin, MapPinOff, Navigation, PersonStanding, Plus, Route as RouteIcon, Search } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { journeyLines, journeyMarkers } from '@/components/journey/mapData';
import { changesLabel, OptionCard } from '@/components/journey/OptionCard';
import { StepTimeline } from '@/components/journey/StepTimeline';
import MateMap from '@/components/map/MateMap';
import type { CameraRequest } from '@/components/map/types';
import { Pill, VerificationBadge } from '@/components/ui/Badge';
import { Button, IconButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, OfflineBanner, SampleDataBanner, Skeleton } from '@/components/ui/Feedback';
import { PressableScale } from '@/components/ui/PressableScale';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { api } from '@/lib/api';
import { compactDuration, distance, fareText, journeyFare, relativeDate } from '@/lib/format';
import { buildInstructions, previewInstructions, shortName, titleCase } from '@/lib/instructions';
import { planning, startTrip, usePlanning } from '@/lib/journey-store';
import { locate, useLocation } from '@/lib/location';
import { distanceToTarget } from '@/lib/trip-progress';
import type { Endpoint, Journey, RideStep } from '@/lib/types';
import { useTheme } from '@/theme/theme';
import { EASE_OUT, STAGGER } from '@/theme/motion';
import { radius } from '@/theme/tokens';

/**
 * Two steps, as in the mockups:
 *  1. options — compare alternatives (three cards) and see one journey's legs, then "Go now";
 *  2. steps   — the step-by-step preview with distance to the first stop, then "Start journey".
 * Both share one map and one sheet; switching swaps the sheet content (cross-fade) and the top pill.
 */
type Mode = 'options' | 'steps';

export default function JourneysScreen() {
  const insets = useSafeAreaInsets();
  const { height: H, width: W } = useWindowDimensions();
  const { c } = useTheme();
  const t = useT();
  const origin = usePlanning((s) => s.origin);
  const destination = usePlanning((s) => s.destination);
  const result = usePlanning((s) => s.result);
  const stale = usePlanning((s) => s.stale);
  const selectedId = usePlanning((s) => s.selectedId);
  const { coords, status } = useLocation();
  const [mode, setMode] = useState<Mode>('options');
  const [req, setReq] = useState<{ key: string; error: string | null }>({ key: '', error: null });
  const [focusStep, setFocusStep] = useState<number | null>(null);
  const [focusCam, setFocusCam] = useState<{ journeyId: string; cam: CameraRequest } | null>(null);
  const [sheetIndex, setSheetIndex] = useState(1);
  const [visibleH, setVisibleH] = useState(0);
  const [retry, setRetry] = useState(0);

  const snapPoints = useMemo(
    () => [Math.round(H * 0.36), Math.round(H * (mode === 'steps' ? 0.72 : 0.62)), Math.round(H - insets.top - 72)],
    [H, insets.top, mode],
  );

  useEffect(() => { if (status === 'idle') locate(); }, [status]);
  useEffect(() => { if (!destination) router.replace('/search'); }, [destination]);

  const from: Endpoint | null = origin ?? (coords ? { lat: coords.lat, lng: coords.lng, label: t('journeys.yourLocation') } : null);
  const fromKey = from ? `${from.lat.toFixed(3)},${from.lng.toFixed(3)}` : null;
  const destKey = destination ? destination.placeId ?? `${destination.lat},${destination.lng}` : null;

  // plan whenever the endpoints change (GPS jitter under ~100 m doesn't refetch)
  const reqKey = `${fromKey}>${destKey}#${retry}`;
  useEffect(() => {
    if (!from || !destination) return;
    let alive = true;
    api.plan(from, destination)
      .then((r) => {
        if (!alive) return;
        planning.set({ result: r.data, stale: r.stale, selectedId: r.data.journeys[0]?.id ?? null });
        setFocusStep(null);
        setFocusCam(null);
        setMode('options');
        setReq({ key: reqKey, error: null });
      })
      .catch(() => alive && setReq({ key: reqKey, error: t('common.serverDown') }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reqKey]);
  const loading = !!(from && destination) && req.key !== reqKey;
  const error = req.key === reqKey ? req.error : null;

  const journeys = useMemo(() => result?.journeys ?? [], [result]);
  const selected = journeys.find((j) => j.id === selectedId) ?? journeys[0] ?? null;
  const destLabel = result?.to.label ?? destination?.label ?? '';
  const allSteps = useMemo(() => (selected ? buildInstructions(selected, destLabel, t) : []), [selected, destLabel, t]);
  const steps = useMemo(() => (selected ? previewInstructions(allSteps, selected, destLabel, t) : []), [allSteps, selected, destLabel, t]);
  const anyFixture = journeys.some((j) => j.reliability.devFixture);

  // map content: selected journey on top, alternatives dim beneath (only while comparing)
  const lines = useMemo(() => {
    if (!selected) return [];
    const others = mode === 'options' ? journeys.filter((j) => j !== selected).flatMap((j) => journeyLines(j, 'dim')) : [];
    return [...others, ...journeyLines(selected, 'active')];
  }, [journeys, selected, mode]);
  const markers = useMemo(() => {
    if (!selected) return destination && destination.lat ? [{ id: 'destination', lngLat: [destination.lng, destination.lat] as [number, number], kind: 'destination' as const }] : [];
    const target = focusStep != null ? steps[focusStep] : null;
    const ride = target?.kind === 'board' && target.rideStepIndex != null ? (selected.steps[target.rideStepIndex] as RideStep) : null;
    return journeyMarkers(selected, destLabel, { showOrigin: !!origin, selectedId: ride ? `board:${ride.board.id}` : null })
      // the mockups label stops on the map, not the destination (its name is in the top pill)
      .map((m) => (m.kind === 'destination' ? { ...m, label: undefined } : m.label ? { ...m, label: shortName(m.label) } : m));
  }, [selected, destLabel, origin, focusStep, steps, destination]);

  const mapPadding = { top: insets.top + 84, bottom: (visibleH || snapPoints[1]) + 24, left: 40, right: 40 };

  // frame the whole journey when the selection (or sheet height) changes; a tapped step overrides it
  const selectionCam = useMemo<CameraRequest | null>(
    () => (selected ? { key: `j:${selected.id}:${visibleH}:${mode}`, bounds: selected.bounds, padding: mapPadding } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selected?.id, visibleH, mode],
  );
  const camera = focusCam && focusCam.journeyId === selected?.id ? focusCam.cam : selectionCam;

  const focus = (i: number) => {
    if (!selected) return;
    setFocusStep(i);
    const s = steps[i];
    const key = `s:${i}:${Date.now()}`;
    if (s.focus.bounds) setFocusCam({ journeyId: selected.id, cam: { key, bounds: s.focus.bounds, padding: mapPadding, maxZoom: 16.5 } });
    else if (s.focus.center) setFocusCam({ journeyId: selected.id, cam: { key, center: s.focus.center, zoom: 16, padding: mapPadding } });
  };

  const select = (id: string) => {
    planning.set({ selectedId: id });
    setFocusStep(null);
    setFocusCam(null);
  };

  const swap = () => {
    if (!destination) return;
    const newOrigin = destination;
    const newDest = origin ?? (coords ? { lat: coords.lat, lng: coords.lng, label: t('journeys.yourLocation') } : null);
    if (!newDest) return;
    planning.set({ origin: newOrigin, destination: newDest, result: null, selectedId: null });
  };

  const toSteps = () => { setMode('steps'); setSheetIndex(1); setFocusStep(null); setFocusCam(null); };
  const toOptions = () => { setMode('options'); setSheetIndex(1); setFocusStep(null); setFocusCam(null); };
  const back = () => (mode === 'steps' ? toOptions() : router.back());

  const go = () => {
    if (!selected) return;
    startTrip(selected, destLabel);
    router.push('/trip');
  };

  const firstRideId = selected ? (selected.steps.find((s) => s.type === 'ride') as RideStep | undefined)?.options[0].id ?? '' : '';
  // cards share the row equally, like the mockup; more than three scroll
  const cols = Math.min(Math.max(journeys.length, 1), 3);
  const cardW = Math.floor((Math.min(W, 640) - 32 - 10 * (cols - 1)) / cols);
  const needsOrigin = !from && (status === 'denied' || status === 'unavailable');

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <MateMap lines={lines} markers={markers} camera={camera} user={coords} drawKey={selected ? `${selected.id}` : null}
        onMarkerPress={(id) => { if (id.startsWith('board:') || id.startsWith('alight:')) router.push({ pathname: '/stop/[id]', params: { id: id.split(':')[1] } }); }}
        style={{ height: H }}
        attribution={{ top: insets.top + 84 }}
        accessibilityLabel={selected ? `Map of the selected journey to ${destLabel}` : 'Map'} />

      <View style={[styles.topBar, { paddingTop: insets.top + 10 }]} pointerEvents="box-none">
        <IconButton icon={ChevronLeft} label={t('common.back')} onPress={back} />
        {mode === 'steps' && selected ? (
          <Animated.View key="steps" entering={FadeIn.duration(200)} style={{ flex: 1 }}>
            <FirstStepPill step={allSteps[0]} coords={coords} />
          </Animated.View>
        ) : (
          <Animated.View key="options" entering={FadeIn.duration(200)} style={{ flex: 1 }}>
            <PressableScale onPress={() => router.push('/search')} accessibilityRole="search" accessibilityLabel={`Destination: ${destLabel}. Change`} pressedScale={0.985}
              style={[styles.topPill, { backgroundColor: c.surface, boxShadow: `0 6px 20px ${c.shadow}` }]}>
              <Search size={21} color={c.textMuted} strokeWidth={2.3} />
              <Text variant="headline" numberOfLines={1} style={{ flex: 1, fontSize: 18 }}>{destLabel}</Text>
            </PressableScale>
          </Animated.View>
        )}
      </View>

      <Sheet
        snapPoints={snapPoints}
        index={sheetIndex}
        onIndexChange={setSheetIndex}
        onSettle={setVisibleH}
        header={
          mode === 'steps' && selected ? (
            <Animated.View key="h-steps" entering={FadeIn.duration(180)} style={{ paddingHorizontal: 18, paddingBottom: 8 }}>
              <Summary j={selected} destLabel={destLabel} />
            </Animated.View>
          ) : (
            <Animated.View key="h-options" entering={FadeIn.duration(180)} style={{ paddingHorizontal: 16, gap: 14, paddingBottom: 12 }}>
              <Endpoints from={from?.label ?? (status === 'locating' ? t('home.locating') : t('search.from'))} to={destination?.label ?? ''} onSwap={swap} />
              {journeys.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }} scrollEnabled={journeys.length > 3}
                  accessibilityRole="radiogroup" accessibilityLabel={journeys.length === 1 ? t('journeys.oneOption') : t('journeys.options', { n: journeys.length })}>
                  {journeys.map((j, i) => (
                    <Animated.View key={j.id} entering={FadeInRight.duration(260).easing(EASE_OUT).delay(i * STAGGER)}>
                      <OptionCard j={j} selected={j === selected} onPress={() => select(j.id)} width={cardW} />
                    </Animated.View>
                  ))}
                </ScrollView>
              ) : null}
            </Animated.View>
          )
        }
      >
        <ScrollView contentContainerStyle={{ paddingHorizontal: mode === 'steps' ? 8 : 16, paddingBottom: (snapPoints[2] - (visibleH || snapPoints[1])) + 150, gap: 12 }}>
          <OfflineBanner force={stale} />

          {needsOrigin ? (
            <EmptyState icon={MapPinOff} title={t('home.locationDenied')} action={{ label: t('search.from'), icon: MapPin, onPress: () => router.push({ pathname: '/search', params: { mode: 'origin' } }) }} />
          ) : null}

          {loading && !journeys.length ? <LoadingSkeleton /> : null}
          {error && !journeys.length ? <ErrorState message={error} onRetry={() => setRetry((r) => r + 1)} /> : null}

          {result && !journeys.length && !loading ? (
            <EmptyState icon={RouteIcon}
              title={result.reason ? t(`journeys.reason.${result.reason}`, { place: destLabel }) : t('journeys.reason.no_connection')}
              body={[result.detail?.nearestStop ? t('journeys.nearestStop', { name: result.detail.nearestStop.name, dist: distance(result.detail.nearestStop.meters) }) : null, result.reason !== 'already_there' ? t('journeys.reasonHelp') : null].filter(Boolean).join(' ')}
              action={result.reason !== 'already_there' ? { label: t('journeys.addRoute'), icon: Plus, onPress: () => router.push({ pathname: '/report', params: { type: 'new_route', alightName: destLabel } }) } : undefined} />
          ) : null}

          {selected && mode === 'options' ? (
            <Animated.View key={`d:${selected.id}`} entering={FadeInDown.duration(240).easing(EASE_OUT)} style={{ gap: 12 }}>
              <JourneyDetail j={selected} />
              {anyFixture ? <SampleDataBanner /> : null}
            </Animated.View>
          ) : null}

          {selected && mode === 'steps' ? (
            <Animated.View key={`s:${selected.id}`} entering={FadeInDown.duration(240).easing(EASE_OUT)} style={{ gap: 12 }}>
              <StepTimeline steps={steps} selected={focusStep} onSelect={focus} />
              <Text variant="caption" color="textSubtle" style={{ paddingHorizontal: 12 }}>{t('journeys.estimatesNote')}</Text>
              {anyFixture ? <SampleDataBanner style={{ marginHorizontal: 8 }} /> : null}
            </Animated.View>
          ) : null}
        </ScrollView>
      </Sheet>

      {selected ? (
        <Animated.View entering={FadeInDown.duration(280).easing(EASE_OUT)} style={[styles.cta, { paddingBottom: Math.max(insets.bottom, 14), backgroundColor: c.surface }]}>
          {mode === 'options' ? (
            <Button key="go" label={t('journeys.goNow')} icon={Navigation} onPress={toSteps} glow />
          ) : (
            <>
              <Button key="start" label={t('journeys.go')} icon={Navigation} onPress={go} glow />
              <PressableScale onPress={() => router.push({ pathname: '/report', params: { routeId: firstRideId } })} accessibilityRole="link" style={{ alignSelf: 'center', paddingVertical: 10 }}>
                <Text variant="label" color="brandInk" style={{ fontFamily: 'Inter_600SemiBold' }}>{t('journeys.reportChange')}</Text>
              </PressableScale>
            </>
          )}
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Top pill in the steps view: how far to the first thing you do (usually walking to the stop). */
function FirstStepPill({ step, coords }: { step: ReturnType<typeof buildInstructions>[number] | undefined; coords: { lat: number; lng: number } | null }) {
  const { c } = useTheme();
  const t = useT();
  if (!step) return null;
  const walking = step.kind === 'walk';
  const meters = distanceToTarget(step, coords);
  const d = meters != null ? distance(meters).split(' ') : null;
  const place = step.title.replace(/^(Walk to|Board a trotro to)\s+/, '');
  return (
    <View style={[styles.topPill, { backgroundColor: c.surface, boxShadow: `0 6px 20px ${c.shadow}`, paddingLeft: 8 }]}
      accessibilityLabel={d ? `${d.join(' ')} ${t('journeys.toPlace', { place })}` : step.title}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: walking ? c.deep : c.trotro, alignItems: 'center', justifyContent: 'center' }}>
        {walking ? <PersonStanding size={20} color={c.onDeep} strokeWidth={2.3} /> : <BusFront size={20} color={c.onTrotro} strokeWidth={2.3} />}
      </View>
      {d && walking ? (
        <>
          <Text variant="hero" style={{ fontSize: 28, lineHeight: 34 }}>{d[0]} {d[1]}</Text>
          <Text variant="label" color="textMuted" numberOfLines={1} style={{ flex: 1, fontFamily: 'Inter_600SemiBold' }}>{t('journeys.toPlace', { place: shortName(place) })}</Text>
        </>
      ) : (
        <Text variant="headline" numberOfLines={1} style={{ flex: 1 }}>{step.title}</Text>
      )}
    </View>
  );
}

function Endpoints({ from, to, onSwap }: { from: string; to: string; onSwap: () => void }) {
  const { c } = useTheme();
  const t = useT();
  return (
    <View style={[styles.endpoints, { backgroundColor: c.surfaceAlt }]}>
      <View style={{ flex: 1 }}>
        <PressableScale onPress={() => router.push({ pathname: '/search', params: { mode: 'origin' } })} style={styles.endRow} accessibilityLabel={`${t('search.from')}: ${from}`}>
          <View style={[styles.dot, { backgroundColor: c.brandSoft }]}><View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: c.brandInk }} /></View>
          <Text variant="headline" numberOfLines={1} style={{ flex: 1 }}>{from}</Text>
        </PressableScale>
        <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: c.border, marginRight: 12 }} />
        <PressableScale onPress={() => router.push('/search')} style={styles.endRow} accessibilityLabel={`Destination: ${to}`}>
          <View style={[styles.dot, { backgroundColor: c.brandSoft }]}><MapPin size={16} color={c.brandInk} strokeWidth={2.3} /></View>
          <Text variant="headline" numberOfLines={1} style={{ flex: 1 }}>{to}</Text>
        </PressableScale>
      </View>
      <IconButton icon={ArrowDownUp} label={t('journeys.swap')} onPress={onSwap} size={52} />
    </View>
  );
}

/** The selected journey, as in the "route options" mockup: legs, where to board, last checked. */
function JourneyDetail({ j }: { j: Journey }) {
  const { c } = useTheme();
  const t = useT();
  const first = j.steps.find((s) => s.type === 'ride') as RideStep | undefined;
  const primary = first?.options[0];
  const fare = primary ? fareText(primary.fare) : null;
  const checked = primary?.lastVerifiedAt ? t('journeys.lastCheckedShort', { date: relativeDate(primary.lastVerifiedAt) ?? '' }) : t('journeys.neverChecked');
  return (
    <View style={[styles.detail, { borderColor: c.border, backgroundColor: c.surface }]}>
      {j.badges.length ? (
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {j.badges.map((b) => <Pill key={b} tone="brand" label={t(`badge.${b}`)} size="sm" />)}
        </View>
      ) : null}
      <LegChips j={j} />
      {first && primary ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.trotro, alignItems: 'center', justifyContent: 'center' }}>
            <MapPin size={18} color={c.onTrotro} strokeWidth={2.4} />
          </View>
          <Text variant="body" style={{ flex: 1 }}>
            {t('journeys.boardAtFare', { stop: '' }).trim()} <Text variant="bodyStrong">{first.board.name}</Text>
            {fare ? ` · GH₵ ${fare}` : ` · ${t('journeys.fareUnknown')}`}
          </Text>
          <VerificationBadge status={primary.verificationStatus} size="sm" />
        </View>
      ) : null}
      <PressableScale onPress={() => router.push({ pathname: '/report', params: { routeId: primary?.id ?? '' } })} accessibilityRole="link" hitSlop={8}>
        <Text variant="label" color="brandInk" style={{ fontFamily: 'Inter_600SemiBold', textDecorationLine: 'underline' }}>
          {checked} · {t('journeys.suggestFix')}
        </Text>
      </PressableScale>
    </View>
  );
}

/** "To 37 Military Hospital  ~50 min / 1 change at Circle · GH₵ 12–14 total" */
function Summary({ j, destLabel }: { j: Journey; destLabel: string }) {
  const t = useT();
  const fare = journeyFare(j);
  const changes = changesLabel(t, j);
  const transferText = j.transferPoints.length ? t('journeys.changesAt', { changes, list: j.transferPoints.map(shortName).join(', ') }) : changes;
  const fareStr = fare.text ? t('journeys.fareTotal', { fare: `${fare.text}${fare.partial ? '+' : ''}` }) : t('journeys.fareUnknown');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="display" numberOfLines={2} style={{ fontSize: 25, lineHeight: 31 }}>{t('journeys.title', { place: destLabel })}</Text>
        {/* keep "GH₵ 12–14" on one line: no break at the space or the dash */}
        <Text variant="body" color="textMuted">{transferText} · {fareStr.replace('GH₵ ', 'GH₵\u00A0').replace(/–/g, '\u2060–\u2060')}</Text>
      </View>
      <Text variant="hero" style={{ fontSize: 30, lineHeight: 36 }}>~{compactDuration(j.totalMinutes)}</Text>
    </View>
  );
}

/** Leg strip: walk minutes and each ride as "From → To"; wraps cleanly (each chip carries its arrow). */
function LegChips({ j }: { j: Journey }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }} accessibilityRole="summary">
      {j.steps.map((s, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {i > 0 ? <ChevronRight size={16} color={c.textSubtle} /> : null}
          {s.type === 'walk' ? (
            <View style={[styles.legChip, { backgroundColor: c.surfaceAlt }]} accessibilityLabel={`Walk ${Math.max(1, Math.round(s.minutes))} minutes`}>
              <PersonStanding size={17} color={c.text} />
              <Text variant="label" style={{ fontFamily: 'Inter_600SemiBold' }}>{Math.max(1, Math.round(s.minutes))}</Text>
            </View>
          ) : (
            <View style={[styles.legChip, { backgroundColor: c.deep, paddingHorizontal: 16 }]}>
              <Text variant="label" style={{ color: c.onDeep, fontFamily: 'Inter_600SemiBold' }} numberOfLines={1}>
                {shortName(s.board.name)} → {titleCase(s.options[0].inscription)}
              </Text>
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

function LoadingSkeleton() {
  const t = useT();
  return (
    <View style={{ gap: 14 }} accessibilityLabel={t('journeys.finding')}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[0, 1, 2].map((k) => <Skeleton key={k} width="31%" height={72} r={radius.lg} />)}
      </View>
      <Skeleton width="100%" height={150} r={radius.lg} />
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { position: 'absolute', top: 0, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  topPill: { height: 56, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20 },
  endpoints: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, paddingLeft: 14, paddingRight: 12, gap: 8 },
  endRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54 },
  dot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  detail: { borderWidth: 1.5, borderRadius: radius.xl, padding: 16, gap: 16 },
  legChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 38, borderRadius: 19 },
  cta: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12 },
});
