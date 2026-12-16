'use client';

// One cart for the whole site, whoever is shopping:
// - a guest's cart lives in this browser (localStorage), priced from the product data shown
// - a logged-in buyer's cart lives on the server (/cart), always priced from the database
// - when a guest logs in as a buyer, the browser cart is merged into the server cart
// Staff and admins have no cart (the permission matrix gives cart.manage to buyers only).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, api } from './api/client';
import type { Cart, CartLine, Product } from './api/types';
import { useAuth } from './auth';

const STORAGE_KEY = 'simba-cart-v2';
const MAX_QUANTITY = 99;

interface StoredLine {
  product: Product;
  quantity: number;
}

interface CartState {
  lines: CartLine[];
  itemCount: number;
  subtotal: number;
  /** False for staff and admins. */
  canShop: boolean;
  /** False until the buyer's saved cart has arrived from the server. */
  loaded: boolean;
  /** Product ids the server could not add when the guest cart was merged. */
  skipped: number[];
  busy: boolean;
  error: string | null;
  add: (product: Product, quantity?: number) => Promise<boolean>;
  setQuantity: (productId: number, quantity: number) => Promise<void>;
  remove: (productId: number) => Promise<void>;
  reload: () => Promise<void>;
  quantityOf: (productId: number) => number;
}

const CartContext = createContext<CartState | null>(null);

function readStored(): StoredLine[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((l) => l?.product?.id && Number.isInteger(l.quantity)) : [];
  } catch {
    return [];
  }
}

const toLines = (stored: StoredLine[]): CartLine[] =>
  stored.map((l) => ({ product: l.product, quantity: l.quantity, lineTotal: l.product.currentPrice * l.quantity }));

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const isBuyer = user?.role === 'BUYER';
  const canShop = !user || isBuyer;

  const [guestLines, setGuestLines] = useState<StoredLine[]>([]);
  // The server cart is stored with the id of the buyer it belongs to, so after a logout (or a
  // different buyer logging in) the old cart is simply ignored instead of shown for a moment.
  const [cartState, setCartState] = useState<{ owner: number; cart: Cart } | null>(null);
  const userId = user?.id;
  const serverCart = cartState && cartState.owner === userId ? cartState.cart : null;
  const setServerCart = useCallback((cart: Cart) => {
    if (userId !== undefined) setCartState({ owner: userId, cart });
  }, [userId]);
  const [skipped, setSkipped] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const merged = useRef<number | null>(null);

  // localStorage only exists in the browser, so the guest cart is read after the first render
  // (reading it during render would make the server HTML and the browser HTML differ).
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setGuestLines(readStored()), []);

  const saveGuest = useCallback((lines: StoredLine[]) => {
    setGuestLines(lines);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  }, []);

  const reload = useCallback(async () => {
    if (!isBuyer) return;
    setServerCart(await api<Cart>('GET', '/cart'));
  }, [isBuyer, setServerCart]);

  // After login as a buyer: merge the browser cart once, then use the server cart.
  useEffect(() => {
    if (authLoading) return;
    if (!isBuyer || !user) {
      merged.current = null;
      return;
    }
    if (merged.current === user.id) return;
    merged.current = user.id;
    const local = readStored();
    const run = local.length
      ? api<Cart>('POST', '/cart/merge', { items: local.map((l) => ({ productId: l.product.id, quantity: l.quantity })) }).then((cart) => {
          saveGuest([]);
          setSkipped(cart.skipped ?? []);
          return cart;
        })
      : api<Cart>('GET', '/cart');
    run.then(setServerCart).catch(() => setError('Could not load your cart. Please refresh the page.'));
  }, [authLoading, isBuyer, user, saveGuest, setServerCart]);

  const fail = (e: unknown) => {
    setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
  };

  const add = useCallback(
    async (product: Product, quantity = 1) => {
      setError(null);
      if (!canShop) return false;
      if (!isBuyer) {
        const lines = readStored();
        const existing = lines.find((l) => l.product.id === product.id);
        const next = Math.min((existing?.quantity ?? 0) + quantity, MAX_QUANTITY);
        saveGuest(existing ? lines.map((l) => (l.product.id === product.id ? { product, quantity: next } : l)) : [...lines, { product, quantity }]);
        return true;
      }
      setBusy(true);
      try {
        setServerCart(await api<Cart>('POST', '/cart/items', { productId: product.id, quantity }));
        return true;
      } catch (e) {
        fail(e);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [canShop, isBuyer, saveGuest, setServerCart],
  );

  const setQuantity = useCallback(
    async (productId: number, quantity: number) => {
      setError(null);
      const q = Math.max(1, Math.min(quantity, MAX_QUANTITY));
      if (!isBuyer) {
        saveGuest(readStored().map((l) => (l.product.id === productId ? { ...l, quantity: q } : l)));
        return;
      }
      setBusy(true);
      try {
        setServerCart(await api<Cart>('PATCH', `/cart/items/${productId}`, { quantity: q }));
      } catch (e) {
        fail(e);
      } finally {
        setBusy(false);
      }
    },
    [isBuyer, saveGuest, setServerCart],
  );

  const remove = useCallback(
    async (productId: number) => {
      setError(null);
      if (!isBuyer) {
        saveGuest(readStored().filter((l) => l.product.id !== productId));
        return;
      }
      setBusy(true);
      try {
        setServerCart(await api<Cart>('DELETE', `/cart/items/${productId}`));
      } catch (e) {
        fail(e);
      } finally {
        setBusy(false);
      }
    },
    [isBuyer, saveGuest, setServerCart],
  );

  const value = useMemo<CartState>(() => {
    const lines = isBuyer ? (serverCart?.items ?? []) : canShop ? toLines(guestLines) : [];
    return {
      lines,
      itemCount: lines.reduce((s, l) => s + l.quantity, 0),
      subtotal: lines.reduce((s, l) => s + l.lineTotal, 0),
      canShop,
      loaded: !isBuyer || serverCart !== null,
      skipped,
      busy,
      error,
      add,
      setQuantity,
      remove,
      reload,
      quantityOf: (id: number) => lines.find((l) => l.product.id === id)?.quantity ?? 0,
    };
  }, [isBuyer, serverCart, canShop, guestLines, skipped, busy, error, add, setQuantity, remove, reload]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
}
