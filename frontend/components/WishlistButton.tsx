'use client';

import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { api } from '@/lib/api/client';
import type { Product } from '@/lib/api/types';
import { useAuth } from '@/lib/auth';
import { useT } from '@/lib/i18n/client';

/** Save for later. Only buyers have a wishlist (wishlist.manage). */
export default function WishlistButton({ productId }: { productId: number }) {
  const { user } = useAuth();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const t = useT();

  useEffect(() => {
    if (user?.role !== 'BUYER') return;
    api<Product[]>('GET', '/wishlist').then((list) => setSaved(list.some((p) => p.id === productId))).catch(() => undefined);
  }, [user, productId]);

  if (user?.role !== 'BUYER') return null;

  const toggle = async () => {
    setBusy(true);
    try {
      await api(saved ? 'DELETE' : 'PUT', `/wishlist/${productId}`);
      setSaved(!saved);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" onClick={toggle} disabled={busy} aria-pressed={saved}
      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface px-4 font-semibold hover:border-ink disabled:opacity-50">
      <Heart className={saved ? 'size-4 fill-brand text-brand' : 'size-4'} aria-hidden />
      {saved ? t.product.saved : t.product.save}
    </button>
  );
}
