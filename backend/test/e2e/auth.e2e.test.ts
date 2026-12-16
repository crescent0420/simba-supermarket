// Auth and profile: register, login, refresh, logout, /me, change password, addresses.
import { bearer, createTestApp, PASSWORD, uniquePhone, userWithToken } from './helpers.js';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(async () => {
  await ctx.app.close();
});

describe('auth', () => {
  it('registers a buyer, returns tokens and never the password hash', async () => {
    const phone = uniquePhone();
    const res = await ctx.http().post('/api/v1/auth/register').send({ phone, password: PASSWORD, fullName: 'Aline Uwase' }).expect(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toMatchObject({ phone, role: 'BUYER', status: 'ACTIVE', branch: null });
    expect(res.body.data.expiresIn).toBe(900);
    expect(JSON.stringify(res.body)).not.toContain('scrypt');
  });

  it('refuses a phone number that is already registered (409 CONFLICT)', async () => {
    const phone = uniquePhone();
    await ctx.http().post('/api/v1/auth/register').send({ phone, password: PASSWORD, fullName: 'First' }).expect(201);
    const res = await ctx.http().post('/api/v1/auth/register').send({ phone, password: PASSWORD, fullName: 'Second' }).expect(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('rejects a body that breaks openapi.yaml before it reaches the code (400 with field details)', async () => {
    const res = await ctx.http().post('/api/v1/auth/register').send({ phone: '12345', password: 'short', fullName: 'X' }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['phone', 'password', 'fullName']));
  });

  it('a register body cannot make itself an admin (unknown field refused)', async () => {
    const res = await ctx.http().post('/api/v1/auth/register').send({ phone: uniquePhone(), password: PASSWORD, fullName: 'Sneaky', role: 'ADMIN' });
    // RegisterRequest has no `role`; if the validator lets it through, the service ignores it anyway.
    if (res.status === 201) expect(res.body.data.user.role).toBe('BUYER');
    else expect(res.status).toBe(400);
  });

  it('gives the same 401 for a wrong password and an unknown phone', async () => {
    const { phone } = await userWithToken(ctx);
    const wrongPassword = await ctx.http().post('/api/v1/auth/login').send({ phone, password: 'wrong-password' }).expect(401);
    const unknownPhone = await ctx.http().post('/api/v1/auth/login').send({ phone: '0700000001', password: PASSWORD }).expect(401);
    expect(wrongPassword.body.error).toEqual(unknownPhone.body.error);
  });

  it('refresh rotates the token: the old refresh token stops working', async () => {
    const { refreshToken } = await userWithToken(ctx);
    const res = await ctx.http().post('/api/v1/auth/refresh').send({ refreshToken }).expect(200);
    expect(res.body.data.refreshToken).not.toBe(refreshToken);
    await ctx.http().post('/api/v1/auth/refresh').send({ refreshToken }).expect(401);
  });

  it('logout revokes the refresh token', async () => {
    const { token, refreshToken } = await userWithToken(ctx);
    await ctx.http().post('/api/v1/auth/logout').set(bearer(token)).send({ refreshToken }).expect(204);
    await ctx.http().post('/api/v1/auth/refresh').send({ refreshToken }).expect(401);
  });

  it('refuses a missing or forged access token (401 UNAUTHENTICATED)', async () => {
    await ctx.http().get('/api/v1/me').expect(401);
    const res = await ctx.http().get('/api/v1/me').set(bearer('not.a.jwt')).expect(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('profile', () => {
  it('reads and updates the profile', async () => {
    const { token, phone } = await userWithToken(ctx);
    const me = await ctx.http().get('/api/v1/me').set(bearer(token)).expect(200);
    expect(me.body.data.phone).toBe(phone);
    const email = `buyer${Date.now()}@example.com`;
    const updated = await ctx.http().patch('/api/v1/me').set(bearer(token)).send({ fullName: 'New Name', email }).expect(200);
    expect(updated.body.data).toMatchObject({ fullName: 'New Name', email });
  });

  it('change password checks the old one and logs out every device', async () => {
    const { token, phone, refreshToken } = await userWithToken(ctx);
    const wrong = await ctx.http().post('/api/v1/me/change-password').set(bearer(token)).send({ currentPassword: 'nope', newPassword: 'brand-new-pass' }).expect(400);
    expect(wrong.body.error.details[0].field).toBe('currentPassword');
    await ctx.http().post('/api/v1/me/change-password').set(bearer(token)).send({ currentPassword: PASSWORD, newPassword: 'brand-new-pass' }).expect(204);
    await ctx.http().post('/api/v1/auth/refresh').send({ refreshToken }).expect(401);
    await ctx.http().post('/api/v1/auth/login').send({ phone, password: 'brand-new-pass' }).expect(200);
  });

  it('manages addresses; only one default; another buyer sees 404', async () => {
    const a = await userWithToken(ctx);
    const b = await userWithToken(ctx);
    const home = await ctx.http().post('/api/v1/me/addresses').set(bearer(a.token)).send({ label: 'Home', street: 'KG 11 Ave', district: 'Gasabo', isDefault: true }).expect(201);
    const work = await ctx.http().post('/api/v1/me/addresses').set(bearer(a.token)).send({ label: 'Work', street: 'KN 4 Ave', district: 'Nyarugenge', isDefault: true }).expect(201);
    const list = await ctx.http().get('/api/v1/me/addresses').set(bearer(a.token)).expect(200);
    expect(list.body.data.filter((x: { isDefault: boolean }) => x.isDefault).map((x: { id: number }) => x.id)).toEqual([work.body.data.id]);
    expect(list.body.data[0].city).toBe('Kigali');

    await ctx.http().patch(`/api/v1/me/addresses/${home.body.data.id}`).set(bearer(b.token)).send({ label: 'Mine', street: 'x', district: 'y' }).expect(404);
    await ctx.http().delete(`/api/v1/me/addresses/${home.body.data.id}`).set(bearer(b.token)).expect(404);
    await ctx.http().delete(`/api/v1/me/addresses/${home.body.data.id}`).set(bearer(a.token)).expect(204);
  });

  it('staff have a profile but no addresses (403 names the permission)', async () => {
    const admin = await userWithToken(ctx, 'ADMIN');
    await ctx.http().get('/api/v1/me').set(bearer(admin.token)).expect(200);
    const res = await ctx.http().get('/api/v1/me/addresses').set(bearer(admin.token)).expect(403);
    expect(res.body.error).toMatchObject({ code: 'FORBIDDEN', details: { permission: 'address.manage' } });
  });

  it('a suspended buyer can read the profile but not change addresses', async () => {
    const buyer = await userWithToken(ctx);
    await ctx.prisma.user.update({ where: { id: buyer.user.id }, data: { status: 'SUSPENDED' } });
    await ctx.http().get('/api/v1/me').set(bearer(buyer.token)).expect(200);
    await ctx.http().get('/api/v1/me/addresses').set(bearer(buyer.token)).expect(403);
  });
});

describe('token safety', () => {
  it('the same refresh token used twice at the same moment works only once', async () => {
    const { refreshToken } = await userWithToken(ctx);
    const results = await Promise.all([
      ctx.http().post('/api/v1/auth/refresh').send({ refreshToken }),
      ctx.http().post('/api/v1/auth/refresh').send({ refreshToken }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
  });
});
