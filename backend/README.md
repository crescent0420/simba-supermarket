# Simba backend

Node.js API for Simba Supermarket. **Current stage: Step 3, API design.** The database layer and the API contract
(`../docs/api/openapi.yaml`) exist; the NestJS API that implements it arrives in Step 4.

## Stack (so far)

| Piece | Why |
| --- | --- |
| PostgreSQL | Main database |
| Prisma 7 (`prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg`) | Schema file, migrations and typed queries. Prisma 7 connects through the `pg` driver adapter |
| `dotenv` | Reads `.env` / `.env.test` so no connection string is hard-coded |
| `tsx`, `typescript` (dev) | Run and type-check the TypeScript seed and tests without a build step |
| `@redocly/cli` (dev) | Lints the OpenAPI contract |
| `yaml` (dev) | Lets the API design test read `openapi.yaml` |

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
npm run api:lint    # the OpenAPI contract is valid
npm run test:api    # the contract matches the permission matrix and the database
```

The tests refuse to run unless `DATABASE_URL` contains `test`, so they cannot touch dev data.

## Files

- `prisma/schema.prisma`: the 13 tables, enums and relationships
- `prisma/migrations/`: generated SQL plus hand-written CHECK constraints (order totals, stock, prices, branch reps)
- `prisma/seed.ts`, `prisma/data/`: seed data (safe to run more than once)
- `test/database.test.ts`: one test per database rule
- `src/auth/permissions.ts`: the role-permission matrix as code
- `test/api-design.test.ts`: checks the API contract against the matrix
- ERD: `../docs/diagrams/erd.html`; checkout flow: `../docs/diagrams/checkout-sequence.html`; API: `../docs/api/README.md`
