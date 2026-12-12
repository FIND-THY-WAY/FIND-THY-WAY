import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTheme } from '@/theme/theme';
import { CSS_EASE_OUT, DUR } from '@/theme/motion';
import { TOUCH } from '@/theme/tokens';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

/**
 * Selectable chip. Colour and border change with a 180 ms CSS transition; selection is also
 * conveyed by weight and accessibilityState (never colour alone).
 */
export function Chip({ label, selected, onPress, icon: Icon, tone = 'deep', elevated, size = 'md' }: { label: string; selected?: boolean; onPress?: () => void; icon?: LucideIcon; tone?: 'deep' | 'brand'; elevated?: boolean; size?: 'sm' | 'md' }) {
  const sm = size === 'sm';
  const { c } = useTheme();
  const selBg = tone === 'deep' ? c.deep : c.brandSoft;
  const selFg = tone === 'deep' ? c.onDeep : c.brandInk;
  return (
    <PressableScale onPress={onPress} haptic="selection" accessibilityRole="button" accessibilityState={{ selected: !!selected }} accessibilityLabel={label}>
      <Animated.View
        style={{
          minHeight: sm ? 40 : TOUCH - 4,
          paddingHorizontal: Icon ? 6 : sm ? 16 : 18,
          paddingRight: sm ? 16 : 18,
          borderRadius: 999,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: selected ? selBg : c.surface,
          borderWidth: elevated ? 0 : 1.5,
          borderColor: selected ? selBg : c.border,
          boxShadow: elevated ? `0 3px 12px ${c.shadow}` : undefined,
          transitionProperty: ['backgroundColor', 'borderColor'],
          transitionDuration: DUR.small,
          transitionTimingFunction: CSS_EASE_OUT,
        }}
      >
        {Icon ? (
          <View style={{ width: sm ? 28 : 32, height: sm ? 28 : 32, borderRadius: 16, backgroundColor: selected ? 'rgba(255,255,255,0.15)' : c.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={sm ? 15 : 17} color={selected ? selFg : c.brandInk} strokeWidth={2.2} />
          </View>
        ) : null}
        <Text variant="label" style={{ color: selected ? selFg : c.text, fontFamily: selected ? 'Inter_600SemiBold' : 'Inter_500Medium' }}>
          {label}
        </Text>
      </Animated.View>
    </PressableScale>
  );
}
