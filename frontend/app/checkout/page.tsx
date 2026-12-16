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
import CheckoutStep1, { type Fulfilment } from './CheckoutStep1';
import CheckoutStep2, { type Contact } from './CheckoutStep2';
import CheckoutStep3 from './CheckoutStep3';

function Checkout() {
  const router = useRouter();
  const { user } = useAuth();
  const cart = useCart();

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
      .catch((e) => setLoadError(e instanceof ApiError ? e.message : 'Could not load checkout. Please refresh the page.'));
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
      .catch((e) => setPriced({ key: quoteKey, quote: null, error: e instanceof ApiError ? e.message : 'Could not work out the price.' }));
  }, [quoteKey]);
  const current = priced && priced.key === quoteKey ? priced : null;
  const quote = current?.quote ?? null;
  const quoteError = current?.error ?? null;
  const quoting = quoteKey !== null && current === null;

  if (loadError) return <Notice tone="error">{loadError}</Notice>;
  if (!branches || !addresses || !cart.loaded) return <Spinner />;
  if (cart.itemCount === 0) {
    return (
      <>
        <PageTitle title="Checkout" />
        <Notice>Your cart is empty.</Notice>
        <ButtonLink href="/shop" className="mt-4">Browse products</ButtonLink>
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
      setPlaceError(e instanceof ApiError ? e : new ApiError(0, 'INTERNAL_ERROR', 'Could not place the order. Please try again.'));
      setPlacing(false);
    }
  };

  return (
    <>
      <PageTitle title="Checkout" />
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
            Place order and pay deposit
          </Button>
          <p className="text-sm text-muted">You pay the deposit by mobile money on the next screen. The rest is paid when you get your order.</p>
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
