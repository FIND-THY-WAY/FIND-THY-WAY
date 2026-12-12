import { CircleAlert } from 'lucide-react-native';
import { View } from 'react-native';
import { Pill, SampleBadge, VerificationBadge } from '@/components/ui/Badge';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { fareText } from '@/lib/format';
import { titleCase } from '@/lib/instructions';
import type { StopDetail } from '@/lib/types';
import { useTheme } from '@/theme/theme';
import { radius } from '@/theme/tokens';

export function Departures({ items, limit }: { items: StopDetail['departures']; limit?: number }) {
  const { c } = useTheme();
  const t = useT();
  if (!items.length) return <Text variant="body" color="textMuted">{t('explore.noDepartures')}</Text>;
  return (
    <View style={{ gap: 10 }}>
      {items.slice(0, limit).map((d) => (
        <View key={d.routeId} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: c.surfaceAlt }}
          accessibilityLabel={`Trotro showing ${d.inscription} to ${d.to}. ${fareText(d.fare) ? `About GH₵ ${fareText(d.fare)}` : t('journeys.fareUnknown')}`}>
          <View style={{ minWidth: 64, paddingHorizontal: 10, height: 40, borderRadius: 10, backgroundColor: c.trotro, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="label" style={{ color: c.onTrotro, fontFamily: 'Inter_700Bold' }} numberOfLines={1}>{titleCase(d.inscription)}</Text>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="headline" numberOfLines={1}>to {d.to}</Text>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <Text variant="caption" color="textMuted">{fareText(d.fare) ? `GH₵ ${fareText(d.fare)}` : t('journeys.fareUnknown')}</Text>
              <VerificationBadge status={d.verificationStatus} size="sm" />
              {d.dataSource === 'dev_fixture' ? <SampleBadge /> : null}
              {d.status === 'reported_stopped' ? <Pill tone="danger" size="sm" icon={CircleAlert} label="May have stopped" /> : null}
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}
