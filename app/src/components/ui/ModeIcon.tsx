import { ArrowDownUp, BusFront, Flag, MapPin, PersonStanding, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import type { InstructionKind } from '@/lib/instructions';
import { useTheme } from '@/theme/theme';

/** Distinct shape + icon per step kind, so steps are distinguishable without colour. */
export function ModeIcon({ kind, size = 44, done, active }: { kind: InstructionKind | 'stop'; size?: number; done?: boolean; active?: boolean }) {
  const { c, scheme } = useTheme();
  const cfg: Record<InstructionKind | 'stop', { icon: LucideIcon; bg: string; fg: string; square?: boolean; ring?: boolean }> = {
    walk: { icon: PersonStanding, bg: c.surfaceAlt, fg: c.text },
    board: { icon: BusFront, bg: c.trotro, fg: c.onTrotro },
    alight: { icon: MapPin, bg: c.surface, fg: c.brandInk, ring: true },
    change: { icon: ArrowDownUp, bg: c.surface, fg: c.deep, ring: true },
    arrive: { icon: Flag, bg: scheme === 'dark' ? c.text : '#0D1A17', fg: scheme === 'dark' ? c.bg : '#FFFFFF', square: true },
    stop: { icon: BusFront, bg: c.trotro, fg: c.onTrotro },
  };
  const k = cfg[kind];
  const Icon = k.icon;
  return (
    <View
      style={{
        width: size, height: size, borderRadius: k.square ? size * 0.28 : size / 2,
        backgroundColor: k.bg, alignItems: 'center', justifyContent: 'center',
        borderWidth: k.ring ? 2.5 : 0, borderColor: scheme === 'dark' ? c.brandInk : c.deep,
        opacity: done ? 0.55 : 1,
        boxShadow: active ? `0 0 0 4px ${c.brandSoft}` : undefined,
      }}
    >
      <Icon size={size * 0.47} color={k.fg} strokeWidth={2.3} />
    </View>
  );
}
