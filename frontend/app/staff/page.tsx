'use client';

import { useEffect, useState } from 'react';
import BranchSelect from '@/components/BranchSelect';
import { Card, Field, Notice, PageTitle, Spinner } from '@/components/ui';
import { ApiError, api, query } from '@/lib/api/client';
import { useAuth } from '@/lib/auth';
import { rwf, statusLabel } from '@/lib/format';

interface Summary {
  branchId?: number | null;
  countsByStatus: Record<string, number>;
  orderCount: number;
  completedSales: number;
  depositsCollected: number;
}

const ORDER = ['PENDING_PAYMENT', 'PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED'];

export default function DashboardPage() {
  const { user } = useAuth();
  const [branchId, setBranchId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Summary>('GET', `/dashboard/summary${query({ branchId, from, to })}`)
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the summary.'));
  }, [branchId, from, to]);

  const tile = (label: string, value: string) => (
    <Card>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-heading text-2xl font-bold">{value}</p>
    </Card>
  );

  return (
    <>
      <PageTitle title={user?.role === 'BRANCH_REP' ? `Dashboard: ${user.branch?.name ?? 'your branch'}` : 'Dashboard'} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {user?.role === 'ADMIN' && <BranchSelect value={branchId} onChange={setBranchId} />}
        <Field id="from" label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Field id="to" label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Spinner />}
      {data && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            {tile('Orders', data.orderCount.toLocaleString('en-US'))}
            {tile('Deposits collected', rwf(data.depositsCollected))}
            {tile('Completed sales', rwf(data.completedSales))}
          </div>
          <Card>
            <h2 className="mb-3 font-heading text-lg font-semibold">Orders by status</h2>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th scope="col" className="py-2 font-semibold">Status</th>
                  <th scope="col" className="py-2 text-right font-semibold">Orders</th>
                </tr>
              </thead>
              <tbody>
                {ORDER.map((s) => (
                  <tr key={s} className="border-b border-line last:border-0">
                    <td className="py-2">{statusLabel(s)}</td>
                    <td className="py-2 text-right tabular-nums">{data.countsByStatus[s] ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </>
  );
}
