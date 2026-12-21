import { event, venueFull } from '../src/lib/event';
import type { EventInfo } from './emails';

/** Event details for emails come from the same file as the website, so they always agree. */
export const eventInfo = (baseUrl: string): EventInfo => ({
  title: event.name,
  dateText: `${event.dayText}, ${event.dateText}`,
  timeText: `${event.timeText.replace(' – ', ' to ')}, Sri Lanka time`,
  venue: venueFull,
  startISO: event.startISO,
  attendanceClosesISO: event.attendanceClosesISO,
  baseUrl: baseUrl.replace(/\/$/, ''),
  // The pieces of the date, laid out like the printed pieces.
  day: part(event.startISO, { weekday: 'long' }),
  dayNum: part(event.startISO, { day: 'numeric' }),
  month: part(event.startISO, { month: 'long' }),
  year: part(event.startISO, { year: 'numeric' }),
  startTime: event.startText,
  endTime: event.timeText.split(/\s+[–-]\s+/)[1] ?? '',
  ballroom: event.ballroom,
  level: event.level,
  venueName: event.venue,
  address: event.address,
  place: event.location,
  dressCode: event.dressCode,
  theme: event.theme.map((t) => ({ name: t.name.replace(/^Red \((.+)\)$/, '$1'), colour: t.colour })),
  checkInNote: event.checkInNote,
  route: event.route.map((r) => ({ heading: r.heading, detail: r.detail })),
});
const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo', ...o }).format(new Date(iso));
