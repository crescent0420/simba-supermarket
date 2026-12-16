import clsx from 'clsx';
import type { OrderStatus } from '@/lib/api/types';
import { statusLabel } from '@/lib/format';

const TONES: Record<OrderStatus, string> = {
  PENDING_PAYMENT: 'bg-warn-soft text-ink',
  PENDING: 'bg-brand-soft text-brand-strong',
  CONFIRMED: 'bg-brand-soft text-brand-strong',
  PREPARING: 'bg-brand-soft text-brand-strong',
  READY: 'bg-fresh-soft text-fresh',
  COMPLETED: 'bg-fresh-soft text-fresh',
  CANCELLED: 'bg-danger-soft text-danger',
};

/** The status as words (never colour alone). */
export default function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={clsx('inline-block rounded-full px-2.5 py-0.5 text-sm font-semibold', TONES[status])}>{statusLabel(status)}</span>;
}
