'use client';

import { rwf } from '@/lib/format';
import { useT } from '@/lib/i18n/client';
import type { Product } from '@/lib/api/types';

export default function Price({ product, large }: { product: Product; large?: boolean }) {
  const t = useT();
  const discounted = product.discountPrice !== null && product.discountPrice !== undefined;
  return (
    <p className={large ? 'text-2xl font-bold' : 'font-bold whitespace-nowrap'}>
      {rwf(product.currentPrice)}
      {discounted && (
        <span className="ml-2 text-sm font-normal text-muted line-through">
          <span className="sr-only">{t.product.was} </span>
          {rwf(product.price)}
        </span>
      )}
    </p>
  );
}
