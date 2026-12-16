# Step 3: API design — plan

Using the superpowers `writing-plans` and `test-driven-development` ideas: define the contract
and the checks that prove it before any NestJS code exists.

**Goal:** a complete REST contract for the MVP that matches the approved requirements, ERD and
permission matrix, so Step 4 only has to implement it.

## Files

| File | Responsibility |
| --- | --- |
| `docs/api/openapi.yaml` | The contract: 43 operations, request/response schemas, errors, paging |
| `docs/api/README.md` | Plain-English summary, decisions, endpoint table |
| `docs/api/redocly.yaml` | Lint rules (and why three recommended rules are off) |
| `backend/src/auth/permissions.ts` | The role-permission matrix as code (used by the guard in Step 4) |
| `backend/test/api-design.test.ts` | Checks the contract against the matrix, requirements and DB enums |
| `docs/diagrams/checkout-sequence.html` | Checkout, deposit and branch processing, drawn with archify |

## Tasks

- [x] 1. Map every MVP feature to endpoints and a permission.
- [x] 2. Write the OpenAPI spec. Check: `npm run api:lint` passes.
- [x] 3. Write the matrix as code and the design tests. Check: `npm run test:api` passes, and fails when a permission, scope or enum is broken on purpose.
- [x] 4. Draw the checkout sequence. Check: archify `finalize` passes all gates.
