import type { ReactNode } from 'react';
import RequireRole from '@/components/RequireRole';
import StaffNav from '@/components/StaffNav';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <RequireRole roles={['ADMIN']}>
      <StaffNav />
      {children}
    </RequireRole>
  );
}
