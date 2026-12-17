// Small pure helpers, tested with Node's built-in test runner (Node 22.18+ runs .ts files itself, so no extra packages):
//   npm run test:unit
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dateTime, km, rwf, statusLabel } from '../lib/format.ts';
import { amountLeft, balancePaid } from '../lib/orders.ts';
import { safeNext } from '../lib/safeNext.ts';
import { upcomingSlots } from '../lib/slots.ts';
import type { Order } from '../lib/api/types.ts';

test('safeNext only allows paths on this site', () => {
  assert.equal(safeNext('/cart', '/shop'), '/cart');
  assert.equal(safeNext('/checkout?step=2', '/shop'), '/checkout?step=2');
  for (const bad of ['//evil.example', '/\\evil.example', 'https://evil.example', 'javascript:alert(1)', '', null, undefined]) {
    assert.equal(safeNext(bad, '/shop'), '/shop', String(bad));
  }
});

test('money, distance, dates and statuses are written the same way everywhere', () => {
  assert.equal(rwf(1250), 'RWF 1,250');
  assert.equal(km(3870), '3.9 km');
  assert.equal(dateTime('2026-12-17T07:05:00Z'), '17 Dec, 09:05'); // Kigali is UTC+2
  assert.equal(statusLabel('PENDING_PAYMENT'), 'Waiting for deposit');
  assert.equal(statusLabel('SOMETHING_NEW'), 'SOMETHING_NEW');
});

test('time slots are 2-hour windows in Kigali time, starting at least an hour from now', () => {
  // 09:30 in Kigali (07:30 UTC): the first slot today starts at 12:00 (08:00 and 10:00 are too soon).
  const slots = upcomingSlots(new Date('2026-12-17T07:30:00Z'));
  assert.equal(slots[0], 'Thu 17 Dec 12:00-14:00');
  assert.ok(slots.includes('Fri 18 Dec 08:00-10:00'));
  assert.ok(slots.every((s) => /^\w{3} \d{1,2} \w{3} \d{2}:00-\d{2}:00$/.test(s)));
  // Late evening: nothing left today, tomorrow starts at 08:00.
  assert.equal(upcomingSlots(new Date('2026-12-17T18:30:00Z'))[0], 'Fri 18 Dec 08:00-10:00');
});

test('the balance counts as paid only when a BALANCE payment succeeded', () => {
  const order = (payments: Partial<Order['payments'][number]>[], status: Order['status'] = 'READY') =>
    ({ status, balanceDue: 1225, payments }) as unknown as Order;
  assert.equal(amountLeft(order([{ kind: 'DEPOSIT', status: 'SUCCESS' }])), 1225);
  assert.equal(amountLeft(order([{ kind: 'BALANCE', status: 'FAILED' }])), 1225);
  assert.equal(balancePaid(order([{ kind: 'BALANCE', status: 'SUCCESS' }])), true);
  assert.equal(amountLeft(order([{ kind: 'BALANCE', status: 'SUCCESS' }])), 0);
  assert.equal(amountLeft(order([], 'CANCELLED')), 0);
});
