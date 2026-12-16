# Step 2: Database design — implementation plan

Written with the `writing-plans` and `test-driven-development` ideas from obra/superpowers:
decide files and tests first, write the tests that prove each rule, then make them pass.

**Goal:** turn the approved ERD (13 tables, 18 relationships) into a PostgreSQL schema that
enforces the business rules itself, plus a seed with the real catalogue.

**Approved inputs:** requirements, ERD and permission matrix in the doc
"Simba consolidation: evaluation and requirements" (approved 2026-12-16).

## Files

| File | Responsibility |
| --- | --- |
| `backend/package.json` | Scripts and the minimum dependencies for Prisma |
| `backend/prisma.config.ts` | Tells Prisma where the schema, migrations and seed are, and which `.env` to read |
| `backend/prisma/schema.prisma` | Tables, relationships, enums, unique rules |
| `backend/prisma/migrations/*/migration.sql` | Generated SQL plus hand-written CHECK constraints Prisma cannot express |
| `backend/prisma/seed.ts` + `prisma/data/*.json` | 11 categories, 789 products, 9 branches, 1 admin |
| `backend/src/common/password.ts` | Password hashing with Node's built-in `scrypt` (used by the seed now, by auth in step 4) |
| `backend/src/db.ts` | One shared Prisma client |
| `backend/test/database.test.ts` | Proves every relationship and constraint |
| `backend/scripts/test-db.ts` | Resets a separate test database, seeds it and runs the tests (works on Windows too) |

## Tasks

- [ ] 1. Schema: write `schema.prisma` from the ERD. Check: `prisma validate` passes.
- [ ] 2. Migration: `prisma migrate dev --create-only`, add CHECK constraints, apply. Check: tables exist in PostgreSQL.
- [ ] 3. Seed: load JSON data idempotently. Check: running it twice gives the same counts.
- [ ] 4. Tests: one test per rule below; run against `simba_test`. Check: all pass, and each one fails if its rule is removed.

## Rules the tests must prove

1. Seed counts: 11 categories, 789 products, 9 branches, 1 admin.
2. Phone numbers are unique.
3. One cart per user; one cart line per product.
4. One wishlist row per user and product.
5. An order must point to an existing branch.
6. Order money adds up: total = subtotal + delivery fee, and deposit + balance = total.
7. A delivery order needs a delivery address.
8. Order line total = unit price x quantity; quantity above 0.
9. Stock and prices are never negative; a discount price is below the price.
10. Only branch reps can have a branch.
11. Deleting a product that was ordered keeps the order line (name and price snapshot).
12. A category that still has products cannot be deleted.
13. A user with orders cannot be deleted; deleting a user without orders removes their cart, addresses and tokens.
14. Payment references are unique.
