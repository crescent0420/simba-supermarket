import type { Order } from './api/types';

// `balanceDue` on an order is the amount that was due at pickup or delivery (total - deposit).
// It does not change when that money is paid; the payments list says whether it was.
export function balancePaid(order: Order): boolean {
  return order.payments.some((p) => p.kind === 'BALANCE' && p.status === 'SUCCESS');
}

/** What the customer still has to pay right now. */
export function amountLeft(order: Order): number {
  if (order.status === 'CANCELLED' || balancePaid(order)) return 0;
  return order.balanceDue;
}
