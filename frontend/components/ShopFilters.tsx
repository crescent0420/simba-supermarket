'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useT } from '@/lib/i18n/client';

/** Sort, price range and "in stock only". Changing one updates the URL, so filters can be shared and the back button works. */
export default function ShopFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const t = useT();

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

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex items-center gap-2">
        <label htmlFor="sort" className="text-sm font-semibold">{t.shop.sortBy}</label>
        <select id="sort" value={params.get('sort') ?? 'relevance'} onChange={(e) => update({ sort: e.target.value === 'relevance' ? null : e.target.value })}
          className="min-h-11 rounded-lg border border-line bg-surface px-3">
          <option value="relevance">{t.shop.sortPopular}</option>
          <option value="price_asc">{t.shop.sortPriceAsc}</option>
          <option value="price_desc">{t.shop.sortPriceDesc}</option>
          <option value="name_asc">{t.shop.sortName}</option>
          <option value="newest">{t.shop.sortNewest}</option>
        </select>
      </div>
      {/* key: the boxes start again from the URL when it changes (back button, "clear the filters"). */}
      <form key={`${minPrice}-${maxPrice}`} onSubmit={applyPrice} className="flex flex-wrap items-center gap-2" aria-label={t.shop.price}>
        <span className="text-sm font-semibold" aria-hidden>{t.shop.price}</span>
        <label className="sr-only" htmlFor="minPrice">{t.shop.minPrice}</label>
        <input id="minPrice" name="minPrice" type="number" inputMode="numeric" min={0} step={1} defaultValue={minPrice} placeholder={t.shop.minPlaceholder}
          className="min-h-11 w-24 rounded-lg border border-line bg-surface px-3" />
        <span aria-hidden className="text-muted">–</span>
        <label className="sr-only" htmlFor="maxPrice">{t.shop.maxPrice}</label>
        <input id="maxPrice" name="maxPrice" type="number" inputMode="numeric" min={0} step={1} defaultValue={maxPrice} placeholder={t.shop.maxPlaceholder}
          className="min-h-11 w-24 rounded-lg border border-line bg-surface px-3" />
        <button type="submit" className="min-h-11 rounded-lg border border-line bg-surface px-4 text-sm font-semibold hover:border-ink">{t.shop.applyPrice}</button>
        {(minPrice || maxPrice) && (
          <button type="button" onClick={() => update({ minPrice: null, maxPrice: null })} className="min-h-11 px-2 text-sm font-semibold text-brand underline">
            {t.shop.clearPrice}
          </button>
        )}
      </form>
      <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
        <input type="checkbox" className="size-5 accent-brand" checked={params.get('inStock') === 'true'} onChange={(e) => update({ inStock: e.target.checked ? 'true' : null })} />
        {t.shop.inStockOnly}
      </label>
    </div>
  );
}
