'use client';

import { useEffect, useState } from 'react';
import { Button, Field, Notice, PageTitle, Spinner } from '@/components/ui';
import { ApiError, api } from '@/lib/api/client';
import type { Category } from '@/lib/api/types';

function CategoryRow({ category, onChanged }: { category: Category; onChanged: () => void }) {
  const [name, setName] = useState(category.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patch = async (body: { name?: string; isActive?: boolean }) => {
    setBusy(true);
    setError(null);
    try {
      await api('PATCH', `/categories/${category.id}`, body);
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); patch({ name: name.trim() }); }}>
        <div className="min-w-48 flex-1">
          <Field id={`cat-${category.id}`} label={`Name (${category.productCount ?? 0} products${category.isActive === false ? ', inactive' : ''})`} required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <Button type="submit" variant="secondary" busy={busy} disabled={name.trim() === category.name}>Rename</Button>
        <Button type="button" variant={category.isActive === false ? 'secondary' : 'danger'} onClick={() => patch({ isActive: category.isActive === false })}>
          {category.isActive === false ? 'Turn on' : 'Turn off'}
        </Button>
      </form>
      {error && <Notice tone="error">{error}</Notice>}
    </li>
  );
}

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => api<Category[]>('GET', '/categories').then(setCategories);
  useEffect(() => {
    load();
  }, []);

  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('POST', '/categories', { name: name.trim() });
      setName('');
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not add the category.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageTitle title="Categories" />
      <form className="mb-6 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <div className="min-w-60 flex-1"><Field id="newCategory" label="New category" required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <Button type="submit" busy={busy}>Add</Button>
      </form>
      {error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}
      <p className="mb-3 text-sm text-muted">A category that still has products on sale cannot be turned off. Move or hide its products first.</p>
      {!categories ? <Spinner /> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {categories.map((c) => <CategoryRow key={`${c.id}-${c.name}-${c.isActive}`} category={c} onChanged={load} />)}
        </ul>
      )}
    </>
  );
}
