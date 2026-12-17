'use client';

import { useState } from 'react';
import { Check, Minus, Plus, ShoppingBasket } from 'lucide-react';
import { useCart } from '@/lib/cartContext';
import { useT } from '@/lib/i18n/client';
import type { Product } from '@/lib/api/types';
import { Button } from './ui';

/** "Add" button, or a quantity stepper once the product is in the cart. */
export default function AddToCart({ product, size = 'card' }: { product: Product; size?: 'card' | 'page' }) {
  const { add, setQuantity, remove, quantityOf, canShop, busy } = useCart();
  const [justAdded, setJustAdded] = useState(false);
  const t = useT();
  const inCart = quantityOf(product.id);

  if (!canShop) return null;
  if (!product.inStock) {
    return <p className="text-sm font-semibold text-muted">{t.product.outOfStock}</p>;
  }
  if (inCart > 0) {
    return (
      <div className={size === 'card' ? 'flex w-full items-center justify-between gap-1' : 'flex items-center gap-1'} role="group" aria-label={t.product.quantityOf(product.name)}>
        <button type="button" disabled={busy} onClick={() => (inCart === 1 ? remove(product.id) : setQuantity(product.id, inCart - 1))}
          className="inline-flex size-11 items-center justify-center rounded-lg border border-line hover:border-ink disabled:opacity-50" aria-label={t.product.oneLess}>
          <Minus className="size-4" aria-hidden />
        </button>
        <span className="min-w-8 text-center font-semibold" aria-live="polite">{inCart}</span>
        <button type="button" disabled={busy || inCart >= 99} onClick={() => setQuantity(product.id, inCart + 1)}
          className="inline-flex size-11 items-center justify-center rounded-lg border border-line hover:border-ink disabled:opacity-50" aria-label={t.product.oneMore}>
          <Plus className="size-4" aria-hidden />
        </button>
      </div>
    );
  }
  return (
    <Button
      variant="primary"
      busy={busy}
      className={size === 'page' ? 'w-full sm:w-auto' : 'w-full rounded-full'}
      onClick={async () => {
        if (await add(product)) {
          setJustAdded(true);
          setTimeout(() => setJustAdded(false), 1200);
        }
      }}
      aria-label={t.product.addToCart(product.name)}
    >
      {justAdded ? <Check className="size-4" aria-hidden /> : size === 'card' ? <Plus className="size-4" aria-hidden /> : <ShoppingBasket className="size-4" aria-hidden />}
      {t.product.add}
    </Button>
  );
}
