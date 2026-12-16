// Shared setup for the end-to-end tests: boots the real app (same setup as main.ts)
// against the TEST database, with every response also checked against openapi.yaml.
import 'reflect-metadata';
import { config } from 'dotenv';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { hashPassword } from '../../src/common/password.js';
import type { Role } from '../../src/generated/prisma/client.js';

config({ path: process.env.ENV_FILE ?? '.env.test', quiet: true });
if (!process.env.DATABASE_URL?.includes('test')) {
  throw new Error('Refusing to run: DATABASE_URL does not look like a test database.');
}
process.env.VALIDATE_RESPONSES = 'true';

export async function createTestApp() {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false, logger: ['error'] });
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService), http: () => request(app.getHttpServer()) };
}

let counter = 0;
/** A phone number no other test run has used: 07 + 8 digits. */
export function uniquePhone() {
  counter += 1;
  return `07${String(Date.now()).slice(-6)}${String(counter % 100).padStart(2, '0')}`;
}

export const PASSWORD = 'password123';

/** Creates a user straight in the database and logs in through the API. */
export async function userWithToken(
  ctx: Awaited<ReturnType<typeof createTestApp>>,
  role: Role = 'BUYER',
  branchId: number | null = null,
) {
  const phone = uniquePhone();
  const user = await ctx.prisma.user.create({
    data: { phone, fullName: `Test ${role}`, role, branchId, passwordHash: await hashPassword(PASSWORD) },
  });
  const res = await ctx.http().post('/api/v1/auth/login').send({ phone, password: PASSWORD }).expect(200);
  return { user, phone, token: res.body.data.accessToken as string, refreshToken: res.body.data.refreshToken as string };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
