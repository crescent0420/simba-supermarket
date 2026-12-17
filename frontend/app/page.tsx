import Image from 'next/image';
import Link from 'next/link';
import { Bike, Smartphone, Store } from 'lucide-react';
import ProductCard from '@/components/ProductCard';
import { ButtonLink } from '@/components/ui';
import { canOptimize } from '@/lib/images';
import { categoryPhoto } from '@/lib/categoryPhotos';
import { getBranches, getCategories, getProducts } from '@/lib/server/catalogue';
import { categoryName } from '@/lib/i18n';
import { getT } from '@/lib/i18n/server';

// Rendered when a visitor asks for the page (not at build time), because the data comes from
// the API, which is not running during `next build`. Fetches are still cached for 60 seconds.
export const dynamic = 'force-dynamic';

export default async function Home() {
  const t = await getT();
  const [categories, branches, picks] = await Promise.all([
    getCategories(),
    getBranches(),
    getProducts('?inStock=true&pageSize=8&category=food-products'),
  ]);
  const productCount = categories.reduce((sum, c) => sum + (c.productCount ?? 0), 0);
  const heroPhotos = picks.items.filter((p) => p.imageUrl).slice(0, 4);

  return (
    <div className="flex flex-col gap-14">
      <section className="grid items-center gap-8 md:grid-cols-2">
        <div className="flex flex-col gap-5">
          <h1 className="text-4xl font-bold leading-tight sm:text-5xl">
            {t.home.title}
          </h1>
          <p className="text-lg text-muted">
            {t.home.intro(productCount.toLocaleString('en-US'), branches.length)}
          </p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/shop">{t.home.startShopping}</ButtonLink>
            <ButtonLink href="/branches" variant="secondary">{t.home.findBranch}</ButtonLink>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3" aria-hidden>
          {heroPhotos.map((p, i) => (
            <div key={p.id} className="relative aspect-square overflow-hidden rounded-card border border-line bg-photo">
              <Image src={p.imageUrl!} unoptimized={!canOptimize(p.imageUrl!)} alt="" fill priority={i < 2} sizes="(min-width: 768px) 25vw, 45vw" className="object-contain p-4" />
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="categories">
        <h2 id="categories" className="mb-4 text-2xl font-bold">{t.home.byCategory}</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {categories.map((c) => {
            const photo = categoryPhoto(c.name);
            return (
              <li key={c.id}>
                <Link href={`/shop?category=${c.slug}`} className="group flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface transition hover:-translate-y-0.5 hover:border-ink">
                  {photo && (
                    <div className="relative aspect-[4/3] overflow-hidden bg-canvas">
                      {/* Decorative: the category name below says what it is. */}
                      <Image src={photo} unoptimized alt="" fill sizes="(min-width: 1024px) 270px, (min-width: 640px) 30vw, 45vw"
                        className="object-cover transition duration-300 group-hover:scale-[1.04]" />
                    </div>
                  )}
                  <div className="flex min-h-20 flex-col justify-center p-4">
                    <span className="font-semibold">{categoryName(t, c.name)}</span>
                    <span className="text-sm text-muted">{t.common.products(String(c.productCount ?? 0))}</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-muted">
          {t.home.photoCredit} <a href="https://www.pexels.com" className="underline hover:text-ink">Pexels</a>
        </p>
      </section>

      <section aria-labelledby="how" className="grid gap-4 md:grid-cols-3">
        <h2 id="how" className="sr-only">{t.home.howItWorks}</h2>
        {[
          { icon: Store, title: t.home.pickupTitle, text: t.home.pickupText },
          { icon: Bike, title: t.home.deliveryTitle, text: t.home.deliveryText },
          { icon: Smartphone, title: t.home.payTitle, text: t.home.payText },
        ].map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-card border border-line bg-surface p-5">
            <Icon className="size-6 text-brand" aria-hidden />
            <h3 className="mt-3 text-lg font-semibold">{title}</h3>
            <p className="mt-1 text-muted">{text}</p>
          </div>
        ))}
      </section>

      {picks.items.length > 0 && (
        <section aria-labelledby="picks">
          <div className="mb-4 flex items-end justify-between">
            <h2 id="picks" className="text-2xl font-bold">{t.home.foodNow}</h2>
            <Link href="/shop?category=food-products" className="font-semibold text-brand hover:underline">{t.home.seeAll}</Link>
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {picks.items.map((p) => (
              <li key={p.id} className="flex">
                <ProductCard product={p} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
