import Image from 'next/image';
import Link from 'next/link';
import { Bike, Smartphone, Store } from 'lucide-react';
import ProductCard from '@/components/ProductCard';
import { ButtonLink } from '@/components/ui';
import { canOptimize } from '@/lib/images';
import { getBranches, getCategories, getProducts } from '@/lib/server/catalogue';

// Rendered when a visitor asks for the page (not at build time), because the data comes from
// the API, which is not running during `next build`. Fetches are still cached for 60 seconds.
export const dynamic = 'force-dynamic';

export default async function Home() {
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
            Simba groceries, ready at your branch or at your door
          </h1>
          <p className="text-lg text-muted">
            {productCount.toLocaleString('en-US')} products from {branches.length} Simba branches. Pay 30% now with mobile money and the rest when you get your order.
          </p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/shop">Start shopping</ButtonLink>
            <ButtonLink href="/branches" variant="secondary">Find a branch</ButtonLink>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3" aria-hidden>
          {heroPhotos.map((p, i) => (
            <div key={p.id} className="relative aspect-square overflow-hidden rounded-card border border-line bg-surface">
              <Image src={p.imageUrl!} unoptimized={!canOptimize(p.imageUrl!)} alt="" fill priority={i < 2} sizes="(min-width: 768px) 25vw, 45vw" className="object-contain p-4" />
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="categories">
        <h2 id="categories" className="mb-4 text-2xl font-bold">Shop by category</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {categories.map((c) => (
            <li key={c.id}>
              <Link href={`/shop?category=${c.slug}`} className="flex min-h-20 flex-col justify-center rounded-card border border-line bg-surface p-4 transition hover:-translate-y-0.5 hover:border-ink">
                <span className="font-semibold">{c.name}</span>
                <span className="text-sm text-muted">{c.productCount} products</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="how" className="grid gap-4 md:grid-cols-3">
        <h2 id="how" className="sr-only">How ordering works</h2>
        {[
          { icon: Store, title: 'Pick up for free', text: 'Choose any open branch and a time slot. Collect it and pay the rest there.' },
          { icon: Bike, title: 'Or get it delivered', text: 'From RWF 800 for the first 2 km, then RWF 150 per km. Free from RWF 30,000.' },
          { icon: Smartphone, title: 'Pay 30% by mobile money', text: 'MTN MoMo or Airtel Money confirms your order. The shop then prepares it.' },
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
            <h2 id="picks" className="text-2xl font-bold">Food in stock now</h2>
            <Link href="/shop?category=food-products" className="font-semibold text-brand hover:underline">See all</Link>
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
