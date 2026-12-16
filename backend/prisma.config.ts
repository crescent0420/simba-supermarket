import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// Load .env by default. The test runner sets ENV_FILE=.env.test so tests never touch dev data.
config({ path: process.env.ENV_FILE ?? '.env', quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Not required for `prisma generate` (runs on npm install before .env exists);
    // migrate and seed fail with a clear message if it is missing.
    url: process.env.DATABASE_URL ?? '',
  },
});
