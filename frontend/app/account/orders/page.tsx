'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import RequireRole from '@/components/RequireRole';
import StatusBadge from '@/components/StatusBadge';
import { Button, ButtonLink, Notice, PageTitle, Spinner } from '@/components/ui';
import { api, query } from '@/lib/api/client';
import type { OrderSummary, Page } from '@/lib/api/types';
import { dateTime, rwf } from '@/lib/format';

function MyOrders() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<OrderSummary> | null>(null);

  useEffect(() => {
    api<Page<OrderSummary>>('GET', `/orders${query({ page, pageSize: 10 })}`).then(setData);
  }, [page]);

  if (!data) return <Spinner />;
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  return (
    <>
      <PageTitle title="My orders" />
      {data.items.length === 0 ? (
        <>
          <Notice>You have no orders yet.</Notice>
          <ButtonLink href="/shop" className="mt-4">Start shopping</ButtonLink>
        </>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.items.map((o) => (
            <li key={o.orderNumber}>
              <Link
                href={`/account/orders/${encodeURIComponent(o.orderNumber)}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface p-4 transition hover:-translate-y-0.5 hover:shadow-lift"
              >
                <span>
                  <span className="block font-semibold">{o.orderNumber}</span>
                  <span className="text-sm text-muted">
                    {dateTime(o.createdAt)} · {o.itemCount} items · {o.fulfilmentType === 'DELIVERY' ? 'Delivery' : 'Pickup'} · {o.branch.name}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  <StatusBadge status={o.status} />
                  <span className="font-semibold">{rwf(o.total)}</span>
                </span>
              </Link>
            </li>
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

export default function MyOrdersPage() {
  return (
    <RequireRole roles={['BUYER']}>
      <MyOrders />
    </RequireRole>
  );
}
