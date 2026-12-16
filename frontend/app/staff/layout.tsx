import type { ReactNode } from 'react';
import RequireRole from '@/components/RequireRole';
import StaffNav from '@/components/StaffNav';

export default function StaffLayout({ children }: { children: ReactNode }) {
  return (
    <RequireRole roles={['BRANCH_REP', 'ADMIN']}>
      <StaffNav />
      {children}
    </RequireRole>
  );
}
