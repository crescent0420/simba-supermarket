// What the hosting platform and browsers see: the health check and the security headers.
import { createTestApp } from './helpers.js';

let ctx: Awaited<ReturnType<typeof createTestApp>>;

beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(async () => {
  await ctx.app.close();
});

it('GET /health answers ok without a token (used by Render)', async () => {
  const res = await ctx.http().get('/health').expect(200);
  expect(res.body).toEqual({ status: 'ok' });
});

it('every answer carries the security headers and hides the framework', async () => {
  for (const path of ['/health', '/api/v1/branches', '/api/v1/no-such-route']) {
    const res = await ctx.http().get(path);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['x-powered-by']).toBeUndefined();
  }
});
