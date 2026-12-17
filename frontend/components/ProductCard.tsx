'use client';

import Image from 'next/image';
import { categoryName } from '@/lib/i18n';
import { useT } from '@/lib/i18n/client';
import { canOptimize } from '@/lib/images';
import Link from 'next/link';
import type { Product } from '@/lib/api/types';
import AddToCart from './AddToCart';
import Price from './Price';

export default function ProductCard({ product, priority }: { product: Product; priority?: boolean }) {
  const t = useT();
  return (
    <article className="group flex flex-col overflow-hidden rounded-card border border-line bg-surface transition hover:-translate-y-0.5 hover:shadow-lift">
      <Link href={`/products/${product.slug}`} className="flex flex-1 flex-col">
        <div className="relative aspect-square overflow-hidden bg-photo">
          {product.imageUrl ? (
            <Image src={product.imageUrl} unoptimized={!canOptimize(product.imageUrl)} alt="" fill sizes="(min-width: 1024px) 220px, (min-width: 640px) 30vw, 45vw"
              className="object-contain p-3 transition duration-300 group-hover:scale-[1.03]" priority={priority} />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-muted">{t.product.noPhoto}</div>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{categoryName(t, product.category.name)}</p>
          <h3 className="line-clamp-2 font-sans text-sm font-semibold leading-snug">{product.name}</h3>
          <p className="text-xs text-muted">{t.product.perUnit(product.unit)}</p>
        </div>
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 pb-3">
        <Price product={product} />
        <AddToCart product={product} />
      </div>
    </article>
  );
}
