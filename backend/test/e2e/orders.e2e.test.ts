// Orders: checkout -> deposit -> staff status steps -> balance -> completed, plus cancel and the dashboard.
import { bearer, createTestApp, userWithToken } from './helpers.js';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let admin: { token: string };
let branchA: number;
let branchB: number;
let repA: { token: string };
let repB: { token: string };
let categoryId: number;
let central: { id: number; latitude: number; longitude: number };

beforeAll(async () => {
  ctx = await createTestApp();
  admin = await userWithToken(ctx, 'ADMIN');
  const branches = await ctx.prisma.branch.findMany({ where: { isActive: true }, orderBy: { id: 'asc' }, take: 2 });
  [branchA, branchB] = branches.map((b) => b.id);
  repA = await userWithToken(ctx, 'BRANCH_REP', branchA);
  repB = await userWithToken(ctx, 'BRANCH_REP', branchB);
  categoryId = (await ctx.prisma.category.findFirstOrThrow({ where: { isActive: true } })).id;
  const kc = await ctx.prisma.branch.findUniqueOrThrow({ where: { slug: 'kigali-central' } });
  central = { id: kc.id, latitude: kc.latitude!, longitude: kc.longitude! };
});

/** A map pin `km` kilometres due north of Simba Kigali Central (1 degree of latitude = 111.195 km). */
const kmNorthOfCentral = (km: number) => ({
  latitude: Number((central.latitude + km / 111.195).toFixed(6)),
  longitude: central.longitude,
});

async function pinnedAddress(token: string, km: number) {
  const res = await ctx.http().post('/api/v1/me/addresses').set(bearer(token))
    .send({ label: `${km} km`, street: 'KG 7 Ave', district: 'Gasabo', ...kmNorthOfCentral(km) }).expect(201);
  return res.body.data.id as number;
}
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
  it('prices from the database, adds the distance-based delivery fee, sets the 30% deposit rounded up and empties the cart', async () => {
    const a = await product(2333, 10);
    const buyer = await buyerWithCart([{ productId: a.id, quantity: 3 }]);
    // A pin 3 km north of Kigali Central: 3 km x 1.3 = 3.9 km by road -> 800 + 2 x 150 = 1,100 RWF.
    const address = (await ctx.http().post('/api/v1/me/addresses').set(bearer(buyer.token))
      .send({ label: 'Home', street: 'KG 11 Ave', district: 'Gasabo', instructions: 'Blue gate', ...kmNorthOfCentral(3) }).expect(201)).body.data;
    expect(address).toMatchObject(kmNorthOfCentral(3));

    const body = pickup({ branchId: central.id, fulfilmentType: 'DELIVERY', addressId: address.id });
    const quote = (await ctx.http().post('/api/v1/checkout/quote').set(bearer(buyer.token)).send(body).expect(200)).body.data;
    expect(quote).toEqual({
      itemCount: 3,
      subtotal: 6999,
      deliveryFee: 1100,
      smallOrderFee: 0,
      total: 8099,
      depositAmount: 2430, // 30% of 8,099 = 2,429.7, rounded up
      balanceDue: 5669,
      distanceMeters: expect.any(Number),
      freeDelivery: false,
      freeDeliveryThreshold: 30000,
    });
    expect(quote.distanceMeters).toBeGreaterThan(3850);
    expect(quote.distanceMeters).toBeLessThan(3950);

    const res = await ctx.http().post('/api/v1/orders').set(bearer(buyer.token)).send(body).expect(201);
    const order = res.body.data;
    expect(order.orderNumber).toMatch(/^SMB-\d{8}-[A-Z0-9]{5}$/);
    // The order charges exactly what the quote showed.
    expect(order).toMatchObject({
      status: 'PENDING_PAYMENT',
      subtotal: quote.subtotal,
      deliveryFee: quote.deliveryFee,
      smallOrderFee: quote.smallOrderFee,
      distanceMeters: quote.distanceMeters,
      total: quote.total,
      depositAmount: quote.depositAmount,
      balanceDue: quote.balanceDue,
      deliveryAddress: 'KG 11 Ave, Gasabo, Kigali (Blue gate)',
    });
    expect(order.items).toEqual([expect.objectContaining({ productId: a.id, unitPrice: 2333, quantity: 3, lineTotal: 6999 })]);
    expect(order.statusHistory).toEqual([expect.objectContaining({ fromStatus: null, toStatus: 'PENDING_PAYMENT' })]);
    // Stock is not taken yet, and the cart is empty.
    expect(await stockOf(a.id)).toBe(10);
    expect((await ctx.http().get('/api/v1/cart').set(bearer(buyer.token))).body.data.items).toEqual([]);
  });

  it('adds the 500 RWF small-order fee under 5,000 RWF and makes delivery free from 30,000 RWF', async () => {
    const cheap = await product(3000, 10);
    const small = await buyerWithCart([{ productId: cheap.id, quantity: 1 }]);
    const smallAddress = await pinnedAddress(small.token, 1);
    const smallQuote = (await ctx.http().post('/api/v1/checkout/quote').set(bearer(small.token))
      .send({ branchId: central.id, fulfilmentType: 'DELIVERY', addressId: smallAddress }).expect(200)).body.data;
    // 1 km x 1.3 = 1.3 km: inside the first 2 km.
    expect(smallQuote).toMatchObject({ subtotal: 3000, deliveryFee: 800, smallOrderFee: 500, total: 4300, depositAmount: 1290 });

    const big = await product(15000, 10);
    const large = await buyerWithCart([{ productId: big.id, quantity: 2 }]);
    const farAddress = await pinnedAddress(large.token, 10);
    const largeQuote = (await ctx.http().post('/api/v1/checkout/quote').set(bearer(large.token))
      .send({ branchId: central.id, fulfilmentType: 'DELIVERY', addressId: farAddress }).expect(200)).body.data;
    expect(largeQuote).toMatchObject({ subtotal: 30000, deliveryFee: 0, smallOrderFee: 0, total: 30000, freeDelivery: true });

    // Pickup never has fees, even for a small basket.
    const pickupQuote = (await ctx.http().post('/api/v1/checkout/quote').set(bearer(small.token))
      .send({ branchId: central.id, fulfilmentType: 'PICKUP' }).expect(200)).body.data;
    expect(pickupQuote).toMatchObject({ deliveryFee: 0, smallOrderFee: 0, total: 3000, distanceMeters: null });
  });

  it('refuses delivery that is too far, to an address without a pin, or from a branch without a location', async () => {
    const a = await product(6000, 10);
    const buyer = await buyerWithCart([{ productId: a.id, quantity: 1 }]);
    // 12 km straight = 15.6 km by road: over the 15 km limit.
    const tooFar = await pinnedAddress(buyer.token, 12);
    const far = await ctx.http().post('/api/v1/checkout/quote').set(bearer(buyer.token))
      .send({ branchId: central.id, fulfilmentType: 'DELIVERY', addressId: tooFar }).expect(409);
    expect(far.body.error).toMatchObject({ code: 'CONFLICT', details: { maxKm: 15 } });
    await ctx.http().post('/api/v1/orders').set(bearer(buyer.token))
      .send(pickup({ branchId: central.id, fulfilmentType: 'DELIVERY', addressId: tooFar })).expect(409);

    const noPin = (await ctx.http().post('/api/v1/me/addresses').set(bearer(buyer.token)).send({ label: 'Old', street: 'KN 1 Rd', district: 'Nyarugenge' }).expect(201)).body.data;
    const pinMissing = await ctx.http().post('/api/v1/checkout/quote').set(bearer(buyer.token))
      .send({ branchId: central.id, fulfilmentType: 'DELIVERY', addressId: noPin.id }).expect(400);
    expect(pinMissing.body.error.details[0].field).toBe('addressId');

    const unmapped = (await ctx.http().post('/api/v1/branches').set(bearer(admin.token))
      .send({ name: `Unmapped Branch ${Date.now()}`, district: 'Gasabo', address: 'KG 2 Ave' }).expect(201)).body.data;
    expect(unmapped).toMatchObject({ latitude: null, longitude: null });
    const near = await pinnedAddress(buyer.token, 1);
    await ctx.http().post('/api/v1/checkout/quote').set(bearer(buyer.token))
      .send({ branchId: unmapped.id, fulfilmentType: 'DELIVERY', addressId: near }).expect(409);
  });

  it('a map pin needs both latitude and longitude, inside valid ranges', async () => {
    const buyer = await userWithToken(ctx);
    const half = await ctx.http().post('/api/v1/me/addresses').set(bearer(buyer.token)).send({ label: 'X', street: 'Y', district: 'Z', latitude: -1.95 }).expect(400);
    expect(half.body.error.details[0].field).toBe('longitude');
    await ctx.http().post('/api/v1/me/addresses').set(bearer(buyer.token)).send({ label: 'X', street: 'Y', district: 'Z', latitude: -95, longitude: 30 }).expect(400);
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

describe('unpaid orders expire', () => {
  // The payment window is a setting (PAYMENT_WINDOW_MINUTES, 30 by default).
  const longAgo = () => new Date(Date.now() - 31 * 60 * 1000);

  async function unpaidOrder(createdAt?: Date) {
    const a = await product(1000, 10);
    const buyer = await buyerWithCart([{ productId: a.id, quantity: 2 }]);
    const { orderNumber } = (await ctx.http().post('/api/v1/orders').set(bearer(buyer.token)).send(pickup()).expect(201)).body.data;
    if (createdAt) await ctx.prisma.order.update({ where: { orderNumber }, data: { createdAt } });
    return { a, buyer, orderNumber: orderNumber as string };
  }

  it('the sweep cancels orders left unpaid past the window, and only those', async () => {
    const old = await unpaidOrder(longAgo());
    const fresh = await unpaidOrder();
    const paidOld = await unpaidOrder();
    await ctx.http().post(`/api/v1/orders/${paidOld.orderNumber}/deposit`).set(bearer(paidOld.buyer.token)).send(momo()).expect(200);
    await ctx.prisma.order.update({ where: { orderNumber: paidOld.orderNumber }, data: { createdAt: longAgo() } });

    const { OrdersService } = await import('../../src/orders/orders.service.js');
    const expired = await ctx.app.get(OrdersService).expireUnpaid();
    expect(expired).toBeGreaterThanOrEqual(1);

    const order = (await ctx.http().get(`/api/v1/orders/${old.orderNumber}`).set(bearer(old.buyer.token)).expect(200)).body.data;
    expect(order.status).toBe('CANCELLED');
    expect(order.statusHistory.at(-1)).toMatchObject({ fromStatus: 'PENDING_PAYMENT', toStatus: 'CANCELLED', note: 'Deposit not paid within 30 minutes (automatic)' });
    expect(await stockOf(old.a.id)).toBe(10); // stock was never taken
    expect((await ctx.prisma.order.findUniqueOrThrow({ where: { orderNumber: fresh.orderNumber } })).status).toBe('PENDING_PAYMENT');
    expect((await ctx.prisma.order.findUniqueOrThrow({ where: { orderNumber: paidOld.orderNumber } })).status).toBe('PENDING');
  });

  it('paying after the window is refused (409) and cancels the order, even before the sweep runs', async () => {
    const old = await unpaidOrder(longAgo());
    const res = await ctx.http().post(`/api/v1/orders/${old.orderNumber}/deposit`).set(bearer(old.buyer.token)).send(momo()).expect(409);
    expect(res.body.error).toMatchObject({ code: 'INVALID_TRANSITION', message: 'This order expired because the deposit was not paid within 30 minutes. Please order again.' });
    expect((await ctx.prisma.order.findUniqueOrThrow({ where: { orderNumber: old.orderNumber } })).status).toBe('CANCELLED');
    expect(await ctx.prisma.payment.count({ where: { order: { orderNumber: old.orderNumber } } })).toBe(0);
    expect(await stockOf(old.a.id)).toBe(10);
  });
});
