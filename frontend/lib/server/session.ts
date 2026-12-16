// Server-only helpers for the /session routes (a small "backend for frontend").
// The refresh token lives in an httpOnly cookie: JavaScript in the page can never read it,
// so a cross-site-scripting bug cannot steal a long-lived login. Only the short-lived
// access token reaches the browser, and it is kept in memory.
import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';

export const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:3001';
const COOKIE = 'simba_rt';
const SEVEN_DAYS = 7 * 24 * 60 * 60;

/** Same-site POSTs only: blocks another website from triggering a login or refresh (CSRF). */
export function fromThisSite(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  return origin !== null && origin === req.nextUrl.origin;
}

export async function readRefreshCookie() {
  return (await cookies()).get(COOKIE)?.value;
}

export function withRefreshCookie(res: NextResponse, refreshToken: string | null) {
  res.cookies.set(COOKIE, refreshToken ?? '', {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/session',
    maxAge: refreshToken ? SEVEN_DAYS : 0,
  });
  return res;
}

/** Calls the NestJS API from the server. */
export async function backend(path: string, body: unknown, accessToken?: string) {
  return fetch(`${BACKEND_URL}/api/v1${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(accessToken && { Authorization: `Bearer ${accessToken}` }) },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
}

/**
 * Passes a login/register/refresh answer on to the browser, moving the refresh token
 * out of the body and into the cookie.
 */
export async function tokensResponse(apiRes: Response) {
  const json = await apiRes.json().catch(() => null);
  if (!apiRes.ok || !json?.success) {
    const res = NextResponse.json(json ?? { success: false, error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } }, { status: apiRes.status || 500 });
    return apiRes.status === 401 ? withRefreshCookie(res, null) : res;
  }
  const { refreshToken, ...rest } = json.data as { refreshToken: string; accessToken: string };
  return withRefreshCookie(NextResponse.json(rest), refreshToken);
}

export const notFromThisSite = () =>
  NextResponse.json({ success: false, error: { code: 'FORBIDDEN', message: 'Cross-site request refused' } }, { status: 403 });
