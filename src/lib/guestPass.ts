/**
 * A guest's personal pass. Guests open their invitation from the link in their email, or on the
 * website by typing the email address HR invited them with. Nothing is remembered on the device:
 * each visit asks again, and earlier versions' saved passes are removed (forgetSavedPass).
 */
const TOKEN_RE = /^[a-f0-9]{32}$/i;

export const isPassCode = (value: unknown): value is string => typeof value === 'string' && TOKEN_RE.test(value);

export type SavedGuest = { name: string; department?: string; table?: string; seat?: string };

/** Earlier versions kept the pass and the guest's details on the device; this clears them. */
export function forgetSavedPass() {
  try {
    window.localStorage.removeItem('imet-awards-pass');
    window.localStorage.removeItem('imet-awards-guest');
  } catch { /* storage unavailable */ }
}

/** Thrown when the site itself refused the pass (unknown or invalid), as opposed to no connection. */
export class PassRefused extends Error {}

/** Loads the guest's details from their pass code (the link in their email). */
export async function fetchGuest(token: string): Promise<SavedGuest> {
  const res = await fetch(`/api/invite?token=${encodeURIComponent(token)}`, { cache: 'no-store' });
  const data = await res.json().catch(() => null);
  if (res.ok && data?.ok) return data.guest as SavedGuest;
  if (data && data.ok === false && res.status >= 400 && res.status < 500) throw new PassRefused(data.error || 'Your details could not be loaded');
  throw new Error('No connection to the event website. Please check your internet connection and try again.');
}

/** Finds the guest's invitation by the email address HR invited them with. */
export async function findByEmail(email: string): Promise<{ token: string; guest: SavedGuest }> {
  let res: Response;
  try {
    res = await fetch('/api/invite/find', {
      method: 'POST', cache: 'no-store', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }),
    });
  } catch {
    throw new Error('No connection to the event website. Please check your internet connection and try again.');
  }
  const data = await res.json().catch(() => null);
  if (res.ok && data?.ok && isPassCode(data.token)) return { token: data.token, guest: data.guest as SavedGuest };
  throw new Error(data?.error || 'Something went wrong. Please try again.');
}
