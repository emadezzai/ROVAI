// i18n for the Sidecar UI. Per-locale dictionaries live beside this file;
// anything not translated falls back to English.

import { en } from './en';
import { ar } from './ar';
import { fr } from './fr';
import { de } from './de';
import { es } from './es';
import { zh } from './zh';
import { ja } from './ja';
import { pt } from './pt';

import type { TranslationMessages } from './types';
export type { TranslationMessages } from './types';

export const enMessages = en;
export const arMessages = ar;

export const translations: Record<string, TranslationMessages> = { en, ar, fr, de, es, zh, ja, pt };

const RTL_LOCALES = new Set(['ar']);

export function isRTL(locale: string = 'en'): boolean {
  return RTL_LOCALES.has(locale);
}

export function t(key: keyof TranslationMessages, locale: string = 'en'): string {
  const dict = translations[locale] || translations.en;
  return dict[key] || en[key] || String(key);
}
