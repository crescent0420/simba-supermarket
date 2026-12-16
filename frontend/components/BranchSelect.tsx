'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api/client';
import type { Branch } from '@/lib/api/types';
import { SelectField } from './ui';

/** Admins pick a branch (or all); branch reps only ever see their own branch, so they get nothing. */
export default function BranchSelect({ value, onChange, label = 'Branch' }: { value: string; onChange: (v: string) => void; label?: string }) {
  const [branches, setBranches] = useState<Branch[]>([]);
  useEffect(() => {
    api<Branch[]>('GET', '/branches').then(setBranches);
  }, []);
  return (
    <SelectField id="branchFilter" label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">All branches</option>
      {branches.map((b) => (
        <option key={b.id} value={b.id}>{b.name}</option>
      ))}
    </SelectField>
  );
}
