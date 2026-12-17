'use client';

import { useRouter } from 'next/navigation';
import { Languages } from 'lucide-react';
import { LOCALES, LOCALE_NAMES, isLocale } from '@/lib/i18n';
import { saveLocale, useLocale, useT } from '@/lib/i18n/client';

/** EN / FR / RW menu in the header. Saves the choice in a cookie and re-renders the page in it. */
export default function LanguageSwitcher() {
  const locale = useLocale();
  const t = useT();
  const router = useRouter();
  return (
    <label className="relative inline-flex min-h-11 items-center rounded-lg hover:bg-brand-soft">
      <span className="sr-only">{t.common.language}</span>
      <Languages className="pointer-events-none absolute left-2.5 size-4" aria-hidden />
      <select
        value={locale}
        onChange={(e) => {
          if (!isLocale(e.target.value)) return;
          saveLocale(e.target.value);
          router.refresh();
        }}
        title={LOCALE_NAMES[locale]}
        className="min-h-11 cursor-pointer appearance-none rounded-lg bg-transparent pl-8 pr-2 text-sm font-semibold"
      >
        {LOCALES.map((l) => (
          // Short code in the header keeps it small on phones; the full name is in the tooltip.
          // The options get the theme colours: the select itself is transparent, and on Windows the
          // open list copied that, showing light text on a white list in dark mode.
          <option key={l} value={l} lang={l} title={LOCALE_NAMES[l]} className="bg-surface text-ink">
            {l.toUpperCase()}
          </option>
        ))}
      </select>
    </label>
  );
}
