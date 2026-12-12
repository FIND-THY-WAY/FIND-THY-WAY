import { useCallback } from 'react';
import { useSetting, type Lang } from '@/lib/settings';
import { en, type Messages } from './en';

/**
 * Extensible i18n: every UI string lives in a dictionary keyed by message id.
 * Twi, Ga and Ewe dictionaries are registered but intentionally empty — translations must
 * come from native speakers, not be machine-invented. Missing keys fall back to English.
 */
const dictionaries: Record<Lang, Partial<Messages>> = {
  en,
  tw: {},
  ga: {},
  ee: {},
};

export const LANGUAGES: { code: Lang; name: string; native: string }[] = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'tw', name: 'Twi', native: 'Twi' },
  { code: 'ga', name: 'Ga', native: 'Ga' },
  { code: 'ee', name: 'Ewe', native: 'Eʋegbe' },
];

export function coverage(lang: Lang): number {
  const total = Object.keys(en).length;
  return Object.keys(dictionaries[lang]).length / total;
}

export type MessageKey = keyof Messages;

export function translate(lang: Lang, key: MessageKey, params?: Record<string, string | number>): string {
  let s: string = dictionaries[lang][key] ?? en[key];
  if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

export function useT() {
  const lang = useSetting('lang');
  return useCallback((key: MessageKey, params?: Record<string, string | number>) => translate(lang, key, params), [lang]);
}
