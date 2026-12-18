'use client';

// Who is logged in. The refresh cookie is read by the server (/session/refresh) when the
// page loads; the access token and the user are kept in memory here.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, api, refreshAccessToken, setAccessToken } from './api/client';
import type { User } from './api/types';

interface AuthState {
  user: User | null;
  /** True until the first session check finishes, so pages do not flash "logged out". */
  loading: boolean;
  login: (phone: string, password: string) => Promise<User>;
  demoLogin: (account: 'buyer' | 'staff') => Promise<User>;
  register: (input: { phone: string; password: string; fullName: string; email?: string }) => Promise<User>;
  logout: () => Promise<void>;
  reloadUser: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

async function sessionCall(path: string, body: unknown): Promise<User> {
  const res = await fetch(`/session/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const error = json?.error ?? { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' };
    throw new ApiError(res.status, error.code, error.message, error.details);
  }
  setAccessToken(json.accessToken);
  return json.user as User;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const reloadUser = useCallback(async () => {
    setUser(await api<User>('GET', '/me'));
  }, []);

  // On first load: if the refresh cookie is still valid, we are logged in.
  useEffect(() => {
    let cancelled = false;
    refreshAccessToken()
      .then(async (token) => {
        if (token && !cancelled) setUser(await api<User>('GET', '/me'));
      })
      .catch(() => setAccessToken(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (phone: string, password: string) => {
    const u = await sessionCall('login', { phone, password });
    setUser(u);
    return u;
  }, []);

  const demoLogin = useCallback(async (account: 'buyer' | 'staff') => {
    const u = await sessionCall('demo', { account });
    setUser(u);
    return u;
  }, []);

  const register = useCallback(async (input: { phone: string; password: string; fullName: string; email?: string }) => {
    const u = await sessionCall('register', input);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    const token = await refreshAccessToken(); // the API needs a valid access token to revoke the refresh token
    await fetch('/session/logout', { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {} }).catch(() => undefined);
    setAccessToken(null);
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, login, demoLogin, register, logout, reloadUser }), [user, loading, login, demoLogin, register, logout, reloadUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
