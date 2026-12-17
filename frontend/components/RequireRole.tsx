'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useAuth } from '@/lib/auth';
import type { Role } from '@/lib/api/types';
import { Notice, Spinner } from './ui';

/**
 * Shows the page only to the right roles. This is for a clear screen only:
 * the real protection is the API's PermissionGuard, which refuses the data anyway.
 */
export default function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [loading, user, router, pathname]);

  if (loading || !user) return <Spinner />;
  if (!roles.includes(user.role)) return <Notice tone="error">This page is not available for your account.</Notice>;
  return <>{children}</>;
}
