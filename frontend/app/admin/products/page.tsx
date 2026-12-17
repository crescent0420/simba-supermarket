'use client';

import { useEffect, useState } from 'react';
import { Button, Card, Field, Notice, PageTitle, SelectField, Spinner } from '@/components/ui';
import { ApiError, api, query } from '@/lib/api/client';
import type { Category, Page, Product } from '@/lib/api/types';
import { rwf } from '@/lib/format';
import { onFormSubmit } from '@/lib/forms';

function ProductForm({ product, categories, onSaved, onCancel }: { product?: Product; categories: Category[]; onSaved: () => void; onCancel: () => void }) {
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (form: FormData) => {
    setBusy(true);
    setError(null);
    const text = (k: string) => String(form.get(k) ?? '').trim();
    const int = (k: string) => (text(k) === '' ? null : Number(text(k)));
    try {
      if (product) {
        // Empty optional fields are sent as null so an admin can clear a discount or a photo.
        await api('PATCH', `/products/${product.id}`, {
          name: text('name'),
          description: text('description') || null,
          unit: text('unit') || 'Pcs',
          price: int('price'),
          discountPrice: int('discountPrice'),
          imageUrl: text('imageUrl') || null,
          categoryId: Number(form.get('categoryId')),
          isActive: form.get('isActive') === 'on',
        });
      } else {
        await api('POST', '/products', {
          name: text('name'),
          ...(text('description') && { description: text('description') }),
          unit: text('unit') || 'Pcs',
          price: int('price'),
          ...(int('discountPrice') !== null && { discountPrice: int('discountPrice') }),
          ...(text('imageUrl') && { imageUrl: text('imageUrl') }),
          stockQty: int('stockQty') ?? 0,
          categoryId: Number(form.get('categoryId')),
        });
      }
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e : null);
      setBusy(false);
    }
  };

  const fe = (f: string) => error?.fieldError(f);
  return (
    <Card className="mb-6">
      <h2 className="mb-4 font-heading text-lg font-semibold">{product ? `Edit ${product.name}` : 'Add a product'}</h2>
      <form onSubmit={onFormSubmit(submit)} className="grid gap-4 sm:grid-cols-2">
        <Field id="name" name="name" label="Name" required minLength={2} maxLength={200} defaultValue={product?.name} error={fe('name')} />
        <SelectField id="categoryId" name="categoryId" label="Category" required defaultValue={product?.category.id ?? ''}>
          <option value="" disabled>Choose a category</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}{c.isActive === false ? ' (inactive)' : ''}</option>)}
        </SelectField>
        <Field id="price" name="price" label="Price (RWF)" type="number" min={1} step={1} required defaultValue={product?.price} error={fe('price')} />
        <Field id="discountPrice" name="discountPrice" label="Discount price (optional)" type="number" min={1} step={1} defaultValue={product?.discountPrice ?? ''} hint="Must be lower than the price" error={fe('discountPrice')} />
        <Field id="unit" name="unit" label="Unit" maxLength={20} defaultValue={product?.unit ?? 'Pcs'} hint="For example Pcs, Kg, L" error={fe('unit')} />
        {!product && <Field id="stockQty" name="stockQty" label="Starting stock" type="number" min={0} step={1} defaultValue={0} error={fe('stockQty')} />}
        <div className="sm:col-span-2">
          <Field id="imageUrl" name="imageUrl" label="Photo link (optional)" type="url" defaultValue={product?.imageUrl ?? ''} error={fe('imageUrl')} />
        </div>
        <div className="flex flex-col gap-1 sm:col-span-2">
          <label htmlFor="description" className="text-sm font-semibold">Description (optional)</label>
          <textarea id="description" name="description" rows={3} maxLength={2000} defaultValue={product?.description ?? ''} className="rounded-lg border border-line bg-surface px-3 py-2 text-base focus:border-ink" />
        </div>
        {product && (
          <label className="flex min-h-11 items-center gap-2 sm:col-span-2">
            <input type="checkbox" name="isActive" defaultChecked={product.isActive !== false} className="size-4 accent-brand" />
            On sale (untick to hide it from the shop; products are never deleted)
          </label>
        )}
        {error && error.code !== 'VALIDATION_FAILED' && <div className="sm:col-span-2"><Notice tone="error">{error.message}</Notice></div>}
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" busy={busy}>Save</Button>
          <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Card>
  );
}

export default function AdminProductsPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [visibility, setVisibility] = useState<'active' | 'hidden' | 'all'>('active');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<Product> | null>(null);
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [saved, setSaved] = useState(false);

  const load = () => api<Page<Product>>('GET', `/products${query({ q: search, visibility, page, pageSize: 25, sort: 'newest' })}`).then(setData);
  useEffect(() => {
    api<Category[]>('GET', '/categories').then(setCategories);
  }, []);
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, visibility, page]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <>
      <PageTitle title="Products">{!editing && <Button onClick={() => { setEditing('new'); setSaved(false); }}>Add a product</Button>}</PageTitle>
      {saved && <div className="mb-4"><Notice tone="success">Saved.</Notice></div>}
      {editing && (
        <ProductForm
          key={editing === 'new' ? 'new' : editing.id}
          product={editing === 'new' ? undefined : editing}
          categories={categories}
          onCancel={() => setEditing(null)}
          onSaved={() => { setEditing(null); setSaved(true); load(); }}
        />
      )}
      <form className="mb-6 flex items-end gap-3" onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); setPage(1); }}>
        <div className="flex-1"><Field id="q" label="Find a product" type="search" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <SelectField id="visibility" label="Show" value={visibility} onChange={(e) => { setVisibility(e.target.value as typeof visibility); setPage(1); }}>
          <option value="active">On sale</option>
          <option value="hidden">Hidden</option>
          <option value="all">All</option>
        </SelectField>
        <Button type="submit" variant="secondary">Search</Button>
      </form>
      {!data ? <Spinner /> : data.items.length === 0 ? <Notice>No products found.</Notice> : (
        <div className="overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead><tr className="border-b border-line text-muted">
              <th scope="col" className="p-3 font-semibold">Product</th>
              <th scope="col" className="p-3 font-semibold">Category</th>
              <th scope="col" className="p-3 text-right font-semibold">Price</th>
              <th scope="col" className="p-3 text-right font-semibold">Stock</th>
              <th scope="col" className="p-3"><span className="sr-only">Actions</span></th>
            </tr></thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p.id} className="border-b border-line last:border-0">
                  <td className="p-3">{p.name}<span className="block text-muted">{p.unit}{p.isActive === false && <span className="ml-2 font-semibold text-danger">Hidden</span>}</span></td>
                  <td className="p-3">{p.category.name}</td>
                  <td className="p-3 text-right tabular-nums">{p.discountPrice ? <><s className="text-muted">{rwf(p.price)}</s> {rwf(p.discountPrice)}</> : rwf(p.price)}</td>
                  <td className="p-3 text-right tabular-nums">{p.stockQty}</td>
                  <td className="p-3 text-right"><Button variant="ghost" onClick={() => { setEditing(p); setSaved(false); window.scrollTo({ top: 0 }); }}>Edit</Button></td>
                </tr>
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
