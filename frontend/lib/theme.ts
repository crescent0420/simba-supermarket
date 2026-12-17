// Light / dark theme. The choice is saved in localStorage; with no saved choice the site
// follows the phone or computer setting (prefers-color-scheme).

export type Theme = 'light' | 'dark';
export const THEME_KEY = 'simba-theme';

/**
 * Runs in <head> before the page is drawn, so a dark-mode visitor never sees a white flash.
 * Kept as a plain string because it must run before React loads.
 */
export const themeScript = `(function(){try{var t=localStorage.getItem('${THEME_KEY}');if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}})()`;

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Private browsing can block storage; the theme still changes for this visit.
  }
}

/** Lets React re-render when the theme attribute changes (used with useSyncExternalStore). */
export function subscribeToTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}
