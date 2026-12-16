// Cart and wishlist: buyers only, always priced from the database.
import { bearer, createTestApp, userWithToken } from './helpers.js';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let admin: { token: string };
let categoryId: number;

beforeAll(async () => {
  ctx = await createTestApp();
  admin = await userWithToken(ctx, 'ADMIN');
  categoryId = (await ctx.prisma.category.findFirstOrThrow({ where: { isActive: true } })).id;
});
afterAll(async () => {
  await ctx.app.close();
});

/** A fresh product with a known price and stock, so totals are predictable. */
async function product(price: number, stockQty: number, discountPrice?: number) {
  const res = await ctx.http().post('/api/v1/products').set(bearer(admin.token))
    .send({ name: `Cart Test ${Date.now()}`, price, stockQty, categoryId, ...(discountPrice && { discountPrice }) }).expect(201);
  return res.body.data as { id: number; slug: string };
}

describe('cart', () => {
  it('adds, adds again, changes quantity and removes, with totals from current prices', async () => {
    const buyer = await userWithToken(ctx);
    const rice = await product(3000, 10, 2500);
    const soap = await product(800, 10);
    await ctx.http().post('/api/v1/cart/items').set(bearer(buyer.token)).send({ productId: rice.id, quantity: 2 }).expect(200);
    await ctx.http().post('/api/v1/cart/items').set(bearer(buyer.token)).send({ productId: rice.id, quantity: 1 }).expect(200);
    const res = await ctx.http().post('/api/v1/cart/items').set(bearer(buyer.token)).send({ productId: soap.id, quantity: 4 }).expect(200);
    expect(res.body.data).toMatchObject({ itemCount: 7, subtotal: 3 * 2500 + 4 * 800 });

    // A price change shows up in the cart at once.
    await ctx.http().patch(`/api/v1/products/${soap.id}`).set(bearer(admin.token)).send({ price: 1000 }).expect(200);
    const afterPrice = await ctx.http().get('/api/v1/cart').set(bearer(buyer.token)).expect(200);
    expect(afterPrice.body.data.subtotal).toBe(3 * 2500 + 4 * 1000);

    const updated = await ctx.http().patch(`/api/v1/cart/items/${rice.id}`).set(bearer(buyer.token)).send({ quantity: 1 }).expect(200);
    expect(updated.body.data.itemCount).toBe(5);
    const removed = await ctx.http().delete(`/api/v1/cart/items/${soap.id}`).set(bearer(buyer.token)).expect(200);
    expect(removed.body.data).toMatchObject({ itemCount: 1, subtotal: 2500 });
    await ctx.http().delete(`/api/v1/cart/items/${soap.id}`).set(bearer(buyer.token)).expect(404);
  });

  it('refuses more than the stock (409 OUT_OF_STOCK) and unknown products (404)', async () => {
    const buyer = await userWithToken(ctx);
    const few = await product(500, 2);
    const res = await ctx.http().post('/api/v1/cart/items').set(bearer(buyer.token)).send({ productId: few.id, quantity: 3 }).expect(409);
    expect(res.body.error).toMatchObject({ code: 'OUT_OF_STOCK', details: { available: 2 } });
    await ctx.http().post('/api/v1/cart/items').set(bearer(buyer.token)).send({ productId: 999999, quantity: 1 }).expect(404);
    await ctx.http().post('/api/v1/cart/items').set(bearer(buyer.token)).send({ productId: few.id, quantity: 0 }).expect(400);
  });

  it('merges a guest cart: skips unknown or sold-out products and caps at stock', async () => {
    const buyer = await userWithToken(ctx);
    const plenty = await product(1000, 50);
    const three = await product(1000, 3);
    const soldOut = await product(1000, 0);
    await ctx.http().post('/api/v1/cart/items').set(bearer(buyer.token)).send({ productId: plenty.id, quantity: 1 }).expect(200);
    const res = await ctx.http().post('/api/v1/cart/merge').set(bearer(buyer.token)).send({
      items: [
        { productId: plenty.id, quantity: 2 },
        { productId: three.id, quantity: 9 },
        { productId: soldOut.id, quantity: 1 },
        { productId: 999999, quantity: 1 },
      ],
    }).expect(200);
    expect(res.body.data.skipped).toEqual([soldOut.id, 999999]);
    const quantities = Object.fromEntries(res.body.data.items.map((l: { product: { id: number }; quantity: number }) => [l.product.id, l.quantity]));
    expect(quantities).toEqual({ [plenty.id]: 3, [three.id]: 3 });
  });

  it('only buyers have a cart: staff get 403, guests 401', async () => {
    const rep = await userWithToken(ctx, 'ADMIN');
    await ctx.http().get('/api/v1/cart').set(bearer(rep.token)).expect(403);
    await ctx.http().get('/api/v1/cart').expect(401);
  });
});

describe('wishlist', () => {
  it('saves twice harmlessly, lists and removes', async () => {
    const buyer = await userWithToken(ctx);
    const p = await product(1200, 5);
    await ctx.http().put(`/api/v1/wishlist/${p.id}`).set(bearer(buyer.token)).expect(204);
    await ctx.http().put(`/api/v1/wishlist/${p.id}`).set(bearer(buyer.token)).expect(204);
    const list = await ctx.http().get('/api/v1/wishlist').set(bearer(buyer.token)).expect(200);
    expect(list.body.data.map((x: { id: number }) => x.id)).toEqual([p.id]);
    await ctx.http().delete(`/api/v1/wishlist/${p.id}`).set(bearer(buyer.token)).expect(204);
    expect((await ctx.http().get('/api/v1/wishlist').set(bearer(buyer.token)).expect(200)).body.data).toEqual([]);
    await ctx.http().put('/api/v1/wishlist/999999').set(bearer(buyer.token)).expect(404);
  });
});
