import { CircleAlert, Clock, FlaskConical, Search, ShieldCheck, XCircle, type LucideIcon } from 'lucide-react-native';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useT } from '@/i18n';
import type { SubmissionStatus, VerificationStatus } from '@/lib/types';
import { useTheme } from '@/theme/theme';
import type { Palette } from '@/theme/tokens';
import { Text } from './Text';

type Tone = 'warn' | 'ok' | 'info' | 'danger' | 'neutral' | 'brand';

export function Pill({ label, icon: Icon, tone = 'neutral', size = 'md', style }: { label: string; icon?: LucideIcon; tone?: Tone; size?: 'sm' | 'md'; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const map: Record<Tone, [keyof Palette, keyof Palette]> = {
    warn: ['warnBg', 'warnText'], ok: ['okBg', 'okText'], info: ['infoBg', 'infoText'], danger: ['dangerBg', 'dangerText'],
    neutral: ['surfaceAlt', 'textMuted'], brand: ['brandSoft', 'brandInk'],
  };
  const [bg, fg] = map[tone];
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: c[bg], borderRadius: 999, paddingHorizontal: size === 'sm' ? 8 : 11, paddingVertical: size === 'sm' ? 3 : 5, alignSelf: 'flex-start' }, style]}>
      {Icon ? <Icon size={size === 'sm' ? 13 : 15} color={c[fg]} strokeWidth={2.4} /> : null}
      <Text variant="caption" style={{ color: c[fg], fontFamily: 'Inter_600SemiBold', fontSize: size === 'sm' ? 12.5 : 13.5 }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** Verification is always icon + word, never colour alone. */
export function VerificationBadge({ status, size }: { status: VerificationStatus; size?: 'sm' | 'md' }) {
  const t = useT();
  // the word carries the meaning; colour only reinforces it
  if (status === 'verified') return <Pill label={t('common.verified')} tone="ok" size={size} />;
  if (status === 'community_confirmed') return <Pill label={t('common.communityConfirmed')} tone="info" size={size} />;
  return <Pill label={t('common.unverified')} tone="warn" size={size} />;
}

export function SampleBadge({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  const t = useT();
  return <Pill label={t('common.sampleData')} icon={FlaskConical} tone="info" size={size} />;
}

export function SubmissionStatusBadge({ status }: { status: SubmissionStatus }) {
  const t = useT();
  const cfg: Record<SubmissionStatus, [LucideIcon, Tone]> = {
    pending: [Clock, 'warn'], under_review: [Search, 'info'], verified: [ShieldCheck, 'ok'], rejected: [XCircle, 'danger'],
  };
  const [Icon, tone] = cfg[status];
  return <Pill label={t(`status.${status}`)} icon={Icon} tone={tone} />;
}

export function WarningPill({ label }: { label: string }) {
  return <Pill label={label} icon={CircleAlert} tone="danger" />;
}
