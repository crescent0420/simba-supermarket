'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import RequireRole from '@/components/RequireRole';
import { Button, ButtonLink, Card, Notice, PageTitle, Spinner } from '@/components/ui';
import { ApiError, api } from '@/lib/api/client';
import type { Address, Branch, CheckoutQuote, CheckoutRequest, Order } from '@/lib/api/types';
import { useAuth } from '@/lib/auth';
import { useCart } from '@/lib/cartContext';
import { upcomingSlots } from '@/lib/slots';
import { useT } from '@/lib/i18n/client';
import CheckoutStep1, { type Fulfilment } from './CheckoutStep1';
import CheckoutStep2, { type Contact } from './CheckoutStep2';
import CheckoutStep3 from './CheckoutStep3';

function Checkout() {
  const router = useRouter();
  const { user } = useAuth();
  const cart = useCart();
  const t = useT();

  const [branches, setBranches] = useState<Branch[] | null>(null);
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fulfilment, setFulfilment] = useState<Fulfilment>('PICKUP');
  const [branchId, setBranchId] = useState<number | null>(null);
  const [addressId, setAddressId] = useState<number | null>(null);
  const [contact, setContact] = useState<Contact>({ contactName: user?.fullName ?? '', contactPhone: user?.phone ?? '', slot: '', notes: '' });
  // The last price answer, remembered with the request it answers (see the effect below).
  const [priced, setPriced] = useState<{ key: string; quote: CheckoutQuote | null; error: string | null } | null>(null);
  const [placeError, setPlaceError] = useState<ApiError | null>(null);
  const [placing, setPlacing] = useState(false);
  const slots = useMemo(() => upcomingSlots(), []);

  useEffect(() => {
    Promise.all([api<Branch[]>('GET', '/branches'), api<Address[]>('GET', '/me/addresses')])
      .then(([b, a]) => {
        setBranches(b);
        setAddresses(a);
        const preferred = a.find((x) => x.isDefault && x.latitude !== undefined);
        if (preferred) setAddressId(preferred.id);
      })
      .catch((e) => setLoadError(e instanceof ApiError ? e.message : t.checkout.loadError));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once; only the fallback text depends on the language
  }, []);

  // Ask the server for the price every time the choice changes. The cart is part of the
  // answer, so it is asked again when the cart changes too. Each answer is stored with its
  // request key: an old answer arriving late is never shown for a newer choice.
  const ready = branchId !== null && (fulfilment === 'PICKUP' || addressId !== null);
  const quoteRequest = ready ? { branchId, fulfilmentType: fulfilment, ...(fulfilment === 'DELIVERY' && { addressId }) } : null;
  const quoteKey = quoteRequest && cart.itemCount > 0 ? JSON.stringify([quoteRequest, cart.subtotal, cart.itemCount]) : null;
  useEffect(() => {
    if (!quoteKey) return;
    const [body] = JSON.parse(quoteKey);
    api<CheckoutQuote>('POST', '/checkout/quote', body)
      .then((quote) => setPriced({ key: quoteKey, quote, error: null }))
      .catch((e) => setPriced({ key: quoteKey, quote: null, error: e instanceof ApiError ? e.message : t.checkout.quoteError }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-price only when the request changes
  }, [quoteKey]);
  const current = priced && priced.key === quoteKey ? priced : null;
  const quote = current?.quote ?? null;
  const quoteError = current?.error ?? null;
  const quoting = quoteKey !== null && current === null;

  if (loadError) return <Notice tone="error">{loadError}</Notice>;
  if (!branches || !addresses || !cart.loaded) return <Spinner label={t.common.loading} />;
  if (cart.itemCount === 0) {
    return (
      <>
        <PageTitle title={t.checkout.title} />
        <Notice>{t.common.cartEmpty}</Notice>
        <ButtonLink href="/shop" className="mt-4">{t.common.browseProducts}</ButtonLink>
      </>
    );
  }

  const placeOrder = async () => {
    if (!ready || !contact.slot) return;
    setPlacing(true);
    setPlaceError(null);
    const body: CheckoutRequest = {
      branchId,
      fulfilmentType: fulfilment,
      slot: contact.slot,
      contactName: contact.contactName.trim(),
      contactPhone: contact.contactPhone,
      ...(fulfilment === 'DELIVERY' && addressId !== null && { addressId }),
      ...(contact.notes.trim() && { notes: contact.notes.trim() }),
    };
    try {
      const order = await api<Order>('POST', '/orders', body);
      await cart.reload(); // the server emptied the cart
      router.push(`/orders/${order.orderNumber}/pay`);
    } catch (e) {
      setPlaceError(e instanceof ApiError ? e : new ApiError(0, 'INTERNAL_ERROR', t.checkout.placeError));
      setPlacing(false);
    }
  };

  return (
    <>
      <PageTitle title={t.checkout.title} />
      <form
        className="grid gap-6 lg:grid-cols-[1fr_22rem]"
        onSubmit={(e) => {
          e.preventDefault();
          placeOrder();
        }}
      >
        <div className="flex flex-col gap-6">
          <Card>
            <CheckoutStep1
              branches={branches}
              addresses={addresses}
              fulfilment={fulfilment}
              branchId={branchId}
              addressId={addressId}
              onChange={(next) => {
                if (next.fulfilment) setFulfilment(next.fulfilment);
                if (next.branchId !== undefined) setBranchId(next.branchId);
                if (next.addressId !== undefined) setAddressId(next.addressId);
              }}
            />
          </Card>
          <Card>
            <CheckoutStep2 value={contact} slots={slots} error={placeError} onChange={(next) => setContact((c) => ({ ...c, ...next }))} />
          </Card>
        </div>
        <Card className="flex h-fit flex-col gap-4 lg:sticky lg:top-24">
          <CheckoutStep3 quote={quote} loading={quoting} error={quoteError} isDelivery={fulfilment === 'DELIVERY'} />
          {placeError && <Notice tone="error">{placeError.message}</Notice>}
          <Button type="submit" busy={placing} disabled={!quote || !contact.slot}>
            {t.checkout.placeOrder}
          </Button>
          <p className="text-sm text-muted">{t.checkout.payNote}</p>
        </Card>
      </form>
    </>
  );
}

export default function CheckoutPage() {
  return (
    <RequireRole roles={['BUYER']}>
      <Checkout />
    </RequireRole>
  );
}
