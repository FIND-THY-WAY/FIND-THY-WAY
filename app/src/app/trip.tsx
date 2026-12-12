import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { ArrowDownUp, Banknote, Bell, BellOff, BellRing, BusFront, CircleCheck, Clock, Flag, MessageCircle, PersonStanding, Share2, ThumbsUp, X, type LucideIcon } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOutUp, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { journeyLines, journeyMarkers } from '@/components/journey/mapData';
import { StepTimeline } from '@/components/journey/StepTimeline';
import MateMap from '@/components/map/MateMap';
import type { CameraRequest } from '@/components/map/types';
import { Button } from '@/components/ui/Button';
import { Banner } from '@/components/ui/Feedback';
import { SampleBadge } from '@/components/ui/Badge';
import { PressableScale } from '@/components/ui/PressableScale';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { api } from '@/lib/api';
import { arrivalClock, compactDuration, distance, journeyFare, minutes, minutesUnit } from '@/lib/format';
import { buildInstructions, shortName, titleCase } from '@/lib/instructions';
import { endTrip, trip, useTrip } from '@/lib/journey-store';
import { locationStore, startWatching, stopWatching, useLocation } from '@/lib/location';
import { settingsStore } from '@/lib/settings';
import { distanceToTarget, evaluate, remainingMinutes, stopsLeft } from '@/lib/trip-progress';
import type { RideStep } from '@/lib/types';
import { useTheme } from '@/theme/theme';
import { EASE_OUT } from '@/theme/motion';
import { radius } from '@/theme/tokens';

const CALLOUT_IN = FadeInDown.duration(260).easing(EASE_OUT);
const CALLOUT_OUT = FadeOutUp.duration(200);

const haptic = (kind: 'success' | 'warning' | 'light') => {
  if (Platform.OS === 'web' || !settingsStore.get().haptics) return;
  if (kind === 'light') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  else Haptics.notificationAsync(kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning);
};

export default function TripScreen() {
  const insets = useSafeAreaInsets();
  const { height: H, width: W } = useWindowDimensions();
  const narrow = W < 380;
  const { c } = useTheme();
  const t = useT();
  const reduced = useReducedMotion();
  const journey = useTrip((s) => s.journey);
  const destinationLabel = useTrip((s) => s.destinationLabel) ?? '';
  const current = useTrip((s) => s.current);
  const alertsOn = useTrip((s) => s.alertsOn);
  const { coords, status } = useLocation();
  const [showSteps, setShowSteps] = useState(false);
  const [alertKey, setAlertKey] = useState<string | null>(null);
  const [manualCam, setManualCam] = useState<{ stepKey: string; cam: CameraRequest } | null>(null);
  const [feedback, setFeedback] = useState<'idle' | 'sending' | 'sent'>('idle');

  useEffect(() => { if (!journey) router.replace('/'); }, [journey]);
  useEffect(() => { startWatching(); return () => stopWatching(); }, []);

  const steps = useMemo(() => (journey ? buildInstructions(journey, destinationLabel, t) : []), [journey, destinationLabel, t]);
  const step = steps[Math.min(current, steps.length - 1)];
  const arrived = step?.kind === 'arrive';

  const alerting = !!step && alertKey === step.key;

  const advance = () => {
    trip.set((s) => ({ current: Math.min(s.current + 1, steps.length - 1) }));
    haptic(current + 1 >= steps.length - 1 ? 'success' : 'light');
  };

  // GPS-driven progress + "get off soon" alert (fires once per step). Runs on each location
  // update via a store subscription; the latest step/journey are read from a ref.
  const live = useRef({ step, journey, steps, alertsOn });
  useEffect(() => { live.current = { step, journey, steps, alertsOn }; });
  useEffect(() => {
    const check = () => {
      const { step: st, journey: j, steps: all, alertsOn: on } = live.current;
      if (!j || !st || st.kind === 'arrive') return;
      const r = evaluate(st, j, locationStore.get().coords);
      if (r.advance) {
        trip.set((s) => ({ current: Math.min(s.current + 1, all.length - 1) }));
        haptic('light');
        return;
      }
      if (r.alert === 'next_stop' && on && settingsStore.get().alertBeforeStop) {
        setAlertKey((prev) => {
          if (prev !== st.key) haptic('warning');
          return st.key;
        });
      }
    };
    return locationStore.subscribe(check);
  }, []);

  // camera follows the current step; tapping a step in the list overrides until the step changes
  const pad = { top: insets.top + 170, bottom: 260 + insets.bottom, left: 40, right: 40 };
  const stepCam = useMemo<CameraRequest | null>(() => {
    if (!step) return null;
    if (step.focus.bounds) return { key: `t:${step.key}`, bounds: step.focus.bounds, padding: pad, maxZoom: 16 };
    if (step.focus.center) return { key: `t:${step.key}`, center: step.focus.center, zoom: 16, padding: pad };
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step?.key, insets.top]);
  const camera = manualCam && manualCam.stepKey === step?.key ? manualCam.cam : stepCam;

  const lines = useMemo(() => {
    if (!journey) return [];
    const stepIndex = step?.rideStepIndex ?? journey.steps.length;
    const completed = step ? (step.kind === 'walk' ? Number(step.key.slice(1)) : step.kind === 'board' ? stepIndex : stepIndex) : 0;
    return journeyLines(journey, 'active', completed);
  }, [journey, step]);
  const markers = useMemo(() => (journey ? journeyMarkers(journey, destinationLabel) : []), [journey, destinationLabel]);

  if (!journey || !step) return null;

  const currentRide = step.rideStepIndex != null ? (journey.steps[step.rideStepIndex] as RideStep) : (journey.steps.find((s, i) => s.type === 'ride' && i > Number(step.key.slice(1))) as RideStep | undefined);
  const left = currentRide ? (step.kind === 'alight' || step.kind === 'change' ? stopsLeft(currentRide, coords) : currentRide.stopsCount) : 0;
  const remain = remainingMinutes(steps, current);
  const fare = journeyFare(journey);
  const dist = distanceToTarget(step, coords);
  const targetLabel = step.kind === 'change' ? t('trip.toChange') : step.kind === 'alight' ? t('trip.toStop') : step.kind === 'walk' ? (current === steps.length - 2 ? t('trip.toDestination') : `to ${shortName(shortTarget(step.title))}`) : t('trip.toStop');
  const primary = step.kind === 'walk' ? t('trip.imHere') : step.kind === 'board' ? t('trip.iBoarded') : step.kind === 'arrive' ? null : t('trip.iGotOff');

  const confirmEnd = () => {
    const finish = () => { endTrip(); router.dismissTo('/'); };
    if (arrived) return finish();
    if (Platform.OS === 'web') { if (window.confirm(t('trip.endConfirm'))) finish(); return; }
    Alert.alert(t('trip.endConfirm'), undefined, [{ text: t('common.cancel'), style: 'cancel' }, { text: t('trip.end'), style: 'destructive', onPress: finish }]);
  };

  const share = () => {
    const firstRide = journey.steps.find((s) => s.type === 'ride') as RideStep | undefined;
    const msg = `I'm on my way to ${destinationLabel} by trotro${firstRide ? ` (${titleCase(firstRide.options[0].inscription)} from ${firstRide.board.name})` : ''}. Expected around ${arrivalClock(remain)}. Sent with Mate.`;
    Share.share({ message: msg }).catch(() => {});
  };

  const confirmRoute = async () => {
    setFeedback('sending');
    const rides = journey.steps.filter((s): s is RideStep => s.type === 'ride');
    await Promise.allSettled(rides.map((r) => api.submit({ type: 'still_running', routeId: r.options[0].id, observedWhen: 'today', payload: {} })));
    setFeedback('sent');
    haptic('success');
  };

  const stopsLine = left === 1 ? t('trip.sayBusStop1') : t('trip.sayBusStopN', { n: left });
  const calloutSub = step.kind === 'alight' || step.kind === 'change' ? stopsLine : step.lines[0] ?? '';
  const primaryIcon = step.kind === 'board' ? BusFront : CircleCheck;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <MateMap lines={lines} markers={markers} user={coords} camera={camera} drawKey={`trip:${journey.id}`} lineAccent="trip"
        style={{ height: H }} attribution={{ top: insets.top + 180 }} accessibilityLabel="Map of your trip" />

      {/* stats: three round pills, as in the mockup */}
      <View style={[styles.stats, { top: insets.top + 10 }]} pointerEvents="box-none">
        <Stat icon={BusFront} tone={c.tripAccent} toneFg={c.onTripAccent} label={t('trip.stops')} compact={narrow} value={currentRide ? t('trip.nLeft', { n: left }) : '–'} />
        <Stat icon={Clock} tone={c.brand} toneFg={c.onBrand} label={t('trip.arrive')} compact={narrow} value={compactDuration(remain)} />
        <Stat icon={Banknote} tone={c.fareAccent} toneFg={c.onFareAccent} label={t('trip.fare')} compact={narrow} value={fare.text ? `₵${fare.text}${fare.partial ? '+' : ''}` : '?'} />
      </View>

      {/* current instruction: a floating callout; tap it to see every step */}
      <View style={[styles.calloutWrap, { top: insets.top + 86 }]} pointerEvents="box-none">
        {alerting ? (
          <Animated.View key="alert" entering={reduced ? FadeIn.duration(150) : ZoomIn.duration(260).easing(EASE_OUT)} exiting={CALLOUT_OUT}
            accessibilityRole="alert" accessibilityLiveRegion="assertive"
            style={[styles.callout, { backgroundColor: c.tripAccent }]}>
            <BellRing size={28} color={c.onTripAccent} />
            <View style={{ flex: 1 }}>
              <Text variant="title" style={{ color: c.onTripAccent, fontSize: 19 }}>{t('trip.getOffSoon')}</Text>
              <Text variant="body" style={{ color: c.onTripAccent }}>{t('trip.getOffSoonSub', { stop: shortTarget(step.title) })}</Text>
            </View>
          </Animated.View>
        ) : (
          <Animated.View key={step.key} entering={CALLOUT_IN} exiting={CALLOUT_OUT} accessibilityLiveRegion="polite"
            style={[styles.callout, { backgroundColor: c.callout, boxShadow: `0 10px 30px ${c.shadow}` }]}>
            <PressableScale onPress={() => setShowSteps((v) => !v)} pressedScale={0.98} style={styles.calloutMain}
              accessibilityLabel={`${step.title}. ${calloutSub}`} accessibilityHint={showSteps ? t('trip.hideSteps') : t('trip.showSteps')} accessibilityState={{ expanded: showSteps }}>
              <CalloutIcon kind={step.kind} />
              <View style={{ flex: 1, gap: 1 }}>
                <Text variant="headline" numberOfLines={2} style={{ color: c.onCallout, fontFamily: 'Sora_700Bold', fontSize: 18, lineHeight: 23 }}>{step.title}</Text>
                {calloutSub ? <Text variant="label" numberOfLines={2} style={{ color: c.onCalloutMuted }}>{calloutSub}</Text> : null}
              </View>
            </PressableScale>
            <PressableScale onPress={() => trip.set((s) => ({ alertsOn: !s.alertsOn }))} haptic="selection" pressedScale={0.9}
              accessibilityRole="switch" accessibilityState={{ checked: alertsOn }} accessibilityLabel={alertsOn ? t('trip.alertOn') : t('trip.alertMe')}
              style={[styles.bell, { backgroundColor: alertsOn ? c.brandSoft : 'transparent' }]}>
              {alertsOn ? <BellRing size={20} color={c.brandInk} /> : <BellOff size={20} color={c.onCalloutMuted} />}
            </PressableScale>
          </Animated.View>
        )}
        {status !== 'ok' && !arrived ? <Banner icon={Bell} tone="warn" text={t('trip.gpsOff')} style={{ marginTop: 10 }} /> : null}
        {showSteps ? (
          <Animated.View entering={FadeInDown.duration(220).easing(EASE_OUT)} exiting={FadeOutUp.duration(160)}
            style={[styles.stepsPanel, { backgroundColor: c.surface, maxHeight: H * 0.5, boxShadow: `0 10px 30px ${c.shadow}` }]}>
            <ScrollView contentContainerStyle={{ padding: 6 }}>
              <StepTimeline steps={steps} current={current} onSelect={(i) => {
                const s2 = steps[i];
                const key = `p:${i}:${Date.now()}`;
                if (s2.focus.bounds) setManualCam({ stepKey: step.key, cam: { key, bounds: s2.focus.bounds, padding: pad } });
                else if (s2.focus.center) setManualCam({ stepKey: step.key, cam: { key, center: s2.focus.center, zoom: 16, padding: pad } });
              }} compact />
            </ScrollView>
          </Animated.View>
        ) : null}
      </View>

      {/* bottom: distance + end, then Report · primary action · Share */}
      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 14) }]} pointerEvents="box-none">
        {journey.reliability.devFixture ? <SampleBadge /> : null}
        {arrived ? (
          <View style={[styles.arrivedCard, { backgroundColor: c.surface, boxShadow: `0 10px 30px ${c.shadow}` }]}>
            <Arrived destination={destinationLabel} feedback={feedback} onConfirm={confirmRoute} onWrong={() => router.push({ pathname: '/report', params: { routeId: (journey.steps.find((s) => s.type === 'ride') as RideStep | undefined)?.options[0].id ?? '' } })} onDone={confirmEnd} />
          </View>
        ) : (
          <>
            <View style={[styles.distRow, { backgroundColor: c.surface, borderColor: c.border, boxShadow: `0 10px 30px ${c.shadow}` }]}>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {dist != null ? (
                  <>
                    <Text variant="hero" style={{ fontSize: 40, lineHeight: 46 }}>{distance(dist).split(' ')[0]}</Text>
                    <Text variant="label" color="textMuted" numberOfLines={2} style={{ flexShrink: 1, fontSize: 16, lineHeight: 20 }}>{distance(dist).split(' ')[1]} {targetLabel}</Text>
                  </>
                ) : (
                  <Text variant="headline" color="textMuted">~{minutes(step.minutes)} {minutesUnit(step.minutes, t('common.min'))} · {step.kind === 'board' ? t('step.wait', { min: Math.round(step.minutes) }) : targetLabel}</Text>
                )}
              </View>
              <PressableScale onPress={confirmEnd} style={[styles.endBtn, { backgroundColor: c.surfaceAlt }]} accessibilityLabel={t('trip.end')}>
                <Text variant="headline" style={{ color: c.dangerText }}>{t('trip.end')}</Text>
              </PressableScale>
            </View>
            <View style={styles.actions}>
              <Action icon={MessageCircle} label={t('trip.report')} onPress={() => router.push({ pathname: '/report', params: { routeId: currentRide?.options[0].id ?? '' } })} />
              {primary ? (
                <View style={{ alignItems: 'center', gap: 4 }}>
                  <PressableScale onPress={advance} haptic="light" pressedScale={0.93} accessibilityLabel={primary}
                    style={[styles.fab, { backgroundColor: c.brand, boxShadow: `0 10px 26px -6px ${c.brand}` }]}>
                    {(() => { const I = primaryIcon; return <I size={28} color={c.onBrand} strokeWidth={2.4} />; })()}
                  </PressableScale>
                  <View style={{ backgroundColor: c.surface, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 2 }}>
                    <Text variant="caption" style={{ fontFamily: 'Inter_600SemiBold' }} numberOfLines={1}>{primary}</Text>
                  </View>
                </View>
              ) : <View style={{ width: 64 }} />}
              <Action icon={Share2} label={narrow ? t('trip.share') : t('trip.shareTrip')} onPress={share} />
            </View>
          </>
        )}
      </View>
    </View>
  );
}

function CalloutIcon({ kind }: { kind: string }) {
  const { c } = useTheme();
  const map: Record<string, [LucideIcon, string, string]> = {
    walk: [PersonStanding, c.deep, c.onDeep],
    board: [BusFront, c.tripAccent, c.onTripAccent],
    change: [ArrowDownUp, c.tripAccent, c.onTripAccent],
    alight: [Flag, c.tripAccent, c.onTripAccent],
    arrive: [Flag, c.brand, c.onBrand],
  };
  const [I, bg, fg] = map[kind] ?? map.walk;
  return (
    <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <I size={24} color={fg} strokeWidth={2.4} />
    </View>
  );
}

const shortTarget = (title: string) => title.replace(/^(Walk to|Get off at|Board a trotro to)\s+/, '').replace(/, then change$/, '');

function Stat({ icon: Icon, tone, toneFg, label, value, compact }: { icon: LucideIcon; tone: string; toneFg: string; label: string; value: string; compact?: boolean }) {
  const d = compact ? 28 : 34;
  const { c } = useTheme();
  return (
    <View style={[styles.stat, compact && { gap: 6, paddingLeft: 5, paddingRight: 8 }, { backgroundColor: c.surface, borderColor: c.border, boxShadow: `0 6px 18px ${c.shadow}` }]} accessibilityLabel={`${label}: ${value}`}>
      <View style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: tone, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={compact ? 15 : 17} color={toneFg} strokeWidth={2.4} />
      </View>
      <View style={{ flexShrink: 1 }}>
        <Text variant="caption" color="textMuted" numberOfLines={1}>{label}</Text>
        <Text variant="headline" numberOfLines={1} style={{ fontFamily: 'Sora_700Bold', fontSize: compact ? 14 : 16, lineHeight: 21 }}>{value}</Text>
      </View>
    </View>
  );
}

function Action({ icon: Icon, label, onPress, active }: { icon: LucideIcon; label: string; onPress: () => void; active?: boolean }) {
  const { c } = useTheme();
  return (
    <PressableScale onPress={onPress} haptic="selection" accessibilityLabel={label} accessibilityState={{ selected: !!active }}
      style={[styles.action, { borderColor: active ? c.brandInk : c.border, backgroundColor: active ? c.brandSoft : c.surface, boxShadow: `0 6px 18px ${c.shadow}` }]}>
      <Icon size={20} color={active ? c.brandInk : c.text} />
      <Text variant="label" style={{ color: active ? c.brandInk : c.text }} numberOfLines={1}>{label}</Text>
    </PressableScale>
  );
}

function Arrived({ destination, feedback, onConfirm, onWrong, onDone }: { destination: string; feedback: 'idle' | 'sending' | 'sent'; onConfirm: () => void; onWrong: () => void; onDone: () => void }) {
  const { c } = useTheme();
  const t = useT();
  const reduced = useReducedMotion();
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingTop: 4 }} accessibilityLiveRegion="polite">
      <Animated.View entering={reduced ? FadeIn.duration(200) : ZoomIn.duration(320).easing(EASE_OUT)}
        style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' }}>
        <Flag size={34} color={c.onBrand} strokeWidth={2.4} />
      </Animated.View>
      <Text variant="display" align="center">{t('trip.arrived')}</Text>
      <Text variant="body" color="textMuted" align="center">{destination}</Text>
      {feedback === 'sent' ? (
        <Animated.View entering={FadeIn.duration(200)}><Text variant="bodyStrong" color="brandInk" align="center">{t('trip.thanks')}</Text></Animated.View>
      ) : (
        <>
          <Text variant="label" color="textMuted" align="center">{t('trip.arrivedSub')}</Text>
          <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
            <Button label={t('trip.stillRunning')} icon={ThumbsUp} onPress={onConfirm} loading={feedback === 'sending'} size="md" variant="secondary" style={{ flex: 1 }} />
            <Button label={t('trip.somethingWrong')} icon={MessageCircle} onPress={onWrong} size="md" variant="secondary" style={{ flex: 1 }} />
          </View>
        </>
      )}
      <Button label={t('common.done')} icon={X} onPress={onDone} variant="deep" style={{ alignSelf: 'stretch' }} />
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', gap: 8 },
  stat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.pill, borderWidth: 1, paddingLeft: 6, paddingRight: 10, height: 56 },
  calloutWrap: { position: 'absolute', left: 16, right: 16 },
  callout: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.pill, paddingLeft: 8, paddingRight: 8, paddingVertical: 8, minHeight: 66 },
  calloutMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  bell: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  stepsPanel: { marginTop: 10, borderRadius: radius.xl, overflow: 'hidden' },
  bottom: { position: 'absolute', left: 16, right: 16, bottom: 0, gap: 12 },
  arrivedCard: { borderRadius: radius.xl, padding: 18 },
  distRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.pill, borderWidth: 1, paddingLeft: 24, paddingRight: 8, paddingVertical: 8, minHeight: 76 },
  endBtn: { paddingHorizontal: 22, height: 56, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  fab: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  action: { flex: 1, maxWidth: 150, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: radius.pill, borderWidth: 1.5, paddingHorizontal: 12, marginTop: 6 },
});
