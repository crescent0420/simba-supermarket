import type { Metadata } from 'next';
import { MapPin } from 'lucide-react';
import { PageTitle } from '@/components/ui';
import { getBranches } from '@/lib/server/catalogue';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).meta.branches };
}

// Rendered when a visitor asks for the page (not at build time), because the data comes from
// the API, which is not running during `next build`. Fetches are still cached for 60 seconds.
export const dynamic = 'force-dynamic';

export default async function BranchesPage() {
  const [branches, t] = await Promise.all([getBranches(), getT()]);
  return (
    <>
      <PageTitle title={t.branches.count(branches.length)} />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {branches.map((b) => (
          <li key={b.id} className="rounded-card border border-line bg-surface p-5">
            <h2 className="text-lg font-semibold">{b.name}</h2>
            <p className="mt-1 flex items-start gap-2 text-muted">
              <MapPin className="mt-1 size-4 shrink-0" aria-hidden />
              {b.address}, {b.district}
            </p>
            {b.openingHours && <p className="mt-1 text-sm text-muted">{b.openingHours}</p>}
            <p className="mt-2 text-sm font-semibold">{b.latitude !== null ? t.branches.pickupAndDelivery : t.branches.pickupOnly}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
