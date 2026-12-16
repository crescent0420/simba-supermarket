// Money helpers. All amounts are whole Rwandan francs.

/** The deposit due now: percent of the total, rounded up to a whole franc. */
export function depositFor(total: number, percent: number): number {
  return Math.ceil((total * percent) / 100);
}
