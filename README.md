# Simba Supermarket (portfolio project)

An online supermarket for Kigali: browse about 800 products, order, pay a simulated
mobile-money deposit and pick up at a branch or get delivery. Branch staff process orders
in a dashboard.

This is a personal learning project. It is **not affiliated with Simba Supermarket**; the
name and catalogue are used as realistic sample data.

## Features

- Browse about 800 products by category, search, sort and filter; product pages.
- Cart (kept for guests and merged on log-in), checkout with pickup or distance-priced delivery.
- 30% mobile-money deposit (simulated), staff order dashboard, admin catalogue and users.
- English, French and Kinyarwanda: the menu in the header switches the customer pages and
  remembers the choice in a cookie. Product names, staff/admin pages and API error messages
  stay in English. The Kinyarwanda text needs a native speaker's review.
- Light and dark mode (follows the phone or computer setting until you choose).

## Repository layout

| Folder | What it is | Status |
| --- | --- | --- |
| `frontend/` | Next.js 16 + React 19 + TypeScript + Tailwind 4 website (history imported from the earlier `simba-v2.0` repository) | Done: uses the real API, browser-tested |
| `backend/` | Node.js API: NestJS + Prisma + PostgreSQL | Done: 131 automated tests, 95%+ line coverage |
| `docs/` | ERD, OpenAPI contract, step plans | Kept up to date with each step |

The project follows seven steps, each tested before the next one starts:
1. Requirements, 2. Database design, 3. API design, 4. Backend, 5. Frontend, 6. Testing, 7. Deployment.

## Live site

Website on Vercel, API on Render, database on Neon (all free plans). How to deploy and what
the free plans mean: [docs/deployment.md](docs/deployment.md). Render reads `render.yaml`.

An earlier Django version (`Simba-2.0`, now retired) was the reference for the data model
and business rules.
