/**
 * Mate design tokens.
 *
 * Follows the design mockups: green brand in both themes; the live ride in dark mode uses an
 * orange "trip" accent for the route, stops and next-stop callout; fares carry a violet accent.
 * Text/background pairs are chosen to meet WCAG AA (4.5:1) for body text; status is
 * never communicated by colour alone — badges always carry an icon and a word.
 */
export type Scheme = 'light' | 'dark';

const light = {
  bg: '#F3F5F4',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF2F0',
  surfacePressed: '#E4EAE7',
  text: '#0D1A17',
  textMuted: '#4E5D58', // 6.6:1 on white
  textSubtle: '#6B7A75', // 4.6:1 on white — captions only
  border: '#DFE5E2',
  borderStrong: '#C6D0CC',

  brand: '#1FD38A', // CTA fill
  onBrand: '#05271B', // 10.9:1 on brand
  brandInk: '#0B6B53', // brand as text/icon on light surfaces (5.9:1)
  brandSoft: '#DDF7EA',
  deep: '#0F3B33', // selected cards, tab bar
  onDeep: '#FFFFFF',

  trotro: '#F2B705',
  onTrotro: '#2A1F00',
  walk: '#7C8A86',

  warnBg: '#FFF1CF',
  warnText: '#6E4600', // 6.9:1 on warnBg
  okBg: '#D9F5E7',
  okText: '#0A5A41',
  infoBg: '#E3EEFF',
  infoText: '#1D4380',
  dangerBg: '#FDE3DD',
  dangerText: '#9A2A12',

  scrim: 'rgba(8, 20, 17, 0.38)',
  shadow: 'rgba(15, 40, 33, 0.14)',

  // map
  routeLine: '#10A86F',
  routeHalo: 'rgba(31, 211, 138, 0.28)',
  routeDim: '#9FB2AB',
  mapPin: '#0F3B33',
  userDot: '#0F3B33',

  // live ride
  tripAccent: '#F2B705',
  onTripAccent: '#2A1F00',
  tripLine: '#10A86F',
  tripHalo: 'rgba(31, 211, 138, 0.28)',
  fareAccent: '#C9B8FF',
  onFareAccent: '#21134F',
  // floating callout on the map (light card in both themes, as in the mockups)
  callout: '#FFFFFF',
  onCallout: '#0D1A17',
  onCalloutMuted: '#4E5D58',
};

const dark: typeof light = {
  bg: '#0B1012',
  surface: '#141B1E',
  surfaceAlt: '#1B2427',
  surfacePressed: '#223034',
  text: '#ECF2F0',
  textMuted: '#A6B3AF', // 8.0:1 on surface
  textSubtle: '#8A9893',
  border: '#24302D',
  borderStrong: '#34433F',

  brand: '#22D68C',
  onBrand: '#04241A',
  brandInk: '#52E3A8',
  brandSoft: '#123227',
  deep: '#1E4F44',
  onDeep: '#FFFFFF',

  trotro: '#F5C02E',
  onTrotro: '#2A1F00',
  walk: '#7F8D89',

  warnBg: '#3A2D0C',
  warnText: '#F6D07A',
  okBg: '#0F3327',
  okText: '#7CE8B9',
  infoBg: '#14264A',
  infoText: '#A9C5FF',
  dangerBg: '#3E1A12',
  dangerText: '#FFB4A2',

  scrim: 'rgba(0, 0, 0, 0.55)',
  shadow: 'rgba(0, 0, 0, 0.5)',

  routeLine: '#2EE09A',
  routeHalo: 'rgba(46, 224, 154, 0.22)',
  routeDim: '#3E5550',
  mapPin: '#ECF2F0',
  userDot: '#1FD38A',

  tripAccent: '#FF8A1F',
  onTripAccent: '#2A1300',
  tripLine: '#FFC47F',
  tripHalo: 'rgba(255, 138, 31, 0.32)',
  fareAccent: '#B79CFF',
  onFareAccent: '#1E1240',
  callout: '#E9EEEC',
  onCallout: '#0D1A17',
  onCalloutMuted: '#46534F',
};

export const palettes = { light, dark };
export type Palette = typeof light;

export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 } as const;

/** Minimum touch target (Android 48dp). */
export const TOUCH = 48;

export const fonts = {
  display: 'Sora_700Bold',
  displaySemi: 'Sora_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
} as const;

export const type = {
  hero: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.8 },
  display: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  title: { fontFamily: fonts.displaySemi, fontSize: 21, lineHeight: 27, letterSpacing: -0.3 },
  headline: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 23 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
  bodyStrong: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20 },
  caption: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18 },
  overline: { fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 16, letterSpacing: 1.1, textTransform: 'uppercase' as const },
  numeral: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, letterSpacing: -0.4 },
} as const;
export type TypeVariant = keyof typeof type;
