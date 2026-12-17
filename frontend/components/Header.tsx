'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import clsx from 'clsx';
import { LogOut, Menu, Search, ShoppingBasket, User, X } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useCart } from '@/lib/cartContext';
import ThemeToggle from './ThemeToggle';

/** Links depend on the role, mirroring the permission matrix. */
function navFor(role: string | undefined) {
  const links = [{ href: '/shop', label: 'Shop' }, { href: '/branches', label: 'Branches' }];
  if (!role || role === 'BUYER') links.push({ href: '/account/orders', label: 'My orders' });
  if (role === 'BRANCH_REP' || role === 'ADMIN') links.push({ href: '/staff', label: 'Staff' });
  if (role === 'ADMIN') links.push({ href: '/admin/products', label: 'Admin' });
  return links;
}

export default function Header() {
  const { user, loading, logout } = useAuth();
  const { itemCount, canShop } = useCart();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const links = navFor(user?.role);

  const search = (form: FormData) => {
    const q = String(form.get('q') ?? '').trim();
    router.push(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop');
    setOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="font-heading text-xl font-bold text-brand" aria-label="Simba Supermarket, home">
          Simba
        </Link>

        <form action={search} role="search" className="relative hidden flex-1 md:block">
          <label htmlFor="header-search" className="sr-only">Search products</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input id="header-search" name="q" type="search" placeholder="Search 789 products" className="min-h-11 w-full rounded-lg border border-line bg-canvas pl-9 pr-3" />
        </form>

        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} aria-current={pathname.startsWith(l.href) ? 'page' : undefined}
              className={clsx('rounded-lg px-3 py-2 font-semibold hover:bg-brand-soft', pathname.startsWith(l.href) && 'text-brand')}>
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <ThemeToggle />
          {canShop && (
            <Link href="/cart" className="relative inline-flex size-11 items-center justify-center rounded-lg hover:bg-brand-soft" aria-label={`Cart, ${itemCount} items`}>
              <ShoppingBasket className="size-5" aria-hidden />
              {itemCount > 0 && (
                <span className="absolute right-0.5 top-0.5 min-w-5 rounded-full bg-brand px-1 text-center text-xs font-bold leading-5 text-on-brand">{itemCount}</span>
              )}
            </Link>
          )}
          {!loading && (user ? (
            <div className="hidden items-center gap-1 md:flex">
              <Link href="/account" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 font-semibold hover:bg-brand-soft">
                <User className="size-4" aria-hidden />
                {user.fullName.split(' ')[0]}
              </Link>
              <button type="button" onClick={() => logout().then(() => router.push('/'))} className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-brand-soft" aria-label="Log out">
                <LogOut className="size-4" aria-hidden />
              </button>
            </div>
          ) : (
            <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="hidden min-h-11 items-center rounded-lg bg-brand px-4 font-semibold text-on-brand hover:bg-brand-strong md:inline-flex">
              Log in
            </Link>
          ))}
          <button type="button" className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-brand-soft md:hidden"
            aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}>
            {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </button>
        </div>
      </div>

      {open && (
        <div id="mobile-menu" className="border-t border-line px-4 pb-4 md:hidden">
          <form action={search} role="search" className="py-3">
            <label htmlFor="mobile-search" className="sr-only">Search products</label>
            <input id="mobile-search" name="q" type="search" placeholder="Search products" className="min-h-11 w-full rounded-lg border border-line bg-canvas px-3" />
          </form>
          <nav aria-label="Mobile" className="flex flex-col">
            {links.map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 font-semibold hover:bg-brand-soft">{l.label}</Link>
            ))}
            {user ? (
              <>
                <Link href="/account" onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 font-semibold hover:bg-brand-soft">My account</Link>
                <button type="button" onClick={() => logout().then(() => { setOpen(false); router.push('/'); })} className="rounded-lg px-2 py-3 text-left font-semibold hover:bg-brand-soft">Log out</button>
              </>
            ) : (
              <Link href="/login" onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 font-semibold text-brand hover:bg-brand-soft">Log in or create an account</Link>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
