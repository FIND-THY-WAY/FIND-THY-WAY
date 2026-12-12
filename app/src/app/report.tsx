import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { Ban, Banknote, Check, ChevronLeft, CircleCheckBig, CirclePlus, Flag, LocateFixed, MapPin, Send, type LucideIcon } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SampleBadge, SubmissionStatusBadge, VerificationBadge } from '@/components/ui/Badge';
import { Button, IconButton } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { FieldError, FieldLabel, Picker, TextField, type PickerItem } from '@/components/ui/Field';
import { Banner } from '@/components/ui/Feedback';
import { PressableScale } from '@/components/ui/PressableScale';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { locate, locationStore } from '@/lib/location';
import { settingsStore } from '@/lib/settings';
import type { NetworkStop, RouteSummary, Submission, SubmissionType } from '@/lib/types';
import { useTheme } from '@/theme/theme';
import { CSS_EASE_OUT, DUR, EASE_OUT } from '@/theme/motion';
import { radius } from '@/theme/tokens';

const TYPES: { type: SubmissionType; icon: LucideIcon }[] = [
  { type: 'new_route', icon: CirclePlus },
  { type: 'fare_update', icon: Banknote },
  { type: 'destination_change', icon: Flag },
  { type: 'boarding_point_moved', icon: MapPin },
  { type: 'route_unavailable', icon: Ban },
  { type: 'still_running', icon: Check },
];
const NEEDS_ROUTE: SubmissionType[] = ['fare_update', 'destination_change', 'route_unavailable', 'still_running'];
const WHEN = ['today', 'this_week', 'earlier'] as const;
const LAYOUT = LinearTransition.duration(220).easing(EASE_OUT);

type Errors = Record<string, string | undefined>;

export default function ReportScreen() {
  const params = useLocalSearchParams<{ type?: SubmissionType; routeId?: string; stopId?: string; alightName?: string }>();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const t = useT();

  const [type, setType] = useState<SubmissionType | null>(params.type ?? (params.routeId ? 'fare_update' : null));
  const [routeId, setRouteId] = useState<string | null>(params.routeId || null);
  const [stopId, setStopId] = useState<string | null>(params.stopId || null);
  const [amount, setAmount] = useState('');
  const [newInscription, setNewInscription] = useState('');
  const [description, setDescription] = useState('');
  const [attachLocation, setAttachLocation] = useState(false);
  const [boardStopId, setBoardStopId] = useState<string | null>(null);
  const [boardName, setBoardName] = useState('');
  const [alightStopId, setAlightStopId] = useState<string | null>(null);
  const [alightName, setAlightName] = useState(params.alightName ?? '');
  const [inscription, setInscription] = useState('');
  const [details, setDetails] = useState('');
  const [when, setWhen] = useState<(typeof WHEN)[number]>('today');

  const [routes, setRoutes] = useState<RouteSummary[]>([]);
  const [stops, setStops] = useState<NetworkStop[]>([]);
  const [loadingLists, setLoadingLists] = useState(true);
  const [errors, setErrors] = useState<Errors>({});
  const [errorKey, setErrorKey] = useState(0);
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState<Submission | null>(null);

  useEffect(() => {
    Promise.allSettled([api.routes(), api.network()]).then(([r, n]) => {
      if (r.status === 'fulfilled') setRoutes(r.value.data);
      if (n.status === 'fulfilled') setStops(n.value.data.stops);
      setLoadingLists(false);
    });
  }, []);

  const routeItems: PickerItem[] = useMemo(() => routes.map((r) => ({
    id: r.id, title: `${r.from} → ${r.to}`, subtitle: `Shows “${r.inscription}”`,
    badge: r.dataSource === 'dev_fixture' ? <SampleBadge /> : <VerificationBadge status={r.verificationStatus} size="sm" />,
  })), [routes]);
  const stopItems: PickerItem[] = useMemo(() => stops.map((s) => ({ id: s.id, title: s.name, subtitle: s.kind === 'terminal' ? 'Trotro terminal' : 'Roadside stop' })).sort((a, b) => a.title.localeCompare(b.title)), [stops]);

  // Immediate client-side validation mirrors the server's rules; the server remains the authority.
  const validate = (): Errors => {
    const e: Errors = {};
    if (!type) { e.type = t('report.chooseType'); return e; }
    if (NEEDS_ROUTE.includes(type) && !routeId) e.routeId = 'Pick the trotro this is about.';
    if (type === 'fare_update' || (type === 'new_route' && amount.trim())) {
      const n = Number(amount.replace(',', '.'));
      if (!amount.trim() && type === 'fare_update') e.amount = 'Enter the fare you paid, e.g. 7.50.';
      else if (!Number.isFinite(n) || n <= 0) e.amount = 'Enter a number, e.g. 7.50.';
      else if (n > 200) e.amount = 'That looks too high for a trotro fare. Check the amount.';
    }
    if (type === 'destination_change' && newInscription.trim().length < 2) e.newInscription = 'Write the new destination shown on the trotro.';
    if (type === 'boarding_point_moved') {
      if (!stopId) e.stopId = 'Pick the boarding point that moved.';
      if (description.trim().length < 5) e.description = 'Describe where to board now, e.g. “opposite the Shell station”.';
    }
    if (type === 'new_route') {
      if (!boardStopId && boardName.trim().length < 2) e.boardStopId = 'Where do you board?';
      if (!alightStopId && alightName.trim().length < 2) e.alightStopId = 'Where does it go to?';
      if (inscription.trim().length < 2) e.inscription = 'What does the trotro show or the mate call out?';
    }
    return e;
  };

  const submit = async () => {
    const e = validate();
    setErrors(e);
    setFormError(null);
    if (Object.keys(e).length) {
      setErrorKey((k) => k + 1);
      setFormError(t('report.fixErrors'));
      if (Platform.OS !== 'web' && settingsStore.get().haptics) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    const payload: Record<string, unknown> = {};
    if (details.trim()) payload.details = details.trim();
    if (type === 'fare_update' || type === 'new_route') if (amount.trim()) payload.amount = amount.replace(',', '.');
    if (type === 'destination_change') payload.newInscription = newInscription.trim();
    if (type === 'boarding_point_moved') {
      payload.description = description.trim();
      const loc = locationStore.get().coords;
      if (attachLocation && loc) { payload.lat = loc.lat; payload.lng = loc.lng; }
    }
    if (type === 'new_route') {
      if (boardStopId) payload.boardStopId = boardStopId; else payload.boardName = boardName.trim();
      if (alightStopId) payload.alightStopId = alightStopId; else payload.alightName = alightName.trim();
      payload.inscription = inscription.trim();
    }
    setSending(true);
    try {
      const s = await api.submit({ type: type!, routeId: NEEDS_ROUTE.includes(type!) ? routeId : null, stopId: type === 'boarding_point_moved' ? stopId : null, observedWhen: when, payload });
      setSent(s);
      if (Platform.OS !== 'web' && settingsStore.get().haptics) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      if (err instanceof ApiError && err.fields) { setErrors(err.fields); setErrorKey((k) => k + 1); setFormError(err.fields.rate ?? t('report.fixErrors')); }
      else setFormError(t('common.serverDown'));
    } finally {
      setSending(false);
    }
  };

  const reset = () => {
    setSent(null); setType(null); setAmount(''); setDetails(''); setNewInscription(''); setDescription(''); setInscription(''); setErrors({}); setFormError(null);
  };

  const clearErr = (k: string) => errors[k] && setErrors((e) => ({ ...e, [k]: undefined }));

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 18, paddingBottom: insets.bottom + 40, gap: 22, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <IconButton icon={ChevronLeft} label={t('common.back')} onPress={() => router.back()} />
          <Text variant="display" style={{ flex: 1 }}>{t('report.title')}</Text>
        </View>

        {sent ? (
          <Success s={sent} onAnother={reset} />
        ) : (
          <>
            <Text variant="body" color="textMuted">{t('report.subtitle')}</Text>

            <View>
              <FieldLabel label={t('report.whatChanged')} />
              <View style={styles.grid} accessibilityRole="radiogroup">
                {TYPES.map(({ type: ty, icon }) => (
                  <TypeTile key={ty} icon={icon} label={t(`report.type.${ty}`)} selected={type === ty} onPress={() => { setType(ty); setErrors({}); setFormError(null); }} />
                ))}
              </View>
              {type ? <Animated.View key={type} entering={FadeIn.duration(180)}><Text variant="caption" color="textMuted" style={{ marginTop: 10 }}>{t(`report.typeHelp.${type}`)}</Text></Animated.View> : null}
              <FieldError message={errors.type} />
            </View>

            {type ? (
              <Animated.View key={`f-${type}`} entering={FadeInDown.duration(240).easing(EASE_OUT)} layout={LAYOUT} style={{ gap: 22 }}>
                {NEEDS_ROUTE.includes(type) ? (
                  <View>
                    <FieldLabel label={t('report.whichTrotro')} />
                    <Picker items={routeItems} value={routeId} onChange={(v) => { setRouteId(v); clearErr('routeId'); }} placeholder={t('report.pickTrotro')} error={errors.routeId} errorKey={errorKey} loading={loadingLists} searchPlaceholder="Type a place" />
                  </View>
                ) : null}

                {type === 'fare_update' ? (
                  <View>
                    <FieldLabel label={t('report.farePaid')} help={t('report.fareHelp')} />
                    <TextField value={amount} onChangeText={(v) => { setAmount(v.replace(/[^0-9.,]/g, '')); clearErr('amount'); }} keyboardType="decimal-pad" placeholder="0.00" error={errors.amount} errorKey={errorKey}
                      prefix={<Text variant="title" style={{ fontFamily: 'Sora_700Bold' }}>GH₵</Text>} style={{ fontFamily: 'Sora_700Bold', fontSize: 22 }} accessibilityLabel={`${t('report.farePaid')} in cedis`} />
                  </View>
                ) : null}

                {type === 'destination_change' ? (
                  <View>
                    <FieldLabel label={t('report.newInscription')} />
                    <TextField value={newInscription} onChangeText={(v) => { setNewInscription(v); clearErr('newInscription'); }} placeholder="e.g. Madina" autoCapitalize="characters" error={errors.newInscription} errorKey={errorKey} />
                  </View>
                ) : null}

                {type === 'boarding_point_moved' ? (
                  <>
                    <View>
                      <FieldLabel label={t('report.whichStop')} />
                      <Picker items={stopItems} value={stopId} onChange={(v) => { setStopId(v); clearErr('stopId'); }} placeholder={t('report.pickStop')} error={errors.stopId} errorKey={errorKey} loading={loadingLists} />
                    </View>
                    <View>
                      <FieldLabel label={t('report.where')} help={t('report.whereHelp')} />
                      <TextField value={description} onChangeText={(v) => { setDescription(v); clearErr('description'); }} multiline maxLength={280} placeholder="Opposite the Shell station, under the footbridge" error={errors.description} errorKey={errorKey} />
                    </View>
                    <PressableScale onPress={() => { if (!attachLocation) locate(); setAttachLocation((a) => !a); }} accessibilityRole="switch" accessibilityState={{ checked: attachLocation }}
                      style={[styles.toggleRow, { backgroundColor: attachLocation ? c.brandSoft : c.surface, borderColor: attachLocation ? c.brandInk : c.border }]}>
                      <LocateFixed size={22} color={attachLocation ? c.brandInk : c.text} />
                      <Text variant="headline" style={{ flex: 1, color: attachLocation ? c.brandInk : c.text }}>{attachLocation ? t('report.locationAdded') : t('report.useMyLocation')}</Text>
                      <Toggle on={attachLocation} />
                    </PressableScale>
                  </>
                ) : null}

                {type === 'new_route' ? (
                  <>
                    <View>
                      <FieldLabel label={t('report.boardAt')} />
                      <Picker items={stopItems} value={boardStopId} onChange={(v) => { setBoardStopId(v); clearErr('boardStopId'); }} placeholder="Choose a known stop…" error={undefined} loading={loadingLists} />
                      <Text variant="caption" color="textSubtle" style={{ marginVertical: 8 }}>…or type a place we don’t know yet</Text>
                      <TextField value={boardName} onChangeText={(v) => { setBoardName(v); setBoardStopId(null); clearErr('boardStopId'); }} placeholder="e.g. Kaneshie First Light" error={errors.boardStopId} errorKey={errorKey} />
                    </View>
                    <View>
                      <FieldLabel label={t('report.goesTo')} />
                      <Picker items={stopItems} value={alightStopId} onChange={(v) => { setAlightStopId(v); clearErr('alightStopId'); }} placeholder="Choose a known stop…" loading={loadingLists} />
                      <Text variant="caption" color="textSubtle" style={{ marginVertical: 8 }}>…or type a place we don’t know yet</Text>
                      <TextField value={alightName} onChangeText={(v) => { setAlightName(v); setAlightStopId(null); clearErr('alightStopId'); }} placeholder="e.g. Labadi" error={errors.alightStopId} errorKey={errorKey} />
                    </View>
                    <View>
                      <FieldLabel label={t('report.inscription')} />
                      <TextField value={inscription} onChangeText={(v) => { setInscription(v); clearErr('inscription'); }} placeholder="e.g. LA, Labadi!" autoCapitalize="characters" error={errors.inscription} errorKey={errorKey} />
                    </View>
                    <View>
                      <FieldLabel label={`${t('report.farePaid')} (optional)`} />
                      <TextField value={amount} onChangeText={(v) => { setAmount(v.replace(/[^0-9.,]/g, '')); clearErr('amount'); }} keyboardType="decimal-pad" placeholder="7.50" error={errors.amount} errorKey={errorKey}
                        prefix={<Text variant="title" style={{ fontFamily: 'Sora_700Bold' }}>GH₵</Text>} />
                    </View>
                  </>
                ) : null}

                <View>
                  <FieldLabel label={t('report.details')} />
                  <TextField value={details} onChangeText={setDetails} multiline maxLength={500} placeholder="Anything that helps a verifier check this" />
                </View>

                <View>
                  <FieldLabel label={t('report.when')} />
                  <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                    {WHEN.map((w) => <Chip key={w} label={t(`report.when.${w}`)} selected={when === w} onPress={() => setWhen(w)} />)}
                  </View>
                </View>
              </Animated.View>
            ) : null}

            {formError ? <Banner icon={Ban} tone="danger" text={formError} /> : null}
            <View style={{ gap: 10 }}>
              <Button label={t('report.send')} icon={Send} onPress={submit} loading={sending} loadingLabel={t('report.sending')} disabled={!type} glow />
              <Text variant="caption" color="textMuted" align="center">{t('report.footnote')}</Text>
            </View>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function TypeTile({ icon: Icon, label, selected, onPress }: { icon: LucideIcon; label: string; selected: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <PressableScale onPress={onPress} haptic="selection" accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={label} style={{ width: '48.5%' }}>
      <Animated.View style={[styles.tile, {
        backgroundColor: selected ? c.brandSoft : c.surface, borderColor: selected ? c.brand : c.border,
        transitionProperty: ['backgroundColor', 'borderColor'], transitionDuration: DUR.small, transitionTimingFunction: CSS_EASE_OUT,
      }]}>
        <Icon size={24} color={selected ? c.brandInk : c.deep} strokeWidth={2.1} />
        <Text variant="headline" style={{ flex: 1, color: selected ? c.brandInk : c.text }}>{label}</Text>
      </Animated.View>
    </PressableScale>
  );
}

function Toggle({ on }: { on: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ width: 52, height: 32, borderRadius: 16, padding: 3, backgroundColor: on ? c.brand : c.borderStrong }}>
      <Animated.View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: '#fff', transform: [{ translateX: on ? 20 : 0 }], transitionProperty: 'transform', transitionDuration: DUR.small, transitionTimingFunction: CSS_EASE_OUT }} />
    </View>
  );
}

function Success({ s, onAnother }: { s: Submission; onAnother: () => void }) {
  const { c } = useTheme();
  const t = useT();
  const reduced = useReducedMotion();
  return (
    <View style={{ alignItems: 'center', gap: 14, paddingVertical: 20 }} accessibilityLiveRegion="polite">
      <Animated.View entering={reduced ? FadeIn.duration(200) : ZoomIn.duration(340).easing(EASE_OUT)} style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' }}>
        <CircleCheckBig size={48} color={c.onBrand} strokeWidth={2.2} />
      </Animated.View>
      <Animated.View entering={FadeInDown.duration(260).delay(120).easing(EASE_OUT)} style={{ alignItems: 'center', gap: 10 }}>
        <Text variant="display" align="center">{t('report.sent')}</Text>
        <SubmissionStatusBadge status={s.status} />
        <Text variant="body" color="textMuted" align="center">{t('report.sentSub')}</Text>
      </Animated.View>
      <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 10 }}>
        <Button label={t('report.viewStatus')} variant="deep" onPress={() => router.replace({ pathname: '/submission/[id]', params: { id: String(s.id) } })} />
        <Button label={t('report.another')} variant="secondary" onPress={onAnother} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  tile: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, borderRadius: radius.lg, borderWidth: 1.5, paddingHorizontal: 16 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: radius.lg, borderWidth: 2 },
});
