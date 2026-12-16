// Admin account management: list, create staff, change role, suspend.
import { bearer, createTestApp, PASSWORD, uniquePhone, userWithToken } from './helpers.js';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let admin: { token: string; user: { id: number } };
let branchId: number;

beforeAll(async () => {
  ctx = await createTestApp();
  admin = await userWithToken(ctx, 'ADMIN');
  branchId = (await ctx.prisma.branch.findFirstOrThrow({ where: { isActive: true } })).id;
});
afterAll(async () => {
  await ctx.app.close();
});

describe('users (admin)', () => {
  it('lists and searches users; non-admins are refused', async () => {
    const buyer = await userWithToken(ctx);
    const res = await ctx.http().get(`/api/v1/users?q=${buyer.phone}&role=BUYER`).set(bearer(admin.token)).expect(200);
    expect(res.body.data.items.map((u: { id: number }) => u.id)).toEqual([buyer.user.id]);
    const forbidden = await ctx.http().get('/api/v1/users').set(bearer(buyer.token)).expect(403);
    expect(forbidden.body.error.details).toEqual({ permission: 'user.read' });
  });

  it('creates a branch rep (needs a branch) and an admin (no branch); the rep can log in', async () => {
    const phone = uniquePhone();
    const rep = await ctx.http().post('/api/v1/users/staff').set(bearer(admin.token))
      .send({ phone, password: PASSWORD, fullName: 'Rep One', role: 'BRANCH_REP', branchId }).expect(201);
    expect(rep.body.data).toMatchObject({ role: 'BRANCH_REP', branch: { id: branchId } });
    await ctx.http().post('/api/v1/auth/login').send({ phone, password: PASSWORD }).expect(200);

    await ctx.http().post('/api/v1/users/staff').set(bearer(admin.token))
      .send({ phone: uniquePhone(), password: PASSWORD, fullName: 'No Branch', role: 'BRANCH_REP' }).expect(400);
    await ctx.http().post('/api/v1/users/staff').set(bearer(admin.token))
      .send({ phone: uniquePhone(), password: PASSWORD, fullName: 'Admin With Branch', role: 'ADMIN', branchId }).expect(400);
    await ctx.http().post('/api/v1/users/staff').set(bearer(admin.token))
      .send({ phone, password: PASSWORD, fullName: 'Duplicate', role: 'ADMIN' }).expect(409);
    // BUYER is not a staff role.
    await ctx.http().post('/api/v1/users/staff').set(bearer(admin.token))
      .send({ phone: uniquePhone(), password: PASSWORD, fullName: 'Buyer', role: 'BUYER' }).expect(400);
  });

  it('changes a role; a role change takes effect on the next request', async () => {
    const buyer = await userWithToken(ctx);
    await ctx.http().get('/api/v1/dashboard/summary').set(bearer(buyer.token)).expect(403);
    const res = await ctx.http().patch(`/api/v1/users/${buyer.user.id}/role`).set(bearer(admin.token)).send({ role: 'BRANCH_REP', branchId }).expect(200);
    expect(res.body.data.role).toBe('BRANCH_REP');
    // Same access token, new permissions: the guard reads the role from the database.
    await ctx.http().get('/api/v1/dashboard/summary').set(bearer(buyer.token)).expect(200);
    await ctx.http().patch(`/api/v1/users/${buyer.user.id}/role`).set(bearer(admin.token)).send({ role: 'BUYER', branchId }).expect(400);
    await ctx.http().patch('/api/v1/users/999999/role').set(bearer(admin.token)).send({ role: 'BUYER' }).expect(404);
  });

  it('suspends and reactivates; a suspended user is logged out and cannot shop', async () => {
    const buyer = await userWithToken(ctx);
    await ctx.http().patch(`/api/v1/users/${buyer.user.id}/status`).set(bearer(admin.token)).send({ status: 'SUSPENDED', reason: 'Fraud check' }).expect(200);
    await ctx.http().post('/api/v1/auth/refresh').send({ refreshToken: buyer.refreshToken }).expect(401);
    const refused = await ctx.http().get('/api/v1/cart').set(bearer(buyer.token)).expect(403);
    expect(refused.body.error.message).toMatch(/suspended/);
    await ctx.http().get('/api/v1/orders').set(bearer(buyer.token)).expect(200);
    await ctx.http().patch(`/api/v1/users/${buyer.user.id}/status`).set(bearer(admin.token)).send({ status: 'ACTIVE' }).expect(200);
    await ctx.http().get('/api/v1/cart').set(bearer(buyer.token)).expect(200);
  });

  it('an admin cannot change their own status', async () => {
    await ctx.http().patch(`/api/v1/users/${admin.user.id}/status`).set(bearer(admin.token)).send({ status: 'SUSPENDED' }).expect(409);
  });

  it('the last active admin cannot be demoted or suspended', async () => {
    const other = await userWithToken(ctx, 'ADMIN');
    // Make `admin` and `other` the only active admins for this test, then put the rest back.
    const rest = await ctx.prisma.user.findMany({
      where: { role: 'ADMIN', status: 'ACTIVE', id: { notIn: [admin.user.id, other.user.id] } },
      select: { id: true },
    });
    await ctx.prisma.user.updateMany({ where: { id: { in: rest.map((u) => u.id) } }, data: { status: 'SUSPENDED' } });
    try {
      // Two admins: demoting one is fine.
      await ctx.http().patch(`/api/v1/users/${other.user.id}/role`).set(bearer(admin.token)).send({ role: 'BUYER' }).expect(200);
      // Promote `other` back, then suspend it: `admin` is now the last active admin.
      await ctx.http().patch(`/api/v1/users/${other.user.id}/role`).set(bearer(admin.token)).send({ role: 'ADMIN' }).expect(200);
      await ctx.http().patch(`/api/v1/users/${other.user.id}/status`).set(bearer(admin.token)).send({ status: 'SUSPENDED' }).expect(200);
      const demote = await ctx.http().patch(`/api/v1/users/${admin.user.id}/role`).set(bearer(admin.token)).send({ role: 'BUYER' }).expect(409);
      expect(demote.body.error.message).toMatch(/last active admin/);
    } finally {
      await ctx.prisma.user.updateMany({ where: { id: { in: rest.map((u) => u.id) } }, data: { status: 'ACTIVE' } });
    }
  });
});
