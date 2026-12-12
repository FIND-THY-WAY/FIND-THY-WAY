import { createStore, useStore } from './store';

export type ThemePref = 'system' | 'light' | 'dark';
export type Lang = 'en' | 'tw' | 'ga' | 'ee';

export interface Settings {
  themePref: ThemePref;
  /** 1 = default, 1.15 = large text (on top of the OS font scale) */
  textScale: 1 | 1.15;
  lang: Lang;
  /** Search alias language preference (separate from UI language) */
  searchLang: Lang;
  alertBeforeStop: boolean;
  haptics: boolean;
  verifierToken: string | null;
}

export const settingsStore = createStore<Settings>(
  { themePref: 'system', textScale: 1, lang: 'en', searchLang: 'en', alertBeforeStop: true, haptics: true, verifierToken: null },
  { key: 'mate.settings.v1' },
);

export const useSetting = <K extends keyof Settings>(k: K) => useStore(settingsStore, (s) => s[k]);
export const setSetting = <K extends keyof Settings>(k: K, v: Settings[K]) => settingsStore.set({ [k]: v } as Partial<Settings>);
