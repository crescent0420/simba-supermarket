import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { LayoutGrid } from 'lucide-react';
import clsx from 'clsx';
import ProductCard from '@/components/ProductCard';
import { Suspense } from 'react';
import ShopFilters from '@/components/ShopFilters';
import CategoryIcon from '@/components/CategoryIcon';
import { categoryPhoto } from '@/lib/categoryPhotos';
import { getCategories, getProducts } from '@/lib/server/catalogue';
import { categoryName } from '@/lib/i18n';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).meta.shop };
}

type Search = Record<string, string | string[] | undefined>;
const ALLOWED = ['q', 'category', 'sort', 'inStock', 'minPrice', 'maxPrice', 'page'] as const;
const NUMERIC = new Set<string>(['minPrice', 'maxPrice', 'page']);

// Banner photo for "All products": peppers on supermarket shelves (Pexels, free licence).
// A category page shows that category's own photo instead.
const BANNER_PHOTO = 'https://images.pexels.com/photos/13918360/pexels-photo-13918360.jpeg?auto=compress&cs=tinysrgb&w=1200&h=400&fit=crop';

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

  const title = activeCategory ? categoryName(t, activeCategory.name) : params.get('q') ? t.shop.resultsFor(params.get('q')!) : t.shop.allProducts;
  const banner = (activeCategory && categoryPhoto(activeCategory.name)) || BANNER_PHOTO;
  const chipClass = (active: boolean) =>
    clsx('inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold', active ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface hover:border-brand');

  return (
    <div className="flex flex-col gap-6">
      {/* Banner: photo darkened by a gradient so the white title stays readable on any photo. */}
      <section className="relative isolate flex h-40 items-end overflow-hidden rounded-card bg-header sm:h-52">
        <Image key={banner} src={banner} unoptimized alt="" fill priority sizes="(min-width: 1152px) 1104px, 100vw" className="-z-10 object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/45 to-black/10" aria-hidden />
        <div className="p-5 text-white sm:p-7">
          <h1 className="text-2xl font-bold text-white sm:text-4xl">{title}</h1>
          <p className="mt-1 font-semibold text-white">{t.common.products(result.total.toLocaleString('en-US'))}</p>
        </div>
        <span className="absolute bottom-2 right-3 text-[11px] text-white">{t.shop.bannerCredit}</span>
      </section>

      <nav aria-label={t.shop.categories} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Link href="/shop" className={chipClass(!activeCategory)}>
          <LayoutGrid className="size-4" aria-hidden />
          {t.shop.all}
        </Link>
        {categories.map((c) => (
          <Link key={c.id} href={`/shop?category=${c.slug}`} aria-current={activeCategory?.id === c.id ? 'page' : undefined} className={chipClass(activeCategory?.id === c.id)}>
            <CategoryIcon name={c.name} className="size-4" />
            {categoryName(t, c.name)}
          </Link>
        ))}
      </nav>

      <div className="grid items-start gap-6 lg:grid-cols-[240px_1fr]">
        <aside aria-label={t.shop.filters} className="rounded-card border border-line bg-surface px-4 py-1 lg:sticky lg:top-24 lg:py-4">
          <Suspense>
            <ShopFilters />
          </Suspense>
        </aside>

        <div className="flex flex-col gap-6">
          {result.items.length === 0 ? (
            <p className="rounded-card border border-line bg-surface p-8 text-center text-muted">
              {t.shop.noMatch} <Link href="/shop" className="font-semibold text-brand underline">{t.shop.clearFilters}</Link>.
            </p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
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
      </div>
    </div>
  );
}
