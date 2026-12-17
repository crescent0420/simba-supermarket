'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth';

const STAFF = [
  { href: '/staff', label: 'Dashboard' },
  { href: '/staff/orders', label: 'Orders' },
  { href: '/staff/stock', label: 'Stock' },
];
const ADMIN = [
  { href: '/admin/products', label: 'Products' },
  { href: '/admin/categories', label: 'Categories' },
  { href: '/admin/branches', label: 'Branches' },
  { href: '/admin/users', label: 'Users' },
];

/** Tabs for the staff and admin screens. Admin tabs only show for admins. */
export default function StaffNav() {
  const pathname = usePathname();
  const { user } = useAuth();
  const links = user?.role === 'ADMIN' ? [...STAFF, ...ADMIN] : STAFF;
  const active = (href: string) => (href === '/staff' ? pathname === href : pathname.startsWith(href));
  return (
    <nav aria-label="Staff" className="-mx-1 mb-6 flex gap-1 overflow-x-auto border-b border-line pb-px">
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={active(l.href) ? 'page' : undefined}
          className={clsx(
            'inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 font-semibold',
            active(l.href) ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink',
          )}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
