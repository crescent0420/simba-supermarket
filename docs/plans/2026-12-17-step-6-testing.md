# Step 6: Testing — plan and result

Skills used: superpowers `test-driven-development` (every new rule got a failing test first, then the code),
`verification-before-completion` (numbers below are from real runs) and `writing-plans`.

**Goal:** every check runs automatically on every pull request, the gaps found in Step 5 are closed, and the
decisions from 2026-12-17 are built and tested.

## Decisions (Crescent, 2026-12-17)

| Decision | How it is built |
| --- | --- |
| Keep the 30% deposit | Unchanged (`DEPOSIT_PERCENT=30`) |
| Keep taking stock when the deposit is paid | Unchanged |
| Cancel unpaid orders | After 30 minutes (`PAYMENT_WINDOW_MINUTES`). A timer sweeps every minute; a late payment is refused with 409 and cancels the order, even if the sweep has not run. Stock is untouched (it was never taken). The history entry is recorded against the buyer with the note "Deposit not paid within 30 minutes (automatic)", because there is no system user |
| Check the branch pins | Looked up on OpenStreetMap (Nominatim). Two branches are there and were corrected: Kigali Central (KN 6 Ave, Kiyovu, about 200 m off before) and Kimironko (KG 11 Ave, about 1.4 km off before). The other seven are not on OpenStreetMap, so they stay approximate |

## Also closed

- Admins can list hidden products: `GET /products?visibility=hidden|all` (admins only; ignored for everyone else),
  with a "Show" filter on the admin Products page.

## Tests

| Layer | Tool | Count |
| --- | --- | --- |
| Backend unit (settings, error envelope, sweep timer) | Jest | 20 |
| Backend database + API (real Postgres, every response checked against the OpenAPI file) | Jest + supertest | 101 |
| Frontend helpers (redirect guard, money and date formats, time slots, balance) | Node test runner | 4 |
| Browser, whole system (Playwright + axe-core) | Playwright | 25 |

Backend coverage: 96.4% statements, 84.2% branches, 99.5% functions, 98.7% lines. The test run now fails if lines drop
below 95% or branches below 80%.

Mutation check: switching off the "paid too late" rule makes its test fail.

## CI

`.github/workflows/ci.yml` runs on every pull request and on main:
1. **Backend:** a fresh Postgres, `typecheck`, `api:lint`, all backend tests with coverage.
2. **Frontend:** a fresh Postgres with the API running, `typecheck`, `lint`, unit tests, `build`, then the Playwright tests.

Secrets in CI (JWT secret, seeded admin password) are generated with `openssl rand` for each run, so none are stored
in the repository or in GitHub settings.

## Not covered

- Real devices and Safari/Firefox (browser tests run in Chromium).
- Load testing and login rate limiting: planned for Step 7 (deployment).
