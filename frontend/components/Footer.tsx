import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>Simba Supermarket · Kigali and Musanze · Pay with MTN MoMo or Airtel Money</p>
        <nav aria-label="Footer" className="flex gap-4">
          <Link href="/shop" className="hover:text-ink">Shop</Link>
          <Link href="/branches" className="hover:text-ink">Branches</Link>
          <Link href="/account/orders" className="hover:text-ink">My orders</Link>
        </nav>
      </div>
    </footer>
  );
}
