import Animated from 'react-native-reanimated';
import { PressableScale } from '@/components/ui/PressableScale';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { compactDuration, distance, journeyFare, minutes, minutesUnit } from '@/lib/format';
import type { Journey } from '@/lib/types';
import { useTheme } from '@/theme/theme';
import { CSS_EASE_OUT, DUR } from '@/theme/motion';
import { radius } from '@/theme/tokens';

export function changesLabel(t: ReturnType<typeof useT>, j: Journey) {
  if (j.rides === 0) return t('journeys.walkOnly');
  if (j.transfers === 0) return t('journeys.changes0');
  return j.transfers === 1 ? t('journeys.changes1') : t('journeys.changesN', { n: j.transfers });
}

/**
 * One alternative, as in the mockup: a big headline figure and one line under it, in three
 * equal cards. A journey that is the cheapest (and not also the fastest) leads with its fare,
 * so the row answers "which is fastest / which is cheapest" at a glance. Selection: a filled
 * card plus the radio "selected" state, with a 180 ms colour transition.
 */
export function OptionCard({ j, selected, onPress, width }: { j: Journey; selected: boolean; onPress: () => void; width: number }) {
  const { c } = useTheme();
  const t = useT();
  const fare = journeyFare(j);
  const leadWithFare = j.badges.includes('cheapest') && !j.badges.includes('fastest') && !!fare.text;
  const headline = leadWithFare ? `₵${fare.text}${fare.partial ? '+' : ''}` : `~${compactDuration(j.totalMinutes)}`;
  const sub = leadWithFare ? t('badge.cheapest') : changesLabel(t, j);
  const badgeNames = j.badges.map((b) => t(`badge.${b}`)).join(', ');
  return (
    <PressableScale onPress={onPress} haptic="selection" accessibilityRole="radio" accessibilityState={{ selected }}
      accessibilityLabel={`${minutes(j.totalMinutes).replace(' h', ' hours')}${minutesUnit(j.totalMinutes, ' minutes')}, ${changesLabel(t, j)}, ${fare.text ? `GH₵ ${fare.text}` : t('journeys.fareUnknown')}, ${distance(j.walkMeters)} walking${badgeNames ? `, ${badgeNames}` : ''}`}>
      <Animated.View
        style={{
          width, height: 72, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 6,
          backgroundColor: selected ? c.deep : c.surface,
          borderWidth: 2, borderColor: selected ? c.deep : c.brand,
          transitionProperty: ['backgroundColor', 'borderColor'], transitionDuration: DUR.small, transitionTimingFunction: CSS_EASE_OUT,
        }}
      >
        <Text variant="display" style={{ color: selected ? c.onDeep : c.text, fontSize: 22, lineHeight: 27 }} numberOfLines={1}>{headline}</Text>
        <Text variant="caption" style={{ color: selected ? c.brand : c.textMuted, fontFamily: 'Inter_600SemiBold' }} numberOfLines={1}>{sub}</Text>
      </Animated.View>
    </PressableScale>
  );
}
