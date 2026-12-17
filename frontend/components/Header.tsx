'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import clsx from 'clsx';
import { LogOut, Menu, Search, ShoppingBasket, User, X } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useCart } from '@/lib/cartContext';
import ThemeToggle from './ThemeToggle';
import LanguageSwitcher from './LanguageSwitcher';
import { useT } from '@/lib/i18n/client';
import type { Dictionary } from '@/lib/i18n';

/** Links depend on the role, mirroring the permission matrix. */
function navFor(role: string | undefined, t: Dictionary) {
  const links = [{ href: '/shop', label: t.header.shop }, { href: '/branches', label: t.header.branches }];
  if (!role || role === 'BUYER') links.push({ href: '/account/orders', label: t.header.myOrders });
  if (role === 'BRANCH_REP' || role === 'ADMIN') links.push({ href: '/staff', label: t.header.staff });
  if (role === 'ADMIN') links.push({ href: '/admin/products', label: t.header.admin });
  return links;
}

export default function Header() {
  const { user, loading, logout } = useAuth();
  const { itemCount, canShop } = useCart();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const t = useT();
  const links = navFor(user?.role, t);

  const search = (form: FormData) => {
    const q = String(form.get('q') ?? '').trim();
    router.push(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop');
    setOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 shadow-md">
      {/* Orange bar with white text, like the Simba 2.0 design. */}
      <div className="site-bar bg-header text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            {/* Round white badge: reads on the orange bar in both themes. */}
            <Image src="/logo.png" alt="" width={44} height={44} priority className="size-11 rounded-full ring-2 ring-white/70" />
            {/* The link's name is its visible text; on phones only the badge shows, so it gets a hidden name. */}
            <span className="sr-only sm:hidden">{t.header.home}</span>
            <span className="hidden flex-col leading-tight sm:flex">
              <span className="font-heading text-xl font-bold">Simba</span>
              <span className="text-xs font-semibold text-white">{t.header.tagline}</span>
            </span>
          </Link>

          <form action={search} role="search" className="relative hidden flex-1 md:block">
            <label htmlFor="header-search" className="sr-only">{t.header.searchLabel}</label>
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input id="header-search" name="q" type="search" placeholder={t.header.searchPlaceholder}
              className="min-h-11 w-full rounded-full border-0 bg-surface pl-10 pr-4 text-ink placeholder:text-muted" />
          </form>

          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {links.map((l) => (
              <Link key={l.href} href={l.href} aria-current={pathname.startsWith(l.href) ? 'page' : undefined}
                className={clsx('rounded-full px-3 py-2 font-semibold hover:bg-black/15', pathname.startsWith(l.href) && 'bg-black/20')}>
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1 md:ml-0">
            <LanguageSwitcher />
            <ThemeToggle />
            {canShop && (
              <Link href="/cart" aria-label={t.header.cart(itemCount)}
                className="relative inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-3 font-semibold text-header hover:bg-white/90 sm:px-4">
                <ShoppingBasket className="size-5" aria-hidden />
                <span className="hidden sm:inline">{t.header.cartButton}</span>
                {itemCount > 0 && (
                  <span className="min-w-5 rounded-full bg-header px-1.5 text-center text-xs font-bold leading-5 text-white">{itemCount}</span>
                )}
              </Link>
            )}
            {!loading && (user ? (
              <div className="hidden items-center gap-1 md:flex">
                <Link href="/account" className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 font-semibold hover:bg-black/15">
                  <User className="size-4" aria-hidden />
                  {user.fullName.split(' ')[0]}
                </Link>
                <button type="button" onClick={() => logout().then(() => router.push('/'))} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-black/15" aria-label={t.header.logOut}>
                  <LogOut className="size-4" aria-hidden />
                </button>
              </div>
            ) : (
              <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="hidden min-h-11 items-center rounded-full border-2 border-white px-4 font-semibold hover:bg-black/15 md:inline-flex">
                {t.header.logIn}
              </Link>
            ))}
            <button type="button" className="inline-flex size-11 items-center justify-center rounded-full hover:bg-black/15 md:hidden"
              aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? t.header.closeMenu : t.header.openMenu} onClick={() => setOpen(!open)}>
              {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
            </button>
          </div>
        </div>
      </div>

      {open && (
        <div id="mobile-menu" className="border-b border-line bg-surface px-4 pb-4 md:hidden">
          <form action={search} role="search" className="py-3">
            <label htmlFor="mobile-search" className="sr-only">{t.header.searchLabel}</label>
            <input id="mobile-search" name="q" type="search" placeholder={t.header.searchLabel} className="min-h-11 w-full rounded-full border border-line bg-canvas px-4" />
          </form>
          <nav aria-label="Mobile" className="flex flex-col">
            {links.map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 font-semibold hover:bg-brand-soft">{l.label}</Link>
            ))}
            {user ? (
              <>
                <Link href="/account" onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 font-semibold hover:bg-brand-soft">{t.header.myAccount}</Link>
                <button type="button" onClick={() => logout().then(() => { setOpen(false); router.push('/'); })} className="rounded-lg px-2 py-3 text-left font-semibold hover:bg-brand-soft">{t.header.logOut}</button>
              </>
            ) : (
              <Link href="/login" onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 font-semibold text-brand hover:bg-brand-soft">{t.header.logInOrRegister}</Link>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
