import { useEffect, useState } from 'react';
import { View, type LayoutRectangle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme/theme';
import { DUR, EASE_IN_OUT } from '@/theme/motion';
import { TOUCH } from '@/theme/tokens';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

/**
 * Segmented control. The indicator is absolutely positioned and childless, so animating its
 * width is the sanctioned exception (keeps corner radius; no sibling re-layout).
 */
export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const [layouts, setLayouts] = useState<Record<string, LayoutRectangle>>({});
  const x = useSharedValue(0);
  const w = useSharedValue(0);

  useEffect(() => {
    const l = layouts[value];
    if (!l) return;
    const cfg = { duration: reduced ? 0 : DUR.medium, easing: EASE_IN_OUT };
    // first measurement: place without animating
    if (w.get() === 0) { x.set(l.x); w.set(l.width); return; }
    x.set(withTiming(l.x, cfg));
    w.set(withTiming(l.width, cfg));
  }, [value, layouts, reduced, x, w]);

  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }], width: w.get(), opacity: w.get() > 0 ? 1 : 0 }));

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', backgroundColor: c.surfaceAlt, borderRadius: 999, padding: 4 }}>
      <Animated.View style={[{ position: 'absolute', top: 4, bottom: 4, left: 0, borderRadius: 999, backgroundColor: c.surface, boxShadow: `0 2px 8px ${c.shadow}` }, pill]} />
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <View key={o.value} style={{ flex: 1 }} onLayout={(e) => { const l = e.nativeEvent.layout; setLayouts((p) => ({ ...p, [o.value]: { ...l, x: l.x } })); }}>
            <PressableScale
              onPress={() => onChange(o.value)}
              haptic="selection"
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={o.label}
              style={{ minHeight: TOUCH - 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 }}
            >
              <Text variant="label" color={selected ? 'text' : 'textMuted'} style={{ fontFamily: selected ? 'Inter_600SemiBold' : 'Inter_500Medium' }} numberOfLines={1}>
                {o.label}
              </Text>
            </PressableScale>
          </View>
        );
      })}
    </View>
  );
}
