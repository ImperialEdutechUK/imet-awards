/** Dates on the staff dashboard are always shown and entered in Sri Lanka time (UTC+05:30, no daylight saving). */
const TZ = 'Asia/Colombo';
const OFFSET = '+05:30';

const full = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
const short = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });

export const formatWhen = (iso: string) => (iso && !Number.isNaN(Date.parse(iso)) ? full.format(new Date(iso)) : '');
export const formatShort = (iso: string) => (iso && !Number.isNaN(Date.parse(iso)) ? short.format(new Date(iso)) : '');

/** ISO time to the value a datetime-local input expects, in Sri Lanka time. */
export function toLocalInput(iso: string) {
  if (!iso || Number.isNaN(Date.parse(iso))) return '';
  const shifted = new Date(Date.parse(iso) + (5 * 60 + 30) * 60000);
  return shifted.toISOString().slice(0, 16);
}

/** A datetime-local value, read as Sri Lanka time, to ISO. */
export const fromLocalInput = (value: string) => (value ? new Date(`${value}:00${OFFSET}`).toISOString() : '');
