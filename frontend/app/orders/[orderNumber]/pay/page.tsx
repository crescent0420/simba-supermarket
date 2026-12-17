'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import RequireRole from '@/components/RequireRole';
import { Button, ButtonLink, Card, Field, Notice, PageTitle, SelectField, Spinner } from '@/components/ui';
import { ApiError, api } from '@/lib/api/client';
import type { Order } from '@/lib/api/types';
import { rwf } from '@/lib/format';
import { onFormSubmit } from '@/lib/forms';

/**
 * Pay the deposit with simulated mobile money. No real money moves: the API pretends to be
 * MTN MoMo / Airtel Money (PIN 0000 is always declined, to test the failure path).
 * The PIN is sent once to our API and is never stored or logged there.
 */
function Pay() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<Order | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Order>('GET', `/orders/${encodeURIComponent(orderNumber)}`)
      .then(setOrder)
      .catch((e) => setLoadError(e instanceof ApiError ? e.message : 'Could not load the order.'));
  }, [orderNumber]);

  if (loadError) return <Notice tone="error">{loadError}</Notice>;
  if (!order) return <Spinner />;

  const detailHref = `/account/orders/${encodeURIComponent(order.orderNumber)}`;
  if (order.status !== 'PENDING_PAYMENT') {
    return (
      <>
        <PageTitle title="Deposit" />
        <Notice tone={order.status === 'CANCELLED' ? 'warn' : 'success'}>
          {order.status === 'CANCELLED' ? 'This order was cancelled.' : 'The deposit for this order is already paid.'}
        </Notice>
        <ButtonLink href={detailHref} className="mt-4">See the order</ButtonLink>
      </>
    );
  }

  const submit = async (form: FormData) => {
    setBusy(true);
    setError(null);
    try {
      await api<Order>('POST', `/orders/${encodeURIComponent(order.orderNumber)}/deposit`, {
        provider: form.get('provider'),
        payerPhone: String(form.get('payerPhone') ?? '').trim(),
        pin: String(form.get('pin') ?? ''),
      });
      router.push(`${detailHref}?paid=1`);
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, 'INTERNAL_ERROR', 'Payment failed. Please try again.'));
      setBusy(false);
    }
  };

  return (
    <>
      <PageTitle title={`Pay the deposit for ${order.orderNumber}`} />
      <div className="grid gap-6 md:grid-cols-[1fr_18rem]">
        <Card>
          <form onSubmit={onFormSubmit(submit)} className="flex flex-col gap-4">
            <SelectField id="provider" name="provider" label="Mobile money" defaultValue="MTN_MOMO">
              <option value="MTN_MOMO">MTN MoMo</option>
              <option value="AIRTEL_MONEY">Airtel Money</option>
            </SelectField>
            <Field
              id="payerPhone"
              name="payerPhone"
              label="Phone number that pays"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              required
              pattern="07[0-9]{8}"
              defaultValue={order.contactPhone}
              hint="10 digits starting with 07"
              error={error?.fieldError('payerPhone')}
            />
            <Field
              id="pin"
              name="pin"
              label="Mobile money PIN (demo)"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              required
              pattern="[0-9]{4}"
              maxLength={4}
              hint="Demo only: any 4 digits work, 0000 is declined."
              error={error?.fieldError('pin')}
            />
            {error && !error.fieldError('pin') && !error.fieldError('payerPhone') && <Notice tone="error">{error.message}</Notice>}
            <Button type="submit" busy={busy}>Pay {rwf(order.depositAmount)}</Button>
          </form>
        </Card>
        <Card className="h-fit text-sm">
          <p className="flex justify-between"><span className="text-muted">Total</span> {rwf(order.total)}</p>
          <p className="flex justify-between font-semibold"><span>Deposit now</span> {rwf(order.depositAmount)}</p>
          <p className="flex justify-between"><span className="text-muted">Later</span> {rwf(order.total - order.depositAmount)}</p>
          <p className="mt-3 text-muted">Your items are kept for you once the deposit is paid.</p>
        </Card>
      </div>
    </>
  );
}

export default function PayPage() {
  return (
    <RequireRole roles={['BUYER']}>
      <Pay />
    </RequireRole>
  );
}
