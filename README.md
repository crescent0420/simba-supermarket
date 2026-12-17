# Simba Supermarket (portfolio project)

An online supermarket for Kigali: browse about 800 products, order, pay a simulated
mobile-money deposit and pick up at a branch or get delivery. Branch staff process orders
in a dashboard.

This is a personal learning project. It is **not affiliated with Simba Supermarket**; the
name and catalogue are used as realistic sample data.

## Repository layout

| Folder | What it is | Status |
| --- | --- | --- |
| `frontend/` | Next.js 16 + React 19 + TypeScript + Tailwind 4 website (history imported from `crescent0420/simba-v2.0`) | Done: uses the real API, browser-tested |
| `backend/` | Node.js API: NestJS + Prisma + PostgreSQL | Done: 131 automated tests, 95%+ line coverage |
| `docs/` | ERD, OpenAPI contract, step plans | Kept up to date with each step |

The project follows seven steps, each tested before the next one starts:
1. Requirements, 2. Database design, 3. API design, 4. Backend, 5. Frontend, 6. Testing, 7. Deployment.

## Live site

Website on Vercel, API on Render, database on Neon (all free plans). How to deploy and what
the free plans mean: [docs/deployment.md](docs/deployment.md). Render reads `render.yaml`.

The original Django version lives in `crescent0420/Simba-2.0` and is used as a reference
for the data model and business rules.
