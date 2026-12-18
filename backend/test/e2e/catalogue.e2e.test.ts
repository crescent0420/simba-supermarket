// Catalogue: products, categories, branches, stock. Reading is public; changes are admin/staff only.
import { bearer, createTestApp, userWithToken } from './helpers.js';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let admin: { token: string };
let buyer: { token: string };
let rep: { token: string };
let categoryId: number;

beforeAll(async () => {
  ctx = await createTestApp();
  admin = await userWithToken(ctx, 'ADMIN');
  buyer = await userWithToken(ctx, 'BUYER');
  const branch = await ctx.prisma.branch.findFirstOrThrow({ where: { isActive: true } });
  rep = await userWithToken(ctx, 'BRANCH_REP', branch.id);
  categoryId = (await ctx.prisma.category.findFirstOrThrow({ where: { isActive: true } })).id;
});
afterAll(async () => {
  await ctx.app.close();
});

const newProduct = (overrides: Record<string, unknown> = {}) => ({
  name: `Test Juice ${Date.now()}`,
  price: 2000,
  categoryId,
  stockQty: 5,
  ...overrides,
});

describe('reading the catalogue (guests welcome)', () => {
  it('lists a page of the seeded products without stock numbers', async () => {
    const res = await ctx.http().get('/api/v1/products?pageSize=5').expect(200);
    expect(res.body.data).toMatchObject({ page: 1, pageSize: 5 });
    expect(res.body.data.total).toBeGreaterThanOrEqual(787); // 789 minus the 2 hidden 1 RWF baskets
    expect(res.body.data.items).toHaveLength(5);
    expect(res.body.data.items[0]).not.toHaveProperty('stockQty');
  });

  it('searches, filters by price and sorts', async () => {
    const res = await ctx.http().get('/api/v1/products?q=milk&minPrice=500&maxPrice=5000&sort=price_asc&pageSize=50').expect(200);
    const items = res.body.data.items as { name: string; price: number }[];
    expect(items.length).toBeGreaterThan(0);
    for (const p of items) {
      expect(p.name.toLowerCase()).toContain('milk');
      expect(p.price).toBeGreaterThanOrEqual(500);
      expect(p.price).toBeLessThanOrEqual(5000);
    }
    expect(items.map((p) => p.price)).toEqual([...items.map((p) => p.price)].sort((a, b) => a - b));
  });

  it('refuses an invalid query (400) and an unknown query parameter', async () => {
    await ctx.http().get('/api/v1/products?pageSize=1000').expect(400);
    await ctx.http().get('/api/v1/products?sort=cheapest').expect(400);
    await ctx.http().get('/api/v1/products?hack=1').expect(400);
  });

  it('gets one product by slug, with up to 8 related products', async () => {
    const first = (await ctx.http().get('/api/v1/products?pageSize=1').expect(200)).body.data.items[0];
    const one = await ctx.http().get(`/api/v1/products/slug/${first.slug}`).expect(200);
    expect(one.body.data.id).toBe(first.id);
    const related = await ctx.http().get(`/api/v1/products/slug/${first.slug}/related`).expect(200);
    expect(related.body.data.length).toBeLessThanOrEqual(8);
    for (const p of related.body.data) expect(p.category.id).toBe(first.category.id);
    await ctx.http().get('/api/v1/products/slug/no-such-product').expect(404);
  });

  it('lists categories with product counts, and branches', async () => {
    const cats = await ctx.http().get('/api/v1/categories').expect(200);
    expect(cats.body.data.length).toBeGreaterThanOrEqual(11);
    expect(cats.body.data[0]).toHaveProperty('productCount');
    const branches = await ctx.http().get('/api/v1/branches').expect(200);
    expect(branches.body.data.length).toBeGreaterThanOrEqual(9);
  });

  it('unknown routes return the error envelope (404 NOT_FOUND)', async () => {
    const res = await ctx.http().get('/api/v1/nothing-here').expect(404);
    expect(res.body).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } });
  });
});

describe('managing products (admin)', () => {
  it('admin creates a product with a unique slug; staff see stock, admin sees isActive', async () => {
    const res = await ctx.http().post('/api/v1/products').set(bearer(admin.token)).send(newProduct({ discountPrice: 1500 })).expect(201);
    expect(res.body.data).toMatchObject({ price: 2000, discountPrice: 1500, currentPrice: 1500, stockQty: 5, isActive: true, inStock: true });
    expect(res.body.data.slug).toMatch(new RegExp(`-${res.body.data.id}$`));
    const asRep = await ctx.http().get(`/api/v1/products/slug/${res.body.data.slug}`).set(bearer(rep.token)).expect(200);
    expect(asRep.body.data.stockQty).toBe(5);
    expect(asRep.body.data).not.toHaveProperty('isActive');
  });

  it('buyers and reps cannot create products (403 product.manage); guests get 401', async () => {
    const res = await ctx.http().post('/api/v1/products').set(bearer(buyer.token)).send(newProduct()).expect(403);
    expect(res.body.error.details).toEqual({ permission: 'product.manage' });
    await ctx.http().post('/api/v1/products').set(bearer(rep.token)).send(newProduct()).expect(403);
    await ctx.http().post('/api/v1/products').send(newProduct()).expect(401);
  });

  it('refuses a discount that is not lower than the price, and an unknown category', async () => {
    const bad = await ctx.http().post('/api/v1/products').set(bearer(admin.token)).send(newProduct({ discountPrice: 2000 })).expect(400);
    expect(bad.body.error.details[0].field).toBe('discountPrice');
    await ctx.http().post('/api/v1/products').set(bearer(admin.token)).send(newProduct({ categoryId: 999999 })).expect(400);
  });

  it('deactivating hides a product from buyers but not from admins; extra fields are ignored', async () => {
    const created = (await ctx.http().post('/api/v1/products').set(bearer(admin.token)).send(newProduct()).expect(201)).body.data;
    const res = await ctx.http().patch(`/api/v1/products/${created.id}`).set(bearer(admin.token)).send({ isActive: false, stockQty: 999, slug: 'hijack' }).expect(200);
    expect(res.body.data).toMatchObject({ isActive: false, stockQty: 5, slug: created.slug });
    await ctx.http().get(`/api/v1/products/slug/${created.slug}`).expect(404);
    await ctx.http().get(`/api/v1/products/slug/${created.slug}`).set(bearer(admin.token)).expect(200);
  });

  it('admins can list hidden products (visibility=hidden|all); for everyone else the parameter is ignored', async () => {
    const name = `Hidden Tea ${Date.now()}`;
    const created = (await ctx.http().post('/api/v1/products').set(bearer(admin.token)).send(newProduct({ name })).expect(201)).body.data;
    await ctx.http().patch(`/api/v1/products/${created.id}`).set(bearer(admin.token)).send({ isActive: false }).expect(200);
    const q = encodeURIComponent(name);

    const hidden = (await ctx.http().get(`/api/v1/products?q=${q}&visibility=hidden`).set(bearer(admin.token)).expect(200)).body.data;
    expect(hidden.items.map((p: { id: number; isActive: boolean }) => [p.id, p.isActive])).toEqual([[created.id, false]]);
    const all = (await ctx.http().get(`/api/v1/products?q=${q}&visibility=all`).set(bearer(admin.token)).expect(200)).body.data;
    expect(all.total).toBe(1);
    const onSale = (await ctx.http().get(`/api/v1/products?q=${q}`).set(bearer(admin.token)).expect(200)).body.data;
    expect(onSale.total).toBe(0);

    // Buyers, reps and guests only ever see products on sale.
    for (const headers of [bearer(buyer.token), bearer(rep.token), {}]) {
      const res = (await ctx.http().get(`/api/v1/products?q=${q}&visibility=hidden`).set(headers).expect(200)).body.data;
      expect(res.total).toBe(0);
    }
    await ctx.http().get('/api/v1/products?visibility=secret').expect(400);
  });

  it('reps and admins set stock; buyers cannot', async () => {
    const created = (await ctx.http().post('/api/v1/products').set(bearer(admin.token)).send(newProduct()).expect(201)).body.data;
    const res = await ctx.http().patch(`/api/v1/inventory/${created.id}`).set(bearer(rep.token)).send({ stockQty: 0 }).expect(200);
    expect(res.body.data).toMatchObject({ stockQty: 0, inStock: false });
    await ctx.http().patch(`/api/v1/inventory/${created.id}`).set(bearer(buyer.token)).send({ stockQty: 3 }).expect(403);
    await ctx.http().patch(`/api/v1/inventory/${created.id}`).set(bearer(rep.token)).send({ stockQty: -1 }).expect(400);
    await ctx.http().patch('/api/v1/inventory/999999').set(bearer(rep.token)).send({ stockQty: 1 }).expect(404);
  });
});

describe('managing categories and branches (admin)', () => {
  it('creates, renames and protects categories', async () => {
    const name = `Test Category ${Date.now()}`;
    const parent = (await ctx.http().post('/api/v1/categories').set(bearer(admin.token)).send({ name }).expect(201)).body.data;
    await ctx.http().post('/api/v1/categories').set(bearer(admin.token)).send({ name }).expect(409);
    const child = (await ctx.http().post('/api/v1/categories').set(bearer(admin.token)).send({ name: `${name} child`, parentId: parent.id }).expect(201)).body.data;
    // A category cannot be moved under its own child.
    await ctx.http().patch(`/api/v1/categories/${parent.id}`).set(bearer(admin.token)).send({ parentId: child.id }).expect(400);
    // A category with active products cannot be switched off.
    await ctx.http().post('/api/v1/products').set(bearer(admin.token)).send(newProduct({ categoryId: child.id })).expect(201);
    await ctx.http().patch(`/api/v1/categories/${child.id}`).set(bearer(admin.token)).send({ isActive: false }).expect(409);
    const renamed = await ctx.http().patch(`/api/v1/categories/${parent.id}`).set(bearer(admin.token)).send({ name: `${name} renamed` }).expect(200);
    expect(renamed.body.data.slug).toContain('renamed');
    await ctx.http().post('/api/v1/categories').set(bearer(rep.token)).send({ name: 'Nope' }).expect(403);
  });

  it('creates and deactivates a branch; inactive branches are hidden from the public list', async () => {
    const name = `Test Branch ${Date.now()}`;
    const branch = (await ctx.http().post('/api/v1/branches').set(bearer(admin.token)).send({ name, district: 'Gasabo', address: 'KG 1 Ave', phone: '0788000000' }).expect(201)).body.data;
    await ctx.http().post('/api/v1/branches').set(bearer(admin.token)).send({ name, district: 'Gasabo', address: 'x' }).expect(409);
    await ctx.http().patch(`/api/v1/branches/${branch.id}`).set(bearer(admin.token)).send({ isActive: false }).expect(200);
    const list = await ctx.http().get('/api/v1/branches').expect(200);
    expect(list.body.data.map((b: { id: number }) => b.id)).not.toContain(branch.id);
    await ctx.http().patch(`/api/v1/branches/${branch.id}`).set(bearer(buyer.token)).send({ isActive: true }).expect(403);
    await ctx.http().patch('/api/v1/branches/999999').set(bearer(admin.token)).send({ isActive: true }).expect(404);
  });
});
