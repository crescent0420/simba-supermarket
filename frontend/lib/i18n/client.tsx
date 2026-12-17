'use client';

// Language for client components. The root layout reads the cookie on the server and passes
// the language in here, so the first paint is already in the right language (no flash).
import { createContext, useContext } from 'react';
import { DEFAULT_LOCALE, LANG_COOKIE, dictionary, type Locale } from './index';

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

export function LanguageProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export const useLocale = () => useContext(LocaleContext);
export const useT = () => dictionary(useLocale());

/** Remembers the choice for a year. The caller then refreshes, so server pages render again in it. */
export function saveLocale(locale: Locale) {
  document.cookie = `${LANG_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}
