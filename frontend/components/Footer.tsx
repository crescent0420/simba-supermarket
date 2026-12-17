import Link from 'next/link';
import { getT } from '@/lib/i18n/server';

export default async function Footer() {
  const t = await getT();
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-col gap-1">
          <p>{t.footer.tagline}</p>
          <p className="text-xs">{t.footer.notice}</p>
        </div>
        <nav aria-label={t.footer.label} className="flex gap-4">
          <Link href="/shop" className="hover:text-ink">{t.header.shop}</Link>
          <Link href="/branches" className="hover:text-ink">{t.header.branches}</Link>
          <Link href="/account/orders" className="hover:text-ink">{t.header.myOrders}</Link>
        </nav>
      </div>
    </footer>
  );
}
