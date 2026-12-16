'use client';

import { useEffect, useState } from 'react';
import ProductCard from '@/components/ProductCard';
import RequireRole from '@/components/RequireRole';
import { ButtonLink, Notice, PageTitle, Spinner } from '@/components/ui';
import { api } from '@/lib/api/client';
import type { Product } from '@/lib/api/types';

function Saved() {
  const [products, setProducts] = useState<Product[] | null>(null);
  useEffect(() => {
    api<Product[]>('GET', '/wishlist').then(setProducts);
  }, []);

  if (!products) return <Spinner />;
  return (
    <>
      <PageTitle title="Saved for later" />
      {products.length === 0 ? (
        <>
          <Notice>Nothing saved yet. Tap the heart on a product page to save it here.</Notice>
          <ButtonLink href="/shop" className="mt-4">Browse products</ButtonLink>
        </>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {products.map((p) => (
            <li key={p.id} className="flex">
              <ProductCard product={p} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function SavedPage() {
  return (
    <RequireRole roles={['BUYER']}>
      <Saved />
    </RequireRole>
  );
}
