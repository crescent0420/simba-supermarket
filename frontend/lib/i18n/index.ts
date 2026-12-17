// Languages of the shop. Kept free of server or browser code, so both sides can import it.
import { en, type Dictionary } from './en';
import { fr } from './fr';
import { rw } from './rw';

export type { Dictionary };
export const LOCALES = ['en', 'fr', 'rw'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

/** Cookie that remembers the visitor's language for a year. Not a secret, so the browser may read it. */
export const LANG_COOKIE = 'simba-lang';

/** Names shown in the language menu, each in its own language. */
export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', fr: 'Français', rw: 'Kinyarwanda' };

const DICTIONARIES: Record<Locale, Dictionary> = { en, fr, rw };

export const isLocale = (value: unknown): value is Locale => LOCALES.includes(value as Locale);
export const toLocale = (value: unknown): Locale => (isLocale(value) ? value : DEFAULT_LOCALE);
export const dictionary = (locale: Locale): Dictionary => DICTIONARIES[locale];

/** Category names come from the API in English; show the translation when there is one. */
export const categoryName = (t: Dictionary, name: string) => t.categories[name] ?? name;
