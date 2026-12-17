# Simba backend

Node.js API for Simba Supermarket. **Current stage: Step 4, backend.** NestJS implements every operation in
the API contract (`../docs/api/openapi.yaml`) on top of the Step 2 database.

## Stack

| Piece | Why |
| --- | --- |
| PostgreSQL | Main database |
| Prisma 7 (`prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg`) | Schema file, migrations and typed queries. Prisma 7 connects through the `pg` driver adapter |
| NestJS 11 (`@nestjs/common`, `core`, `platform-express`, plus `reflect-metadata`, `rxjs`) | The web framework: modules, controllers, services, guards (close to Spring Boot) |
| `@nestjs/jwt` | Signs and checks the 15-minute access tokens (HS256) |
| `express-openapi-validator` | Checks every request against `openapi.yaml` before it reaches a controller; in tests it also checks every response |
| `swagger-ui-express` | Interactive API docs at `/api/docs`, read from the same `openapi.yaml` |
| `dotenv` | Reads `.env` / `.env.test` so no secret or connection string is hard-coded |
| `jest`, `ts-jest`, `supertest`, `@nestjs/testing` (dev) | Tests: unit, database and end-to-end (real HTTP requests against the real app) |
| `@nestjs/cli`, `typescript`, `tsx` (dev) | Build, type-check, run the seed |
| `@redocly/cli`, `yaml` (dev) | Lint the contract; let tests read it |

Password hashing uses Node's built-in `scrypt`, so no extra library is needed.

## Set up locally

```bash
cd backend
npm install                      # also runs `prisma generate`
cp .env.example .env             # fill in DATABASE_URL, JWT_ACCESS_SECRET and the admin values
cp .env.example .env.test        # point DATABASE_URL at a separate simba_test database
npm run db:migrate               # creates the tables in your dev database
npm run db:seed                  # 11 categories, 789 products, 9 branches, 1 admin
npm run start:dev                # http://localhost:3001/api/v1, docs at http://localhost:3001/api/docs
```

Generate a JWT secret with `openssl rand -hex 32` (or any 32+ random characters). Production: `npm run build`, then `npm start`.

## Test

```bash
npm run test:db     # migrates + seeds the TEST database, then runs every test (121)
npm run test:db -- --coverage   # same, with a coverage report (fails under 95% lines / 80% branches)
npm run test:e2e    # only the API tests
npm run typecheck
npm run api:lint    # the OpenAPI contract is valid
```

The tests refuse to run unless `DATABASE_URL` contains `test`, so they cannot touch dev data.
GitHub Actions runs all of this on every pull request (`.github/workflows/ci.yml`).

## How a request flows

1. **Validator** (`src/app.setup.ts`): the body, query and path must match `openapi.yaml`, or the answer is 400 `VALIDATION_FAILED` with the bad fields listed.
2. **PermissionGuard** (`src/auth/permission.guard.ts`): every route names one permission with `@RequirePermission(...)`. The guard reads the role from the database and looks it up in the matrix (`src/auth/permissions.ts`). No token on a public route = GUEST. A route without a permission is refused, so none can be forgotten.
3. **Controller** passes the values to a **service**, which holds the business rules and talks to Prisma.
4. **Views** (`src/common/views.ts`) pick the fields that leave the server, so a password hash or payer phone can never leak.
5. **EnvelopeInterceptor** wraps the result as `{ success: true, data }`; **ApiExceptionFilter** turns every error into `{ success: false, error: { code, message, details } }`.

## Business rules that are settings

They live in `.env`, so they can change without code.

**Delivery pricing** (approved 2026-12-16, modelled on delivery apps such as Glovo and Uber Eats):

| Setting | Default | Meaning |
| --- | --- | --- |
| `DELIVERY_BASE_FEE_RWF`, `DELIVERY_BASE_KM` | 800, 2 | 800 RWF covers the first 2 km |
| `DELIVERY_PER_KM_RWF` | 150 | Each further started km |
| `DELIVERY_MAX_KM` | 15 | Farther than this, delivery is refused (choose pickup or a closer branch) |
| `DELIVERY_ROAD_FACTOR_PERCENT` | 130 | Road distance = straight-line distance x 1.3 |
| `SMALL_ORDER_THRESHOLD_RWF`, `SMALL_ORDER_FEE_RWF` | 5000, 500 | Delivery baskets under 5,000 RWF pay 500 RWF more |
| `FREE_DELIVERY_THRESHOLD_RWF` | 30000 | From 30,000 RWF the delivery fee is 0 |
| `DEPOSIT_PERCENT` | 30 | Deposit due at checkout, rounded up to a whole franc (confirmed by Crescent 2026-12-17) |
| `PAYMENT_WINDOW_MINUTES` | 30 | Unpaid orders are cancelled after this; a sweep runs every minute and late payments are refused |

Distance: each branch and each delivery address has a map pin (latitude, longitude). The server measures the
straight line between them with the Haversine formula (`src/orders/delivery-pricing.ts`) and multiplies by the road
factor. No paid maps service is needed. `POST /checkout/quote` shows the buyer the breakdown, and checkout saves the
same numbers on the order. Pickup is free. Branch pins in `prisma/data/branches.json`: Kigali Central (KN 6 Ave, Kiyovu) and Kimironko
(KG 11 Ave) are taken from OpenStreetMap; the other seven are not on OpenStreetMap and are still approximate sector centres.

Stock goes down when the deposit is paid (not at checkout) and comes back if a paid order is cancelled.

## Files

- `src/main.ts`, `src/app.module.ts`, `src/app.setup.ts`: start-up and the shared app setup (also used by the tests)
- `src/auth/`: register/login/refresh/logout, tokens, the permission matrix and guard
- `src/profile/`, `src/catalogue/`, `src/cart/`, `src/orders/`, `src/users/`: one module per part of the API
- `src/common/`: errors, envelope, paging, money, slugs, views
- `prisma/`: schema, migrations (with hand-written CHECK constraints), seed
- `test/database.test.ts`, `test/api-design.test.ts`: Step 2 and 3 checks
- `test/unit/`: settings, error envelope and the unpaid-order sweep, without a database
- `test/e2e/`: API tests per module, plus `routes.e2e.test.ts` (code and contract have the same 44 routes and permissions)
