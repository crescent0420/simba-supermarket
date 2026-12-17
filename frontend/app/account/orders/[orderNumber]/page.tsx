'use client';

import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import OrderDetail from '@/components/OrderDetail';
import RequireRole from '@/components/RequireRole';
import { Button, ButtonLink, Notice, PageTitle, Spinner } from '@/components/ui';
import { ApiError, api } from '@/lib/api/client';
import type { Order } from '@/lib/api/types';

// Buyers may cancel only before the branch confirms (the API enforces the same rule).
const BUYER_CAN_CANCEL = ['PENDING_PAYMENT', 'PENDING'];

function MyOrder() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const paid = useSearchParams().get('paid') === '1';
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    api<Order>('GET', `/orders/${encodeURIComponent(orderNumber)}`)
      .then(setOrder)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the order.'));
  }, [orderNumber]);

  if (error && !order) return <Notice tone="error">{error}</Notice>;
  if (!order) return <Spinner />;

  const cancel = async () => {
    setCancelling(true);
    setError(null);
    try {
      setOrder(await api<Order>('POST', `/orders/${encodeURIComponent(order.orderNumber)}/cancel`, { note: 'Cancelled by the buyer' }));
      setConfirming(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not cancel the order.');
    } finally {
      setCancelling(false);
    }
  };

  const actions = (
    <div className="flex flex-col gap-2">
      {error && <Notice tone="error">{error}</Notice>}
      {order.status === 'PENDING_PAYMENT' && <ButtonLink href={`/orders/${encodeURIComponent(order.orderNumber)}/pay`}>Pay the deposit</ButtonLink>}
      {BUYER_CAN_CANCEL.includes(order.status) &&
        (confirming ? (
          <div className="flex flex-col gap-2 rounded-lg border border-danger/30 p-3">
            <p className="text-sm">Cancel this order? {order.status === 'PENDING' && 'The items go back on the shelf. Refunds are not part of this demo.'}</p>
            <div className="flex gap-2">
              <Button variant="danger" busy={cancelling} onClick={cancel}>Yes, cancel</Button>
              <Button variant="secondary" onClick={() => setConfirming(false)}>Keep it</Button>
            </div>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirming(true)}>Cancel order</Button>
        ))}
    </div>
  );

  return (
    <>
      <PageTitle title={`Order ${order.orderNumber}`}>
        <ButtonLink href="/account/orders" variant="secondary">All orders</ButtonLink>
      </PageTitle>
      {paid && order.status === 'PENDING' && (
        <div className="mb-4"><Notice tone="success">Deposit paid. The branch will confirm your order soon.</Notice></div>
      )}
      <OrderDetail order={order} actions={actions} />
    </>
  );
}

export default function MyOrderPage() {
  return (
    <RequireRole roles={['BUYER']}>
      <Suspense>
        <MyOrder />
      </Suspense>
    </RequireRole>
  );
}
