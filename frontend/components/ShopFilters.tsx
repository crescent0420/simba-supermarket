'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useT } from '@/lib/i18n/client';

/** Sort, price range and "in stock only". Changing one updates the URL, so filters can be shared and the back button works. */
export default function ShopFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const t = useT();
  const [open, setOpen] = useState(false); // phones only: the filters start folded away

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    next.delete('page');
    router.push(`${pathname}?${next}`);
  };

  const minPrice = params.get('minPrice') ?? '';
  const maxPrice = params.get('maxPrice') ?? '';
  const applyPrice = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (name: string) => {
      const n = Math.floor(Number(form.get(name)));
      return String(form.get(name) ?? '').trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null;
    };
    let low = read('minPrice');
    let high = read('maxPrice');
    if (low !== null && high !== null && low > high) [low, high] = [high, low]; // typed the wrong way round
    update({ minPrice: low === null ? null : String(low), maxPrice: high === null ? null : String(high) });
  };

  const field = 'min-h-11 w-full rounded-lg border border-line bg-surface px-3';
  return (
    // The Filters card: a side bar on wide screens; on phones a "Filters" button that unfolds it,
    // so the products are not pushed below the screen.
    <div>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="filter-fields"
        className="flex min-h-11 w-full items-center gap-2 text-sm font-bold uppercase tracking-wide text-muted lg:hidden">
        <SlidersHorizontal className="size-4" aria-hidden />
        {t.shop.filters}
        <ChevronDown className={clsx('ml-auto size-5 transition', open && 'rotate-180')} aria-hidden />
      </button>
      <h2 className="mb-3 hidden items-center gap-2 font-sans text-sm font-bold uppercase tracking-wide text-muted lg:flex">
        <SlidersHorizontal className="size-4" aria-hidden />
        {t.shop.filters}
      </h2>
      <div id="filter-fields" className={clsx('flex-col gap-5 max-lg:mt-3 lg:flex', open ? 'flex' : 'hidden')}>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="size-5 accent-brand" checked={params.get('inStock') === 'true'} onChange={(e) => update({ inStock: e.target.checked ? 'true' : null })} />
          {t.shop.inStockOnly}
        </label>

        {/* key: the boxes start again from the URL when it changes (back button, "clear the filters"). */}
        <form key={`${minPrice}-${maxPrice}`} onSubmit={applyPrice} className="flex flex-col gap-2" aria-label={t.shop.price}>
          <span className="text-sm font-semibold" aria-hidden>{t.shop.price}</span>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="minPrice">{t.shop.minPrice}</label>
            <input id="minPrice" name="minPrice" type="number" inputMode="numeric" min={0} step={1} defaultValue={minPrice} placeholder={t.shop.minPlaceholder} className={field} />
            <span aria-hidden className="text-muted">–</span>
            <label className="sr-only" htmlFor="maxPrice">{t.shop.maxPrice}</label>
            <input id="maxPrice" name="maxPrice" type="number" inputMode="numeric" min={0} step={1} defaultValue={maxPrice} placeholder={t.shop.maxPlaceholder} className={field} />
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="min-h-11 flex-1 rounded-full bg-brand px-4 text-sm font-semibold text-on-brand hover:bg-brand-strong">{t.shop.applyPrice}</button>
            {(minPrice || maxPrice) && (
              <button type="button" onClick={() => update({ minPrice: null, maxPrice: null })} className="min-h-11 px-2 text-sm font-semibold text-brand underline">
                {t.shop.clearPrice}
              </button>
            )}
          </div>
        </form>

        <div className="flex flex-col gap-2">
          <label htmlFor="sort" className="text-sm font-semibold">{t.shop.sortBy}</label>
          <select id="sort" value={params.get('sort') ?? 'relevance'} onChange={(e) => update({ sort: e.target.value === 'relevance' ? null : e.target.value })} className={field}>
            <option value="relevance">{t.shop.sortPopular}</option>
            <option value="price_asc">{t.shop.sortPriceAsc}</option>
            <option value="price_desc">{t.shop.sortPriceDesc}</option>
            <option value="name_asc">{t.shop.sortName}</option>
            <option value="newest">{t.shop.sortNewest}</option>
          </select>
        </div>
      </div>
    </div>
  );
}
