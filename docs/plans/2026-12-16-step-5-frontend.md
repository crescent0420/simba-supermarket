# Step 5: Frontend — plan and result

Skills used:
- **UI UX Pro Max** (design system and pre-delivery checklist): grocery/e-commerce palette (orange brand `#c2410c`,
  fresh green `#047857`), Rubik headings with Nunito Sans body, 44 px touch targets, visible focus, labels on every
  field, errors next to the field, reduced motion respected, no emoji as icons, checked at 375/768/1024/1440 px.
- **Taste**: plain words, no invented claims or numbers, real product photos, few colours, one primary button per screen.
- **superpowers** `writing-plans`, `test-driven-development` (browser tests written for each flow and run against the
  real API) and `verification-before-completion` (nothing reported as working without a passing run).

**Goal:** replace the old UI's JSON file and fake API routes with screens for every role that use the real API from
Step 4, and prove the main journeys in a real browser.

## Decisions

| Decision | Why |
| --- | --- |
| Next.js 16, React 19, Tailwind 4, TypeScript 5.9 | Current versions; `npm audit` clean (Next 14 had a critical advisory). TypeScript 6 and ESLint 10 clash with other packages' peer versions, so 5.9 and 9.39 |
| Types generated from the OpenAPI file | One contract for backend and frontend |
| Refresh token in an httpOnly cookie through `/session/*` route handlers, access token in memory | A script injected into the page cannot steal a long-lived login |
| All money from the server (`/checkout/quote`) | The browser can be edited; the server cannot |
| OpenStreetMap + Leaflet for pins | Free, no key; the decided delivery model needs only a pin |
| Plain `onSubmit` instead of React 19 `<form action>` | React clears the form after an action finishes, even after a server error, which loses what people typed (found by the tests) |
| Home and branches pages rendered on request | They need the API, which is not running during `next build` |
| English only | Old translations were poor; waiting for a native speaker |

## Removed (approved by Crescent)

Fake API routes, `public/simba_products.json`, Postman files, and the old components and helpers that only worked with
them (CartDrawer, ProductGrid, ProductModal, SearchBar, CategoryTabs, FiltersPanel, theme, language and i18n files,
old types, Tailwind 3 config).

## Tasks

- [x] 1. Upgrade, design tokens, remove fake API.
- [x] 2. API client, session routes, auth and cart providers.
- [x] 3. Buyer screens: home, shop, product, cart, checkout (pickup or delivery with quote), deposit, orders, account, addresses with map pin, saved items.
- [x] 4. Staff screens: dashboard, order queue, order actions (advance, cancel, record balance), stock.
- [x] 5. Admin screens: products, categories, branches with map pin, users (create staff, change role, suspend).
- [x] 6. Checks: typecheck, lint, build, 25 Playwright tests against the real API and database, axe-core on 15 pages, screenshots at 4 widths.

## Bugs the browser tests found (all fixed)

1. Forms were cleared after a failed save (React 19 form actions).
2. A test could finish before the guest cart merge was saved; the test now waits for it (the app keeps the guest cart until the merge succeeds, so nothing is lost).
3. The staff order page showed the balance as unpaid after it was recorded (`balanceDue` is a fixed amount; the payments list says whether it was paid).
4. Checkout could show "cart is empty" for a moment before the saved cart arrived.

The security review also found that `/login?next=/\evil.example` could send someone to another website after login.
Fixed in `lib/safeNext.ts` and covered by a test.

## Not tested here

- Map tiles and product photos: the sandbox cannot reach OpenStreetMap or Cloudinary, so they were not seen on
  screen. Pin logic was tested with an emulated GPS position; tapping the map itself was not.
- A real phone's GPS, Safari and Firefox (tests ran in desktop Chromium; phone sizes were checked by screenshot).

## Still open

- Confirm the 30% deposit and taking stock when the deposit is paid.
- Verify the branch map pins (they are approximate sector centres).
- Two seeded products ("Bakery Big Bread Basket" and "Bakery Small Bread Basket") cost 1 RWF in the original data; worth checking.
- Admin list of hidden products (needs an API option, Step 6).
