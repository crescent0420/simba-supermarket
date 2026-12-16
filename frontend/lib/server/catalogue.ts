// Server-side reads of public catalogue data, used by server components (good for search
// engines and a fast first paint). Results are cached for a minute.
import 'server-only';
import type { Branch, Category, Page, Product } from '../api/types';
import { BACKEND_URL } from './session';

async function get<T>(path: string): Promise<T | null> {
  const res = await fetch(`${BACKEND_URL}/api/v1${path}`, { next: { revalidate: 60 } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${path} answered ${res.status}`);
  return ((await res.json()) as { data: T }).data;
}

export const getCategories = async () => (await get<Category[]>('/categories')) ?? [];
export const getBranches = async () => (await get<Branch[]>('/branches')) ?? [];
export const getProducts = async (search: string) => (await get<Page<Product>>(`/products${search}`))!;
export const getProduct = (slug: string) => get<Product>(`/products/slug/${encodeURIComponent(slug)}`);
export const getRelated = async (slug: string) => (await get<Product[]>(`/products/slug/${encodeURIComponent(slug)}/related`)) ?? [];
