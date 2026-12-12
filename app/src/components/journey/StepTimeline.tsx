import { router } from 'expo-router';
import { Check, ChevronDown, CircleAlert, Info, MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { Pill, VerificationBadge } from '@/components/ui/Badge';
import { ModeIcon } from '@/components/ui/ModeIcon';
import { PressableScale } from '@/components/ui/PressableScale';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { relativeDate } from '@/lib/format';
import { titleCase, type Instruction } from '@/lib/instructions';
import { useTheme } from '@/theme/theme';
import { CSS_EASE_OUT, DUR, EASE_OUT } from '@/theme/motion';
import { radius } from '@/theme/tokens';

const ROW_LAYOUT = LinearTransition.duration(240).easing(EASE_OUT);
const DETAIL_IN = FadeIn.duration(200).delay(60);
const DETAIL_OUT = FadeOut.duration(140);

export interface StepTimelineProps {
  steps: Instruction[];
  /** index of the step the rider is on (trip mode); undefined in planning mode */
  current?: number;
  selected?: number | null;
  onSelect?: (i: number) => void;
  compact?: boolean;
}

/**
 * Vertical journey timeline. Each step is pressable: it focuses the map on that step and
 * expands its details. Completed steps fade back and show a check; the current step is lifted.
 */
export function StepTimeline({ steps, current, selected, onSelect, compact }: StepTimelineProps) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const reduced = useReducedMotion();
  return (
    <View accessibilityRole="list">
      {steps.map((s, i) => {
        const state = current === undefined ? 'plan' : i < current ? 'done' : i === current ? 'current' : 'next';
        const expanded = open.has(s.key) || state === 'current';
        const nextKind = steps[i + 1]?.kind;
        return (
          <Animated.View key={s.key} layout={reduced ? undefined : ROW_LAYOUT}>
            <StepRow
              s={s}
              state={state}
              selected={selected === i}
              expanded={expanded}
              last={i === steps.length - 1}
              rideAfter={s.kind === 'board'}
              walkAfter={nextKind === 'walk' || s.kind === 'walk'}
              compact={compact}
              onPress={() => {
                onSelect?.(i);
                if (hasDetails(s)) setOpen((prev) => { const n = new Set(prev); if (n.has(s.key)) n.delete(s.key); else n.add(s.key); return n; });
              }}
            />
          </Animated.View>
        );
      })}
    </View>
  );
}

const hasDetails = (s: Instruction) => !!(s.boardingNotes || (s.options && s.options.length) || s.lines.length > 1);

function StepRow({ s, state, selected, expanded, last, rideAfter, walkAfter, onPress, compact }: {
  s: Instruction; state: 'plan' | 'done' | 'current' | 'next'; selected: boolean; expanded: boolean; last: boolean; rideAfter: boolean; walkAfter: boolean; onPress: () => void; compact?: boolean;
}) {
  const { c } = useTheme();
  const t = useT();
  const done = state === 'done';
  const current = state === 'current';
  const iconSize = current ? 48 : 42;
  const details = hasDetails(s);
  const a11y = [s.title, ...s.lines, s.fare ? t('step.pay', { fare: s.fare }) : ''].filter(Boolean).join('. ');

  return (
    <PressableScale onPress={onPress} pressedScale={0.985} accessibilityLabel={a11y} accessibilityState={{ selected, expanded: details ? expanded : undefined, disabled: false }} accessibilityHint={details ? 'Shows details and focuses the map' : 'Focuses the map'}>
      <Animated.View
        style={{
          flexDirection: 'row', gap: 14, paddingHorizontal: 12, paddingTop: 10, borderRadius: radius.lg,
          backgroundColor: current ? c.brandSoft : selected ? c.surfaceAlt : 'transparent',
          transitionProperty: 'backgroundColor', transitionDuration: DUR.small, transitionTimingFunction: CSS_EASE_OUT,
        }}
      >
        {/* rail */}
        <View style={{ alignItems: 'center', width: 48 }}>
          {done ? (
            <View style={{ width: iconSize, height: iconSize, borderRadius: iconSize / 2, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
              <Check size={20} color={c.brandInk} strokeWidth={3} />
            </View>
          ) : (
            <ModeIcon kind={s.kind} size={iconSize} active={current} />
          )}
          {!last ? (
            <View style={{ flex: 1, minHeight: 18, width: rideAfter ? 5 : 2, marginVertical: 4, borderRadius: 3,
              backgroundColor: rideAfter ? (done ? c.borderStrong : c.deep) : 'transparent',
              borderLeftWidth: rideAfter ? 0 : 2, borderStyle: walkAfter && !rideAfter ? 'dashed' : 'solid', borderColor: c.borderStrong }} />
          ) : null}
        </View>

        {/* content */}
        <View style={{ flex: 1, paddingBottom: last ? 12 : compact ? 14 : 20, gap: 4, opacity: done ? 0.6 : 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
            <Text variant={current ? 'title' : 'headline'} style={[{ flex: 1 }, current && { fontSize: 19, lineHeight: 25 }]}>{s.title}</Text>
            {details && state !== 'current' ? (
              <Animated.View style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }], transitionProperty: 'transform', transitionDuration: DUR.medium, transitionTimingFunction: CSS_EASE_OUT, marginTop: 2 }}>
                <ChevronDown size={20} color={c.textMuted} />
              </Animated.View>
            ) : null}
          </View>
          {s.lines[0] ? <Text variant="body" color="textMuted">{s.lines[0]}</Text> : null}

          {s.kind === 'board' ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
              {s.fare ? <Pill tone="brand" label={`${t('step.pay', { fare: s.fare })}${s.farePartial ? '*' : ''}`} /> : <Pill tone="neutral" icon={Info} label={t('step.payUnknown')} />}
              {s.verification ? <VerificationBadge status={s.verification} /> : null}
            </View>
          ) : null}
          {s.reportedStopped ? <Pill tone="danger" icon={CircleAlert} label={t('step.reportStopped')} style={{ marginTop: 6 }} /> : null}

          {expanded && details ? (
            <Animated.View entering={DETAIL_IN} exiting={DETAIL_OUT} style={{ gap: 8, marginTop: 8 }}>
              {s.lines.slice(1).map((l) => <Text key={l} variant="body" color="textMuted">{l}</Text>)}
              {s.boardingNotes ? (
                <View style={{ flexDirection: 'row', gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: c.surface }}>
                  <MapPin size={18} color={c.brandInk} />
                  <Text variant="body" style={{ flex: 1 }}><Text variant="bodyStrong">{t('step.boardingNotes')}: </Text>{s.boardingNotes}</Text>
                </View>
              ) : null}
              {s.options && s.options.length > 1 ? (
                <View style={{ gap: 6 }}>
                  {s.options.map((o) => (
                    <View key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: c.trotro }}>
                        <Text variant="label" style={{ color: c.onTrotro, fontFamily: 'Inter_700Bold' }}>{titleCase(o.inscription)}</Text>
                      </View>
                      <Text variant="caption" color="textMuted">{o.fare ? `GH₵ ${(o.fare.min / 100).toFixed(2)}` : t('journeys.fareUnknown')}</Text>
                      <VerificationBadge status={o.verificationStatus} size="sm" />
                    </View>
                  ))}
                </View>
              ) : null}
              {s.kind === 'board' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text variant="caption" color="textMuted">
                    {s.lastVerifiedAt ? t('journeys.lastChecked', { date: relativeDate(s.lastVerifiedAt) ?? '' }) : t('journeys.neverChecked')}
                  </Text>
                  <PressableScale onPress={() => router.push({ pathname: '/report', params: { routeId: s.options?.[0]?.id ?? '' } })} accessibilityRole="link" hitSlop={10}>
                    <Text variant="caption" color="brandInk" style={{ fontFamily: 'Inter_600SemiBold', textDecorationLine: 'underline' }}>{t('journeys.suggestFix')}</Text>
                  </PressableScale>
                </View>
              ) : null}
              {s.farePartial ? <Text variant="caption" color="textSubtle">* Full-route fare. A shorter ride may cost less.</Text> : null}
            </Animated.View>
          ) : null}
        </View>
      </Animated.View>
    </PressableScale>
  );
}
