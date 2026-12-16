import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

// One Prisma client for the whole app. Prisma 7 talks to PostgreSQL through the
// `pg` driver adapter, so the connection string comes from DATABASE_URL.
export function createPrismaClient(connectionString = process.env.DATABASE_URL): PrismaClient {
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}
