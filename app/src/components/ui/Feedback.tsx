import NetInfo from '@react-native-community/netinfo';
import { FlaskConical, WifiOff, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, FadeOutUp, useReducedMotion } from 'react-native-reanimated';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme';
import { radius } from '@/theme/tokens';
import { Button } from './Button';
import { Text } from './Text';

const BANNER_IN = FadeInDown.duration(240);
const BANNER_OUT = FadeOutUp.duration(190);

export function Banner({ icon: Icon, text, tone = 'info', style }: { icon: LucideIcon; text: string; tone?: 'info' | 'warn' | 'danger'; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const [bg, fg] = { info: [c.infoBg, c.infoText], warn: [c.warnBg, c.warnText], danger: [c.dangerBg, c.dangerText] }[tone];
  return (
    <Animated.View entering={BANNER_IN} exiting={BANNER_OUT} accessibilityRole="alert"
      style={[{ flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: bg, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10 }, style]}>
      <Icon size={18} color={fg} strokeWidth={2.3} />
      <Text variant="caption" style={{ color: fg, flex: 1, fontFamily: 'Inter_500Medium' }}>{text}</Text>
    </Animated.View>
  );
}

export function SampleDataBanner({ style }: { style?: StyleProp<ViewStyle> }) {
  const t = useT();
  return <Banner icon={FlaskConical} text={t('journeys.sampleBanner')} tone="info" style={style} />;
}

export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => NetInfo.addEventListener((s) => setOnline(s.isConnected !== false && s.isInternetReachable !== false)), []);
  return online;
}

export function OfflineBanner({ style, force }: { style?: StyleProp<ViewStyle>; force?: boolean }) {
  const t = useT();
  const online = useOnline();
  if (online && !force) return null;
  return <Banner icon={WifiOff} text={t('common.offline')} tone="warn" style={style} />;
}

/** Skeleton block: slow opacity pulse; static under reduced motion. */
export function Skeleton({ width = '100%', height = 16, r = 8, style }: { width?: DimensionValue; height?: number; r?: number; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  return (
    <Animated.View
      style={[
        { width, height, borderRadius: r, backgroundColor: c.surfaceAlt },
        !reduced && {
          animationName: { from: { opacity: 1 }, to: { opacity: 0.45 } },
          animationDuration: '900ms',
          animationIterationCount: 'infinite',
          animationDirection: 'alternate',
          animationTimingFunction: 'ease-in-out',
        },
        style,
      ]}
    />
  );
}

export function EmptyState({ icon: Icon, title, body, action, children }: { icon: LucideIcon; title: string; body?: string; action?: { label: string; onPress: () => void; icon?: LucideIcon }; children?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 12, gap: 10 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c.brandSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 4 }}>
        <Icon size={28} color={c.brandInk} strokeWidth={2} />
      </View>
      <Text variant="headline" align="center">{title}</Text>
      {body ? <Text variant="body" color="textMuted" align="center">{body}</Text> : null}
      {children}
      {action ? <Button label={action.label} onPress={action.onPress} icon={action.icon} size="md" variant="secondary" style={{ marginTop: 8 }} /> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const t = useT();
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', padding: 20, gap: 12 }}>
      <Text variant="body" color="textMuted" align="center">{message}</Text>
      {onRetry ? <Button label={t('common.retry')} onPress={onRetry} variant="secondary" size="md" style={{ borderColor: c.border }} /> : null}
    </View>
  );
}
