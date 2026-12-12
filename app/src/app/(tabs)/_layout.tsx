import { router } from 'expo-router';
import { TabList, Tabs, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import { Heart, House, MessageCircle, Route, Search, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressableScale } from '@/components/ui/PressableScale';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme';
import { CSS_EASE_OUT, DUR } from '@/theme/motion';

/**
 * Tabs are peers: switching never slides (100+/day interaction). Only the active
 * indicator's colour changes, with a short colour transition.
 */
export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const t = useT();
  const { width: W } = useWindowDimensions();
  const barW = Math.min(W - 32, 520);
  const barLeft = (W - barW) / 2;
  const barBottom = Math.max(insets.bottom, 12);
  return (
    <Tabs>
      <TabSlot />
      {/* expo-router registers only TabTriggers that are direct children of a TabList that is a
          direct child of Tabs, so the bar itself is the TabList and is positioned absolutely. */}
      <TabList style={[styles.bar, { left: barLeft, width: barW, bottom: barBottom, backgroundColor: c.deep, boxShadow: `0 10px 30px ${c.shadow}` }]}>
        <TabTrigger name="index" href="/" asChild><TabButton icon={House} label={t('tab.plan')} /></TabTrigger>
        <TabTrigger name="explore" href="/explore" asChild><TabButton icon={Route} label={t('tab.explore')} /></TabTrigger>
        <View style={{ width: 72 }} />
        <TabTrigger name="community" href="/community" asChild><TabButton icon={MessageCircle} label={t('tab.community')} /></TabTrigger>
        <TabTrigger name="saved" href="/saved" asChild><TabButton icon={Heart} label={t('tab.saved')} /></TabTrigger>
      </TabList>
      <View style={[styles.centerWrap, { left: W / 2 - 36, bottom: barBottom + 16 }]} pointerEvents="box-none">
        <PressableScale
          onPress={() => router.push('/search')}
          accessibilityLabel={t('tab.search')}
          haptic="light"
          pressedScale={0.93}
          style={[styles.center, { backgroundColor: c.brand, borderColor: c.bg, boxShadow: `0 8px 22px -6px ${c.brand}` }]}
        >
          <Search size={28} color={c.onBrand} strokeWidth={2.6} />
        </PressableScale>
      </View>
    </Tabs>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> & { icon: LucideIcon; label: string };

function TabButton({ icon: Icon, label, isFocused, ...props }: TabButtonProps) {
  const { c } = useTheme();
  return (
    <Pressable {...props} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: !!isFocused }} style={styles.tab} hitSlop={4}>
      <Animated.View
        style={[
          styles.tabInner,
          {
            backgroundColor: isFocused ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0)',
            transitionProperty: 'backgroundColor',
            transitionDuration: DUR.small,
            transitionTimingFunction: CSS_EASE_OUT,
          },
        ]}
      >
        {/* icon-only, as in the mockups; the label is announced via accessibilityLabel */}
        <Icon size={26} color={isFocused ? c.brand : 'rgba(255,255,255,0.82)'} strokeWidth={isFocused ? 2.5 : 2.1} />
      </Animated.View>
    </Pressable>
  );
}


const styles = StyleSheet.create({
  bar: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 34, height: 68, paddingHorizontal: 4 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 64 },
  tabInner: { alignItems: 'center', justifyContent: 'center', width: 60, height: 52, borderRadius: 20 },
  centerWrap: { position: 'absolute', width: 72, alignItems: 'center' },
  center: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', borderWidth: 5 },
});
