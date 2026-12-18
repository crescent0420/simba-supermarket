-- The contest dataset lists two bakery bread baskets (old ids 530001 and 530002) at 1 RWF,
-- a placeholder rather than a real price. Hide them from the shop until an admin sets a real
-- price and shows them again. Only rows still at 1 RWF are touched, so an admin's change is kept.
BEGIN;
UPDATE "products" SET "is_active" = false WHERE "legacy_id" IN (530001, 530002) AND "price" <= 1;
COMMIT;
