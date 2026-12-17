'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import RequireRole from '@/components/RequireRole';
import { Button, ButtonLink, Card, Field, Notice, PageTitle } from '@/components/ui';
import { ApiError, api } from '@/lib/api/client';
import type { User } from '@/lib/api/types';
import { useAuth } from '@/lib/auth';
import { onFormSubmit } from '@/lib/forms';

function Profile({ user }: { user: User }) {
  const { reloadUser } = useAuth();
  const [error, setError] = useState<ApiError | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (form: FormData) => {
    setBusy(true);
    setError(null);
    setSaved(false);
    const email = String(form.get('email') ?? '').trim();
    try {
      await api<User>('PATCH', '/me', { fullName: String(form.get('fullName') ?? '').trim(), email: email || null });
      await reloadUser();
      setSaved(true);
    } catch (e) {
      setError(e instanceof ApiError ? e : null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="mb-4 font-heading text-lg font-semibold">Profile</h2>
      <form onSubmit={onFormSubmit(submit)} className="flex flex-col gap-4">
        <p className="text-sm"><span className="text-muted">Phone (used to log in):</span> {user.phone}</p>
        <Field id="fullName" name="fullName" label="Full name" required minLength={2} maxLength={100} defaultValue={user.fullName} autoComplete="name" error={error?.fieldError('fullName')} />
        <Field id="email" name="email" label="Email (optional)" type="email" defaultValue={user.email ?? ''} autoComplete="email" error={error?.fieldError('email')} />
        {error && !error.fieldError('fullName') && !error.fieldError('email') && <Notice tone="error">{error.message}</Notice>}
        {saved && <Notice tone="success">Saved.</Notice>}
        <Button type="submit" busy={busy} className="self-start">Save</Button>
      </form>
    </Card>
  );
}

function ChangePassword() {
  const { logout } = useAuth();
  const router = useRouter();
  const [error, setError] = useState<ApiError | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (form: FormData) => {
    const newPassword = String(form.get('newPassword') ?? '');
    if (newPassword !== form.get('confirmPassword')) {
      setMismatch(true);
      return;
    }
    setMismatch(false);
    setBusy(true);
    setError(null);
    try {
      await api('POST', '/me/change-password', { currentPassword: String(form.get('currentPassword') ?? ''), newPassword });
      // The API logs out every device when the password changes, so log in again with the new one.
      await logout();
      router.replace('/login?changed=1');
    } catch (e) {
      setError(e instanceof ApiError ? e : null);
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="mb-4 font-heading text-lg font-semibold">Change password</h2>
      <form onSubmit={onFormSubmit(submit)} className="flex flex-col gap-4">
        <Field id="currentPassword" name="currentPassword" label="Current password" type="password" required autoComplete="current-password" error={error?.fieldError('currentPassword')} />
        <Field id="newPassword" name="newPassword" label="New password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" hint="At least 8 characters" error={error?.fieldError('newPassword')} />
        <Field id="confirmPassword" name="confirmPassword" label="New password again" type="password" required autoComplete="new-password" error={mismatch ? 'The two passwords are different' : undefined} />
        {error && !error.fieldError('newPassword') && !error.fieldError('currentPassword') && <Notice tone="error">{error.message}</Notice>}
        <p className="text-sm text-muted">You will be logged out everywhere and asked to log in again.</p>
        <Button type="submit" busy={busy} className="self-start">Change password</Button>
      </form>
    </Card>
  );
}

function Account() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <>
      <PageTitle title="My account">
        {user.role === 'BUYER' && (
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/account/orders" variant="secondary">My orders</ButtonLink>
            <ButtonLink href="/account/addresses" variant="secondary">Addresses</ButtonLink>
            <ButtonLink href="/account/saved" variant="secondary">Saved</ButtonLink>
          </div>
        )}
      </PageTitle>
      {user.status === 'SUSPENDED' && <div className="mb-4"><Notice tone="warn">Your account is suspended. You can look around and see your orders, but not buy.</Notice></div>}
      <div className="grid gap-6 md:grid-cols-2">
        <Profile user={user} />
        <ChangePassword />
      </div>
    </>
  );
}

export default function AccountPage() {
  return (
    <RequireRole roles={['BUYER', 'BRANCH_REP', 'ADMIN']}>
      <Account />
    </RequireRole>
  );
}
