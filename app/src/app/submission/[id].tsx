import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, CircleDot } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SubmissionStatusBadge } from '@/components/ui/Badge';
import { IconButton } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { api } from '@/lib/api';
import { submissionSummary } from '@/lib/submission-text';
import type { Submission, SubmissionStatus } from '@/lib/types';
import { useTheme } from '@/theme/theme';
import { EASE_OUT, STAGGER } from '@/theme/motion';
import { radius } from '@/theme/tokens';

const FLOW: SubmissionStatus[] = ['pending', 'under_review', 'verified'];

export default function SubmissionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const t = useT();
  const [s, setS] = useState<Submission | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => api.submission(Number(id)).then((x) => { setS(x); setError(false); }).catch(() => setError(true)), [id]);
  useEffect(() => {
    load();
    const iv = setInterval(load, 20000);
    return () => clearInterval(iv);
  }, [load]);

  const reached = (st: SubmissionStatus) => !!s?.events.some((e) => e.status === st) || s?.status === st;
  const flow: SubmissionStatus[] = s?.status === 'rejected' ? ['pending', ...(reached('under_review') ? ['under_review' as const] : []), 'rejected'] : FLOW;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 18, paddingBottom: insets.bottom + 40, gap: 20, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <IconButton icon={ChevronLeft} label={t('common.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/community'))} />
        <Text variant="title">Report #{id}</Text>
      </View>

      {!s && !error ? <View style={{ gap: 12 }}><Skeleton height={28} width="80%" /><Skeleton height={200} r={radius.lg} /></View> : null}
      {error && !s ? <ErrorState message={t('common.serverDown')} onRetry={load} /> : null}

      {s ? (
        <Animated.View entering={FadeIn.duration(200)} style={{ gap: 20 }}>
          <View style={{ gap: 10 }}>
            <Text variant="display">{submissionSummary(s)}</Text>
            {/* key on status: the badge re-enters when the status changes */}
            <Animated.View key={s.status} entering={FadeInDown.duration(240).easing(EASE_OUT)}>
              <SubmissionStatusBadge status={s.status} />
            </Animated.View>
          </View>

          <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, padding: 18, gap: 0 }} accessibilityRole="list">
            {flow.map((st, i) => {
              const done = reached(st);
              const ev = [...s.events].reverse().find((e) => e.status === st);
              const isCurrent = s.status === st;
              return (
                <Animated.View key={st} layout={LinearTransition.duration(220)} entering={FadeInDown.duration(220).delay(i * STAGGER)} style={{ flexDirection: 'row', gap: 14 }}>
                  <View style={{ alignItems: 'center', width: 26 }}>
                    <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
                      backgroundColor: done ? (st === 'rejected' ? c.dangerBg : c.brandSoft) : c.surfaceAlt,
                      borderWidth: isCurrent ? 2 : 0, borderColor: st === 'rejected' ? c.dangerText : c.brandInk }}>
                      <CircleDot size={14} color={done ? (st === 'rejected' ? c.dangerText : c.brandInk) : c.textSubtle} />
                    </View>
                    {i < flow.length - 1 ? <View style={{ width: 2, flex: 1, minHeight: 26, backgroundColor: reached(flow[i + 1]) ? c.brandInk : c.border }} /> : null}
                  </View>
                  <View style={{ flex: 1, paddingBottom: 18, gap: 2 }}>
                    <Text variant="headline" color={done ? 'text' : 'textSubtle'}>{t(`status.${st}`)}</Text>
                    {ev ? <Text variant="caption" color="textMuted">{new Date(ev.at).toLocaleString()}</Text> : null}
                    {ev?.note ? <Text variant="body" color="textMuted">“{ev.note}”</Text> : null}
                  </View>
                </Animated.View>
              );
            })}
          </View>
          <Text variant="caption" color="textSubtle">Reports are anonymous. Only this phone can see its own reports.</Text>
        </Animated.View>
      ) : null}
    </ScrollView>
  );
}
