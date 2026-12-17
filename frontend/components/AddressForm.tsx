'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { ApiError, api } from '@/lib/api/client';
import type { Address, AddressInput } from '@/lib/api/types';
import type { Pin } from './MapPicker';
import { Button, Field, Notice } from './ui';
import { onFormSubmit } from '@/lib/forms';

// Leaflet needs the browser's window object, so the map is only loaded in the browser.
const MapPicker = dynamic(() => import('./MapPicker'), { ssr: false, loading: () => <div className="h-64 rounded-lg bg-canvas" /> });

export default function AddressForm({ address, onSaved, onCancel }: { address?: Address; onSaved: (a: Address) => void; onCancel?: () => void }) {
  const [pin, setPin] = useState<Pin | null>(
    address?.latitude !== undefined && address?.longitude !== undefined ? { latitude: address.latitude, longitude: address.longitude } : null,
  );
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (form: FormData) => {
    setBusy(true);
    setError(null);
    const text = (k: string) => String(form.get(k) ?? '').trim() || undefined;
    const body: AddressInput = {
      label: text('label') ?? '',
      street: text('street') ?? '',
      sector: text('sector'),
      district: text('district') ?? '',
      city: text('city') ?? 'Kigali',
      instructions: text('instructions'),
      isDefault: form.get('isDefault') === 'on',
      ...(pin ?? {}),
    };
    try {
      onSaved(address ? await api<Address>('PATCH', `/me/addresses/${address.id}`, body) : await api<Address>('POST', '/me/addresses', body));
    } catch (e) {
      setError(e instanceof ApiError ? e : null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={onFormSubmit(submit)} className="flex flex-col gap-4">
      {error && <Notice tone="error">{error.code === 'VALIDATION_FAILED' ? 'Please check the fields below.' : error.message}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="label" name="label" label="Name for this address" defaultValue={address?.label} placeholder="Home, Work…" required maxLength={50} error={error?.fieldError('label')} />
        <Field id="street" name="street" label="Street" defaultValue={address?.street} required maxLength={200} error={error?.fieldError('street')} />
        <Field id="sector" name="sector" label="Sector (optional)" defaultValue={address?.sector} maxLength={50} />
        <Field id="district" name="district" label="District" defaultValue={address?.district} required maxLength={50} error={error?.fieldError('district')} />
        <Field id="city" name="city" label="City" defaultValue={address?.city ?? 'Kigali'} maxLength={50} />
        <Field id="instructions" name="instructions" label="Directions for the rider (optional)" defaultValue={address?.instructions} maxLength={300} />
      </div>
      <MapPicker value={pin} onChange={setPin} />
      <label className="flex min-h-11 items-center gap-2 font-semibold">
        <input type="checkbox" name="isDefault" defaultChecked={address?.isDefault} className="size-5 accent-brand" /> Use as my default address
      </label>
      <div className="flex gap-3">
        <Button type="submit" busy={busy}>Save address</Button>
        {onCancel && <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}
