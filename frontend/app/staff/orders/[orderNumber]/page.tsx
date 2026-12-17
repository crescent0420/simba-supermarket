'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import OrderDetail from '@/components/OrderDetail';
import { Button, ButtonLink, Field, Notice, PageTitle, SelectField, Spinner } from '@/components/ui';
import { ApiError, api } from '@/lib/api/client';
import type { Order, OrderStatus } from '@/lib/api/types';
import { rwf, statusLabel } from '@/lib/format';
import { amountLeft } from '@/lib/orders';

// One step forward at a time; the API refuses anything else (409).
const NEXT: Partial<Record<OrderStatus, 'CONFIRMED' | 'PREPARING' | 'READY' | 'COMPLETED'>> = {
  PENDING: 'CONFIRMED',
  CONFIRMED: 'PREPARING',
  PREPARING: 'READY',
  READY: 'COMPLETED',
};
const STAFF_CAN_CANCEL: OrderStatus[] = ['PENDING_PAYMENT', 'PENDING', 'CONFIRMED'];

export default function StaffOrderPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [provider, setProvider] = useState('CASH');

  const path = `/orders/${encodeURIComponent(orderNumber)}`;
  useEffect(() => {
    api<Order>('GET', path)
      .then(setOrder)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the order.'));
  }, [path]);

  if (error && !order) return <Notice tone="error">{error}</Notice>;
  if (!order) return <Spinner />;

  const run = async (key: string, action: () => Promise<Order>) => {
    setBusy(key);
    setError(null);
    try {
      setOrder(await action());
      setNote('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'That did not work. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const next = NEXT[order.status];
  const noteBody = note.trim() ? { note: note.trim() } : {};
  const left = amountLeft(order);
  const needsBalance = order.status === 'READY' && left > 0;

  const actions = (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      {error && <Notice tone="error">{error}</Notice>}
      {(next || STAFF_CAN_CANCEL.includes(order.status)) && (
        <Field id="note" label="Note (optional)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
      )}
      {needsBalance && (
        <div className="flex flex-col gap-2 rounded-lg border border-line p-3">
          <p className="text-sm font-semibold">Customer pays {rwf(left)} now</p>
          <SelectField id="provider" label="Paid with" value={provider} onChange={(e) => setProvider(e.target.value)}>
            <option value="CASH">Cash</option>
            <option value="MTN_MOMO">MTN MoMo</option>
            <option value="AIRTEL_MONEY">Airtel Money</option>
          </SelectField>
          <Button busy={busy === 'balance'} onClick={() => run('balance', () => api<Order>('POST', `${path}/balance`, { provider }))}>
            Record payment
          </Button>
        </div>
      )}
      {next && (
        <Button
          busy={busy === 'next'}
          disabled={next === 'COMPLETED' && left > 0}
          onClick={() => run('next', () => api<Order>('POST', `${path}/status`, { toStatus: next, ...noteBody }))}
        >
          Mark as {statusLabel(next).toLowerCase()}
        </Button>
      )}
      {STAFF_CAN_CANCEL.includes(order.status) && (
        <Button variant="danger" busy={busy === 'cancel'} onClick={() => run('cancel', () => api<Order>('POST', `${path}/cancel`, noteBody))}>
          Cancel order
        </Button>
      )}
      {order.status === 'PENDING_PAYMENT' && <p className="text-sm text-muted">Waiting for the customer to pay the deposit.</p>}
    </div>
  );

  return (
    <>
      <PageTitle title={`Order ${order.orderNumber}`}>
        <ButtonLink href="/staff/orders" variant="secondary">All orders</ButtonLink>
      </PageTitle>
      <OrderDetail order={order} actions={actions} />
    </>
  );
}
