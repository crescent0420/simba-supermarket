'use client';

import { useEffect, useState } from 'react';
import { Button, Field, Notice, PageTitle, Spinner } from '@/components/ui';
import { ApiError, api, query } from '@/lib/api/client';
import type { Page, Product } from '@/lib/api/types';

function StockRow({ product, onSaved }: { product: Product; onSaved: (p: Product) => void }) {
  const [value, setValue] = useState(String(product.stockQty ?? 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = value !== String(product.stockQty ?? 0);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      onSaved(await api<Product>('PATCH', `/inventory/${product.id}`, { stockQty: Number(value) }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <tr className="border-b border-line last:border-0">
      <td className="p-3">{product.name}<span className="block text-muted">{product.category.name} · {product.unit}</span></td>
      <td className="p-3">
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <input
            id={`stock-${product.id}`}
            aria-label={`Stock for ${product.name}`}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `stock-${product.id}-error` : undefined}
            type="number"
            min={0}
            step={1}
            required
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="min-h-11 w-24 rounded-lg border border-line bg-surface px-3 text-base tabular-nums focus:border-ink"
          />
          <Button type="submit" variant="secondary" busy={busy} disabled={!changed}>Save</Button>
        </form>
        {error && <p id={`stock-${product.id}-error`} className="mt-1 text-sm text-danger">{error}</p>}
      </td>
    </tr>
  );
}

export default function StockPage() {
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<Product> | null>(null);

  useEffect(() => {
    api<Page<Product>>('GET', `/products${query({ q: search, page, pageSize: 25, sort: 'name_asc' })}`).then(setData);
  }, [search, page]);

  const items = data ? (lowOnly ? data.items.filter((p) => (p.stockQty ?? 0) <= 5) : data.items) : [];
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <>
      <PageTitle title="Stock" />
      <form className="mb-6 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); setPage(1); }}>
        <div className="min-w-60 flex-1"><Field id="q" label="Find a product" type="search" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Button type="submit" variant="secondary">Search</Button>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-brand" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
          Only 5 or fewer on this page
        </label>
      </form>
      <p className="mb-3 text-sm text-muted">Stock is shared by all branches. It goes down when a customer pays the deposit and back up if that order is cancelled.</p>
      {!data ? <Spinner /> : items.length === 0 ? <Notice>No products found.</Notice> : (
        <div className="overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead><tr className="border-b border-line text-muted"><th scope="col" className="p-3 font-semibold">Product</th><th scope="col" className="p-3 font-semibold">In stock</th></tr></thead>
            <tbody>
              {items.map((p) => (
                <StockRow key={p.id} product={p} onSaved={(saved) => setData((d) => d && { ...d, items: d.items.map((x) => (x.id === saved.id ? saved : x)) })} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center gap-3">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="text-sm">Page {page} of {pages}</span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
        </nav>
      )}
    </>
  );
}
