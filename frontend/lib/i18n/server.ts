// Language for server components: read from the cookie the language menu sets.
import 'server-only';
import { cookies } from 'next/headers';
import { LANG_COOKIE, dictionary, toLocale } from './index';

export async function getLocale() {
  return toLocale((await cookies()).get(LANG_COOKIE)?.value);
}

export async function getT() {
  return dictionary(await getLocale());
}
