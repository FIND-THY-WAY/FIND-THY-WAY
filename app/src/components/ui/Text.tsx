import { Text as RNText, type TextProps } from 'react-native';
import { useTheme } from '@/theme/theme';
import type { Palette, TypeVariant } from '@/theme/tokens';

export interface MateTextProps extends TextProps {
  variant?: TypeVariant;
  color?: keyof Palette;
  align?: 'left' | 'center' | 'right';
}

export function Text({ variant = 'body', color = 'text', align, style, ...rest }: MateTextProps) {
  const { c, t } = useTheme();
  return <RNText {...rest} style={[t[variant], { color: c[color] }, align && { textAlign: align }, style]} maxFontSizeMultiplier={1.6} />;
}
