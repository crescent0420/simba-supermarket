/** 12500 -> "RWF 12,500". Money is always whole Rwandan francs. */
export function rwf(amount: number): string {
  return `RWF ${amount.toLocaleString('en-US')}`;
}

/** 3870 metres -> "3.9 km". */
export function km(metres: number): string {
  return `${(metres / 1000).toFixed(1)} km`;
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Africa/Kigali',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: 'Waiting for deposit',
  PENDING: 'Deposit paid',
  CONFIRMED: 'Confirmed',
  PREPARING: 'Being prepared',
  READY: 'Ready',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

export const statusLabel = (status: string) => STATUS_LABELS[status] ?? status;
