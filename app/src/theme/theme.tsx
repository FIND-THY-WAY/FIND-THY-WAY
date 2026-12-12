import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { useSetting } from '@/lib/settings';
import { palettes, type, type Palette, type Scheme } from './tokens';

export type ScaledType = { [K in keyof typeof type]: (typeof type)[K] };

export function useScheme(): Scheme {
  const system = useColorScheme();
  const pref = useSetting('themePref');
  if (pref === 'system') return system === 'dark' ? 'dark' : 'light';
  return pref;
}

export function useTheme(): { scheme: Scheme; c: Palette; t: ScaledType; scale: number } {
  const scheme = useScheme();
  const scale = useSetting('textScale');
  const t = useMemo(() => {
    if (scale === 1) return type;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(type)) {
      out[k] = { ...v, fontSize: v.fontSize * scale, lineHeight: v.lineHeight * scale };
    }
    return out as ScaledType;
  }, [scale]);
  return { scheme, c: palettes[scheme], t, scale };
}
