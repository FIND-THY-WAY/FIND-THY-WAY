import { Check, ChevronDown, CircleAlert, Search } from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import { ScrollView, TextInput, View, type TextInputProps } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { useTheme } from '@/theme/theme';
import { CSS_EASE_OUT, DUR, EASE_OUT } from '@/theme/motion';
import { radius, TOUCH } from '@/theme/tokens';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

const ERR_IN = FadeIn.duration(180);
const ERR_OUT = FadeOut.duration(120);
const LIST_LAYOUT = LinearTransition.duration(200).easing(EASE_OUT);

export function FieldLabel({ label, help }: { label: string; help?: string }) {
  return (
    <View style={{ gap: 2, marginBottom: 8 }}>
      <Text variant="label" color="textMuted" style={{ fontFamily: 'Inter_600SemiBold' }}>{label}</Text>
      {help ? <Text variant="caption" color="textSubtle">{help}</Text> : null}
    </View>
  );
}

export function FieldError({ message }: { message?: string }) {
  const { c } = useTheme();
  if (!message) return null;
  return (
    <Animated.View entering={ERR_IN} exiting={ERR_OUT} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 6 }} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <CircleAlert size={15} color={c.dangerText} />
      <Text variant="caption" style={{ color: c.dangerText, fontFamily: 'Inter_500Medium', flex: 1 }}>{message}</Text>
    </Animated.View>
  );
}

/**
 * Input shell: border + focus ring transition (180 ms). Errors switch the border to the danger
 * colour AND show an icon + message below (not colour alone). A short horizontal shake plays
 * when `errorKey` changes (validation on submit), skipped under reduced motion.
 */
export function FieldShell({ children, focused, error, errorKey, prefix }: { children: ReactNode; focused?: boolean; error?: string; errorKey?: number; prefix?: ReactNode }) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  return (
    <Animated.View
      key={error && !reduced ? `e${errorKey}` : 'ok'}
      style={[
        {
          flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, borderRadius: radius.lg, paddingHorizontal: 18,
          backgroundColor: c.surface, borderWidth: 2,
          borderColor: error ? c.dangerText : focused ? c.brand : c.border,
          boxShadow: focused ? `0 0 0 4px ${c.brandSoft}` : `0 0 0 0px ${c.brandSoft}`,
          transitionProperty: ['borderColor', 'boxShadow'], transitionDuration: DUR.small, transitionTimingFunction: CSS_EASE_OUT,
        },
        error && !reduced && {
          animationName: { '0%': { transform: [{ translateX: 0 }] }, '25%': { transform: [{ translateX: -6 }] }, '50%': { transform: [{ translateX: 5 }] }, '75%': { transform: [{ translateX: -3 }] }, '100%': { transform: [{ translateX: 0 }] } },
          animationDuration: '280ms', animationTimingFunction: 'ease-out',
        },
      ]}
    >
      {prefix}
      {children}
    </Animated.View>
  );
}

export function TextField({ error, errorKey, prefix, style, ...rest }: TextInputProps & { error?: string; errorKey?: number; prefix?: ReactNode }) {
  const { c, t } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <>
      <FieldShell focused={focused} error={error} errorKey={errorKey} prefix={prefix}>
        <TextInput
          {...rest}
          placeholderTextColor={c.textSubtle}
          onFocus={(e) => { setFocused(true); rest.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); rest.onBlur?.(e); }}
          style={[t.body, { flex: 1, color: c.text, fontSize: 17, paddingVertical: rest.multiline ? 14 : 0, minHeight: rest.multiline ? 96 : undefined, textAlignVertical: rest.multiline ? 'top' : 'center', outlineStyle: 'none' } as object, style]}
          maxFontSizeMultiplier={1.6}
        />
      </FieldShell>
      <FieldError message={error} />
    </>
  );
}

export interface PickerItem { id: string; title: string; subtitle?: string; badge?: ReactNode }

/** Inline, searchable picker (expands in place; no modal stack to manage). */
export function Picker({ items, value, onChange, placeholder, error, errorKey, searchPlaceholder, loading }: { items: PickerItem[]; value: string | null; onChange: (id: string) => void; placeholder: string; error?: string; errorKey?: number; searchPlaceholder?: string; loading?: boolean }) {
  const { c, t } = useTheme();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const selected = items.find((i) => i.id === value);
  const list = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return f ? items.filter((i) => `${i.title} ${i.subtitle ?? ''}`.toLowerCase().includes(f)) : items;
  }, [items, filter]);

  return (
    <Animated.View layout={LIST_LAYOUT}>
      <PressableScale onPress={() => setOpen((o) => !o)} pressedScale={0.985} accessibilityState={{ expanded: open }} accessibilityLabel={selected ? selected.title : placeholder}>
        <FieldShell focused={open} error={error} errorKey={errorKey}>
          <View style={{ flex: 1, paddingVertical: 10 }}>
            <Text variant="headline" color={selected ? 'text' : 'textSubtle'} numberOfLines={1}>{selected ? selected.title : loading ? '…' : placeholder}</Text>
            {selected?.subtitle ? <Text variant="caption" color="textMuted" numberOfLines={1}>{selected.subtitle}</Text> : null}
          </View>
          <Animated.View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }], transitionProperty: 'transform', transitionDuration: DUR.medium, transitionTimingFunction: CSS_EASE_OUT }}>
            <ChevronDown size={22} color={c.textMuted} />
          </Animated.View>
        </FieldShell>
      </PressableScale>
      <FieldError message={error} />
      {open ? (
        <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)} style={{ marginTop: 8, borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}>
          {items.length > 6 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderBottomWidth: 1, borderColor: c.border, minHeight: TOUCH }}>
              <Search size={18} color={c.textMuted} />
              <TextInput value={filter} onChangeText={setFilter} placeholder={searchPlaceholder ?? 'Filter'} placeholderTextColor={c.textSubtle} style={[t.body, { flex: 1, color: c.text, outlineStyle: 'none' } as object]} />
            </View>
          ) : null}
          <ScrollView style={{ maxHeight: 280 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {list.map((i) => (
              <PressableScale key={i.id} onPress={() => { onChange(i.id); setOpen(false); setFilter(''); }} pressedScale={0.99} accessibilityRole="radio" accessibilityState={{ selected: i.id === value }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, minHeight: TOUCH + 8, backgroundColor: i.id === value ? c.brandSoft : 'transparent' }}>
                <View style={{ flex: 1 }}>
                  <Text variant="headline" numberOfLines={1}>{i.title}</Text>
                  {i.subtitle ? <Text variant="caption" color="textMuted" numberOfLines={1}>{i.subtitle}</Text> : null}
                </View>
                {i.badge}
                {i.id === value ? <Check size={20} color={c.brandInk} /> : null}
              </PressableScale>
            ))}
            {!list.length ? <Text variant="body" color="textMuted" style={{ padding: 16 }}>No matches</Text> : null}
          </ScrollView>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}
