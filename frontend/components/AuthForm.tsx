'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ApiError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth';
import { Button, Field, Notice } from './ui';
import { onFormSubmit } from '@/lib/forms';
import { safeNext } from '@/lib/safeNext';
import { useT } from '@/lib/i18n/client';

export default function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const { login, register, demoLogin } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const t = useT();

  const submit = async (form: FormData) => {
    setBusy(true);
    setError(null);
    const phone = String(form.get('phone') ?? '').replace(/\s+/g, '');
    const password = String(form.get('password') ?? '');
    try {
      const user =
        mode === 'login'
          ? await login(phone, password)
          : await register({ phone, password, fullName: String(form.get('fullName') ?? ''), email: String(form.get('email') ?? '') || undefined });
      const home = user.role === 'BUYER' ? '/shop' : '/staff/orders';
      router.push(safeNext(params.get('next'), home));
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(500, 'INTERNAL_ERROR', t.auth.genericError));
    } finally {
      setBusy(false);
    }
  };

  // "Try the demo": one click logs in as the demo shopper or the demo branch rep.
  const tryDemo = async (account: 'buyer' | 'staff') => {
    setBusy(true);
    setError(null);
    try {
      await demoLogin(account);
      router.push(account === 'buyer' ? safeNext(params.get('next'), '/shop') : '/staff');
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(500, 'INTERNAL_ERROR', t.auth.genericError));
    } finally {
      setBusy(false);
    }
  };

  const next = params.get('next');
  const other = mode === 'login' ? '/register' : '/login';
  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-6 text-3xl font-bold">{mode === 'login' ? t.auth.logIn : t.auth.createAnAccount}</h1>
      <form onSubmit={onFormSubmit(submit)} className="flex flex-col gap-4 rounded-card border border-line bg-surface p-6" noValidate>
        {mode === 'login' && params.get('changed') === '1' && !error && <Notice tone="success">{t.auth.passwordChanged}</Notice>}
        {error && error.code !== 'VALIDATION_FAILED' && <Notice tone="error">{error.message}</Notice>}
        {mode === 'register' && (
          <Field id="fullName" name="fullName" label={t.auth.fullName} autoComplete="name" required minLength={2} error={error?.fieldError('fullName')} />
        )}
        <Field id="phone" name="phone" label={t.auth.phone} type="tel" inputMode="numeric" autoComplete="tel" required
          placeholder="07XXXXXXXX" hint={t.auth.phoneHint} error={error?.fieldError('phone')} />
        {mode === 'register' && (
          <Field id="email" name="email" label={t.auth.email} type="email" autoComplete="email" error={error?.fieldError('email')} />
        )}
        <Field id="password" name="password" label={t.auth.password} type="password" required minLength={mode === 'register' ? 8 : undefined}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'} hint={mode === 'register' ? t.auth.passwordHint : undefined}
          error={error?.fieldError('password')} />
        <Button type="submit" busy={busy}>{mode === 'login' ? t.auth.logIn : t.auth.createAccount}</Button>
        <p className="text-sm text-muted">
          {mode === 'login' ? t.auth.newHere : t.auth.haveAccount}
          <Link href={next ? `${other}?next=${encodeURIComponent(next)}` : other} className="font-semibold text-brand underline">
            {mode === 'login' ? t.auth.createAnAccount : t.auth.logIn}
          </Link>
        </p>
      </form>
      {mode === 'login' && (
        <section aria-labelledby="demo-title" className="mt-6 rounded-card border border-dashed border-brand bg-brand-soft p-6">
          <h2 id="demo-title" className="font-sans text-lg font-bold">{t.auth.demoTitle}</h2>
          <p className="mt-1 text-sm text-muted">{t.auth.demoText}</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Button type="button" variant="secondary" disabled={busy} className="flex-1" onClick={() => tryDemo('buyer')}>{t.auth.demoBuyer}</Button>
            <Button type="button" variant="secondary" disabled={busy} className="flex-1" onClick={() => tryDemo('staff')}>{t.auth.demoStaff}</Button>
          </div>
        </section>
      )}
    </div>
  );
}
