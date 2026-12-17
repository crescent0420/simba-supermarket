'use client';

import type { CheckoutQuote } from '@/lib/api/types';
import { km, rwf } from '@/lib/format';
import { Notice, Spinner } from '@/components/ui';
import { useT } from '@/lib/i18n/client';

/** Step 3: the price from the server (POST /checkout/quote). The browser never adds up fees itself. */
export default function CheckoutStep3({
  quote,
  loading,
  error,
  isDelivery,
}: {
  quote: CheckoutQuote | null;
  loading: boolean;
  error: string | null;
  isDelivery: boolean;
}) {
  const t = useT();
  const row = (label: string, value: string, strong = false) => (
    <div className={strong ? 'flex justify-between border-t border-line pt-2 font-bold' : 'flex justify-between'}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
  const toFree = quote ? quote.freeDeliveryThreshold - quote.subtotal : 0;

  return (
    <section aria-labelledby="price-title" aria-live="polite" className="flex flex-col gap-3">
      <h2 id="price-title" className="font-heading text-lg font-semibold">
        {t.checkout.step3}
      </h2>
      {error && <Notice tone="error">{error}</Notice>}
      {!quote && !error && (loading ? <Spinner label={t.checkout.workingOut} /> : <p className="text-muted">{t.checkout.choosePrompt(isDelivery)}</p>)}
      {quote && (
        <>
          <dl className="flex flex-col gap-2">
            {row(t.checkout.items(quote.itemCount), rwf(quote.subtotal))}
            {isDelivery &&
              row(
                `${t.checkout.delivery}${quote.distanceMeters !== null ? ` (${t.checkout.about(km(quote.distanceMeters))})` : ''}`,
                quote.freeDelivery ? t.checkout.free : rwf(quote.deliveryFee),
              )}
            {quote.smallOrderFee > 0 && row(t.checkout.smallOrderFee, rwf(quote.smallOrderFee))}
            {row(t.checkout.total, rwf(quote.total), true)}
            {row(t.checkout.depositNow, rwf(quote.depositAmount))}
            {row(t.checkout.balanceLater, rwf(quote.balanceDue))}
          </dl>
          {isDelivery && !quote.freeDelivery && toFree > 0 && (
            <Notice>{t.checkout.addForFree(rwf(toFree))}</Notice>
          )}
        </>
      )}
    </section>
  );
}
