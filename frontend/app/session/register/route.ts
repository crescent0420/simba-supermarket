import type { NextRequest } from 'next/server';
import { backend, fromThisSite, notFromThisSite, tokensResponse } from '@/lib/server/session';

export async function POST(req: NextRequest) {
  if (!fromThisSite(req)) return notFromThisSite();
  return tokensResponse(await backend('/auth/register', await req.json()));
}
