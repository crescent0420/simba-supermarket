# Delivery fees like delivery apps — plan

Requested by Crescent before Step 5 ("mirror other delivery apps"); model chosen on 2026-12-16:
distance-based fee + small-order fee + free-delivery threshold. Built with the superpowers
`test-driven-development` and `verification-before-completion` ideas: pricing rules as unit tests first,
then end-to-end tests that the quote and the saved order agree.

## The model

- Road distance = straight-line (Haversine) distance from the branch pin to the address pin x 1.3.
- 800 RWF covers the first 2 km, then 150 RWF per started km; more than 15 km is refused.
- Delivery baskets under 5,000 RWF add a 500 RWF small-order fee.
- From 30,000 RWF the delivery fee is 0.
- Pickup is free. Deposit = 30% of the full total, rounded up.

Why these numbers: Kigali moto fares were 400 RWF for the first 2 km + 117 RWF/km (RURA, 2022) and
Yego/Move cars 1,800 RWF first km + 180 RWF/km. 150 RWF/km sits between them and allows for fuel prices since
2022; the 800 RWF base pays for the rider's trip out and waiting at the shop.

## Changes

| Area | Change |
| --- | --- |
| Database | `branches` and `addresses` get `latitude`/`longitude`; `orders` get `small_order_fee` and `distance_meters`; CHECKs: pins come in valid pairs, total = subtotal + delivery fee + small-order fee. Migration runs in one transaction |
| Seed | Approximate pins for the 9 branches (sector centres; to be checked) |
| API | New `POST /checkout/quote` (44 operations); addresses and branches accept pins; orders show `smallOrderFee`, `distanceMeters` |
| Backend | `src/orders/delivery-pricing.ts` (pure function); checkout and quote share one pricing path |
| Settings | `DELIVERY_*`, `SMALL_ORDER_*`, `FREE_DELIVERY_THRESHOLD_RWF` replace `DELIVERY_FEE_RWF` |

## Tasks

- [x] 1. Unit tests for the pricing rules, then `priceDelivery`. Check: `test/delivery-pricing.test.ts`.
- [x] 2. Migration + seed pins. Check: database tests for pin pairs and the new total rule.
- [x] 3. Spec + quote endpoint + checkout. Check: `test/e2e/orders.e2e.test.ts` (quote = order, small-order fee, free delivery, too far, no pin, branch without pin).
- [x] 4. Mutation checks: removing the small-order fee, or saving a different delivery fee than quoted, fails tests.

## For Step 5

The address form needs a map to drop a pin (Leaflet + OpenStreetMap tiles, free) or "use my location"
(browser geolocation). Checkout calls `/checkout/quote` and can show "add X RWF for free delivery".
