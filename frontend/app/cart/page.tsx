'use client';

import Image from 'next/image';
import { canOptimize } from '@/lib/images';
import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useCart } from '@/lib/cartContext';
import { rwf } from '@/lib/format';
import { useT } from '@/lib/i18n/client';
import { ButtonLink, Notice, PageTitle, Spinner } from '@/components/ui';

export default function CartPage() {
  const { user, loading } = useAuth();
  const t = useT();
  const { lines, subtotal, itemCount, canShop, loaded, setQuantity, remove, busy, error, skipped } = useCart();

  if (loading || !loaded) return <Spinner label={t.common.loading} />;
  if (!canShop) {
    return <Notice>{t.cart.noCartForStaff}</Notice>;
  }

  return (
    <>
      <PageTitle title={t.cart.title} />
      {error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}
      {skipped.length > 0 && (
        <div className="mb-4"><Notice tone="warn">{t.cart.skipped}</Notice></div>
      )}
      {lines.length === 0 ? (
        <div className="rounded-card border border-line bg-surface p-8 text-center">
          <p className="text-muted">{t.common.cartEmpty}</p>
          <ButtonLink href="/shop" className="mt-4">{t.common.browseProducts}</ButtonLink>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <ul className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
            {lines.map(({ product, quantity, lineTotal }) => (
              <li key={product.id} className="flex gap-3 p-4">
                <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-photo">
                  {product.imageUrl && <Image src={product.imageUrl} unoptimized={!canOptimize(product.imageUrl)} alt="" fill sizes="80px" className="object-contain p-1" />}
                </div>
                <div className="flex flex-1 flex-col gap-2">
                  <Link href={`/products/${product.slug}`} className="font-semibold hover:underline">{product.name}</Link>
                  <p className="text-sm text-muted">{t.cart.perUnit(rwf(product.currentPrice), product.unit)}</p>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-sm">
                      <span className="sr-only">{t.cart.quantityOf(product.name)}</span>
                      <select value={quantity} disabled={busy} onChange={(e) => setQuantity(product.id, Number(e.target.value))}
                        className="min-h-11 rounded-lg border border-line bg-surface px-2">
                        {Array.from({ length: Math.max(quantity, 20) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </label>
                    <button type="button" disabled={busy} onClick={() => remove(product.id)}
                      className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-danger hover:bg-danger-soft">
                      <Trash2 className="size-4" aria-hidden /> {t.cart.remove}
                    </button>
                  </div>
                </div>
                <p className="font-bold">{rwf(lineTotal)}</p>
              </li>
            ))}
          </ul>
          <aside className="flex h-fit flex-col gap-3 rounded-card border border-line bg-surface p-5">
            <div className="flex justify-between"><span>{t.cart.items(itemCount)}</span><span className="font-bold">{rwf(subtotal)}</span></div>
            <p className="text-sm text-muted">{t.cart.feesNote}</p>
            {user ? (
              <ButtonLink href="/checkout">{t.cart.checkout}</ButtonLink>
            ) : (
              <>
                <ButtonLink href="/login?next=/checkout">{t.cart.logInToCheckout}</ButtonLink>
                <p className="text-sm text-muted">{t.cart.keptNote}</p>
              </>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
