import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';

// Runs the database tests against a separate test database (from .env.test), on any OS.
// 1. apply any new migrations (non-destructive: never wipes data)
// 2. seed it (safe to repeat)
// 3. run the tests (each test creates its own rows, so old test data does not get in the way)
if (!existsSync('.env.test')) {
  console.error('Missing .env.test. Copy .env.example to .env.test and point DATABASE_URL at a test database.');
  process.exit(1);
}

const env = { ...process.env, ENV_FILE: '.env.test' };
const run = (command: string) => execSync(command, { stdio: 'inherit', env });

run('npx prisma migrate deploy');
run('npx tsx prisma/seed.ts');
// `npm run test:db` runs every test; `npm run test:e2e` only the API (end-to-end) tests.
// Anything else is passed on to Jest, e.g. `npm run test:db -- --coverage`.
const args = process.argv.slice(2);
const only = args[0] === 'e2e' ? ' test/e2e' : '';
const extra = args.filter((a) => a !== 'e2e').map((a) => ` ${a}`).join('');
run(`npx jest${only}${extra}`);
