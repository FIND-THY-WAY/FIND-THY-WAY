import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, ClipboardCheck, Inbox, MessageSquarePlus, ShieldCheck } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SubmissionStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, OfflineBanner, Skeleton } from '@/components/ui/Feedback';
import { PressableScale } from '@/components/ui/PressableScale';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { api } from '@/lib/api';
import { relativeDate } from '@/lib/format';
import { submissionSummary } from '@/lib/submission-text';
import type { Submission } from '@/lib/types';
import { useTheme } from '@/theme/theme';
import { EASE_OUT, STAGGER } from '@/theme/motion';
import { radius } from '@/theme/tokens';

export default function CommunityScreen() {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const t = useT();
  const [items, setItems] = useState<Submission[] | null>(null);
  const [error, setError] = useState(false);
  const [stale, setStale] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [firstLoad, setFirstLoad] = useState(true);

  const load = useCallback(async () => {
    try {
      const r = await api.mySubmissions();
      setItems(r.data); setStale(r.stale); setError(false);
    } catch {
      setError(true);
    }
  }, []);

  // refresh on focus and poll gently while visible, so status changes appear without a pull
  useFocusEffect(useCallback(() => {
    load().finally(() => setFirstLoad(false));
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
  }, [load]));

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 18, paddingBottom: insets.bottom + 130, gap: 18, maxWidth: 680, width: '100%', alignSelf: 'center' }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={c.brandInk} />}>
      <View style={{ gap: 6 }}>
        <Text variant="hero">{t('community.title')}</Text>
        <Text variant="body" color="textMuted">{t('community.subtitle')}</Text>
      </View>

      <Button label={t('community.newReport')} icon={MessageSquarePlus} onPress={() => router.push('/report')} glow />

      <View style={[styles.how, { backgroundColor: c.surface }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={22} color={c.brandInk} />
          <Text variant="headline">{t('community.howItWorks')}</Text>
        </View>
        {(['community.how1', 'community.how2', 'community.how3'] as const).map((k, i) => (
          <View key={k} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
            <View style={[styles.num, { backgroundColor: c.brandSoft }]}><Text variant="label" color="brandInk" style={{ fontFamily: 'Inter_700Bold' }}>{i + 1}</Text></View>
            <Text variant="body" color="textMuted" style={{ flex: 1 }}>{t(k)}</Text>
          </View>
        ))}
      </View>

      <OfflineBanner force={stale} />
      <Text variant="overline" color="textMuted">{t('community.mine')}</Text>

      {firstLoad && !items ? (
        <View style={{ gap: 10 }}>{[0, 1].map((k) => <Skeleton key={k} height={84} r={radius.lg} />)}</View>
      ) : error && !items ? (
        <ErrorState message={t('common.serverDown')} onRetry={load} />
      ) : items && !items.length ? (
        <EmptyState icon={Inbox} title={t('community.empty')} body={t('community.emptyHint')} />
      ) : (
        <View style={{ gap: 10 }}>
          {items?.map((s, i) => (
            <Animated.View key={s.id} entering={FadeInDown.duration(240).easing(EASE_OUT).delay(Math.min(i, 6) * STAGGER)}>
              <PressableScale onPress={() => router.push({ pathname: '/submission/[id]', params: { id: String(s.id) } })} style={[styles.item, { backgroundColor: c.surface }]} accessibilityLabel={`${submissionSummary(s)}. ${t(`status.${s.status}`)}`}>
                <View style={{ flex: 1, gap: 8 }}>
                  <Text variant="headline" numberOfLines={2}>{submissionSummary(s)}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <SubmissionStatusBadge status={s.status} />
                    <Text variant="caption" color="textMuted">{relativeDate(s.createdAt)}</Text>
                  </View>
                </View>
                <ChevronRight size={20} color={c.textMuted} />
              </PressableScale>
            </Animated.View>
          ))}
        </View>
      )}

      <PressableScale onPress={() => router.push('/verify')} style={[styles.verifier, { borderColor: c.border }]} accessibilityRole="link">
        <ClipboardCheck size={20} color={c.textMuted} />
        <Text variant="label" color="textMuted" style={{ flex: 1 }}>{t('community.verifierConsole')}</Text>
        <ChevronRight size={18} color={c.textMuted} />
      </PressableScale>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  how: { borderRadius: radius.lg, padding: 18, gap: 14 },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: radius.lg },
  verifier: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, borderRadius: radius.lg, borderWidth: 1, borderStyle: 'dashed' },
});
