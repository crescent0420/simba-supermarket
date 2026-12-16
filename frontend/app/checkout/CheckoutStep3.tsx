'use client';

import type { CheckoutQuote } from '@/lib/api/types';
import { km, rwf } from '@/lib/format';
import { Notice, Spinner } from '@/components/ui';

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
        3. Price
      </h2>
      {error && <Notice tone="error">{error}</Notice>}
      {!quote && !error && (loading ? <Spinner label="Working out the price" /> : <p className="text-muted">Choose a branch{isDelivery ? ' and an address' : ''} to see the price.</p>)}
      {quote && (
        <>
          <dl className="flex flex-col gap-2">
            {row(`Items (${quote.itemCount})`, rwf(quote.subtotal))}
            {isDelivery &&
              row(
                `Delivery${quote.distanceMeters !== null ? ` (about ${km(quote.distanceMeters)})` : ''}`,
                quote.freeDelivery ? 'Free' : rwf(quote.deliveryFee),
              )}
            {quote.smallOrderFee > 0 && row('Small order fee', rwf(quote.smallOrderFee))}
            {row('Total', rwf(quote.total), true)}
            {row('Deposit to pay now', rwf(quote.depositAmount))}
            {row('Balance at pickup or delivery', rwf(quote.balanceDue))}
          </dl>
          {isDelivery && !quote.freeDelivery && toFree > 0 && (
            <Notice>Add {rwf(toFree)} more to get free delivery.</Notice>
          )}
        </>
      )}
    </section>
  );
}
