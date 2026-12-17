import { NextResponse, type NextRequest } from 'next/server';
import { backend, fromThisSite, notFromThisSite, readRefreshCookie, withRefreshCookie } from '@/lib/server/session';

// Revokes the refresh token on the API, then clears the cookie.
export async function POST(req: NextRequest) {
  if (!fromThisSite(req)) return notFromThisSite();
  const refreshToken = await readRefreshCookie();
  const accessToken = req.headers.get('authorization')?.replace(/^Bearer /, '');
  if (refreshToken && accessToken) await backend('/auth/logout', { refreshToken }, accessToken).catch(() => undefined);
  return withRefreshCookie(new NextResponse(null, { status: 204 }), null);
}
