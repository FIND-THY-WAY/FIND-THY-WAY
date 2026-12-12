import { router, useLocalSearchParams } from 'expo-router';
import { ArrowRight, BusFront, ChevronLeft, ChevronRight, Clock, GraduationCap, Hospital, Info, Landmark, LocateFixed, MapPin, MapPinned, Plus, ShoppingBag, X, type LucideIcon } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VerificationBadge } from '@/components/ui/Badge';
import { IconButton } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Banner, EmptyState, ErrorState, OfflineBanner, SampleDataBanner, Skeleton } from '@/components/ui/Feedback';
import { PressableScale } from '@/components/ui/PressableScale';
import { Text } from '@/components/ui/Text';
import { LANGUAGES, useT, type MessageKey } from '@/i18n';
import { api } from '@/lib/api';
import { planning, setDestination, useRecents } from '@/lib/journey-store';
import { locationStore } from '@/lib/location';
import { setSetting, useSetting } from '@/lib/settings';
import type { Endpoint, PlaceHit, SearchResponse, StopHit } from '@/lib/types';
import { useTheme } from '@/theme/theme';
import { CSS_EASE_OUT, DUR, EASE_OUT, STAGGER } from '@/theme/motion';
import { radius, TOUCH } from '@/theme/tokens';

const KIND_ICON: Record<string, LucideIcon> = {
  hospital: Hospital, market: ShoppingBag, school: GraduationCap, transport_hub: BusFront, station: BusFront, junction: MapPinned, landmark: Landmark, neighbourhood: MapPin,
};
const CATEGORY_TITLE: Record<string, MessageKey> = { stations: 'cat.stations', markets: 'cat.markets', hospitals: 'cat.hospitals', schools: 'cat.schools' };

export default function SearchScreen() {
  const params = useLocalSearchParams<{ mode?: string; category?: string; q?: string }>();
  const mode = params.mode === 'origin' ? 'origin' : 'destination';
  const insets = useSafeAreaInsets();
  const { c, t: type } = useTheme();
  const t = useT();
  const searchLang = useSetting('searchLang');
  const recentPlaces = useRecents((s) => s.places);

  const [q, setQ] = useState(params.q ?? '');
  const [category, setCategory] = useState(params.category);
  const [focused, setFocused] = useState(false);
  const [last, setLast] = useState<{ key: string; data: SearchResponse | null; stale: boolean; error: string | null }>({ key: '', data: null, stale: false, error: null });
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  const [retry, setRetry] = useState(0);
  const query = q.trim();
  const active = !!(query || category);
  const searchKey = `${query}|${category ?? ''}|${searchLang}|${retry}`;

  // debounced search; previous results stay visible (dimmed) while the next request runs
  useEffect(() => {
    if (!active) return;
    const ctrl = new AbortController();
    const near = locationStore.get().coords ?? undefined;
    const id = setTimeout(() => {
      api.search(query, { lang: searchLang, category, near, signal: ctrl.signal })
        .then((r) => setLast({ key: searchKey, data: r.data, stale: r.stale, error: null }))
        .catch(() => { if (!ctrl.signal.aborted) setLast((p) => ({ ...p, key: searchKey, error: t('common.serverDown') })); });
    }, 180);
    return () => { clearTimeout(id); ctrl.abort(); };
  }, [active, query, category, searchLang, searchKey, t]);

  const res = active ? last.data : null;
  const loading = active && last.key !== searchKey;
  const error = active && last.key === searchKey ? last.error : null;
  const stale = last.stale;
  const gen = last.key;

  const choose = (e: Endpoint) => {
    Keyboard.dismiss();
    if (mode === 'origin') {
      planning.set({ origin: e, result: null, selectedId: null });
      router.back();
      return;
    }
    setDestination(e);
    router.replace('/journeys');
  };
  const choosePlace = (p: PlaceHit) => choose({ lat: p.lat, lng: p.lng, label: p.name, placeId: p.id });
  const chooseStop = (s: StopHit) => choose({ lat: s.lat, lng: s.lng, label: s.name });

  const best = res?.places[0] && !category ? res.places[0] : null;
  const otherPlaces = useMemo(() => (res ? (best ? res.places.slice(1) : res.places) : []), [res, best]);
  const langCount = res?.langCoverage?.[searchLang] ?? 0;
  const empty = res && !res.places.length && !res.stops.length;

  let i = 0; // running stagger index
  const enter = () => FadeInDown.duration(250).easing(EASE_OUT).delay(Math.min(i++, 8) * STAGGER);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      {/* search field */}
      <View style={styles.header}>
        <IconButton icon={ChevronLeft} label={t('common.back')} onPress={() => router.back()} size={52} />
        <Animated.View
          style={[
            styles.field,
            {
              backgroundColor: c.surface,
              borderColor: focused ? c.brand : c.border,
              boxShadow: focused ? `0 0 0 5px ${c.brandSoft}` : `0 0 0 0px ${c.brandSoft}`,
              transitionProperty: ['borderColor', 'boxShadow'],
              transitionDuration: DUR.small,
              transitionTimingFunction: CSS_EASE_OUT,
            },
          ]}
        >
          <TextInput
            ref={input}
            value={q}
            onChangeText={(v) => { setQ(v); if (v) setCategory(undefined); }}
            autoFocus={!params.category}
            placeholder={mode === 'origin' ? t('search.from') : t('search.placeholder')}
            placeholderTextColor={c.textSubtle}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            returnKeyType="search"
            onSubmitEditing={() => { if (best) choosePlace(best); }}
            accessibilityLabel={mode === 'origin' ? t('search.from') : t('home.searchPlaceholder')}
            style={[type.headline, { flex: 1, color: c.text, fontSize: 18, paddingVertical: 0, outlineStyle: 'none' } as object]}
            autoCorrect={false}
          />
          {loading ? <ActivityIndicator color={c.brandInk} /> : q ? (
            <PressableScale onPress={() => { setQ(''); input.current?.focus(); }} accessibilityLabel="Clear" pressedScale={0.9} hitSlop={12}>
              <X size={20} color={c.textMuted} />
            </PressableScale>
          ) : null}
        </Animated.View>
      </View>

      {/* names-in language chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.langs} keyboardShouldPersistTaps="handled">
        <Text variant="label" color="textMuted" style={{ marginRight: 2 }}>{t('search.searchIn')}</Text>
        {LANGUAGES.map((l) => (
          <Chip key={l.code} size="sm" label={l.name} selected={searchLang === l.code} onPress={() => setSetting('searchLang', l.code)} />
        ))}
      </ScrollView>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40, gap: 12 }}>
        <OfflineBanner force={stale} />
        {searchLang !== 'en' && langCount === 0 ? (
          <Banner icon={Info} tone="info" text={t('search.langNotice', { lang: LANGUAGES.find((l) => l.code === searchLang)!.name })} />
        ) : null}

        {mode === 'origin' ? (
          <Row icon={LocateFixed} title={t('search.useMyLocation')} onPress={() => { planning.set({ origin: null, result: null }); router.back(); }} disabled={!locationStore.get().coords} />
        ) : null}

        {category ? <Text variant="title" style={{ marginTop: 4 }}>{t(CATEGORY_TITLE[category] ?? 'search.places')}</Text> : null}

        {error && !res ? <ErrorState message={error} onRetry={() => setRetry((r) => r + 1)} /> : null}

        {!res && !loading && !error ? <LocalNames onPick={(alias) => setQ(alias)} /> : null}

        {loading && !res ? (
          <View style={{ gap: 12 }}>
            {[0, 1, 2].map((k) => (
              <View key={k} style={[styles.skelRow, { backgroundColor: c.surface }]}>
                <Skeleton width={52} height={52} r={14} />
                <View style={{ flex: 1, gap: 8 }}><Skeleton width="60%" height={16} /><Skeleton width="40%" height={12} /></View>
              </View>
            ))}
          </View>
        ) : null}

        {empty ? (
          <EmptyState icon={MapPin} title={t('search.noResults', { q: q.trim() })} body={t('search.noResultsHint')}
            action={{ label: t('search.suggestPlace'), icon: Plus, onPress: () => router.push({ pathname: '/report', params: { type: 'new_route', alightName: q.trim() } }) }} />
        ) : null}

        {res && !empty ? (
          <View key={gen} style={{ gap: 12, opacity: loading ? 0.6 : 1 }}>
            {res.stops.some((x) => x.dataSource === 'dev_fixture') ? <SampleDataBanner /> : null}
            {best ? (
              <Section title={t('search.bestMatch')}>
                <Animated.View entering={enter()}>
                  <PlaceCard p={best} onPress={() => choosePlace(best)} big />
                </Animated.View>
              </Section>
            ) : null}

            {otherPlaces.length ? (
              <Section title={t('search.places')}>
                <View style={[styles.group, { backgroundColor: c.surface }]}>
                  {otherPlaces.map((p, k) => (
                    <Animated.View key={p.id} entering={enter()} style={k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
                      <PlaceCard p={p} onPress={() => choosePlace(p)} />
                    </Animated.View>
                  ))}
                </View>
              </Section>
            ) : null}

            {res.stops.length ? (
              <Section title={t('search.stations')}>
                <View style={[styles.group, { backgroundColor: c.surface }]}>
                  {res.stops.map((s, k) => (
                    <Animated.View key={s.id} entering={enter()} style={k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
                      <StopRow s={s} onPress={() => chooseStop(s)} />
                    </Animated.View>
                  ))}
                </View>
              </Section>
            ) : null}

            {res.aliasHints.length && q.trim() ? (
              <Section title={t('search.localNames')}>
                {res.aliasHints.map((h) => (
                  <Animated.View key={h.alias + h.placeId} entering={enter()}>
                    <AliasRow alias={h.alias} official={h.officialName} onPress={() => { const p = res.places.find((x) => x.id === h.placeId); if (p) choosePlace(p); }} />
                  </Animated.View>
                ))}
              </Section>
            ) : null}
          </View>
        ) : null}

        {recentPlaces.length && !loading && mode === 'destination' ? (
          <Section title={t('search.recent')}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {recentPlaces.slice(0, 6).map((p) => (
                <PressableScale key={p.label} onPress={() => choose(p)} style={[styles.recent, { backgroundColor: c.surface }]} accessibilityLabel={p.label}>
                  <Clock size={18} color={c.textMuted} />
                  <Text variant="label">{p.label}</Text>
                </PressableScale>
              ))}
            </View>
          </Section>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10, marginTop: 6 }}>
      <Text variant="overline" color="textMuted">{title}</Text>
      {children}
    </View>
  );
}

function PlaceCard({ p, onPress, big }: { p: PlaceHit; onPress: () => void; big?: boolean }) {
  const { c } = useTheme();
  const t = useT();
  const Icon = KIND_ICON[p.kind] ?? MapPin;
  const sub = [p.kind === 'neighbourhood' ? 'Area' : p.kind === 'transport_hub' ? 'Transport hub' : capital(p.kind), p.matchedAlias ? t('search.localsSay', { alias: p.matchedAlias }) : p.area].filter(Boolean).join(' · ');
  return (
    <PressableScale onPress={onPress} accessibilityLabel={`${p.name}. ${sub}`}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: big ? 18 : 14, minHeight: TOUCH + 16 }, big && { backgroundColor: c.surface, borderRadius: radius.lg, boxShadow: `0 6px 20px ${c.shadow}` }]}>
      <View style={{ width: big ? 56 : 48, height: big ? 56 : 48, borderRadius: 16, backgroundColor: c.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={big ? 28 : 22} color={c.brandInk} strokeWidth={2.1} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text variant={big ? 'title' : 'headline'} numberOfLines={2}>{p.name}</Text>
        <Text variant="body" color="textMuted" numberOfLines={1}>{sub}</Text>
        {!p.nearbyStops ? <Text variant="caption" color="warnText" style={{ fontFamily: 'Inter_500Medium' }}>{t('search.noStopsNearby')}</Text> : null}
      </View>
      <ChevronRight size={22} color={c.textMuted} />
    </PressableScale>
  );
}

function StopRow({ s, onPress }: { s: StopHit; onPress: () => void }) {
  const { c } = useTheme();
  const t = useT();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <PressableScale onPress={onPress} onLongPress={() => router.push({ pathname: '/stop/[id]', params: { id: s.id } })} accessibilityHint="Long-press for stop details"
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, minHeight: TOUCH + 24 }} accessibilityLabel={`${s.name}, ${s.verificationStatus}`}>
        <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: s.kind === 'terminal' ? c.trotro : c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
          {s.kind === 'terminal' ? <BusFront size={22} color={c.onTrotro} /> : <MapPin size={22} color={c.text} />}
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="headline" numberOfLines={1}>{s.name}</Text>
          <Text variant="caption" color="textMuted" numberOfLines={2}>
            {s.kind === 'terminal' ? 'Trotro terminal' : 'Roadside stop'}
            {s.destinations.length ? ` · ${t('search.goesTo', { list: s.destinations.slice(0, 3).map(cap).join(', ') })}` : ''}
          </Text>
        </View>
        <VerificationBadge status={s.verificationStatus} size="sm" />
      </PressableScale>
    </View>
  );
}

function AliasRow({ alias, official, onPress }: { alias: string; official: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <PressableScale onPress={onPress} accessibilityLabel={`${alias} means ${official}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, minHeight: 56, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.brand + '80', backgroundColor: c.surface }}>
      <Text variant="bodyStrong">“{alias}”</Text>
      <ArrowRight size={18} color={c.textMuted} />
      <Text variant="body" color="textMuted" style={{ flex: 1 }} numberOfLines={1}>{official}</Text>
    </PressableScale>
  );
}

/** Popular local names (empty query): teaches how Accra names places. */
function LocalNames({ onPick }: { onPick: (alias: string) => void }) {
  const t = useT();
  const [hints, setHints] = useState<SearchResponse['aliasHints'] | null>(null);
  useEffect(() => {
    // empty query → server returns popular local-name hints
    api.search('', {}).then((r) => setHints(r.data.aliasHints)).catch(() => setHints([]));
  }, []);
  if (!hints?.length) return null;
  return (
    <Section title={t('search.localNames')}>
      {hints.map((h, k) => (
        <Animated.View key={h.alias} entering={FadeIn.duration(200).delay(k * STAGGER)}>
          <AliasRow alias={h.alias} official={h.officialName} onPress={() => onPick(h.alias)} />
        </Animated.View>
      ))}
    </Section>
  );
}

function Row({ icon: Icon, title, onPress, disabled }: { icon: LucideIcon; title: string; onPress: () => void; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <PressableScale onPress={onPress} disabled={disabled} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radius.lg, backgroundColor: c.surface }}>
      <Icon size={22} color={c.brandInk} />
      <Text variant="headline">{title}</Text>
    </PressableScale>
  );
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const cap = (s: string) => (/^\d/.test(s) ? s : s.charAt(0) + s.slice(1).toLowerCase());

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  field: { flex: 1, height: 60, borderRadius: radius.pill, borderWidth: 2, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, gap: 10 },
  langs: { gap: 8, paddingHorizontal: 16, paddingVertical: 12, alignItems: 'center' },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, minHeight: TOUCH, borderRadius: radius.pill },
  group: { borderRadius: radius.lg, overflow: 'hidden' },
  skelRow: { flexDirection: 'row', gap: 14, padding: 14, borderRadius: radius.lg, alignItems: 'center' },
});
