import { Apple, Archive, Baby, CookingPot, Dumbbell, House, Package, PawPrint, Sparkles, SprayCan, Tag, Wine, type LucideIcon } from 'lucide-react';

// One small icon per category for the shop's category chips (Simba 2.0 look).
// Keys are the category names from the API; a category added later gets the plain tag icon.
const ICONS: Record<string, LucideIcon> = {
  'Alcoholic Drinks': Wine,
  'Baby Products': Baby,
  'Cleaning & Sanitary': SprayCan,
  'Cosmetics & Personal Care': Sparkles,
  'Food Products': Apple,
  General: Package,
  Household: House,
  'Kitchen Storage': Archive,
  'Kitchenware & Electronics': CookingPot,
  'Pet Care': PawPrint,
  'Sports & Wellness': Dumbbell,
};

export default function CategoryIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? Tag;
  return <Icon className={className} aria-hidden />;
}
