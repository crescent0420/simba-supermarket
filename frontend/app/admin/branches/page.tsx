'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import type { Pin } from '@/components/MapPicker';
import { Button, Card, Field, Notice, PageTitle, Spinner } from '@/components/ui';
import { ApiError, api } from '@/lib/api/client';
import type { Branch } from '@/lib/api/types';
import { onFormSubmit } from '@/lib/forms';

const MapPicker = dynamic(() => import('@/components/MapPicker'), { ssr: false, loading: () => <div className="h-64 rounded-lg bg-canvas" /> });

function BranchForm({ branch, onSaved, onCancel }: { branch?: Branch; onSaved: () => void; onCancel: () => void }) {
  const [pin, setPin] = useState<Pin | null>(
    branch?.latitude != null && branch?.longitude != null ? { latitude: branch.latitude, longitude: branch.longitude } : null,
  );
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (form: FormData) => {
    setBusy(true);
    setError(null);
    const text = (k: string) => String(form.get(k) ?? '').trim();
    try {
      if (branch) {
        await api('PATCH', `/branches/${branch.id}`, {
          name: text('name'),
          district: text('district'),
          address: text('address'),
          phone: text('phone') || null,
          openingHours: text('openingHours') || null,
          latitude: pin?.latitude ?? null,
          longitude: pin?.longitude ?? null,
          isActive: form.get('isActive') === 'on',
        });
      } else {
        await api('POST', '/branches', {
          name: text('name'),
          district: text('district'),
          address: text('address'),
          ...(text('phone') && { phone: text('phone') }),
          ...(text('openingHours') && { openingHours: text('openingHours') }),
          ...(pin ?? {}),
        });
      }
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e : null);
      setBusy(false);
    }
  };

  const fe = (f: string) => error?.fieldError(f);
  return (
    <Card className="mb-6">
      <h2 className="mb-4 font-heading text-lg font-semibold">{branch ? `Edit ${branch.name}` : 'Add a branch'}</h2>
      <form onSubmit={onFormSubmit(submit)} className="grid gap-4 sm:grid-cols-2">
        <Field id="name" name="name" label="Name" required minLength={2} maxLength={100} defaultValue={branch?.name} error={fe('name')} />
        <Field id="district" name="district" label="District" required maxLength={50} defaultValue={branch?.district} error={fe('district')} />
        <Field id="address" name="address" label="Address" required maxLength={200} defaultValue={branch?.address} error={fe('address')} />
        <Field id="phone" name="phone" label="Phone (optional)" type="tel" pattern="07[0-9]{8}" defaultValue={branch?.phone ?? ''} error={fe('phone')} />
        <Field id="openingHours" name="openingHours" label="Opening hours (optional)" maxLength={100} defaultValue={branch?.openingHours ?? ''} error={fe('openingHours')} />
        <div className="flex flex-col gap-2 sm:col-span-2">
          <p className="text-sm text-muted">Click the exact spot of the branch. Delivery prices are measured from this pin. Without a pin the branch only offers pickup.</p>
          <MapPicker value={pin} onChange={setPin} label="Branch pin" place="where the branch is" />
          {pin && <Button type="button" variant="ghost" className="self-start" onClick={() => setPin(null)}>Remove pin</Button>}
        </div>
        {branch && (
          <label className="flex min-h-11 items-center gap-2 sm:col-span-2">
            <input type="checkbox" name="isActive" defaultChecked={branch.isActive !== false} className="size-4 accent-brand" />
            Open (untick to hide it from customers)
          </label>
        )}
        {error && error.code !== 'VALIDATION_FAILED' && <div className="sm:col-span-2"><Notice tone="error">{error.message}</Notice></div>}
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" busy={busy}>Save</Button>
          <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Card>
  );
}

export default function AdminBranchesPage() {
  const [branches, setBranches] = useState<Branch[] | null>(null);
  const [editing, setEditing] = useState<Branch | 'new' | null>(null);
  const load = () => api<Branch[]>('GET', '/branches').then(setBranches);
  useEffect(() => {
    load();
  }, []);

  return (
    <>
      <PageTitle title="Branches">{!editing && <Button onClick={() => setEditing('new')}>Add a branch</Button>}</PageTitle>
      {editing && (
        <BranchForm
          key={editing === 'new' ? 'new' : editing.id}
          branch={editing === 'new' ? undefined : editing}
          onCancel={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
      {!branches ? <Spinner /> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {branches.map((b) => (
            <li key={b.id} className="flex flex-col gap-1 rounded-card border border-line bg-surface p-4">
              <p className="font-semibold">{b.name}{b.isActive === false && <span className="ml-2 text-sm text-danger">Closed</span>}</p>
              <p className="text-sm text-muted">{b.address}, {b.district}</p>
              <p className="text-sm">{b.latitude != null ? 'Map pin set: delivers' : 'No map pin: pickup only'}</p>
              <Button variant="secondary" className="mt-2 self-start" onClick={() => { setEditing(b); window.scrollTo({ top: 0 }); }}>Edit</Button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
