'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/** Sort and "in stock only". Changing one updates the URL, so filters can be shared and the back button works. */
export default function ShopFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const update = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    router.push(`${pathname}?${next}`);
  };

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex items-center gap-2">
        <label htmlFor="sort" className="text-sm font-semibold">Sort by</label>
        <select id="sort" value={params.get('sort') ?? 'relevance'} onChange={(e) => update('sort', e.target.value === 'relevance' ? null : e.target.value)}
          className="min-h-11 rounded-lg border border-line bg-surface px-3">
          <option value="relevance">Popular</option>
          <option value="price_asc">Price: low to high</option>
          <option value="price_desc">Price: high to low</option>
          <option value="name_asc">Name A–Z</option>
          <option value="newest">Newest</option>
        </select>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
        <input type="checkbox" className="size-5 accent-brand" checked={params.get('inStock') === 'true'} onChange={(e) => update('inStock', e.target.checked ? 'true' : null)} />
        In stock only
      </label>
    </div>
  );
}
