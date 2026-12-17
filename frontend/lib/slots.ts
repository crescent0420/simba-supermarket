// Delivery and pickup time slots: 2-hour windows from 08:00 to 20:00, Kigali time,
// for today (starting at least one hour from now) and the next two days.
// The API stores the slot as plain text, e.g. "Tue 17 Dec 14:00-16:00".

const KIGALI = 'Africa/Kigali';
const OPEN_HOUR = 8;
const CLOSE_HOUR = 20;
const SLOT_HOURS = 2;

function kigaliParts(date: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: KIGALI,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { label: `${get('weekday')} ${get('day')} ${get('month')}`, hour: Number(get('hour')) };
}

const pad = (h: number) => `${String(h).padStart(2, '0')}:00`;

export function upcomingSlots(now = new Date(), days = 3): string[] {
  const slots: string[] = [];
  for (let d = 0; d < days; d++) {
    const day = new Date(now.getTime() + d * 24 * 60 * 60 * 1000);
    const { label } = kigaliParts(day);
    // On the first day, the earliest slot starts at least one full hour from now.
    const earliest = d === 0 ? kigaliParts(now).hour + 2 : OPEN_HOUR;
    for (let start = OPEN_HOUR; start + SLOT_HOURS <= CLOSE_HOUR; start += SLOT_HOURS) {
      if (start >= earliest) slots.push(`${label} ${pad(start)}-${pad(start + SLOT_HOURS)}`);
    }
  }
  return slots;
}
