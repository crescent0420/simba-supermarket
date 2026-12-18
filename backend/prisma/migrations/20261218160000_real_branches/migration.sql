-- The old sample data had four branches that Simba Supermarket does not have
-- (Gatsata, Kagarama, Kanombe, Ruhengeri). Turn them into four real Simba branches.
-- It is a rename, not a delete, so their stock and orders stay linked.
-- Pins come from the stores' public map listings (checked 2026-12-18).
-- On a new, empty database these updates match nothing and the seed creates the real branches.
BEGIN;

UPDATE "branches" SET "name" = 'Simba Gacuriro', "slug" = 'gacuriro', "district" = 'Gasabo',
  "address" = 'Simba Center, Gacuriro, Kigali', "latitude" = -1.923508, "longitude" = 30.094892
  WHERE "slug" = 'gatsata';
UPDATE "branches" SET "name" = 'Simba Rebero', "slug" = 'rebero', "district" = 'Kicukiro',
  "address" = 'Rebero, Kigali', "latitude" = -1.989349, "longitude" = 30.068047
  WHERE "slug" = 'kagarama';
UPDATE "branches" SET "name" = 'Simba Gishushu', "slug" = 'gishushu', "district" = 'Gasabo',
  "address" = 'KN 5 Road, Gishushu, Kigali', "latitude" = -1.953658, "longitude" = 30.098184
  WHERE "slug" = 'kanombe';
UPDATE "branches" SET "name" = 'Simba Kigali Heights', "slug" = 'kigali-heights', "district" = 'Gasabo',
  "address" = 'KG 541 Street, Kigali Heights, Kigali', "latitude" = -1.953193, "longitude" = 30.093143
  WHERE "slug" = 'ruhengeri';

-- Real store pins for three branches that were at sector centres.
UPDATE "branches" SET "latitude" = -1.973253, "longitude" = 30.103535 WHERE "slug" = 'kicukiro';
UPDATE "branches" SET "latitude" = -1.972392, "longitude" = 30.055539 WHERE "slug" = 'nyamirambo';
UPDATE "branches" SET "address" = 'Kisimenti, Remera, Kigali', "latitude" = -1.960475, "longitude" = 30.107565 WHERE "slug" = 'remera';

COMMIT;
