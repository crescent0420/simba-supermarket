# Simba Supermarket (portfolio project)

An online supermarket for Kigali: browse about 800 products, order, pay a simulated
mobile-money deposit and pick up at a branch or get delivery. Branch staff process orders
in a dashboard.

This is a personal learning project. It is **not affiliated with Simba Supermarket**; the
name and catalogue are used as realistic sample data.

## Repository layout

| Folder | What it is | Status |
| --- | --- | --- |
| `frontend/` | Next.js 14 + TypeScript + Tailwind app (history imported from `crescent0420/simba-v2.0`) | Existing UI, still uses a JSON file and fake API routes |
| `backend/` | Node.js API: NestJS + Prisma + PostgreSQL | Being built step by step |

The project follows seven steps, each tested before the next one starts:
1. Requirements, 2. Database design, 3. API design, 4. Backend, 5. Frontend, 6. Testing, 7. Deployment.

The original Django version lives in `crescent0420/Simba-2.0` and is used as a reference
for the data model and business rules.
