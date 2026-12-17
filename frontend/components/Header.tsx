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
    <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2 font-heading text-xl font-bold text-brand" aria-label={t.header.home}>
          {/* Round white badge: reads on the light and the dark theme. */}
          <Image src="/logo.png" alt="" width={40} height={40} priority className="size-10 rounded-full ring-1 ring-line" />
          <span className="hidden sm:inline">Simba</span>
        </Link>

        <form action={search} role="search" className="relative hidden flex-1 md:block">
          <label htmlFor="header-search" className="sr-only">{t.header.searchLabel}</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input id="header-search" name="q" type="search" placeholder={t.header.searchPlaceholder} className="min-h-11 w-full rounded-lg border border-line bg-canvas pl-9 pr-3" />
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
          <LanguageSwitcher />
          <ThemeToggle />
          {canShop && (
            <Link href="/cart" className="relative inline-flex size-11 items-center justify-center rounded-lg hover:bg-brand-soft" aria-label={t.header.cart(itemCount)}>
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
              <button type="button" onClick={() => logout().then(() => router.push('/'))} className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-brand-soft" aria-label={t.header.logOut}>
                <LogOut className="size-4" aria-hidden />
              </button>
            </div>
          ) : (
            <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="hidden min-h-11 items-center rounded-lg bg-brand px-4 font-semibold text-on-brand hover:bg-brand-strong md:inline-flex">
              {t.header.logIn}
            </Link>
          ))}
          <button type="button" className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-brand-soft md:hidden"
            aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? t.header.closeMenu : t.header.openMenu} onClick={() => setOpen(!open)}>
            {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </button>
        </div>
      </div>

      {open && (
        <div id="mobile-menu" className="border-t border-line px-4 pb-4 md:hidden">
          <form action={search} role="search" className="py-3">
            <label htmlFor="mobile-search" className="sr-only">{t.header.searchLabel}</label>
            <input id="mobile-search" name="q" type="search" placeholder={t.header.searchLabel} className="min-h-11 w-full rounded-lg border border-line bg-canvas px-3" />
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
