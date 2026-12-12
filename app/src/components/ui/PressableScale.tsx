import * as Haptics from 'expo-haptics';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { settingsStore } from '@/lib/settings';
import { CSS_EASE_OUT, DUR } from '@/theme/motion';

export interface PressableScaleProps extends Omit<PressableProps, 'style' | 'children'> {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** scale while pressed (0.97 default; 0.94 for small round buttons) */
  pressedScale?: number;
  haptic?: 'selection' | 'light' | null;
}

/**
 * Feedback on press-in, commit on press-out. A 120 ms CSS transition on transform only —
 * no shared value needed for a two-state change. Same on both platforms (no ripple).
 */
/** Keys that place the control in its parent; they belong on the Pressable, not the scaled view. */
const OUTER = new Set(['flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'position', 'top', 'left', 'right', 'bottom', 'zIndex',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical', 'marginStart', 'marginEnd',
  'width', 'minWidth', 'maxWidth']);

function splitStyle(style: StyleProp<ViewStyle>) {
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) (OUTER.has(k) ? outer : inner)[k] = v;
  // the scaled view fills whatever the Pressable was given
  if (outer.flex != null || outer.flexGrow != null || outer.width != null) inner.flexGrow = 1;
  return { outer: outer as ViewStyle, inner: inner as ViewStyle };
}

export function PressableScale({ children, style, pressedScale = 0.97, haptic = null, onPressIn, onPressOut, onPress, disabled, ...rest }: PressableScaleProps) {
  const [pressed, setPressed] = useState(false);
  const { outer, inner } = splitStyle(style);
  return (
    <Pressable
      {...rest}
      style={outer}
      disabled={disabled}
      hitSlop={rest.hitSlop ?? 8}
      pressRetentionOffset={16}
      onPressIn={(e) => { setPressed(true); onPressIn?.(e); }}
      onPressOut={(e) => { setPressed(false); onPressOut?.(e); }}
      onPress={(e) => {
        if (haptic && settingsStore.get().haptics && Platform.OS !== 'web') {
          if (haptic === 'selection') Haptics.selectionAsync();
          else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        onPress?.(e);
      }}
      accessibilityRole={rest.accessibilityRole ?? 'button'}
      accessibilityState={{ disabled: !!disabled, ...rest.accessibilityState }}
    >
      <Animated.View
        style={[
          inner,
          {
            transform: [{ scale: pressed && !disabled ? pressedScale : 1 }],
            transitionProperty: 'transform',
            transitionDuration: DUR.press,
            transitionTimingFunction: CSS_EASE_OUT,
          },
          disabled && { opacity: 0.5 },
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}
