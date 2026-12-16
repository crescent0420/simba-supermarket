'use client';

import Link from 'next/link';
import { MapPin, Store, Truck } from 'lucide-react';
import clsx from 'clsx';
import type { Address, Branch } from '@/lib/api/types';
import { SelectField } from '@/components/ui';

export type Fulfilment = 'PICKUP' | 'DELIVERY';

const hasPin = (x: { latitude?: number | null; longitude?: number | null }) =>
  x.latitude !== undefined && x.latitude !== null && x.longitude !== undefined && x.longitude !== null;

/** Step 1: pickup or delivery, which branch, and (for delivery) which saved address. */
export default function CheckoutStep1({
  branches,
  addresses,
  fulfilment,
  branchId,
  addressId,
  onChange,
}: {
  branches: Branch[];
  addresses: Address[];
  fulfilment: Fulfilment;
  branchId: number | null;
  addressId: number | null;
  onChange: (next: { fulfilment?: Fulfilment; branchId?: number | null; addressId?: number | null }) => void;
}) {
  // A branch without a map pin cannot price a delivery yet (the API refuses it), so it is not offered.
  const choices = fulfilment === 'DELIVERY' ? branches.filter(hasPin) : branches;
  const pinned = addresses.filter(hasPin);

  const option = (value: Fulfilment, title: string, text: string, Icon: typeof Store) => (
    <label
      className={clsx(
        'flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-4',
        fulfilment === value ? 'border-brand bg-brand-soft' : 'border-line bg-surface hover:border-ink',
      )}
    >
      <input
        type="radio"
        name="fulfilment"
        value={value}
        checked={fulfilment === value}
        onChange={() => onChange({ fulfilment: value, branchId: null })}
        className="mt-1 size-4 accent-brand"
      />
      <Icon className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden />
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="text-sm text-muted">{text}</span>
      </span>
    </label>
  );

  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-2 font-heading text-lg font-semibold">1. How do you want your order?</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {option('PICKUP', 'Pick up at a branch', 'Free. Collect it at the time you choose.', Store)}
        {option('DELIVERY', 'Deliver to my address', 'Price depends on the distance from the branch.', Truck)}
      </div>

      <SelectField
        id="branch"
        label={fulfilment === 'PICKUP' ? 'Pickup branch' : 'Branch that delivers'}
        value={branchId ?? ''}
        onChange={(e) => onChange({ branchId: e.target.value ? Number(e.target.value) : null })}
        required
      >
        <option value="">Choose a branch</option>
        {choices.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name} ({b.district})
          </option>
        ))}
      </SelectField>

      {fulfilment === 'DELIVERY' && (
        <div className="flex flex-col gap-2">
          {pinned.length === 0 ? (
            <p className="text-sm">
              You need a saved address with a map pin for delivery.{' '}
              <Link href="/account/addresses?next=/checkout" className="font-semibold text-brand underline">
                Add an address
              </Link>
            </p>
          ) : (
            <>
              <SelectField
                id="address"
                label="Deliver to"
                value={addressId ?? ''}
                onChange={(e) => onChange({ addressId: e.target.value ? Number(e.target.value) : null })}
                required
              >
                <option value="">Choose an address</option>
                {pinned.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}: {a.street}, {a.district}
                  </option>
                ))}
              </SelectField>
              <Link href="/account/addresses?next=/checkout" className="flex items-center gap-1 text-sm font-semibold text-brand underline">
                <MapPin className="size-4" aria-hidden /> Add or edit addresses
              </Link>
            </>
          )}
          {addresses.length > pinned.length && (
            <p className="text-sm text-muted">Addresses without a map pin are hidden here. Add a pin to use them.</p>
          )}
        </div>
      )}
    </fieldset>
  );
}
