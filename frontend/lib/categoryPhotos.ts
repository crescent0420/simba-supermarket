// One photo per category for the home page tiles. Free photos from Pexels (pexels.com/license:
// free to use, no attribution required; we still credit Pexels under the tiles).
// Served straight from the Pexels CDN at a small width, so Vercel's image quota is not used.
// A category added later by an admin simply has no photo (the tile shows its name only).

const PEXELS_IDS: Record<string, number> = {
  'Alcoholic Drinks': 1561145, // beer bottles in open boxes
  'Baby Products': 11501481, // baby formula scoop and bottle
  'Cleaning & Sanitary': 5217897, // cleaning bottles
  'Cosmetics & Personal Care': 34689878, // make-up brushes and products
  'Food Products': 30116556, // fresh groceries in a mesh bag
  General: 32550092, // supermarket aisles from above
  Household: 16411135, // vase and candle on a tray
  'Kitchen Storage': 8580727, // dry goods in jars on a shelf
  'Kitchenware & Electronics': 9475254, // kitchen utensils in a pot
  'Pet Care': 6568942, // dog food poured into a bowl
  'Sports & Wellness': 7743320, // dumbbells on an exercise mat
};

export function categoryPhoto(name: string): string | null {
  const id = PEXELS_IDS[name];
  return id ? `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=480&h=360&fit=crop` : null;
}
