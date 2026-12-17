// The one place the browser talks to the API.
// - every call goes to /api/v1/... on this site (next.config.js forwards it to NestJS)
// - the access token is kept in memory only (never in localStorage, so a script injected
//   into the page cannot read it from storage)
// - on 401 the client asks /session/refresh once for a new token, then retries
// - the API's envelope { success, data } / { success, error } is unwrapped here
import type { components } from './schema';

export type Schemas = components['schemas'];
export type ErrorCode = Schemas['ErrorEnvelope']['error']['code'];

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }

  /** The message for one form field, from a VALIDATION_FAILED answer. */
  fieldError(field: string): string | undefined {
    if (!Array.isArray(this.details)) return undefined;
    return (this.details as { field: string; message: string }[]).find((d) => d.field === field)?.message;
  }
}

let accessToken: string | null = null;
let refreshing: Promise<string | null> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

/** Gets a new access token from the refresh cookie (one request at a time). */
export function refreshAccessToken(): Promise<string | null> {
  refreshing ??= fetch('/session/refresh', { method: 'POST' })
    .then(async (res) => {
      if (!res.ok) return null;
      const body = (await res.json()) as { accessToken: string };
      return body.accessToken;
    })
    .catch(() => null)
    .then((token) => {
      accessToken = token;
      refreshing = null;
      return token;
    });
  return refreshing;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

async function send(method: Method, path: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return fetch(`/api/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
}

export async function api<T>(method: Method, path: string, body?: unknown): Promise<T> {
  let res = await send(method, path, body);
  if (res.status === 401 && accessToken !== null) {
    // The access token expired (15 minutes): get a new one and try once more.
    if (await refreshAccessToken()) res = await send(method, path, body);
  }
  if (res.status === 204) return undefined as T;

  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    const error = json?.error ?? { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' };
    throw new ApiError(res.status, error.code, error.message, error.details);
  }
  return json.data as T;
}

/** Builds "?a=1&b=2", skipping empty values. */
export function query(params: Record<string, string | number | boolean | undefined | null>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}
