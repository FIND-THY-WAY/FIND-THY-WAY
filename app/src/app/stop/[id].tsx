import { router, useLocalSearchParams } from 'expo-router';
import { BusFront, ChevronLeft, Flag, History, MapPin, MessageSquareWarning, Navigation } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Departures } from '@/components/journey/Departures';
import { SampleBadge, VerificationBadge } from '@/components/ui/Badge';
import { Button, IconButton } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { api } from '@/lib/api';
import { relativeDate } from '@/lib/format';
import { planning, setDestination } from '@/lib/journey-store';
import type { StopDetail } from '@/lib/types';
import { useTheme } from '@/theme/theme';
import { radius } from '@/theme/tokens';

export default function StopScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const t = useT();
  const [s, setS] = useState<StopDetail | null>(null);
  const [error, setError] = useState(false);

  const load = () => api.stop(id).then((r) => { setS(r.data); setError(false); }).catch(() => setError(true));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [id]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 18, paddingTop: 18, paddingBottom: insets.bottom + 30, gap: 18, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon={ChevronLeft} label={t('common.back')} onPress={() => router.back()} size={44} />
        {s ? (
          <View style={{ width: 52, height: 52, borderRadius: s.kind === 'terminal' ? 16 : 26, backgroundColor: c.trotro, alignItems: 'center', justifyContent: 'center' }}>
            <BusFront size={26} color={c.onTrotro} />
          </View>
        ) : null}
        <View style={{ flex: 1, gap: 4 }}>
          {s ? <Text variant="title">{s.name}</Text> : <Skeleton width="60%" height={22} />}
          {s ? <Text variant="caption" color="textMuted">{s.kind === 'terminal' ? 'Trotro terminal' : 'Roadside stop'}</Text> : null}
        </View>
      </View>

      {error && !s ? <ErrorState message={t('common.serverDown')} onRetry={load} /> : null}

      {s ? (
        <Animated.View entering={FadeIn.duration(200)} style={{ gap: 18 }}>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <VerificationBadge status={s.verificationStatus} />
            {s.dataSource === 'dev_fixture' ? <SampleBadge size="md" /> : null}
            <Text variant="caption" color="textMuted">{s.lastVerifiedAt ? t('journeys.lastChecked', { date: relativeDate(s.lastVerifiedAt) ?? '' }) : t('journeys.neverChecked')}</Text>
          </View>

          {s.boardingNotes ? (
            <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: radius.lg, backgroundColor: c.surface }}>
              <MapPin size={20} color={c.brandInk} />
              <Text variant="body" style={{ flex: 1 }}>{s.boardingNotes}</Text>
            </View>
          ) : null}

          <View style={{ gap: 10 }}>
            <Text variant="overline" color="textMuted">{t('explore.departures')}</Text>
            <Departures items={s.departures} />
          </View>

          {s.transfers.length ? (
            <View style={{ gap: 8 }}>
              <Text variant="overline" color="textMuted">Walking connections</Text>
              {s.transfers.map((x) => <Text key={x.to} variant="body" color="textMuted">~{Math.round(x.minutes)} min walk{x.notes ? ` · ${x.notes}` : ''}</Text>)}
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label={t('explore.planFrom')} icon={Navigation} variant="secondary" size="md" style={{ flex: 1 }}
              onPress={() => { planning.set({ origin: { lat: s.lat, lng: s.lng, label: s.name }, result: null }); router.back(); router.push('/search'); }} />
            <Button label={t('explore.planTo')} icon={Flag} size="md" style={{ flex: 1 }}
              onPress={() => { setDestination({ lat: s.lat, lng: s.lng, label: s.name }); router.back(); router.push('/journeys'); }} />
          </View>
          <Button label={t('report.type.boarding_point_moved')} icon={MessageSquareWarning} variant="ghost" size="md"
            onPress={() => { router.back(); router.push({ pathname: '/report', params: { type: 'boarding_point_moved', stopId: s.id } }); }} />

          {s.history.length ? (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><History size={16} color={c.textMuted} /><Text variant="overline" color="textMuted">Change history</Text></View>
              {s.history.map((h, i) => (
                <Text key={i} variant="caption" color="textMuted">{new Date(h.changedAt).toLocaleDateString()} · {h.field}: {h.oldValue ?? '—'} → {h.newValue ?? '—'}</Text>
              ))}
            </View>
          ) : null}
        </Animated.View>
      ) : !error ? <View style={{ gap: 10 }}><Skeleton height={60} r={14} /><Skeleton height={60} r={14} /></View> : null}
    </ScrollView>
  );
}
