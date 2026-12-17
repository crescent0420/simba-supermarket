import { NextResponse, type NextRequest } from 'next/server';
import { backend, fromThisSite, notFromThisSite, readRefreshCookie, tokensResponse } from '@/lib/server/session';

// Called when the page loads and when the access token expires.
export async function POST(req: NextRequest) {
  if (!fromThisSite(req)) return notFromThisSite();
  const refreshToken = await readRefreshCookie();
  if (!refreshToken) return NextResponse.json({ success: false, error: { code: 'UNAUTHENTICATED', message: 'Not logged in' } }, { status: 401 });
  return tokensResponse(await backend('/auth/refresh', { refreshToken }));
}
