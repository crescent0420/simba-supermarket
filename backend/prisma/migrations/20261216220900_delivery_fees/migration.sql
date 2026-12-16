-- Wrapped in a transaction: if any step fails, none of it is applied.
BEGIN;

-- AlterTable
ALTER TABLE "addresses" ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "branches" ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "distance_meters" INTEGER,
ADD COLUMN     "small_order_fee" INTEGER NOT NULL DEFAULT 0;


-- ---------------------------------------------------------------------------
-- Hand-written rules for distance-based delivery (Prisma cannot express these).
-- ---------------------------------------------------------------------------

-- Coordinates come in pairs and must be real places on Earth.
-- (Written so a half-filled pair is FALSE, not NULL: a CHECK that evaluates to NULL would pass.)
ALTER TABLE "branches" ADD CONSTRAINT "branches_coordinates_valid"
  CHECK (("latitude" IS NULL) = ("longitude" IS NULL)
     AND ("latitude" IS NULL OR "latitude" BETWEEN -90 AND 90)
     AND ("longitude" IS NULL OR "longitude" BETWEEN -180 AND 180));
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_coordinates_valid"
  CHECK (("latitude" IS NULL) = ("longitude" IS NULL)
     AND ("latitude" IS NULL OR "latitude" BETWEEN -90 AND 90)
     AND ("longitude" IS NULL OR "longitude" BETWEEN -180 AND 180));

-- The total now includes the small-order fee.
ALTER TABLE "orders" DROP CONSTRAINT "orders_total_adds_up";
ALTER TABLE "orders" ADD CONSTRAINT "orders_total_adds_up"
  CHECK ("total" = "subtotal" + "delivery_fee" + "small_order_fee");
ALTER TABLE "orders" ADD CONSTRAINT "orders_fees_not_negative"
  CHECK ("small_order_fee" >= 0 AND ("distance_meters" IS NULL OR "distance_meters" >= 0));

COMMIT;
