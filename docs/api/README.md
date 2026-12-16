# Simba API design (Step 3)

The full contract is [`openapi.yaml`](openapi.yaml) (OpenAPI 3.1). Paste it into
<https://editor.swagger.io> to browse it. In Step 4 the NestJS app will serve the same
documentation at `/api/docs`. The checkout flow is drawn in
[`../diagrams/checkout-sequence.html`](../diagrams/checkout-sequence.html).

## Conventions

- Base path `/api/v1`; JSON in and out; money in whole RWF.
- One response envelope: `{ "success": true, "data": … }` or
  `{ "success": false, "error": { "code", "message", "details" } }`.
- Lists are paged: `{ items, page, pageSize, total }` (page from 1, at most 100 per page).
- Login returns a 15-minute JWT access token and a 7-day refresh token. Refreshing revokes the old refresh token.
- Every endpoint names one permission (`x-permission`) from
  [`backend/src/auth/permissions.ts`](../../backend/src/auth/permissions.ts), the role-permission
  matrix as code. `x-scope` says which rows the caller may touch.
- Error codes: `VALIDATION_FAILED` (400), `UNAUTHENTICATED` (401), `FORBIDDEN` (403, names the
  permission), `NOT_FOUND` (404), `CONFLICT` / `OUT_OF_STOCK` / `INVALID_TRANSITION` (409),
  `PAYMENT_DECLINED` (422).

## Design decisions

1. **The server computes all money.** The client sends only what it wants (cart lines, branch,
   slot, address). Prices, the delivery fee and the deposit come from the database.
2. **Delivery is priced like delivery apps** (decided 2026-12-16): 800 RWF for the first 2 km, then 150 RWF per
   started km, by road distance (straight line from the branch to the buyer's map pin x 1.3), up to 15 km.
   Delivery orders under 5,000 RWF add a 500 RWF small-order fee; from 30,000 RWF delivery is free.
   Pickup is free. `POST /checkout/quote` shows the breakdown before checkout. Deposit is 30% of the total, rounded up.
   All of these numbers are settings in `backend/.env`.
3. **Stock goes down when the deposit is paid**, not at checkout, so unpaid orders do not lock stock.
   Cancelling a paid order puts the stock back.
4. **Orders are found by order number** (`SMB-20261216-7K2QD`), not by database id, so ids are not guessable.
   An order the caller may not see returns 404, not 403.
5. **Status changes are separate actions** (`/status`, `/cancel`, `/balance`) rather than a free
   `PATCH status`, so each one can check its own rule.
6. **Products and categories are never deleted**, only deactivated, because past orders point at them.
7. **Product reads use the slug** (`/products/slug/{slug}`, good for page URLs); writes use the id.

## Endpoints (44)

| Area | Method | Path | Permission | Scope | What it does |
| --- | --- | --- | --- | --- | --- |
| Auth | `POST` | `/auth/register` | `auth.register` | no token | Create a buyer account and log in |
| Auth | `POST` | `/auth/login` | `auth.login` | no token | Log in with phone number and password |
| Auth | `POST` | `/auth/refresh` | `public` | no token | Swap a refresh token for a new access and refresh token (the old one is revoked) |
| Auth | `POST` | `/auth/logout` | `profile.manage` | own | Revoke the given refresh token |
| Profile | `GET` | `/me` | `profile.manage` | own | The logged-in user's profile |
| Profile | `PATCH` | `/me` | `profile.manage` | own | Change name or email |
| Profile | `POST` | `/me/change-password` | `profile.manage` | own | Change password (revokes all refresh tokens) |
| Profile | `GET` | `/me/addresses` | `address.manage` | own | Saved delivery addresses |
| Profile | `POST` | `/me/addresses` | `address.manage` | own | Save a delivery address |
| Profile | `PATCH` | `/me/addresses/{addressId}` | `address.manage` | own | Edit a saved address |
| Profile | `DELETE` | `/me/addresses/{addressId}` | `address.manage` | own | Delete a saved address (past orders keep their own copy) |
| Catalogue | `GET` | `/products` | `catalogue.read` | no token | Browse, search, filter and sort active products |
| Catalogue | `GET` | `/products/slug/{slug}` | `catalogue.read` | no token | One product by slug |
| Catalogue | `GET` | `/products/slug/{slug}/related` | `catalogue.read` | no token | Up to 8 active products from the same category |
| Catalogue | `GET` | `/categories` | `catalogue.read` | no token | Active categories with product counts |
| Catalogue | `GET` | `/branches` | `catalogue.read` | no token | Active branches (for pickup and delivery) |
| Cart | `GET` | `/cart` | `cart.manage` | own | The buyer's cart with current prices and totals |
| Cart | `POST` | `/cart/items` | `cart.manage` | own | Add a product (adds to the quantity if it is already in the cart) |
| Cart | `PATCH` | `/cart/items/{productId}` | `cart.manage` | own | Set the quantity of one cart line |
| Cart | `DELETE` | `/cart/items/{productId}` | `cart.manage` | own | Remove one cart line |
| Cart | `POST` | `/cart/merge` | `cart.manage` | own | Merge the guest's browser cart into the saved cart after login |
| Wishlist | `GET` | `/wishlist` | `wishlist.manage` | own | Saved products |
| Wishlist | `PUT` | `/wishlist/{productId}` | `wishlist.manage` | own | Save a product (doing it twice is harmless) |
| Wishlist | `DELETE` | `/wishlist/{productId}` | `wishlist.manage` | own | Remove a saved product |
| Orders | `GET` | `/orders` | `order.read` | own or own-branch or all | Orders the caller may see (buyer own, rep own branch, admin all), newest first |
| Orders | `POST` | `/checkout/quote` | `order.create` | own | Price the cart before checkout (delivery fee, small-order fee, total, deposit) |
| Orders | `POST` | `/orders` | `order.create` | own | Check out the cart |
| Orders | `GET` | `/orders/{orderNumber}` | `order.read` | own or own-branch or all | One order with items, payments and status history |
| Orders | `POST` | `/orders/{orderNumber}/deposit` | `order.create` | own | Pay the 30% deposit with simulated mobile money |
| Orders | `POST` | `/orders/{orderNumber}/cancel` | `order.cancel` | own or own-branch or all | Cancel an order (from PENDING_PAYMENT, PENDING or CONFIRMED; buyers only before CONFIRMED) |
| Staff | `PATCH` | `/inventory/{productId}` | `stock.update` | all | Set the stock quantity |
| Staff | `POST` | `/orders/{orderNumber}/status` | `order.updateStatus` | own-branch or all | Move an order one step forward (PENDING → CONFIRMED → PREPARING → READY → COMPLETED) |
| Staff | `POST` | `/orders/{orderNumber}/balance` | `payment.recordBalance` | own-branch or all | Record the balance paid at pickup or delivery (order must be READY) |
| Staff | `GET` | `/dashboard/summary` | `dashboard.read` | own-branch or all | Order counts by status and sales totals (rep own branch, admin all or one branch) |
| Admin | `POST` | `/products` | `product.manage` | all | Add a product |
| Admin | `PATCH` | `/products/{productId}` | `product.manage` | all | Edit a product, change its price or deactivate it (products are never deleted) |
| Admin | `POST` | `/categories` | `category.manage` | all | Add a category |
| Admin | `PATCH` | `/categories/{categoryId}` | `category.manage` | all | Rename, move or deactivate a category |
| Admin | `POST` | `/branches` | `branch.manage` | all | Add a branch |
| Admin | `PATCH` | `/branches/{branchId}` | `branch.manage` | all | Edit or deactivate a branch |
| Admin | `GET` | `/users` | `user.read` | all | List and search users |
| Admin | `POST` | `/users/staff` | `staff.manage` | all | Create a branch rep or admin account |
| Admin | `PATCH` | `/users/{userId}/role` | `staff.manage` | all | Change a user's role and branch (the last admin cannot be demoted) |
| Admin | `PATCH` | `/users/{userId}/status` | `user.suspend` | all | Suspend or reactivate an account (not yourself, not the last admin) |

## Checks

Run from `backend/`:

```bash
npm run api:lint    # Redocly: the spec is valid OpenAPI 3.1
npm run test:api    # every endpoint's permission exists in the matrix, every permission is used,
                    # public endpoints are exactly the guest ones, scopes match, MVP features are covered,
                    # and API enums match the database enums
```
