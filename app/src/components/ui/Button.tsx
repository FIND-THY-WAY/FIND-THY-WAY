import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useTheme } from '@/theme/theme';
import { radius, TOUCH } from '@/theme/tokens';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'deep' | 'ghost' | 'danger';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  icon?: LucideIcon;
  variant?: Variant;
  size?: 'lg' | 'md' | 'sm';
  loading?: boolean;
  loadingLabel?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
  glow?: boolean;
}

const LOADING_FADE = FadeIn.duration(150);
const LOADING_OUT = FadeOut.duration(120);

export function Button({ label, onPress, icon: Icon, variant = 'primary', size = 'lg', loading, loadingLabel, disabled, style, accessibilityHint, glow }: ButtonProps) {
  const { c } = useTheme();
  const bg = { primary: c.brand, secondary: c.surfaceAlt, deep: c.deep, ghost: 'transparent', danger: c.dangerBg }[variant];
  const fg = { primary: c.onBrand, secondary: c.text, deep: c.onDeep, ghost: c.brandInk, danger: c.dangerText }[variant];
  const height = { lg: 60, md: 52, sm: TOUCH }[size];
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      haptic="light"
      accessibilityLabel={loading && loadingLabel ? loadingLabel : label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ busy: !!loading }}
      style={[
        styles.base,
        { backgroundColor: bg, height, paddingHorizontal: size === 'sm' ? 16 : 22 },
        variant === 'secondary' && { borderWidth: StyleSheet.hairlineWidth, borderColor: c.border },
        glow && variant === 'primary' && { boxShadow: `0 10px 24px -8px ${c.brand}` },
        style,
      ]}
    >
      {loading ? (
        <Animated.View key="l" entering={LOADING_FADE} exiting={LOADING_OUT} style={styles.row}>
          <ActivityIndicator color={fg} />
          {loadingLabel ? <Text variant="headline" style={{ color: fg }}>{loadingLabel}</Text> : null}
        </Animated.View>
      ) : (
        <View style={styles.row}>
          {Icon ? <Icon size={size === 'sm' ? 18 : 22} color={fg} strokeWidth={2.2} /> : null}
          <Text variant="headline" style={{ color: fg, fontSize: size === 'lg' ? 18 : 16 }} numberOfLines={1}>
            {label}
          </Text>
        </View>
      )}
    </PressableScale>
  );
}

export function IconButton({ icon: Icon, onPress, label, size = 52, tone = 'surface', active, style }: { icon: LucideIcon; onPress?: () => void; label: string; size?: number; tone?: 'surface' | 'brand' | 'deep' | 'clear'; active?: boolean; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const bg = { surface: c.surface, brand: c.brand, deep: c.deep, clear: 'transparent' }[tone];
  const fg = { surface: active ? c.brandInk : c.text, brand: c.onBrand, deep: c.onDeep, clear: c.text }[tone];
  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={label}
      pressedScale={0.92}
      haptic="selection"
      hitSlop={Math.max(0, (TOUCH - size) / 2) + 4}
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' },
        tone === 'surface' && { boxShadow: `0 4px 14px ${c.shadow}` },
        style,
      ]}
    >
      <Icon size={Math.round(size * 0.42)} color={fg} strokeWidth={2.1} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
