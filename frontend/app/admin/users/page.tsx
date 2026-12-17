'use client';

import { useEffect, useState } from 'react';
import { Button, Card, Field, Notice, PageTitle, SelectField, Spinner } from '@/components/ui';
import { ApiError, api, query } from '@/lib/api/client';
import type { Branch, Page, Role, User } from '@/lib/api/types';
import { useAuth } from '@/lib/auth';
import { onFormSubmit } from '@/lib/forms';

const ROLE_LABELS: Record<Role, string> = { BUYER: 'Buyer', BRANCH_REP: 'Branch rep', ADMIN: 'Admin' };

function StaffForm({ branches, onSaved, onCancel }: { branches: Branch[]; onSaved: () => void; onCancel: () => void }) {
  const [role, setRole] = useState<'BRANCH_REP' | 'ADMIN'>('BRANCH_REP');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (form: FormData) => {
    setBusy(true);
    setError(null);
    const text = (k: string) => String(form.get(k) ?? '').trim();
    try {
      await api('POST', '/users/staff', {
        fullName: text('fullName'),
        phone: text('phone'),
        password: String(form.get('password') ?? ''),
        role,
        ...(text('email') && { email: text('email') }),
        ...(role === 'BRANCH_REP' && { branchId: Number(form.get('branchId')) }),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e : null);
      setBusy(false);
    }
  };

  const fe = (f: string) => error?.fieldError(f);
  return (
    <Card className="mb-6">
      <h2 className="mb-4 font-heading text-lg font-semibold">Add a staff account</h2>
      <form onSubmit={onFormSubmit(submit)} className="grid gap-4 sm:grid-cols-2">
        <Field id="fullName" name="fullName" label="Full name" required minLength={2} maxLength={100} error={fe('fullName')} />
        <Field id="phone" name="phone" label="Phone (used to log in)" type="tel" required pattern="07[0-9]{8}" hint="10 digits starting with 07" error={fe('phone')} />
        <Field id="email" name="email" label="Email (optional)" type="email" error={fe('email')} />
        <Field id="password" name="password" label="First password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" hint="Give it to them privately; they should change it" error={fe('password')} />
        <SelectField id="role" label="Role" value={role} onChange={(e) => setRole(e.target.value as 'BRANCH_REP' | 'ADMIN')}>
          <option value="BRANCH_REP">Branch rep</option>
          <option value="ADMIN">Admin</option>
        </SelectField>
        {role === 'BRANCH_REP' && (
          <SelectField id="branchId" name="branchId" label="Branch" required defaultValue="">
            <option value="" disabled>Choose a branch</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </SelectField>
        )}
        {error && error.code !== 'VALIDATION_FAILED' && <div className="sm:col-span-2"><Notice tone="error">{error.message}</Notice></div>}
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" busy={busy}>Create account</Button>
          <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Card>
  );
}

function UserRow({ user, branches, isMe, onChanged }: { user: User; branches: Branch[]; isMe: boolean; onChanged: (u: User) => void }) {
  const [role, setRole] = useState<Role>(user.role);
  const [branchId, setBranchId] = useState(user.branch ? String(user.branch.id) : '');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const roleChanged = role !== user.role || (role === 'BRANCH_REP' && branchId !== String(user.branch?.id ?? ''));

  const run = async (key: string, path: string, body: unknown) => {
    setBusy(key);
    setError(null);
    try {
      onChanged(await api<User>('PATCH', path, body));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <li className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>
          <span className="font-semibold">{user.fullName}</span>{isMe && <span className="text-muted"> (you)</span>}
          <span className="block text-sm text-muted">{user.phone}{user.email ? ` · ${user.email}` : ''}</span>
        </p>
        <span className={user.status === 'SUSPENDED' ? 'text-sm font-semibold text-danger' : 'text-sm text-fresh'}>
          {user.status === 'SUSPENDED' ? 'Suspended' : 'Active'}
        </span>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <SelectField id={`role-${user.id}`} label="Role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
          {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
        {role === 'BRANCH_REP' && (
          <SelectField id={`branch-${user.id}`} label="Branch" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
            <option value="" disabled>Choose</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </SelectField>
        )}
        <Button
          variant="secondary"
          busy={busy === 'role'}
          disabled={!roleChanged || (role === 'BRANCH_REP' && !branchId)}
          onClick={() => run('role', `/users/${user.id}/role`, { role, branchId: role === 'BRANCH_REP' ? Number(branchId) : null })}
        >
          Change role
        </Button>
        {!isMe && (
          <Button
            variant={user.status === 'SUSPENDED' ? 'secondary' : 'danger'}
            busy={busy === 'status'}
            onClick={() => run('status', `/users/${user.id}/status`, { status: user.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED' })}
          >
            {user.status === 'SUSPENDED' ? 'Reactivate' : 'Suspend'}
          </Button>
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </li>
  );
}

export default function AdminUsersPage() {
  const { user: me } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState({ q: '', role: '', status: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<User> | null>(null);
  const [adding, setAdding] = useState(false);

  const load = () => api<Page<User>>('GET', `/users${query({ ...filters, page, pageSize: 20 })}`).then(setData);
  useEffect(() => {
    api<Branch[]>('GET', '/branches').then(setBranches);
  }, []);
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, page]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <>
      <PageTitle title="Users">{!adding && <Button onClick={() => setAdding(true)}>Add a staff account</Button>}</PageTitle>
      {adding && <StaffForm branches={branches} onCancel={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
      <form className="mb-6 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); setFilters((f) => ({ ...f, q: q.trim() })); setPage(1); }}>
        <Field id="q" label="Name or phone" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        <SelectField id="roleFilter" label="Role" value={filters.role} onChange={(e) => { setFilters((f) => ({ ...f, role: e.target.value })); setPage(1); }}>
          <option value="">All</option>
          {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
        <SelectField id="statusFilter" label="Status" value={filters.status} onChange={(e) => { setFilters((f) => ({ ...f, status: e.target.value })); setPage(1); }}>
          <option value="">All</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
        </SelectField>
        <Button type="submit" variant="secondary">Search</Button>
      </form>
      <p className="mb-3 text-sm text-muted">Suspending someone logs them out everywhere. You cannot suspend yourself or demote the last admin.</p>
      {!data ? <Spinner /> : data.items.length === 0 ? <Notice>No users found.</Notice> : (
        <ul className="flex flex-col gap-3">
          {data.items.map((u) => (
            <UserRow
              key={`${u.id}-${u.role}-${u.status}-${u.branch?.id ?? ''}`}
              user={u}
              branches={branches}
              isMe={u.id === me?.id}
              onChanged={(saved) => setData((d) => d && { ...d, items: d.items.map((x) => (x.id === saved.id ? saved : x)) })}
            />
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center gap-3">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="text-sm">Page {page} of {pages}</span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
        </nav>
      )}
    </>
  );
}
