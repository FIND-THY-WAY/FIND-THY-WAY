import * as Haptics from 'expo-haptics';
import { useEffect, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/theme/theme';
import { EASE_OUT, project, rubberband, SPRING } from '@/theme/motion';
import { radius } from '@/theme/tokens';

export interface SheetProps {
  /** visible heights in px, ascending (e.g. [180, 420, 720]) */
  snapPoints: number[];
  index: number;
  onIndexChange?: (i: number) => void;
  /** draggable region (handle + header). Content below scrolls independently. */
  header?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** reports the current visible height (UI-thread value mirrored at rest) for map padding */
  onSettle?: (visibleHeight: number) => void;
}

const haptic = () => { if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); };

/**
 * In-screen bottom sheet over the map.
 * - Finger tracks 1:1 on the UI thread; release projects momentum to pick the snap point,
 *   and hands velocity to the spring (no seam between finger and animation).
 * - Grabbing mid-animation continues from where the sheet is.
 * - Rubber-band past the top and bottom snap points.
 */
export function Sheet({ snapPoints, index, onIndexChange, header, children, style, onSettle }: SheetProps) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const maxH = snapPoints[snapPoints.length - 1];
  const offsets = snapPoints.map((h) => maxH - h); // translateY for each snap
  const y = useSharedValue(offsets[index]);
  const start = useSharedValue(0);

  useEffect(() => {
    const target = maxH - snapPoints[index];
    y.set(reduced ? withTiming(target, { duration: 0 }) : withSpring(target, { ...SPRING.sheet, overshootClamping: true }));
    onSettle?.(snapPoints[index]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, maxH, reduced, snapPoints.join(',')]);

  const settle = (i: number) => {
    onIndexChange?.(i);
    onSettle?.(snapPoints[i]);
    haptic();
  };

  const pan = usePanGesture({
    activeOffsetY: [-8, 8],
    onActivate: () => {
      'worklet';
      cancelAnimation(y);
      start.set(y.get());
    },
    onUpdate: (e) => {
      'worklet';
      const next = start.get() + e.translationY;
      const top = 0;
      const bottom = offsets[0];
      if (next < top) y.set(rubberband(next - top, maxH));
      else if (next > bottom) y.set(bottom + rubberband(next - bottom, maxH));
      else y.set(next);
    },
    onDeactivate: (e) => {
      'worklet';
      const projected = y.get() + project(e.velocityY);
      let best = 0;
      for (let i = 1; i < offsets.length; i++) if (Math.abs(offsets[i] - projected) < Math.abs(offsets[best] - projected)) best = i;
      y.set(withSpring(offsets[best], { ...SPRING.sheet, velocity: e.velocityY, overshootClamping: true }));
      scheduleOnRN(settle, best);
    },
  });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));

  return (
    <Animated.View
      style={[
        styles.sheet,
        { height: maxH, backgroundColor: c.surface, boxShadow: `0 -8px 30px ${c.shadow}` },
        sheetStyle,
        style,
      ]}
    >
      <GestureDetector gesture={pan}>
        <View accessibilityRole="adjustable" accessibilityLabel="Drag to resize panel" accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(ev) => {
            const next = ev.nativeEvent.actionName === 'increment' ? Math.min(index + 1, snapPoints.length - 1) : Math.max(index - 1, 0);
            onIndexChange?.(next);
          }}>
          <View style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: c.borderStrong }]} />
          </View>
          {header}
        </View>
      </GestureDetector>
      <View style={{ flex: 1 }}>{children}</View>
    </Animated.View>
  );
}

export const SHEET_ENTER_EASING = EASE_OUT;

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, overflow: 'hidden' },
  handleWrap: { alignItems: 'center', paddingTop: 10, paddingBottom: 6 },
  handle: { width: 44, height: 5, borderRadius: 3 },
});
