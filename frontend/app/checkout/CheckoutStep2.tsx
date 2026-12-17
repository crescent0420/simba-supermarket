'use client';

import { Field, SelectField } from '@/components/ui';
import type { ApiError } from '@/lib/api/client';
import { useT } from '@/lib/i18n/client';

export interface Contact {
  contactName: string;
  contactPhone: string;
  slot: string;
  notes: string;
}

/** Step 2: who to call and when. */
export default function CheckoutStep2({
  value,
  slots,
  error,
  onChange,
}: {
  value: Contact;
  slots: string[];
  error: ApiError | null;
  onChange: (next: Partial<Contact>) => void;
}) {
  const t = useT();
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-2 font-heading text-lg font-semibold">{t.checkout.step2}</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="contactName"
          label={t.checkout.name}
          autoComplete="name"
          required
          minLength={2}
          maxLength={100}
          value={value.contactName}
          onChange={(e) => onChange({ contactName: e.target.value })}
          error={error?.fieldError('contactName')}
        />
        <Field
          id="contactPhone"
          label={t.checkout.phone}
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          required
          pattern="07[0-9]{8}"
          hint={t.common.phoneHint}
          value={value.contactPhone}
          onChange={(e) => onChange({ contactPhone: e.target.value.trim() })}
          error={error?.fieldError('contactPhone')}
        />
      </div>
      <SelectField id="slot" label={t.checkout.slot} required value={value.slot} onChange={(e) => onChange({ slot: e.target.value })}>
        <option value="">{t.checkout.chooseTime}</option>
        {slots.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </SelectField>
      <div className="flex flex-col gap-1">
        <label htmlFor="notes" className="text-sm font-semibold">
          {t.checkout.notes}
        </label>
        <textarea
          id="notes"
          maxLength={300}
          rows={3}
          value={value.notes}
          onChange={(e) => onChange({ notes: e.target.value })}
          className="rounded-lg border border-line bg-surface px-3 py-2 text-base focus:border-ink"
        />
      </div>
    </fieldset>
  );
}
