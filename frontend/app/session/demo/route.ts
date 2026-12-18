import type { NextRequest } from 'next/server';
import { backend, fromThisSite, notFromThisSite, tokensResponse } from '@/lib/server/session';

// "Try the demo" buttons: the API logs in as the demo shopper or demo branch rep (no password).
export async function POST(req: NextRequest) {
  if (!fromThisSite(req)) return notFromThisSite();
  return tokensResponse(await backend('/auth/demo', await req.json()));
}
