# Step 7: Deployment (plan and result)

Skills used: superpowers writing-plans, test-driven-development, verification-before-completion;
security review done by hand (the security-review tool cannot run in this environment).

## Decision (Crescent, 2026-12-17)
Vercel (website) + Render (API) + Neon (database), all free plans.

## What changed, and why

| Change | Why | Proof |
| --- | --- | --- |
| Login lock: 5 wrong passwords lock a phone number for 15 minutes (`429 RATE_LIMITED`) | Stops password guessing on a public site | `test/e2e/auth.e2e.test.ts` (3 tests, red before the code), `test/unit/login-attempts.test.ts` (5 tests with a fake clock) |
| `RATE_LIMITED` added to `openapi.yaml`, frontend types regenerated | The contract must list every answer | `npm run api:lint`, routes test |
| Security headers on the API, `x-powered-by` removed | Basic browser protections, without adding the helmet package | `test/e2e/platform.e2e.test.ts` |
| `GET /health` (outside `/api/v1`, no database) | Render checks it; it must not keep the free database awake | same test |
| `npm run start:prod` = migrate, seed only if empty, start | One start command for Render; never overwrites admin edits | Ran against a fresh empty database: 2 migrations, `Seed complete`, `/health` ok; ran again: `Seed skipped` |
| `render.yaml`, `docs/deployment.md`, `.env.example` updates | Repeatable setup, secrets only in dashboards | Reviewed; real deploy needs the accounts |

## Found in review and fixed
The first version counted a failure only after the slow password check, so many requests sent
at the same moment could all get past the lock. Now every attempt is counted before the check
and a right password clears the count. Test: 10 parallel wrong logins give five 401 and five 429.

## Not added, on purpose
- HSTS header: Vercel already sends it (preloaded) on `*.vercel.app`.
- `trust proxy`: nothing in the API reads the client IP.

## Checked in a real browser (local)
Six wrong logins on the login page: the first five say "Phone number or password is wrong",
the sixth says "Too many wrong passwords. Try again in 15 minutes."

## Results
Backend: 131 tests pass, 96.56% statements, 84.63% branches, 98.73% lines.
Frontend: type check, lint and production build pass.

## Still to do
Create the three accounts (Crescent), deploy, then smoke-test the live site.
