// All settings come from environment variables (see .env.example), read once at startup.
// Business rules (delivery pricing, deposit) are settings, not constants, so they can change without code.

function intFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a whole number, got "${raw}"`);
  return value;
}

/** How delivery is priced, like Glovo or Uber Eats: base + distance, small-order fee, free above a threshold. */
export interface DeliveryPricing {
  /** Fee for the first `baseKm` kilometres. */
  baseFee: number;
  baseKm: number;
  /** Fee for each extra kilometre (a started kilometre counts as a whole one). */
  perKmFee: number;
  /** Farther than this, delivery is refused. */
  maxKm: number;
  /** Roads are not straight: straight-line distance x roadFactorPercent / 100. */
  roadFactorPercent: number;
  /** Delivery orders below this subtotal pay `smallOrderFee`. */
  smallOrderThreshold: number;
  smallOrderFee: number;
  /** From this subtotal the delivery fee is 0 (the small-order fee never applies then). */
  freeDeliveryThreshold: number;
}

export interface AppConfig {
  port: number;
  corsOrigin: string;
  jwtSecret: string;
  accessTokenSeconds: number;
  refreshTokenDays: number;
  delivery: DeliveryPricing;
  depositPercent: number;
  /** Minutes a buyer has to pay the deposit before the order is cancelled. */
  paymentWindowMinutes: number;
  /** Wrong passwords allowed per phone number before it is locked for `loginLockMinutes`. */
  loginMaxFailures: number;
  loginLockMinutes: number;
  /** One-click demo logins on the login page. On unless DEMO_LOGIN=false. */
  demoLogin: boolean;
  validateResponses: boolean;
}

export function loadConfig(): AppConfig {
  const jwtSecret = process.env.JWT_ACCESS_SECRET ?? '';
  if (jwtSecret.length < 32) {
    throw new Error('JWT_ACCESS_SECRET must be set and at least 32 characters long.');
  }
  const depositPercent = intFromEnv('DEPOSIT_PERCENT', 30);
  if (depositPercent < 1 || depositPercent > 100) throw new Error('DEPOSIT_PERCENT must be between 1 and 100');
  const paymentWindowMinutes = intFromEnv('PAYMENT_WINDOW_MINUTES', 30);
  if (paymentWindowMinutes < 1) throw new Error('PAYMENT_WINDOW_MINUTES must be at least 1');
  return {
    port: intFromEnv('PORT', 3001),
    corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
    jwtSecret,
    accessTokenSeconds: intFromEnv('ACCESS_TOKEN_SECONDS', 900),
    refreshTokenDays: intFromEnv('REFRESH_TOKEN_DAYS', 7),
    delivery: {
      baseFee: intFromEnv('DELIVERY_BASE_FEE_RWF', 800),
      baseKm: intFromEnv('DELIVERY_BASE_KM', 2),
      perKmFee: intFromEnv('DELIVERY_PER_KM_RWF', 150),
      maxKm: intFromEnv('DELIVERY_MAX_KM', 15),
      roadFactorPercent: intFromEnv('DELIVERY_ROAD_FACTOR_PERCENT', 130),
      smallOrderThreshold: intFromEnv('SMALL_ORDER_THRESHOLD_RWF', 5000),
      smallOrderFee: intFromEnv('SMALL_ORDER_FEE_RWF', 500),
      freeDeliveryThreshold: intFromEnv('FREE_DELIVERY_THRESHOLD_RWF', 30000),
    },
    depositPercent,
    paymentWindowMinutes,
    loginMaxFailures: Math.max(1, intFromEnv('LOGIN_MAX_FAILURES', 5)),
    loginLockMinutes: Math.max(1, intFromEnv('LOGIN_LOCK_MINUTES', 15)),
    demoLogin: process.env.DEMO_LOGIN !== 'false',
    // In tests every response is also checked against openapi.yaml.
    validateResponses: process.env.VALIDATE_RESPONSES === 'true',
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
