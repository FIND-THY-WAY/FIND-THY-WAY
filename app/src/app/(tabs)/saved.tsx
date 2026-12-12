import { router } from 'expo-router';
import { Briefcase, ChevronRight, Clock, Heart, House, MapPin, Trash2, type LucideIcon } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { changesLabel } from '@/components/journey/OptionCard';
import { IconButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Feedback';
import { PressableScale } from '@/components/ui/PressableScale';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { minutes, minutesUnit, relativeDate } from '@/lib/format';
import { setDestination, toggleSaved, useRecents, useSaved } from '@/lib/journey-store';
import type { Endpoint } from '@/lib/types';
import { useTheme } from '@/theme/theme';
import { EASE_OUT, STAGGER } from '@/theme/motion';
import { radius } from '@/theme/tokens';

const ROW_LAYOUT = LinearTransition.duration(220).easing(EASE_OUT);

export default function SavedScreen() {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const t = useT();
  const places = useSaved((s) => s.places);
  const recentPlaces = useRecents((s) => s.places);
  const journeys = useRecents((s) => s.journeys);
  const home = places.find((p) => p.slot === 'home');
  const work = places.find((p) => p.slot === 'work');
  const others = places.filter((p) => !p.slot);

  const go = (p: Endpoint) => { setDestination(p); router.push('/journeys'); };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 18, paddingBottom: insets.bottom + 130, gap: 18, maxWidth: 680, width: '100%', alignSelf: 'center' }}>
      <Text variant="hero">{t('saved.title')}</Text>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Slot icon={House} label={t('saved.home')} place={home} setLabel={t('saved.setHome')} onGo={go} slot="home" />
        <Slot icon={Briefcase} label={t('saved.work')} place={work} setLabel={t('saved.setWork')} onGo={go} slot="work" />
      </View>

      <Text variant="overline" color="textMuted">{t('saved.places')}</Text>
      {others.length ? (
        <View style={[styles.group, { backgroundColor: c.surface }]}>
          {others.map((p, i) => (
            <Animated.View key={p.id} layout={ROW_LAYOUT} exiting={FadeOut.duration(160)} style={i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <PressableScale onPress={() => go(p)} style={styles.row} accessibilityLabel={p.label}>
                  <Heart size={20} color={c.brandInk} fill={c.brandInk} />
                  <Text variant="headline" style={{ flex: 1 }} numberOfLines={1}>{p.label}</Text>
                </PressableScale>
                <IconButton icon={Trash2} label={`Remove ${p.label}`} tone="clear" size={44} onPress={() => toggleSaved(p)} style={{ marginRight: 8 }} />
              </View>
            </Animated.View>
          ))}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Text variant="body" color="textMuted">{t('saved.emptyPlaces')}</Text>
          {recentPlaces.slice(0, 4).map((p) => (
            <PressableScale key={p.label} onPress={() => toggleSaved(p)} style={[styles.suggest, { borderColor: c.border }]} accessibilityLabel={`${t('saved.save')}: ${p.label}`}>
              <MapPin size={18} color={c.textMuted} />
              <Text variant="label" style={{ flex: 1 }}>{p.label}</Text>
              <Text variant="label" color="brandInk" style={{ fontFamily: 'Inter_600SemiBold' }}>+ {t('saved.save')}</Text>
            </PressableScale>
          ))}
        </View>
      )}

      <Text variant="overline" color="textMuted">{t('saved.recentJourneys')}</Text>
      {journeys.length ? (
        <View style={{ gap: 10 }}>
          {journeys.map((r, i) => {
            const last = r.journey.steps[r.journey.steps.length - 1];
            const end = last.type === 'walk' ? last.to : last.alight;
            return (
              <Animated.View key={`${r.journey.id}-${r.at}`} entering={FadeInDown.duration(220).delay(Math.min(i, 6) * STAGGER)}>
                <PressableScale onPress={() => go({ label: r.destinationLabel, lat: end.lat, lng: end.lng })} style={[styles.card, { backgroundColor: c.surface }]} accessibilityLabel={`To ${r.destinationLabel}`}>
                  <Clock size={20} color={c.textMuted} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="headline" numberOfLines={1}>To {r.destinationLabel}</Text>
                    <Text variant="caption" color="textMuted">~{minutes(r.journey.totalMinutes)} {minutesUnit(r.journey.totalMinutes, t('common.min'))} · {changesLabel(t, r.journey)} · {relativeDate(new Date(r.at).toISOString())}</Text>
                  </View>
                  <ChevronRight size={20} color={c.textMuted} />
                </PressableScale>
              </Animated.View>
            );
          })}
        </View>
      ) : (
        <EmptyState icon={Clock} title={t('saved.emptyJourneys')} />
      )}
    </ScrollView>
  );
}

function Slot({ icon: Icon, label, place, setLabel, onGo, slot }: { icon: LucideIcon; label: string; place?: Endpoint; setLabel: string; onGo: (p: Endpoint) => void; slot: 'home' | 'work' }) {
  const { c } = useTheme();
  const recents = useRecents((s) => s.places);
  return (
    <PressableScale
      onPress={() => {
        if (place) onGo(place);
        else if (recents[0]) toggleSaved(recents[0], slot);
        else router.push('/search');
      }}
      accessibilityLabel={place ? `${label}: ${place.label}` : setLabel}
      accessibilityHint={place ? 'Plans a trip there' : recents[0] ? `Saves ${recents[0].label} as ${label}` : 'Search for a place first'}
      style={[styles.slot, { backgroundColor: place ? c.deep : c.surface }]}>
      <Icon size={24} color={place ? c.brand : c.brandInk} />
      <Text variant="headline" style={{ color: place ? c.onDeep : c.text }}>{label}</Text>
      <Text variant="caption" style={{ color: place ? 'rgba(255,255,255,0.75)' : c.textMuted }} numberOfLines={1}>
        {place ? place.label : recents[0] ? `${setLabel}: ${recents[0].label}` : setLabel}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: radius.lg, overflow: 'hidden' },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, minHeight: 56 },
  suggest: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.lg, borderWidth: 1, borderStyle: 'dashed' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: radius.lg },
  slot: { flex: 1, borderRadius: radius.lg, padding: 16, gap: 6, minHeight: 116 },
});
