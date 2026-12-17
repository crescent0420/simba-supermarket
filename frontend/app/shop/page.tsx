import type { Metadata } from 'next';
import Link from 'next/link';
import clsx from 'clsx';
import ProductCard from '@/components/ProductCard';
import { Suspense } from 'react';
import ShopFilters from '@/components/ShopFilters';
import { getCategories, getProducts } from '@/lib/server/catalogue';
import { categoryName } from '@/lib/i18n';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).meta.shop };
}

type Search = Record<string, string | string[] | undefined>;
const ALLOWED = ['q', 'category', 'sort', 'inStock', 'minPrice', 'maxPrice', 'page'] as const;
const NUMERIC = new Set<string>(['minPrice', 'maxPrice', 'page']);

/** Keeps only the filters the API knows, so a strange URL cannot cause a 400. */
function cleanSearch(params: Search) {
  const out = new URLSearchParams();
  for (const key of ALLOWED) {
    const value = params[key];
    if (typeof value !== 'string' || value === '') continue;
    // Numbers must be whole and not negative, like the API expects ("abc" or "-5" is dropped).
    if (NUMERIC.has(key) && !/^\d{1,9}$/.test(value)) continue;
    out.set(key, value);
  }
  return out;
}

export default async function ShopPage({ searchParams }: { searchParams: Promise<Search> }) {
  const t = await getT();
  const params = cleanSearch(await searchParams);
  const apiParams = new URLSearchParams(params);
  apiParams.set('pageSize', '24');
  const [categories, result] = await Promise.all([getCategories(), getProducts(`?${apiParams}`)]);
  const page = result.page;
  const pages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const activeCategory = categories.find((c) => c.slug === params.get('category'));
  const pageHref = (p: number) => {
    const next = new URLSearchParams(params);
    next.set('page', String(p));
    return `/shop?${next}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{activeCategory ? categoryName(t, activeCategory.name) : params.get('q') ? t.shop.resultsFor(params.get('q')!) : t.shop.allProducts}</h1>
        <p className="mt-1 text-muted">{t.common.products(result.total.toLocaleString('en-US'))}</p>
      </div>

      <nav aria-label={t.shop.categories} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Link href="/shop" className={clsx('shrink-0 rounded-full border px-4 py-2 text-sm font-semibold', !activeCategory ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface hover:border-ink')}>
          {t.shop.all}
        </Link>
        {categories.map((c) => (
          <Link key={c.id} href={`/shop?category=${c.slug}`} aria-current={activeCategory?.id === c.id ? 'page' : undefined}
            className={clsx('shrink-0 rounded-full border px-4 py-2 text-sm font-semibold', activeCategory?.id === c.id ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface hover:border-ink')}>
            {categoryName(t, c.name)}
          </Link>
        ))}
      </nav>

      <Suspense>
        <ShopFilters />
      </Suspense>

      {result.items.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-8 text-center text-muted">
          {t.shop.noMatch} <Link href="/shop" className="font-semibold text-brand underline">{t.shop.clearFilters}</Link>.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {result.items.map((p, i) => (
            <li key={p.id} className="flex">
              <ProductCard product={p} priority={i < 4} />
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label={t.shop.pages} className="flex items-center justify-center gap-2">
          {page > 1 && <Link href={pageHref(page - 1)} className="rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:border-ink">{t.shop.previous}</Link>}
          <span className="px-2 text-sm text-muted">{t.shop.pageOf(page, pages)}</span>
          {page < pages && <Link href={pageHref(page + 1)} className="rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:border-ink">{t.shop.next}</Link>}
        </nav>
      )}
    </div>
  );
}
