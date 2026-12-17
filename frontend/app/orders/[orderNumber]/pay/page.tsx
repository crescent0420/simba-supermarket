'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import RequireRole from '@/components/RequireRole';
import { Button, ButtonLink, Card, Field, Notice, PageTitle, SelectField, Spinner } from '@/components/ui';
import { ApiError, api } from '@/lib/api/client';
import type { Order } from '@/lib/api/types';
import { rwf } from '@/lib/format';
import { onFormSubmit } from '@/lib/forms';
import { useT } from '@/lib/i18n/client';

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
  const t = useT();

  useEffect(() => {
    api<Order>('GET', `/orders/${encodeURIComponent(orderNumber)}`)
      .then(setOrder)
      .catch((e) => setLoadError(e instanceof ApiError ? e.message : t.pay.loadError));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only for another order
  }, [orderNumber]);

  if (loadError) return <Notice tone="error">{loadError}</Notice>;
  if (!order) return <Spinner label={t.common.loading} />;

  const detailHref = `/account/orders/${encodeURIComponent(order.orderNumber)}`;
  if (order.status !== 'PENDING_PAYMENT') {
    return (
      <>
        <PageTitle title={t.pay.deposit} />
        <Notice tone={order.status === 'CANCELLED' ? 'warn' : 'success'}>
          {order.status === 'CANCELLED' ? t.pay.cancelled : t.pay.alreadyPaid}
        </Notice>
        <ButtonLink href={detailHref} className="mt-4">{t.pay.seeOrder}</ButtonLink>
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
      setError(e instanceof ApiError ? e : new ApiError(0, 'INTERNAL_ERROR', t.pay.payError));
      setBusy(false);
    }
  };

  return (
    <>
      <PageTitle title={t.pay.title(order.orderNumber)} />
      <div className="grid gap-6 md:grid-cols-[1fr_18rem]">
        <Card>
          <form onSubmit={onFormSubmit(submit)} className="flex flex-col gap-4">
            <SelectField id="provider" name="provider" label={t.pay.provider} defaultValue="MTN_MOMO">
              <option value="MTN_MOMO">MTN MoMo</option>
              <option value="AIRTEL_MONEY">Airtel Money</option>
            </SelectField>
            <Field
              id="payerPhone"
              name="payerPhone"
              label={t.pay.payerPhone}
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              required
              pattern="07[0-9]{8}"
              defaultValue={order.contactPhone}
              hint={t.common.phoneHint}
              error={error?.fieldError('payerPhone')}
            />
            <Field
              id="pin"
              name="pin"
              label={t.pay.pin}
              type="password"
              inputMode="numeric"
              autoComplete="off"
              required
              pattern="[0-9]{4}"
              maxLength={4}
              hint={t.pay.pinHint}
              error={error?.fieldError('pin')}
            />
            {error && !error.fieldError('pin') && !error.fieldError('payerPhone') && <Notice tone="error">{error.message}</Notice>}
            <Button type="submit" busy={busy}>{t.pay.pay(rwf(order.depositAmount))}</Button>
          </form>
        </Card>
        <Card className="h-fit text-sm">
          <p className="flex justify-between"><span className="text-muted">{t.pay.total}</span> {rwf(order.total)}</p>
          <p className="flex justify-between font-semibold"><span>{t.pay.depositNow}</span> {rwf(order.depositAmount)}</p>
          <p className="flex justify-between"><span className="text-muted">{t.pay.later}</span> {rwf(order.total - order.depositAmount)}</p>
          <p className="mt-3 text-muted">{t.pay.keptNote}</p>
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
