# Step 4: Backend — plan

Using the superpowers `writing-plans`, `test-driven-development` and `verification-before-completion` ideas:
implement the Step 3 contract module by module, prove each module with end-to-end tests before the next,
and make the contract itself enforce the code (requests always, responses in tests).

**Goal:** a NestJS API that implements all 43 operations in `docs/api/openapi.yaml`, with the role-permission
matrix enforced by one guard and every business rule from the API design tested.

## Decisions

| Decision | Why |
| --- | --- |
| Contract-first validation with `express-openapi-validator` | One source of truth: the spec validates requests, and in tests also every response, so code and docs cannot drift |
| One global `PermissionGuard` reading `@RequirePermission` and `permissions.ts` | The matrix approved before building is the code that runs; a route with no permission is refused |
| Role and status re-read from the database on each request | A role change or suspension takes effect at once, not after the token expires |
| Refresh tokens: random, stored as SHA-256, rotated on use, revoked on logout, password change and suspension | A leaked database does not leak usable tokens; a stolen token works once |
| Hidden orders return 404 | Order numbers cannot be probed |
| Stock taken with "decrease only if enough is left" in one SQL statement, inside the deposit transaction | Two buyers cannot both get the last item |
| Delivery fee and deposit percent are settings | Not confirmed yet (see below) |
| Backend switched to CommonJS | NestJS's decorators and Jest work best with it; Prisma generates a CJS client (`moduleFormat = "cjs"`) |

## Contract changes

- `PATCH /categories/{categoryId}` and `PATCH /branches/{branchId}` can now answer 409 (name taken, or a category
  that still has active products). The response check found these were missing from the spec.

## Still unconfirmed (configurable)

- Flat delivery fee of 1,000 RWF (`DELIVERY_FEE_RWF`).
- Deposit of 30% of the total, rounded up (`DEPOSIT_PERCENT`).
- Stock decreased when the deposit is paid, not at checkout.

## Tasks

- [x] 1. NestJS, Jest and the validator set up; Step 2/3 tests moved to Jest and still pass.
- [x] 2. Common layer: config, errors and envelope, guard, views.
- [x] 3. Auth and profile. Check: `test/e2e/auth.e2e.test.ts`.
- [x] 4. Catalogue, stock, categories, branches. Check: `test/e2e/catalogue.e2e.test.ts`.
- [x] 5. Cart and wishlist. Check: `test/e2e/cart.e2e.test.ts`.
- [x] 6. Orders: checkout, deposit, cancel, status, balance, dashboard. Check: `test/e2e/orders.e2e.test.ts`.
- [x] 7. Admin users and staff. Check: `test/e2e/users.e2e.test.ts`.
- [x] 8. Code and contract have the same routes and permissions. Check: `test/e2e/routes.e2e.test.ts`.
- [x] 9. Mutation checks: a wrong response field, a missing stock decrease and a wrong permission each make tests fail.

## Not covered yet

- Rate limiting on login (planned with deployment, Step 7).
- Real mobile-money integration (payments are simulated by design).
- Product images upload (products take an image URL).
