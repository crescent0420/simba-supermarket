'use client';

import { useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import { currentTheme, setTheme, subscribeToTheme } from '@/lib/theme';
import { useT } from '@/lib/i18n/client';

/** Sun/moon button in the header. The server always renders the light version. */
export default function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeToTheme, currentTheme, () => 'light' as const);
  const next = theme === 'dark' ? 'light' : 'dark';
  const t = useT();
  return (
    <button type="button" onClick={() => setTheme(next)} aria-label={next === 'dark' ? t.header.switchToDark : t.header.switchToLight}
      className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-brand-soft">
      {theme === 'dark' ? <Sun className="size-5" aria-hidden /> : <Moon className="size-5" aria-hidden />}
    </button>
  );
}
