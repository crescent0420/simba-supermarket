// Settings are checked once at startup, so a typo in .env stops the server with a clear message
// instead of silently charging the wrong fees.
import { loadConfig } from '../../src/config.js';

const SECRET = 'x'.repeat(32);
const saved = { ...process.env };

beforeEach(() => {
  process.env = { ...saved, JWT_ACCESS_SECRET: SECRET };
  for (const key of ['DEPOSIT_PERCENT', 'PAYMENT_WINDOW_MINUTES', 'DELIVERY_BASE_FEE_RWF', 'PORT']) delete process.env[key];
});
afterAll(() => {
  process.env = saved;
});

test('uses the approved defaults when nothing is set', () => {
  const config = loadConfig();
  expect(config).toMatchObject({ port: 3001, depositPercent: 30, paymentWindowMinutes: 30 });
  expect(config.delivery).toEqual({
    baseFee: 800, baseKm: 2, perKmFee: 150, maxKm: 15, roadFactorPercent: 130,
    smallOrderThreshold: 5000, smallOrderFee: 500, freeDeliveryThreshold: 30000,
  });
});

test('reads whole numbers from the environment', () => {
  process.env.DEPOSIT_PERCENT = '40';
  process.env.PAYMENT_WINDOW_MINUTES = '15';
  expect(loadConfig()).toMatchObject({ depositPercent: 40, paymentWindowMinutes: 15 });
});

test('refuses a missing or short JWT secret', () => {
  delete process.env.JWT_ACCESS_SECRET;
  expect(() => loadConfig()).toThrow('JWT_ACCESS_SECRET');
  process.env.JWT_ACCESS_SECRET = 'too-short';
  expect(() => loadConfig()).toThrow('at least 32 characters');
});

test.each([
  ['DELIVERY_BASE_FEE_RWF', '8.5', 'must be a whole number'],
  ['DELIVERY_BASE_FEE_RWF', '-1', 'must be a whole number'],
  ['DELIVERY_BASE_FEE_RWF', 'abc', 'must be a whole number'],
  ['DEPOSIT_PERCENT', '0', 'between 1 and 100'],
  ['DEPOSIT_PERCENT', '101', 'between 1 and 100'],
  ['PAYMENT_WINDOW_MINUTES', '0', 'at least 1'],
])('refuses %s=%s', (name, value, message) => {
  process.env[name] = value;
  expect(() => loadConfig()).toThrow(message);
});
