// Orders: checkout -> deposit -> staff status steps -> balance -> completed, plus cancel and the dashboard.
import { bearer, createTestApp, userWithToken } from './helpers.js';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let admin: { token: string };
let branchA: number;
let branchB: number;
let repA: { token: string };
let repB: { token: string };
let categoryId: number;

beforeAll(async () => {
  ctx = await createTestApp();
  admin = await userWithToken(ctx, 'ADMIN');
  const branches = await ctx.prisma.branch.findMany({ where: { isActive: true }, orderBy: { id: 'asc' }, take: 2 });
  [branchA, branchB] = branches.map((b) => b.id);
  repA = await userWithToken(ctx, 'BRANCH_REP', branchA);
  repB = await userWithToken(ctx, 'BRANCH_REP', branchB);
  categoryId = (await ctx.prisma.category.findFirstOrThrow({ where: { isActive: true } })).id;
});
afterAll(async () => {
  await ctx.app.close();
});

async function product(price: number, stockQty: number) {
  const res = await ctx.http().post('/api/v1/products').set(bearer(admin.token))
    .send({ name: `Order Test ${Date.now()}`, price, stockQty, categoryId }).expect(201);
  return res.body.data as { id: number };
}

const stockOf = async (id: number) => (await ctx.prisma.product.findUniqueOrThrow({ where: { id } })).stockQty;

/** A buyer with the given cart lines. */
async function buyerWithCart(lines: { productId: number; quantity: number }[]) {
  const buyer = await userWithToken(ctx);
  for (const line of lines) await ctx.http().post('/api/v1/cart/items').set(bearer(buyer.token)).send(line).expect(200);
  return buyer;
}

const pickup = (overrides: Record<string, unknown> = {}) => ({
  branchId: branchA,
  fulfilmentType: 'PICKUP',
  slot: 'Mon 14:00-16:00',
  contactName: 'Aline Uwase',
  contactPhone: '0781234567',
  ...overrides,
});
const momo = (pin = '1234') => ({ provider: 'MTN_MOMO', payerPhone: '0781234567', pin });

describe('checkout', () => {
  it('prices from the database, adds the delivery fee, sets the 30% deposit rounded up and empties the cart', async () => {
    const a = await product(2333, 10);
    const buyer = await buyerWithCart([{ productId: a.id, quantity: 3 }]);
    const address = (await ctx.http().post('/api/v1/me/addresses').set(bearer(buyer.token))
      .send({ label: 'Home', street: 'KG 11 Ave', district: 'Gasabo', instructions: 'Blue gate' }).expect(201)).body.data;

    const res = await ctx.http().post('/api/v1/orders').set(bearer(buyer.token))
      .send(pickup({ fulfilmentType: 'DELIVERY', addressId: address.id })).expect(201);
    const order = res.body.data;
    expect(order.orderNumber).toMatch(/^SMB-\d{8}-[A-Z0-9]{5}$/);
    expect(order).toMatchObject({
      status: 'PENDING_PAYMENT',
      subtotal: 6999,
      deliveryFee: 1000,
      total: 7999,
      depositAmount: 2400, // 30% of 7,999 = 2,399.7, rounded up
      balanceDue: 5599,
      deliveryAddress: 'KG 11 Ave, Gasabo, Kigali (Blue gate)',
    });
    expect(order.items).toEqual([expect.objectContaining({ productId: a.id, unitPrice: 2333, quantity: 3, lineTotal: 6999 })]);
    expect(order.statusHistory).toEqual([expect.objectContaining({ fromStatus: null, toStatus: 'PENDING_PAYMENT' })]);
    // Stock is not taken yet, and the cart is empty.
    expect(await stockOf(a.id)).toBe(10);
    expect((await ctx.http().get('/api/v1/cart').set(bearer(buyer.token))).body.data.items).toEqual([]);
  });

  it('pickup has no delivery fee; an empty cart is refused', async () => {
    const a = await product(1000, 10);
    const buyer = await buyerWithCart([{ productId: a.id, quantity: 1 }]);
    const res = await ctx.http().post('/api/v1/orders').set(bearer(buyer.token)).send(pickup()).expect(201);
    expect(res.body.data).toMatchObject({ deliveryFee: 0, total: 1000, depositAmount: 300 });
    const empty = await ctx.http().post('/api/v1/orders').set(bearer(buyer.token)).send(pickup()).expect(409);
    expect(empty.body.error.code).toBe('CONFLICT');
  });

  it('delivery needs one of the buyer\'s own addresses', async () => {
    const a = await product(1000, 10);
    const buyer = await buyerWithCart([{ productId: a.id, quantity: 1 }]);
    const other = await userWithToken(ctx);
    const theirs = (await ctx.http().post('/api/v1/me/addresses').set(bearer(other.token)).send({ label: 'X', street: 'Y', district: 'Z' }).expect(201)).body.data;
    await ctx.http().post('/api/v1/orders').set(bearer(buyer.token)).send(pickup({ fulfilmentType: 'DELIVERY' })).expect(400);
    await ctx.http().post('/api/v1/orders').set(bearer(buyer.token)).send(pickup({ fulfilmentType: 'DELIVERY', addressId: theirs.id })).expect(400);
  });

  it('refuses checkout when stock dropped below the cart quantity (409 OUT_OF_STOCK)', async () => {
    const a = await product(1000, 5);
    const buyer = await buyerWithCart([{ productId: a.id, quantity: 4 }]);
    await ctx.http().patch(`/api/v1/inventory/${a.id}`).set(bearer(repA.token)).send({ stockQty: 2 }).expect(200);
    const res = await ctx.http().post('/api/v1/orders').set(bearer(buyer.token)).send(pickup()).expect(409);
    expect(res.body.error).toMatchObject({ code: 'OUT_OF_STOCK', details: { items: [{ productId: a.id, available: 2 }] } });
  });

  it('staff cannot check out (403 order.create)', async () => {
    await ctx.http().post('/api/v1/orders').set(bearer(repA.token)).send(pickup()).expect(403);
  });
});

describe('deposit (simulated mobile money)', () => {
  it('PIN 0000 is declined (422), recorded as FAILED, and the buyer can try again', async () => {
    const a = await product(1000, 10);
    const buyer = await buyerWithCart([{ productId: a.id, quantity: 2 }]);
    const { orderNumber } = (await ctx.http().post('/api/v1/orders').set(bearer(buyer.token)).send(pickup()).expect(201)).body.data;

    const declined = await ctx.http().post(`/api/v1/orders/${orderNumber}/deposit`).set(bearer(buyer.token)).send(momo('0000')).expect(422);
    expect(declined.body.error.code).toBe('PAYMENT_DECLINED');
    expect(await stockOf(a.id)).toBe(10);

    const paid = await ctx.http().post(`/api/v1/orders/${orderNumber}/deposit`).set(bearer(buyer.token)).send(momo()).expect(200);
    expect(paid.body.data.status).toBe('PENDING');
    expect(paid.body.data.payments.map((p: { status: string }) => p.status)).toEqual(['FAILED', 'SUCCESS']);
    // The payer's phone is stored but never sent back.
    expect(JSON.stringify(paid.body)).not.toContain('payerPhone');
    expect(await stockOf(a.id)).toBe(8);

    // Paying twice is refused.
    const again = await ctx.http().post(`/api/v1/orders/${orderNumber}/deposit`).set(bearer(buyer.token)).send(momo()).expect(409);
    expect(again.body.error.code).toBe('INVALID_TRANSITION');
  });

  it('if stock ran out before the deposit, nothing is charged and the order stays unpaid', async () => {
    const a = await product(1000, 3);
    const buyer = await buyerWithCart([{ productId: a.id, quantity: 3 }]);
    const { orderNumber } = (await ctx.http().post('/api/v1/orders').set(bearer(buyer.token)).send(pickup()).expect(201)).body.data;
    await ctx.http().patch(`/api/v1/inventory/${a.id}`).set(bearer(repA.token)).send({ stockQty: 1 }).expect(200);
    const res = await ctx.http().post(`/api/v1/orders/${orderNumber}/deposit`).set(bearer(buyer.token)).send(momo()).expect(409);
    expect(res.body.error.code).toBe('OUT_OF_STOCK');
    const order = (await ctx.http().get(`/api/v1/orders/${orderNumber}`).set(bearer(buyer.token)).expect(200)).body.data;
    expect(order).toMatchObject({ status: 'PENDING_PAYMENT', payments: [] });
    expect(await stockOf(a.id)).toBe(1);
  });

  it('rejects a malformed PIN or order number (400)', async () => {
    await ctx.http().post('/api/v1/orders/SMB-20261216-ABCDE/deposit').set(bearer(admin.token)).send(momo('12')).expect(400);
    await ctx.http().get('/api/v1/orders/not-an-order').set(bearer(admin.token)).expect(400);
  });
});

describe('order lifecycle and visibility', () => {
  it('runs PENDING -> CONFIRMED -> PREPARING -> READY -> balance -> COMPLETED', async () => {
    const a = await product(5000, 10);
    const buyer = await buyerWithCart([{ productId: a.id, quantity: 1 }]);
    const { orderNumber } = (await ctx.http().post('/api/v1/orders').set(bearer(buyer.token)).send(pickup()).expect(201)).body.data;
    const url = `/api/v1/orders/${orderNumber}`;

    // Staff cannot move an unpaid order.
    await ctx.http().post(`${url}/status`).set(bearer(repA.token)).send({ toStatus: 'CONFIRMED' }).expect(409);
    await ctx.http().post(`${url}/deposit`).set(bearer(buyer.token)).send(momo()).expect(200);

    // Skipping a step is refused.
    const skip = await ctx.http().post(`${url}/status`).set(bearer(repA.token)).send({ toStatus: 'READY' }).expect(409);
    expect(skip.body.error).toMatchObject({ code: 'INVALID_TRANSITION', details: { from: 'PENDING', allowed: 'CONFIRMED' } });

    for (const toStatus of ['CONFIRMED', 'PREPARING', 'READY']) {
      await ctx.http().post(`${url}/status`).set(bearer(repA.token)).send({ toStatus, note: `to ${toStatus}` }).expect(200);
    }
    // COMPLETED needs the balance first.
    await ctx.http().post(`${url}/status`).set(bearer(repA.token)).send({ toStatus: 'COMPLETED' }).expect(409);
    const balance = await ctx.http().post(`${url}/balance`).set(bearer(repA.token)).send({ provider: 'CASH' }).expect(200);
    expect(balance.body.data.payments.at(-1)).toMatchObject({ kind: 'BALANCE', provider: 'CASH', status: 'SUCCESS', amount: 3500 });
    await ctx.http().post(`${url}/balance`).set(bearer(repA.token)).send({ provider: 'CASH' }).expect(409);

    const done = await ctx.http().post(`${url}/status`).set(bearer(repA.token)).send({ toStatus: 'COMPLETED' }).expect(200);
    expect(done.body.data.status).toBe('COMPLETED');
    expect(done.body.data.statusHistory.map((h: { toStatus: string }) => h.toStatus)).toEqual([
      'PENDING_PAYMENT', 'PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED',
    ]);
    expect(done.body.data.statusHistory[2].changedBy.role).toBe('BRANCH_REP');
    // And never backwards.
    await ctx.http().post(`${url}/status`).set(bearer(repA.token)).send({ toStatus: 'CONFIRMED' }).expect(409);
  });

  it('hides orders from other buyers and other branches (404), buyers cannot move status (403)', async () => {
    const a = await product(1000, 10);
    const buyer = await buyerWithCart([{ productId: a.id, quantity: 1 }]);
    const { orderNumber } = (await ctx.http().post('/api/v1/orders').set(bearer(buyer.token)).send(pickup()).expect(201)).body.data;
    const stranger = await userWithToken(ctx);
    await ctx.http().get(`/api/v1/orders/${orderNumber}`).set(bearer(stranger.token)).expect(404);
    await ctx.http().get(`/api/v1/orders/${orderNumber}`).set(bearer(repB.token)).expect(404);
    await ctx.http().get(`/api/v1/orders/${orderNumber}`).set(bearer(repA.token)).expect(200);
    await ctx.http().get(`/api/v1/orders/${orderNumber}`).set(bearer(admin.token)).expect(200);
    await ctx.http().post(`/api/v1/orders/${orderNumber}/status`).set(bearer(buyer.token)).send({ toStatus: 'CONFIRMED' }).expect(403);
    await ctx.http().post(`/api/v1/orders/${orderNumber}/deposit`).set(bearer(stranger.token)).send(momo()).expect(404);

    const mine = await ctx.http().get('/api/v1/orders').set(bearer(buyer.token)).expect(200);
    expect(mine.body.data.items.map((o: { orderNumber: string }) => o.orderNumber)).toEqual([orderNumber]);
    const repBList = await ctx.http().get(`/api/v1/orders?branchId=${branchA}&pageSize=100`).set(bearer(repB.token)).expect(200);
    expect(repBList.body.data.items.every((o: { branch: { id: number } }) => o.branch.id === branchB)).toBe(true);
    const adminList = await ctx.http().get(`/api/v1/orders?branchId=${branchA}&status=PENDING_PAYMENT`).set(bearer(admin.token)).expect(200);
    expect(adminList.body.data.items.every((o: { branch: { id: number }; status: string }) => o.branch.id === branchA && o.status === 'PENDING_PAYMENT')).toBe(true);
  });
});

describe('cancelling', () => {
  it('a buyer cancels a paid order and the stock comes back', async () => {
    const a = await product(1000, 10);
    const buyer = await buyerWithCart([{ productId: a.id, quantity: 4 }]);
    const { orderNumber } = (await ctx.http().post('/api/v1/orders').set(bearer(buyer.token)).send(pickup()).expect(201)).body.data;
    await ctx.http().post(`/api/v1/orders/${orderNumber}/deposit`).set(bearer(buyer.token)).send(momo()).expect(200);
    expect(await stockOf(a.id)).toBe(6);
    const res = await ctx.http().post(`/api/v1/orders/${orderNumber}/cancel`).set(bearer(buyer.token)).send({ note: 'Changed my mind' }).expect(200);
    expect(res.body.data.status).toBe('CANCELLED');
    expect(await stockOf(a.id)).toBe(10);
    await ctx.http().post(`/api/v1/orders/${orderNumber}/cancel`).set(bearer(buyer.token)).send({}).expect(409);
  });

  it('an unpaid order is cancelled without touching stock', async () => {
    const a = await product(1000, 10);
    const buyer = await buyerWithCart([{ productId: a.id, quantity: 2 }]);
    const { orderNumber } = (await ctx.http().post('/api/v1/orders').set(bearer(buyer.token)).send(pickup()).expect(201)).body.data;
    await ctx.http().post(`/api/v1/orders/${orderNumber}/cancel`).set(bearer(buyer.token)).send({}).expect(200);
    expect(await stockOf(a.id)).toBe(10);
  });

  it('after CONFIRMED only staff can cancel', async () => {
    const a = await product(1000, 10);
    const buyer = await buyerWithCart([{ productId: a.id, quantity: 1 }]);
    const { orderNumber } = (await ctx.http().post('/api/v1/orders').set(bearer(buyer.token)).send(pickup()).expect(201)).body.data;
    await ctx.http().post(`/api/v1/orders/${orderNumber}/deposit`).set(bearer(buyer.token)).send(momo()).expect(200);
    await ctx.http().post(`/api/v1/orders/${orderNumber}/status`).set(bearer(repA.token)).send({ toStatus: 'CONFIRMED' }).expect(200);
    await ctx.http().post(`/api/v1/orders/${orderNumber}/cancel`).set(bearer(buyer.token)).send({}).expect(409);
    await ctx.http().post(`/api/v1/orders/${orderNumber}/cancel`).set(bearer(repB.token)).send({}).expect(404);
    await ctx.http().post(`/api/v1/orders/${orderNumber}/cancel`).set(bearer(repA.token)).send({ note: 'Out of bags' }).expect(200);
    expect(await stockOf(a.id)).toBe(10);
  });
});

describe('dashboard', () => {
  it('reps see their own branch; admins can see all or pick a branch; buyers are refused', async () => {
    const repSummary = await ctx.http().get(`/api/v1/dashboard/summary?branchId=${branchB}`).set(bearer(repA.token)).expect(200);
    expect(repSummary.body.data.branchId).toBe(branchA);
    expect(repSummary.body.data.completedSales).toBeGreaterThanOrEqual(5000);
    const all = await ctx.http().get('/api/v1/dashboard/summary').set(bearer(admin.token)).expect(200);
    expect(all.body.data.branchId).toBeNull();
    expect(all.body.data.orderCount).toBeGreaterThanOrEqual(repSummary.body.data.orderCount);
    const future = await ctx.http().get('/api/v1/dashboard/summary?from=2099-01-01').set(bearer(admin.token)).expect(200);
    expect(future.body.data).toMatchObject({ orderCount: 0, completedSales: 0, depositsCollected: 0 });
    const buyer = await userWithToken(ctx);
    await ctx.http().get('/api/v1/dashboard/summary').set(bearer(buyer.token)).expect(403);
  });
});
