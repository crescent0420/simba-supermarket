# Simba Supermarket: frontend

The website for the Simba Supermarket portfolio project: shop, cart, checkout with a map pin,
simulated mobile-money deposit, order tracking, and screens for branch staff and admins.
It talks only to the real NestJS API in `../backend` (no fake data).

## Stack

| Part | Choice | Why |
| --- | --- | --- |
| Framework | Next.js 16 (App Router), React 19 | Server-rendered catalogue pages (fast, good for search engines), client pages for the cart and staff screens |
| Language | TypeScript 5.9 | API types are generated from `docs/api/openapi.yaml` with `openapi-typescript`, so the frontend cannot disagree with the API |
| Styling | Tailwind CSS 4 | Design tokens (colours, radius, fonts) live in `app/globals.css` under `@theme` |
| Icons | lucide-react | One consistent icon set (no emoji as icons) |
| Map | Leaflet + react-leaflet + OpenStreetMap tiles | Free, no API key, enough to drop a delivery pin |
| Browser tests | Playwright + axe-core | Real clicks against the real API and database, plus automatic WCAG 2.1 AA checks |

## How it fits together

```
browser ──/api/v1/*──▶ Next.js (rewrite) ──▶ NestJS API ──▶ PostgreSQL
browser ──/session/*─▶ Next.js route handlers ──▶ NestJS /auth/*
```

- **Login (backend-for-frontend).** `/session/login|register|refresh|logout` call the API from the server and keep
  the refresh token in an httpOnly, SameSite=Strict cookie, so page JavaScript can never read it. The short-lived
  access token stays in memory only (`lib/api/client.ts`) and is renewed once on a 401. These routes also refuse
  requests from other websites (Origin check).
- **Catalogue pages** (`/`, `/shop`, `/products/[slug]`, `/branches`) are rendered on the server from the API
  (`lib/server/catalogue.ts`, cached 60 seconds).
- **Cart.** Guests keep a cart in the browser; after login it is merged into the saved cart once (`POST /cart/merge`).
- **Prices.** The browser never adds up fees. Checkout asks `POST /checkout/quote` for delivery fee, small-order fee,
  total and deposit, and the order uses the same rules on the server.
- **Roles.** `RequireRole` only decides what to show; the API's permission guard is the real protection.

## Run it

You need the API running first (see `../backend/README.md`).

```bash
cp .env.example .env.local      # BACKEND_URL=http://localhost:3001
npm install
npm run dev                     # http://localhost:3000
```

Other scripts: `npm run typecheck`, `npm run lint`, `npm run build`, `npm run api:types` (regenerate
`lib/api/schema.d.ts` after changing the OpenAPI file).

## Browser tests

The tests drive a real browser through the whole system, so start PostgreSQL, the API and this app first.
They create users, orders and products, so use a development database, never a real one.

```bash
# terminal 1: cd ../backend && npm run build && npm start
# terminal 2: npm run build && npm start
E2E_ADMIN_PHONE=<seeded admin phone> E2E_ADMIN_PASSWORD=<seeded admin password> npm run test:e2e
```

Without the two admin variables the admin tests are skipped. If Playwright cannot find its browser, point
`PW_CHROMIUM_PATH` at a Chromium binary.

What is covered: guest cart, register with cart merge, address with a GPS pin (emulated), delivery checkout with
the quote, declined then successful deposit, the admin moving the order to completed with the balance, buyers
blocked from staff pages, saved items, a login link that tries to redirect to another site, admin product,
category and staff account management, and axe-core accessibility checks on 15 pages.

## Pages

| Who | Pages |
| --- | --- |
| Everyone | `/`, `/shop`, `/products/[slug]`, `/branches`, `/cart`, `/login`, `/register` |
| Buyer | `/checkout`, `/orders/[orderNumber]/pay`, `/account`, `/account/orders`, `/account/orders/[orderNumber]`, `/account/addresses`, `/account/saved` |
| Branch rep and admin | `/staff` (dashboard), `/staff/orders`, `/staff/orders/[orderNumber]`, `/staff/stock` |
| Admin | `/admin/products`, `/admin/categories`, `/admin/branches`, `/admin/users` |

## Known limits

- English only. The old Kinyarwanda and French texts were machine-like and were removed until a native speaker
  can write them.
- Payments are simulated (PIN `0000` is always declined). No real money moves.
- The admin product list shows products on sale only, because `GET /products` returns active products. A hidden
  product can still be opened by its link. A list of hidden products is planned for Step 6.
