import type { Order } from '@/lib/api/types';
import { dateTime, km, rwf, statusLabel } from '@/lib/format';
import { amountLeft } from '@/lib/orders';
import StatusBadge from './StatusBadge';
import { Card } from './ui';

const PROVIDERS: Record<string, string> = { MTN_MOMO: 'MTN MoMo', AIRTEL_MONEY: 'Airtel Money', CASH: 'Cash' };

/** Everything about one order. Used by the buyer's order page and the staff order page. */
export default function OrderDetail({ order, actions }: { order: Order; actions?: React.ReactNode }) {
  const line = (label: string, value: string) => (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-6">
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-lg font-semibold">Items</h2>
            <StatusBadge status={order.status} />
          </div>
          <ul className="divide-y divide-line">
            {order.items.map((item, i) => (
              <li key={item.productId ?? `${item.productName}-${i}`} className="flex justify-between gap-4 py-2">
                <span>
                  {item.quantity} × {item.productName}
                  <span className="block text-sm text-muted">{rwf(item.unitPrice)} each</span>
                </span>
                <span className="font-semibold">{rwf(item.lineTotal)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="mb-3 font-heading text-lg font-semibold">History</h2>
          <ol className="flex flex-col gap-2">
            {order.statusHistory.map((h, i) => (
              <li key={i} className="text-sm">
                <span className="font-semibold">{statusLabel(h.toStatus)}</span> · {dateTime(h.createdAt)} · {h.changedBy.fullName}
                {h.note && <span className="block text-muted">“{h.note}”</span>}
              </li>
            ))}
          </ol>
        </Card>
        {order.payments.length > 0 && (
          <Card>
            <h2 className="mb-3 font-heading text-lg font-semibold">Payments</h2>
            <ul className="flex flex-col gap-2 text-sm">
              {order.payments.map((p) => (
                <li key={p.reference} className="flex flex-wrap justify-between gap-2">
                  <span>
                    {p.kind === 'DEPOSIT' ? 'Deposit' : 'Balance'} · {PROVIDERS[p.provider] ?? p.provider} · {dateTime(p.createdAt)}
                    {p.failureReason && <span className="block text-danger">{p.failureReason}</span>}
                  </span>
                  <span className={p.status === 'SUCCESS' ? 'font-semibold text-fresh' : p.status === 'FAILED' ? 'text-danger' : ''}>
                    {rwf(p.amount)} · {p.status === 'SUCCESS' ? 'Paid' : p.status === 'FAILED' ? 'Failed' : 'Pending'}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      <Card className="flex h-fit flex-col gap-4">
        <dl className="flex flex-col gap-2 text-sm">
          {line('Placed', dateTime(order.createdAt))}
          {line(order.fulfilmentType === 'DELIVERY' ? 'Delivered from' : 'Pickup at', order.branch.name)}
          {order.deliveryAddress && line('Address', order.deliveryAddress)}
          {line('Time', order.slot)}
          {line('Contact', `${order.contactName ?? ''} ${order.contactPhone}`.trim())}
          {order.notes && line('Notes', order.notes)}
        </dl>
        <dl className="flex flex-col gap-2 border-t border-line pt-3 text-sm">
          {line('Items', rwf(order.subtotal))}
          {order.fulfilmentType === 'DELIVERY' &&
            line(`Delivery${order.distanceMeters != null ? ` (${km(order.distanceMeters)})` : ''}`, order.deliveryFee === 0 ? 'Free' : rwf(order.deliveryFee))}
          {order.smallOrderFee > 0 && line('Small order fee', rwf(order.smallOrderFee))}
          {line('Total', rwf(order.total))}
          {line('Deposit', rwf(order.depositAmount))}
          {line('Still to pay', rwf(amountLeft(order)))}
        </dl>
        {actions}
      </Card>
    </div>
  );
}
