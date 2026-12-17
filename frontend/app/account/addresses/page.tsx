'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import AddressForm from '@/components/AddressForm';
import RequireRole from '@/components/RequireRole';
import { Button, Notice, PageTitle, Spinner } from '@/components/ui';
import { api } from '@/lib/api/client';
import type { Address } from '@/lib/api/types';
import { safeNext } from '@/lib/safeNext';

function Addresses() {
  const router = useRouter();
  const next = useSearchParams().get('next');
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [editing, setEditing] = useState<Address | 'new' | null>(null);

  const load = () => api<Address[]>('GET', '/me/addresses').then(setAddresses);
  useEffect(() => {
    load();
  }, []);

  if (!addresses) return <Spinner />;
  return (
    <>
      <PageTitle title="Delivery addresses">
        {!editing && <Button onClick={() => setEditing('new')}>Add an address</Button>}
      </PageTitle>
      {editing && (
        <div className="mb-6 rounded-card border border-line bg-surface p-5">
          <AddressForm
            address={editing === 'new' ? undefined : editing}
            onCancel={() => setEditing(null)}
            onSaved={async () => {
              setEditing(null);
              await load();
              const target = safeNext(next, '');
              if (target) router.push(target);
            }}
          />
        </div>
      )}
      {addresses.length === 0 && !editing && <Notice>No addresses yet. Add one with a map pin to get deliveries.</Notice>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {addresses.map((a) => (
          <li key={a.id} className="flex flex-col gap-2 rounded-card border border-line bg-surface p-5">
            <p className="font-semibold">{a.label}{a.isDefault && <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-xs text-brand">Default</span>}</p>
            <p className="text-muted">{[a.street, a.sector, a.district, a.city].filter(Boolean).join(', ')}</p>
            <p className="flex items-center gap-1 text-sm">
              <MapPin className="size-4" aria-hidden />
              {a.latitude !== undefined ? 'Map pin set: ready for delivery' : <span className="text-danger">No map pin: add one to get deliveries</span>}
            </p>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setEditing(a)}>Edit</Button>
              <Button variant="danger" onClick={async () => { await api('DELETE', `/me/addresses/${a.id}`); await load(); }}>Delete</Button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function AddressesPage() {
  return (
    <RequireRole roles={['BUYER']}>
      <Suspense>
        <Addresses />
      </Suspense>
    </RequireRole>
  );
}
