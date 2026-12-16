// All settings come from environment variables (see .env.example), read once at startup.
// Business rules that were not confirmed yet (delivery fee, deposit) are settings, not constants.

function intFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a whole number, got "${raw}"`);
  return value;
}

export interface AppConfig {
  port: number;
  corsOrigin: string;
  jwtSecret: string;
  accessTokenSeconds: number;
  refreshTokenDays: number;
  deliveryFee: number;
  depositPercent: number;
  validateResponses: boolean;
}

export function loadConfig(): AppConfig {
  const jwtSecret = process.env.JWT_ACCESS_SECRET ?? '';
  if (jwtSecret.length < 32) {
    throw new Error('JWT_ACCESS_SECRET must be set and at least 32 characters long.');
  }
  const depositPercent = intFromEnv('DEPOSIT_PERCENT', 30);
  if (depositPercent < 1 || depositPercent > 100) throw new Error('DEPOSIT_PERCENT must be between 1 and 100');
  return {
    port: intFromEnv('PORT', 3001),
    corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
    jwtSecret,
    accessTokenSeconds: intFromEnv('ACCESS_TOKEN_SECONDS', 900),
    refreshTokenDays: intFromEnv('REFRESH_TOKEN_DAYS', 7),
    deliveryFee: intFromEnv('DELIVERY_FEE_RWF', 1000),
    depositPercent,
    // In tests every response is also checked against openapi.yaml.
    validateResponses: process.env.VALIDATE_RESPONSES === 'true',
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
