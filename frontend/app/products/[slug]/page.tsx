import type { Metadata } from 'next';
import Image from 'next/image';
import { canOptimize } from '@/lib/images';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import AddToCart from '@/components/AddToCart';
import Price from '@/components/Price';
import ProductCard from '@/components/ProductCard';
import WishlistButton from '@/components/WishlistButton';
import { getProduct, getRelated } from '@/lib/server/catalogue';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  return { title: product?.name ?? 'Product not found' };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [product, related] = await Promise.all([getProduct(slug), getRelated(slug)]);
  if (!product) notFound();

  return (
    <div className="flex flex-col gap-10">
      <div>
        <Link href={`/shop?category=${product.category.slug}`} className="inline-flex min-h-11 items-center gap-1 font-semibold text-muted hover:text-ink">
          <ChevronLeft className="size-4" aria-hidden /> {product.category.name}
        </Link>
        <div className="mt-2 grid gap-8 md:grid-cols-2">
          <div className="relative aspect-square overflow-hidden rounded-card border border-line bg-surface">
            {product.imageUrl ? (
              <Image src={product.imageUrl} unoptimized={!canOptimize(product.imageUrl)} alt={product.name} fill priority sizes="(min-width: 768px) 50vw, 100vw" className="object-contain p-6" />
            ) : (
              <div className="flex h-full items-center justify-center text-muted">No photo</div>
            )}
          </div>
          <div className="flex flex-col gap-4">
            <h1 className="text-2xl font-bold sm:text-3xl">{product.name}</h1>
            <Price product={product} large />
            <p className="text-muted">Sold per {product.unit}</p>
            <p className={product.inStock ? 'font-semibold text-fresh' : 'font-semibold text-danger'}>
              {product.inStock ? 'In stock' : 'Out of stock'}
            </p>
            {product.description && <p>{product.description}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <AddToCart product={product} size="page" />
              <WishlistButton productId={product.id} />
            </div>
            <p className="rounded-lg bg-brand-soft p-3 text-sm">
              Pay 30% now with mobile money, the rest when you collect it or it is delivered.
            </p>
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related">
          <h2 id="related" className="mb-4 text-xl font-bold">More from {product.category.name}</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {related.map((p) => (
              <li key={p.id} className="flex">
                <ProductCard product={p} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
