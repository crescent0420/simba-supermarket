'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import BranchSelect from '@/components/BranchSelect';
import StatusBadge from '@/components/StatusBadge';
import { Button, Notice, PageTitle, SelectField, Spinner } from '@/components/ui';
import { api, query } from '@/lib/api/client';
import type { OrderSummary, Page } from '@/lib/api/types';
import { useAuth } from '@/lib/auth';
import { dateTime, rwf, statusLabel } from '@/lib/format';

const STATUSES = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'PENDING_PAYMENT', 'COMPLETED', 'CANCELLED'];

export default function StaffOrdersPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState('PENDING');
  const [branchId, setBranchId] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<OrderSummary> | null>(null);

  useEffect(() => {
    api<Page<OrderSummary>>('GET', `/orders${query({ status, branchId, page, pageSize: 20 })}`).then(setData);
  }, [status, branchId, page]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <>
      <PageTitle title="Orders" />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <SelectField id="status" label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All</option>
          {STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
        </SelectField>
        {user?.role === 'ADMIN' && <BranchSelect value={branchId} onChange={(v) => { setBranchId(v); setPage(1); }} />}
      </div>
      {!data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <Notice>No orders here.</Notice>
      ) : (
        <div className="overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-muted">
                <th scope="col" className="p-3 font-semibold">Order</th>
                <th scope="col" className="p-3 font-semibold">Customer</th>
                <th scope="col" className="p-3 font-semibold">Type</th>
                <th scope="col" className="p-3 font-semibold">Status</th>
                <th scope="col" className="p-3 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((o) => (
                <tr key={o.orderNumber} className="border-b border-line last:border-0 hover:bg-canvas">
                  <td className="p-3">
                    <Link href={`/staff/orders/${encodeURIComponent(o.orderNumber)}`} className="font-semibold text-brand underline">{o.orderNumber}</Link>
                    <span className="block text-muted">{dateTime(o.createdAt)}</span>
                  </td>
                  <td className="p-3">{o.contactName}<span className="block text-muted">{o.itemCount} items</span></td>
                  <td className="p-3">{o.fulfilmentType === 'DELIVERY' ? 'Delivery' : 'Pickup'}<span className="block text-muted">{o.branch.name}</span></td>
                  <td className="p-3"><StatusBadge status={o.status} /></td>
                  <td className="p-3 text-right tabular-nums">{rwf(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
