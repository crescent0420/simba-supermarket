# Simba backend

Node.js API for Simba Supermarket. **Current stage: Step 2, database design.** Only the
database layer exists so far; the NestJS API arrives in Step 4.

## Stack (so far)

| Piece | Why |
| --- | --- |
| PostgreSQL | Main database |
| Prisma 7 (`prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg`) | Schema file, migrations and typed queries. Prisma 7 connects through the `pg` driver adapter |
| `dotenv` | Reads `.env` / `.env.test` so no connection string is hard-coded |
| `tsx`, `typescript` (dev) | Run and type-check the TypeScript seed and tests without a build step |

Password hashing uses Node's built-in `scrypt`, so no extra library is needed.

## Set up locally

```bash
cd backend
npm install                      # also runs `prisma generate`
cp .env.example .env             # then fill in DATABASE_URL and the admin values
cp .env.example .env.test        # point DATABASE_URL at a separate simba_test database
npm run db:migrate               # creates the tables in your dev database
npm run db:seed                  # 11 categories, 789 products, 9 branches, 1 admin
```

## Test

```bash
npm run test:db     # applies migrations to the TEST database, seeds it, runs 16 tests
npm run typecheck
```

The tests refuse to run unless `DATABASE_URL` contains `test`, so they cannot touch dev data.

## Files

- `prisma/schema.prisma`: the 13 tables, enums and relationships
- `prisma/migrations/`: generated SQL plus hand-written CHECK constraints (order totals, stock, prices, branch reps)
- `prisma/seed.ts`, `prisma/data/`: seed data (safe to run more than once)
- `test/database.test.ts`: one test per database rule
- ERD: `../docs/diagrams/erd.html` (open in a browser)
