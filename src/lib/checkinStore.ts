/**
 * What HR's check-in scanner keeps on the phone, so it works with no internet at the venue:
 *  - the guest list (name, department, table, seat and check-in time; never emails or pass codes), and
 *  - the check-ins made on this phone that the server has not confirmed yet.
 * Guests are found by a hash of the pass code in their QR, the same hash the server makes.
 */
export type RosterGuest = { id: string; name: string; department: string; table: string; seat: string; checkedInAt: string; test: boolean };
export type Roster = { savedAt: string; closesAt: string; guests: RosterGuest[] };
export type Entry = { id: string; at: string; via: 'QR' | 'Name'; undo?: boolean };

const LIST = 'imet-checkin-list-v1';
const QUEUE = 'imet-checkin-queue-v1';

function read<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

export const readRoster = () => read<Roster | null>(LIST, null);
export const saveRoster = (r: Roster) => write(LIST, r);
export const readQueue = () => read<Entry[]>(QUEUE, []);
export const saveQueue = (q: Entry[]) => write(QUEUE, q);
/** Adds a check-in (or undo) to the phone's queue; it stays there until the server confirms it. */
export function enqueue(e: Entry) {
  const q = readQueue(); q.push(e);
  if (!saveQueue(q)) throw new Error('This phone could not save the check-in. Free some storage, or check in with another phone.');
  return q;
}
/** Removes the first `n` entries, the ones just confirmed by the server; later ones stay. */
export const dropSent = (n: number) => saveQueue(readQueue().slice(n));
export function forgetAll() {
  try { localStorage.removeItem(LIST); localStorage.removeItem(QUEUE); } catch { /* storage unavailable */ }
}

/** Each guest's check-in time on this phone: the list from the server, then this phone's own queue. */
export function effectiveTimes(roster: Roster | null, queue: Entry[]) {
  const times = new Map((roster?.guests ?? []).map((g) => [g.id, g.checkedInAt]));
  for (const e of queue) {
    if (e.undo) times.set(e.id, '');
    else { const t = times.get(e.id); if (!t || e.at < t) times.set(e.id, e.at); }
  }
  return times;
}

const TOKEN_RE = /^[a-f0-9]{32}$/i;
/** The pass code in a scanned QR: the code itself, or a pass link with ?token=. */
export function passCode(text: string) {
  const value = String(text || '').trim();
  if (TOKEN_RE.test(value)) return value.toLowerCase();
  try {
    const token = new URL(value).searchParams.get('token');
    if (token && TOKEN_RE.test(token)) return token.toLowerCase();
  } catch { /* not a link */ }
  return null;
}

/** The id the server gives each guest: the first 24 hex digits of the SHA-256 of their pass code. */
export async function checkinId(token: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

/** Lower case without accents, for finding a name however it is typed. */
export const fold = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
