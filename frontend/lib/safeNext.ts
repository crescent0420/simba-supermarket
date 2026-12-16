/**
 * Where to go after login, from ?next=... in the address bar. Only paths on this site are
 * allowed: "//evil.example" or "/\evil.example" would send the person to another website
 * (an "open redirect", a favourite trick in phishing links), so those fall back to `fallback`.
 */
export function safeNext(next: string | null | undefined, fallback: string): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return fallback;
  try {
    const base = 'http://this.site';
    return new URL(next, base).origin === base ? next : fallback;
  } catch {
    return fallback;
  }
}
