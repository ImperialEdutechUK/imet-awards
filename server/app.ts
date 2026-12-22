/**
 * The event's business rules: guest list, invitations, countdown reminders, attendance on the night,
 * the post-event survey and the thank-you email with award winners. Storage and email are passed in, so the
 * same code runs on AWS Lambda, on a laptop and in the tests.
 */
import crypto from 'node:crypto';
import { cardFilename, invitationCard } from './card';
import { inviteEmail, reminderEmail, surveyEmail, thanksEmail, weeklyEmail, type EventInfo, type Winner } from './emails';
import {
  FILE_KINDS, MEDIA_MAX_MB, MEDIA_TYPES, SurveyError, cleanSubmission, cleanSurvey, isClosed, isMediaRef, summarise,
  type FileRef, type Result, type Survey, type Via,
} from '../src/lib/survey';
import type { Files } from './files';
import type { Mail, Mailer } from './mailer';
import type { Guest, Store } from './store';

export type Ctx = { store: Store; mailer: Mailer; event: EventInfo; files?: Files; now?: () => number };
export class AppError extends Error { details?: unknown; constructor(message: string, public status = 400) { super(message); } }

const TZ = 'Asia/Colombo';
const LOCK_MS = 60_000;
const now = (c: Ctx) => (c.now ? c.now() : Date.now());
const iso = (c: Ctx) => new Date(now(c)).toISOString();
const TOKEN_RE = /^[a-f0-9]{32}$/;
export const validToken = (t: unknown): t is string => typeof t === 'string' && TOKEN_RE.test(t);
const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const clip = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const newToken = () => crypto.randomBytes(16).toString('hex');

/* ------------------------------------------------------------ guests */
/** Guests on HR's list. Test guests (from "Send a test invitation") never count and are never emailed in bulk. */
const realGuests = async (c: Ctx) => (await c.store.listGuests()).filter((g) => !g.test);

export async function summary(c: Ctx) {
  const g = await realGuests(c);
  const status = g.map((x) => attendanceOf(c, x));
  return { ok: true, counts: {
    total: g.length, sent: g.filter((x) => x.invitedAt).length, pending: g.filter((x) => !x.invitedAt).length,
    present: status.filter((s) => s === 'Present').length, notArrived: status.filter((s) => s === 'Not arrived').length,
    absent: status.filter((s) => s === 'Absent').length, problems: g.filter((x) => x.lastError).length,
  }, attendanceClosesAt: c.event.attendanceClosesISO };
}

/** Splits a full name for guests uploaded with one Name column: first word, then the rest. */
const nameParts = (g: Guest) => {
  if (g.firstName || g.lastName) return { firstName: g.firstName ?? '', lastName: g.lastName ?? '' };
  const [first = '', ...rest] = g.name.split(' ');
  return { firstName: first, lastName: rest.join(' ') };
};

export async function guestList(c: Ctx) {
  const g = await realGuests(c);
  return { ok: true, attendanceClosesAt: c.event.attendanceClosesISO, guests: g.map((x) => ({
    name: x.name, ...nameParts(x), email: x.email, department: x.department, table: x.table ?? '',
    invitedAt: x.invitedAt ?? '', error: x.lastError ?? '',
    attendance: attendanceOf(c, x), checkedInAt: x.checkedInAt ?? '', checkInVia: x.checkInVia ?? '',
  })) };
}

/** Adds new guests; guests already on the list (matched by email) get their name, department and table updated. */
export async function importGuests(c: Ctx, input: unknown) {
  const list = Array.isArray(input) ? input.slice(0, 2000) : [];
  if (!list.length) throw new AppError('The file has no guests in it.');
  if (!(await c.store.lock('guests', LOCK_MS))) throw new AppError('Another upload or send is in progress. Try again in a minute.', 409);
  try {
    const existing = await realGuests(c);
    const byEmail = new Map(existing.map((g) => [g.email.toLowerCase(), g]));
    const seen = new Set<string>();
    const writes: Guest[] = [];
    let added = 0, updated = 0, unchanged = 0, skipped = 0;
    const stamp = iso(c);
    list.forEach((raw, i) => {
      const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      const firstName = clip(r.firstName, 60), lastName = clip(r.lastName, 60);
      const name = clip(r.name, 120) || clip(`${firstName} ${lastName}`, 120), email = clip(r.email, 200).toLowerCase();
      const department = clip(r.department, 120), table = clip(r.table, 40);
      if (!name || !EMAIL_RE.test(email) || seen.has(email)) { skipped++; return; }
      seen.add(email);
      const old = byEmail.get(email);
      if (old) {
        const next: Guest = { ...old, name, firstName: firstName || old.firstName, lastName: lastName || old.lastName,
          department: department || old.department, table: table || old.table };
        const fields = ['name', 'firstName', 'lastName', 'department', 'table'] as const;
        if (fields.some((f) => (next[f] ?? '') !== (old[f] ?? ''))) { writes.push(next); updated++; }
        else unchanged++;
        return;
      }
      // createdAt keeps the upload's row order when the list is shown.
      writes.push({ token: newToken(), name, firstName, lastName, email, department, table, createdAt: `${stamp}#${String(i).padStart(5, '0')}` });
      added++;
    });
    await c.store.putGuests(writes);
    return { ok: true, added, updated, unchanged, skipped, counts: (await summary(c)).counts };
  } finally { await c.store.unlock('guests'); }
}

/**
 * Takes a guest off the list (matched by email), with their invitation, pass and check-in: their old card's QR
 * code stops working. Uploading them again adds them as a new, not yet invited guest. Test guests are left alone.
 */
export async function removeGuest(c: Ctx, email: unknown) {
  const e = clip(email, 200).toLowerCase();
  if (!EMAIL_RE.test(e)) throw new AppError('Choose a guest to remove.');
  if (!(await c.store.lock('guests', LOCK_MS))) throw new AppError('Another upload or send is in progress. Try again in a minute.', 409);
  try {
    const gone = (await realGuests(c)).filter((g) => g.email.toLowerCase() === e);
    if (!gone.length) throw new AppError(`${e} is not on the guest list.`, 404);
    for (const g of gone) await c.store.deleteGuest(g.token);
    return { ok: true, removed: gone[0].name, counts: (await summary(c)).counts };
  } finally { await c.store.unlock('guests'); }
}

export async function lookup(c: Ctx, token: string) {
  const g = await c.store.getGuest(token);
  if (!g) throw new AppError('Invitation not found. Contact HR.', 404);
  return { ok: true, guest: publicGuest(g) };
}
const publicGuest = (g: Guest) => ({ name: g.name, department: g.department, table: g.table ?? '' });

/**
 * A guest opens their invitation on the website by typing the email address HR invited them with
 * (the link in their email still works too). A real guest wins over a test guest with the same address.
 */
export async function findInvite(c: Ctx, email: unknown) {
  const e = clip(email, 200).toLowerCase();
  if (!EMAIL_RE.test(e)) throw new AppError('Enter the email address your invitation was sent to.');
  const matches = (await c.store.listGuests()).filter((g) => g.email.toLowerCase() === e);
  const g = matches.find((x) => !x.test) ?? matches[0];
  if (!g) throw new AppError('We could not find an invitation for that email address. Please check it is the address HR sent your invitation to, or contact HR.', 404);
  return { ok: true, token: g.token, guest: publicGuest(g) };
}

/** The personalised invitation card for one guest, as a PDF. */
export async function invitationPdf(c: Ctx, token: string) {
  const g = await c.store.getGuest(token);
  if (!g) throw new AppError('Invitation not found. Contact HR.', 404);
  return { pdf: await invitationCard(c.event, g), filename: cardFilename(g) };
}

/* ------------------------------------------------------------ attendance on the night */
/**
 * HR checks guests in at the entrance on /staff/checkin, by scanning their QR pass or, if they have
 * none with them, by finding their name. The phone keeps the guest list and saves each check-in
 * first, so it works with no internet at the hotel; saved check-ins are sent here when the phone is
 * back online. Several phones can check in at once: the earliest check-in time is kept.
 */
export type Attendance = 'Present' | 'Not arrived' | 'Absent';
const closesAt = (c: Ctx) => Date.parse(c.event.attendanceClosesISO);
/** Present once checked in; Absent if not checked in by the cut-off; Not arrived until then. */
export const attendanceOf = (c: Ctx, g: Guest): Attendance =>
  g.checkedInAt ? 'Present' : g.attendance === 'Absent' || now(c) >= closesAt(c) ? 'Absent' : 'Not arrived';

/**
 * The scanner identifies a guest by a hash of their pass code, never the code itself, so the list kept
 * on HR's phones cannot be used to open anyone's invitation. The phone hashes the code it scans the same way.
 */
export const checkinId = (token: string) => crypto.createHash('sha256').update(token).digest('hex').slice(0, 24);
const CHECKIN_ID_RE = /^[a-f0-9]{24}$/;

/** Everyone HR may check in, for the scanner to keep on the phone. Test guests are included and marked. */
export async function checkinList(c: Ctx) {
  const all = await c.store.listGuests();
  return { ok: true, serverTime: iso(c), attendanceClosesAt: c.event.attendanceClosesISO, guests: all.map((g) => ({
    id: checkinId(g.token), name: g.name, department: g.department, table: g.table ?? '',
    checkedInAt: g.checkedInAt ?? '', test: Boolean(g.test),
  })) };
}

type CheckinEntry = { id: string; at: string; via: 'QR' | 'Name'; undo: boolean };
/**
 * Records check-ins sent by a scanner, possibly saved hours earlier while offline. A check-in keeps
 * the earliest time any phone recorded; "undo" (HR checked in the wrong person) clears it.
 */
export async function checkIn(c: Ctx, input: unknown) {
  const list = (Array.isArray(input) ? input : []).slice(0, 1000);
  if (!list.length) throw new AppError('No check-ins were sent.');
  const latest = now(c) + 10 * 60_000; // a phone's clock may run a little fast
  const entries: CheckinEntry[] = [];
  for (const raw of list) {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const t = Date.parse(String(r.at ?? ''));
    if (typeof r.id !== 'string' || !CHECKIN_ID_RE.test(r.id) || !Number.isFinite(t)) continue;
    entries.push({ id: r.id, at: new Date(Math.min(t, latest)).toISOString(), via: r.via === 'Name' ? 'Name' : 'QR', undo: r.undo === true });
  }
  const byId = new Map((await c.store.listGuests()).map((g) => [checkinId(g.token), g]));
  const results: { id: string; checkedInAt: string }[] = [];
  let unknown = 0;
  // In the order they happened, so a check-in after an undo on the same phone counts.
  for (const e of entries.sort((a, b) => a.at.localeCompare(b.at))) {
    const g = byId.get(e.id);
    if (!g) { unknown++; continue; }
    if (e.undo) {
      if (g.checkedInAt) {
        const patch: Partial<Guest> = { checkedInAt: '', checkInVia: '', attendance: attendanceOf(c, { ...g, checkedInAt: '' }) === 'Absent' ? 'Absent' : '' };
        await c.store.updateGuest(g.token, patch); Object.assign(g, patch);
      }
    } else if (!g.checkedInAt || e.at < g.checkedInAt) {
      const patch: Partial<Guest> = { attendance: 'Present', checkedInAt: e.at, checkInVia: e.via };
      await c.store.updateGuest(g.token, patch); Object.assign(g, patch);
    }
    results.push({ id: e.id, checkedInAt: g.checkedInAt ?? '' });
  }
  return { ok: true, saved: results.length, unknown, results };
}

/** After the cut-off, records Absent on every guest who was not checked in. Runs every hour. */
export async function markAbsent(c: Ctx) {
  if (now(c) < closesAt(c)) return 0;
  const due = (await realGuests(c)).filter((g) => !g.checkedInAt && g.attendance !== 'Absent');
  for (const g of due) await c.store.updateGuest(g.token, { attendance: 'Absent' });
  return due.length;
}

/* ------------------------------------------------------------ sending, shared by every email type */
type SendField = 'invitedAt' | 'r1At' | 'weeklyAt' | 'surveySentAt' | 'thanksSentAt';
/**
 * Emails each due guest once, records the time in `field`, and notes failures in lastError.
 * Stops at `limit` emails, at the daily quota, or at the deadline, whichever comes first.
 */
async function sendTo(c: Ctx, due: Guest[], field: SendField, make: (g: Guest) => Promise<Mail>, limit: number, deadline: number) {
  let quota = Math.min(limit, await c.mailer.quotaLeft());
  let sent = 0, failed = 0;
  for (const g of due) {
    if (quota <= 0 || Date.now() > deadline) break; // deadline is real elapsed time, not the event clock
    try {
      await c.mailer.send(await make(g));
      await c.store.updateGuest(g.token, { [field]: iso(c), lastError: '' });
      sent++;
    } catch (e) {
      await c.store.updateGuest(g.token, { lastError: String((e as Error).message || e).slice(0, 180) });
      failed++;
    }
    quota--;
  }
  return { sent, failed, quotaLeft: await c.mailer.quotaLeft() };
}
async function withLock<T>(c: Ctx, name: string, fn: () => Promise<T>) {
  if (!(await c.store.lock(name, 15 * 60_000))) throw new AppError('These emails are already being sent. Wait a minute, then refresh.', 409);
  try { return await fn(); } finally { await c.store.unlock(name); }
}

/* ------------------------------------------------------------ invitations */
export async function sendInvites(c: Ctx, limit: number, deadline: number) {
  return withLock(c, 'send-invites', async () => {
    const due = (await realGuests(c)).filter((g) => !g.invitedAt);
    const res = await sendTo(c, due, 'invitedAt', (g) => inviteEmail(c.event, g), limit, deadline);
    const counts = (await summary(c)).counts;
    return { ok: true, ...res, remaining: counts.pending, counts };
  });
}

/* ------------------------------------------------------------ test invitations */
/**
 * Sends one real invitation, with a working RSVP link and QR pass, to any address, so HR can see
 * exactly what guests receive. The test guest is kept apart: never counted, never in bulk emails.
 */
async function testGuest(c: Ctx, input: unknown) {
  const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const email = clip(r.email, 200).toLowerCase();
  if (!EMAIL_RE.test(email)) throw new AppError('Enter a valid email address.');
  const name = clip(r.name, 120) || 'Test guest';
  const all = await c.store.listGuests();
  let g = all.find((x) => x.test && x.email === email);
  if (!g) {
    g = { token: newToken(), name, email, department: 'Test department', table: '1 (sample)', createdAt: iso(c), test: true };
    await c.store.putGuests([g]);
  } else if (g.name !== name) {
    g = { ...g, name }; await c.store.updateGuest(g.token, { name });
  }
  return { g, email };
}
export async function sendTestInvite(c: Ctx, input: unknown) {
  const { g, email } = await testGuest(c, input);
  const mail = await inviteEmail(c.event, g);
  mail.subject = `[Test] ${mail.subject}`;
  try { await c.mailer.send(mail); }
  catch (e) { throw new AppError(`The test email could not be sent: ${String((e as Error).message || e).slice(0, 160)}`, 502); }
  await c.store.updateGuest(g.token, { invitedAt: iso(c), lastError: '' });
  return testGuests(c, `Test invitation sent to ${email}.`);
}
/** Sends HR this week's Monday countdown email, so they can see it before guests do. */
export async function sendTestWeekly(c: Ctx, input: unknown) {
  const { g, email } = await testGuest(c, input);
  const days = daysUntil(c);
  if (days < 2) throw new AppError('The Monday emails have finished: the event is less than two days away.');
  const mail = await weeklyEmail(c.event, g, days);
  mail.subject = `[Test] ${mail.subject}`;
  try { await c.mailer.send(mail); }
  catch (e) { throw new AppError(`The test email could not be sent: ${String((e as Error).message || e).slice(0, 160)}`, 502); }
  return testGuests(c, `This week's countdown email sent to ${email}.`);
}
export async function testGuests(c: Ctx, note = '') {
  const tests = (await c.store.listGuests()).filter((g) => g.test).map((g) => ({
    email: g.email, name: g.name, invitedAt: g.invitedAt ?? '', checkedInAt: g.checkedInAt ?? '',
    link: `${c.event.baseUrl}/invite?token=${encodeURIComponent(g.token)}`,
  }));
  return { ok: true, note, tests };
}
export async function removeTestGuest(c: Ctx, email: unknown) {
  const e = String(email ?? '').toLowerCase();
  for (const g of (await c.store.listGuests()).filter((x) => x.test && x.email === e)) await c.store.deleteGuest(g.token);
  return testGuests(c, `Removed the test guest ${e}.`);
}

/* ------------------------------------------------------------ countdown emails */
const colomboDay = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const colomboHour = (ms: number) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(new Date(ms)));
const colomboWeekday = (ms: number) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short' }).format(new Date(ms));
export const daysUntil = (c: Ctx) => Math.round((Date.parse(colomboDay(Date.parse(c.event.startISO))) - Date.parse(colomboDay(now(c)))) / 86_400_000);

/**
 * Every Monday until the event, a countdown email to every invited guest; the day before, a last
 * reminder with the invitation card attached again. Never on the day of the invitation.
 */
export async function sendReminders(c: Ctx, deadline: number) {
  const days = daysUntil(c);
  const today = colomboDay(now(c));
  const guests = (await realGuests(c)).filter((g) => g.invitedAt && colomboDay(Date.parse(g.invitedAt)) !== today);
  if (days === 1) return (await sendTo(c, guests.filter((g) => !g.r1At), 'r1At', (g) => reminderEmail(c.event, g, 1), 200, deadline)).sent;
  if (days >= 2 && colomboWeekday(now(c)) === 'Mon') {
    const due = guests.filter((g) => !g.weeklyAt || colomboDay(Date.parse(g.weeklyAt)) !== today);
    return (await sendTo(c, due, 'weeklyAt', (g) => weeklyEmail(c.event, g, days), 200, deadline)).sent;
  }
  return 0;
}

/* ------------------------------------------------------------ survey */
/**
 * The survey opens when it is first emailed or when HR opens the share link, whichever comes first.
 * From then on its questions, and whether it is anonymous, are fixed.
 */
type SurveyDoc = Survey & { scheduledAt?: string; sentAt?: string; openedAt?: string; shareCode?: string };
const FILE_PREFIX = 'survey/';
const CLIENT_RE = /^[a-f0-9]{32}$/;
const isOpen = (s: SurveyDoc | null): s is SurveyDoc => Boolean(s?.openedAt || s?.sentAt);
const sameCode = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** An anonymous response is filed under a hash of a random id kept in the person's browser, never under who they are. */
const anonKey = (client: string) => `anon-${crypto.createHash('sha256').update(client).digest('hex').slice(0, 32)}`;

function validTime(c: Ctx, at: unknown) {
  if (at === '' || at == null) return '';
  const t = Date.parse(String(at));
  if (!Number.isFinite(t)) throw new AppError('Choose a valid date and time.');
  if (t < now(c) - 60_000) throw new AppError('Choose a time in the future.');
  return new Date(t).toISOString();
}
const cleaned = (input: unknown) => {
  try { return cleanSurvey(input); } catch (e) { if (e instanceof SurveyError) throw new AppError(e.message); throw e; }
};
const publicSurvey = (s: SurveyDoc): Survey => ({
  title: s.title, message: s.message, thankYou: s.thankYou, questions: s.questions,
  shuffleQuestions: s.shuffleQuestions, showProgress: s.showProgress, accepting: s.accepting, closesAt: s.closesAt,
  anonymous: Boolean(s.anonymous), cover: s.cover ?? '',
});

export async function surveyOverview(c: Ctx) {
  const survey = await c.store.getDoc<SurveyDoc>('survey');
  const guests = await realGuests(c);
  const stats = { invited: guests.length, sent: guests.filter((g) => g.surveySentAt).length, responses: 0, viaLink: 0 };
  let results: Result[] = [];
  if (survey) {
    const responses = await c.store.listResponses();
    stats.responses = responses.length;
    stats.viaLink = responses.filter((r) => r.via === 'link').length;
    results = summarise(publicSurvey(survey), responses.map((r) => r.answers));
  }
  return { ok: true, survey: survey ? publicSurvey(survey) : null, locked: isOpen(survey),
    sentAt: survey?.sentAt ?? '', openedAt: survey?.openedAt ?? survey?.sentAt ?? '', scheduledAt: survey?.scheduledAt ?? '',
    shareCode: survey?.shareCode ?? '', stats, results };
}

/** Before it opens, everything can change. After, only the settings can (questions and anonymity stay as people saw them). */
export async function surveySave(c: Ctx, input: unknown) {
  const current = await c.store.getDoc<SurveyDoc>('survey');
  const open = isOpen(current);
  const next = cleaned(open ? { ...publicSurvey(current), ...pickSettings(input) } : input);
  if (open) { next.questions = current.questions; next.anonymous = Boolean(current.anonymous); }
  await c.store.putDoc('survey', { ...next, scheduledAt: current?.scheduledAt, sentAt: current?.sentAt, openedAt: current?.openedAt, shareCode: current?.shareCode || newToken() });
  return surveyOverview(c);
}
function pickSettings(input: unknown) {
  const s = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return { accepting: s.accepting, closesAt: s.closesAt, thankYou: s.thankYou, showProgress: s.showProgress, title: s.title, message: s.message, cover: s.cover };
}
export async function surveySchedule(c: Ctx, at: unknown) {
  const current = await c.store.getDoc<SurveyDoc>('survey');
  if (!current) throw new AppError('Save the survey before scheduling it.');
  if (current.sentAt) throw new AppError('The survey has already been sent.', 409);
  current.scheduledAt = validTime(c, at);
  await c.store.putDoc('survey', current);
  return surveyOverview(c);
}
/** Opens the survey for the share link, without emailing anyone. */
export async function surveyOpen(c: Ctx) {
  const current = await c.store.getDoc<SurveyDoc>('survey');
  if (!current) throw new AppError('Save the survey before opening it.');
  if (!current.openedAt) {
    current.openedAt = current.sentAt || iso(c);
    current.shareCode ||= newToken();
    await c.store.putDoc('survey', current);
  }
  return surveyOverview(c);
}
/** Replaces the share link: the old one stops working at once. Email links are not affected. */
export async function surveyNewLink(c: Ctx) {
  const current = await c.store.getDoc<SurveyDoc>('survey');
  if (!current) throw new AppError('Save the survey first.');
  current.shareCode = newToken();
  await c.store.putDoc('survey', current);
  return surveyOverview(c);
}
async function surveyBatch(c: Ctx, limit: number, deadline: number) {
  return withLock(c, 'send-survey', async () => {
    const survey = await c.store.getDoc<SurveyDoc>('survey');
    if (!survey) throw new AppError('Save the survey before sending it.');
    const due = (await realGuests(c)).filter((g) => !g.surveySentAt);
    const res = await sendTo(c, due, 'surveySentAt', (g) => surveyEmail(c.event, g, publicSurvey(survey)), limit, deadline);
    if (res.sent && !survey.sentAt) { survey.sentAt = iso(c); survey.openedAt ||= survey.sentAt; await c.store.putDoc('survey', survey); }
    return res;
  });
}
export async function surveySend(c: Ctx, limit: number, deadline: number) {
  const res = await surveyBatch(c, limit, deadline);
  const overview = await surveyOverview(c);
  return { ...overview, ...res, remaining: overview.stats.invited - overview.stats.sent };
}
export async function surveyResponses(c: Ctx) {
  const survey = await c.store.getDoc<SurveyDoc>('survey');
  if (!survey) return { ok: true, questions: [], anonymous: false, responses: [] };
  const anonymous = Boolean(survey.anonymous);
  const emails = new Map((await c.store.listGuests()).map((g) => [g.token, g.email]));
  const responses = (await c.store.listResponses()).map((r) => ({
    id: crypto.createHash('sha256').update(r.token).digest('hex').slice(0, 12),
    submittedAt: r.submittedAt, via: (r.via ?? 'email') as Via, answers: r.answers ?? {},
    name: anonymous ? '' : r.name, department: anonymous ? '' : r.department, email: anonymous ? '' : emails.get(r.token) ?? '',
  })).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  return { ok: true, questions: survey.questions, anonymous, responses };
}

/* ---------- who is answering: a personal email link, or the share link posted in Teams */
export type Access = { token?: unknown; link?: unknown; email?: unknown; client?: unknown };
type Who = { survey: SurveyDoc; key: string; guest: Guest | null; via: Via };

async function guestByEmail(c: Ctx, email: unknown) {
  const e = clip(email, 200).toLowerCase();
  if (!EMAIL_RE.test(e)) throw new AppError('Enter your work email address.');
  // Test guests count here, so HR can try the link with their own test address.
  const g = (await c.store.listGuests()).find((x) => x.email === e);
  if (!g) throw new AppError('That email address is not on the guest list. Use the work email your invitation was sent to.', 404);
  return g;
}
/** Resolves who is answering. With `needEmail` false, a named share link may still be waiting for the person's email. */
async function resolve(c: Ctx, a: Access, needEmail = true): Promise<Who> {
  const survey = await c.store.getDoc<SurveyDoc>('survey');
  if (!isOpen(survey)) throw new AppError('The survey is not open yet.', 404);
  const anonymous = Boolean(survey.anonymous);
  const client = () => {
    if (typeof a.client !== 'string' || !CLIENT_RE.test(a.client)) throw new AppError('Please reload the page and try again.');
    return a.client;
  };
  if (a.token !== undefined) {
    if (!validToken(a.token)) throw new AppError('Invalid survey link');
    const g = await c.store.getGuest(a.token);
    if (!g) throw new AppError('We could not find your details. Please use the link in your email.', 404);
    return { survey, guest: g, via: 'email', key: anonymous ? anonKey(client()) : g.token };
  }
  if (typeof a.link !== 'string' || !survey.shareCode || !sameCode(a.link, survey.shareCode)) {
    throw new AppError('This survey link is no longer active. Ask HR for the current link.', 404);
  }
  if (anonymous) return { survey, guest: null, via: 'link', key: anonKey(client()) };
  if (!needEmail && a.email === undefined) return { survey, guest: null, via: 'link', key: '' };
  const g = await guestByEmail(c, a.email);
  return { survey, guest: g, via: 'link', key: g.token };
}

export async function surveyForm(c: Ctx, a: Access) {
  const w = await resolve(c, a, false);
  const anonymous = Boolean(w.survey.anonymous);
  const prev = w.key ? (await c.store.listResponses()).find((r) => r.token === w.key) : undefined;
  // An anonymous guest who answered on another device cannot answer again (no one can tell which answers were theirs).
  const done = anonymous && Boolean(w.guest?.anonAnswered) && !prev;
  // Earlier answers are only shown through a personal email link, or (anonymous) on the same device.
  const showPrevious = Boolean(prev) && (w.via === 'email' || anonymous);
  return { ok: true, anonymous, needsEmail: !anonymous && w.via === 'link',
    guest: !anonymous && w.guest ? { name: w.guest.name } : null,
    answered: Boolean(prev) || done, done, previous: showPrevious ? prev!.answers : null,
    closed: isClosed(w.survey, now(c)), survey: publicSurvey(w.survey) };
}
/** Named share link: checks the email is on the guest list before the form opens. Earlier answers are never shown here. */
export async function surveyWho(c: Ctx, a: Access) {
  const w = await resolve(c, a, true);
  if (!w.guest || w.survey.anonymous) throw new AppError('This survey is anonymous: no email is needed.');
  const answered = (await c.store.listResponses()).some((r) => r.token === w.key);
  return { ok: true, name: w.guest.name, answered };
}
export async function surveySubmit(c: Ctx, a: Access, given: unknown) {
  const w = await resolve(c, a, true);
  const { survey } = w;
  const anonymous = Boolean(survey.anonymous);
  if (isClosed(survey, now(c))) throw new AppError('This survey is no longer accepting responses.', 403);
  const responses = await c.store.listResponses();
  if (anonymous && w.guest?.anonAnswered && !responses.some((r) => r.token === w.key)) throw new AppError('You have already answered this survey. Thank you.', 409);
  const { answers, errors } = cleanSubmission(survey, given);
  const first = Object.keys(errors)[0];
  if (first) {
    const q = survey.questions.find((x) => x.id === first)!;
    throw Object.assign(new AppError(`"${q.title}": ${errors[first]}`), { details: errors });
  }
  // Attached files must be ones this person uploaded for this form.
  for (const q of survey.questions) {
    if (q.type !== 'file' || !answers[q.id]) continue;
    if ((answers[q.id] as FileRef[]).some((f) => !f.key.startsWith(`${FILE_PREFIX}${w.key}/${q.id}/`))) throw new AppError('One of the attached files could not be verified. Please attach it again.');
  }
  // Answering again replaces the earlier answers.
  await c.store.putResponse({ token: w.key, submittedAt: iso(c), via: w.via, answers,
    name: anonymous ? '' : w.guest!.name, department: anonymous ? '' : w.guest!.department });
  if (anonymous && w.guest && !w.guest.anonAnswered) await c.store.updateGuest(w.guest.token, { anonAnswered: true });
  return { ok: true, thankYou: survey.thankYou };
}

/** Signed upload form for one file, for a "File upload" question. Checked against HR's rules first. */
export async function surveyUpload(c: Ctx, a: Access, input: unknown) {
  if (!c.files) throw new AppError('File uploads are not available.', 503);
  const { survey, key: owner } = await resolve(c, a, true);
  if (isClosed(survey, now(c))) throw new AppError('This survey is no longer accepting responses.', 403);
  const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const q = survey.questions.find((x) => x.id === r.questionId && x.type === 'file');
  if (!q) throw new AppError('That question does not accept files.');
  const name = String(r.name ?? '').replace(/[^\w.\- ()]+/g, '_').slice(-120) || 'file';
  const size = Number(r.size) || 0;
  const type = /^[\w.+-]+\/[\w.+-]+$/.test(String(r.type)) ? String(r.type) : 'application/octet-stream';
  if (size <= 0) throw new AppError('That file is empty.');
  if (size > q.maxSizeMb * 1024 * 1024) throw new AppError(`Files for this question can be at most ${q.maxSizeMb} MB.`);
  const kind = FILE_KINDS.find((k) => k.value === q.fileKind)!;
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (kind.exts.length && !kind.exts.includes(ext)) throw new AppError(`This question accepts ${kind.label.toLowerCase()} only.`);
  const key = `${FILE_PREFIX}${owner}/${q.id}/${crypto.randomBytes(6).toString('hex')}-${name}`;
  const upload = await c.files.createUpload(key, type, q.maxSizeMb * 1024 * 1024);
  return { ok: true, key, name, size, ...upload };
}
/** Staff: a short-lived download link for an attached file. */
export async function surveyFileUrl(c: Ctx, key: unknown) {
  if (!c.files) throw new AppError('File uploads are not available.', 503);
  const k = String(key ?? '');
  if (!k.startsWith(FILE_PREFIX) || k.includes('..')) throw new AppError('Invalid file.', 400);
  return c.files.downloadUrl(k, k.split('/').pop()!.replace(/^[a-f0-9]{12}-/, ''));
}
/** Staff: an upload slot for a photo used in the survey (the cover, a question, or a picture option). */
export async function surveyMediaUpload(c: Ctx, input: unknown) {
  if (!c.files) throw new AppError('Photo uploads are not available.', 503);
  const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const ext = MEDIA_TYPES[String(r.type)];
  if (!ext) throw new AppError('Choose a JPEG, PNG, WebP or GIF photo.');
  const size = Number(r.size) || 0;
  if (size <= 0) throw new AppError('That file is empty.');
  if (size > MEDIA_MAX_MB * 1024 * 1024) throw new AppError(`Photos can be at most ${MEDIA_MAX_MB} MB.`);
  const key = `media/${crypto.randomBytes(8).toString('hex')}.${ext}`;
  const upload = await c.files.createUpload(key, String(r.type), MEDIA_MAX_MB * 1024 * 1024);
  return { ok: true, key, ...upload };
}
/** Public: where a survey photo HR uploaded can be seen. */
export async function surveyMediaUrl(c: Ctx, key: unknown) {
  if (!c.files) throw new AppError('Photos are not available.', 503);
  if (!isMediaRef(key)) throw new AppError('Invalid photo.', 400);
  return c.files.viewUrl(key);
}

/* ------------------------------------------------------------ after the event: thank-you and winners */
type AfterDoc = { subject: string; message: string; albumUrl: string; showWinners: boolean; skipAbsent: boolean; winners: Winner[]; scheduledAt?: string; sentAt?: string };
const blankAfter: AfterDoc = { subject: '', message: '', albumUrl: '', showWinners: false, skipAbsent: false, winners: [] };
const getAfter = async (c: Ctx) => ({ ...blankAfter, ...((await c.store.getDoc<AfterDoc>('after')) ?? {}) });
const thanksDue = (c: Ctx, a: AfterDoc, g: Guest) => !g.thanksSentAt && !(a.skipAbsent && attendanceOf(c, g) === 'Absent');

export async function afterOverview(c: Ctx) {
  const a = await getAfter(c);
  const guests = await realGuests(c);
  return { ok: true,
    after: { subject: a.subject, message: a.message, albumUrl: a.albumUrl, showWinners: a.showWinners, skipAbsent: a.skipAbsent },
    winners: a.winners, scheduledAt: a.scheduledAt ?? '', sentAt: a.sentAt ?? '',
    stats: { sent: guests.filter((g) => g.thanksSentAt).length, waiting: guests.filter((g) => thanksDue(c, a, g)).length } };
}
export async function afterSave(c: Ctx, input: unknown) {
  const s = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const albumUrl = String(s.albumUrl ?? '').trim().slice(0, 500);
  if (albumUrl && !/^https:\/\/[^\s<>"']+$/.test(albumUrl)) throw new AppError('The photo album link must start with https://');
  const winners = (Array.isArray(s.winners) ? s.winners : []).slice(0, 80).map((w) => {
    const r = (w && typeof w === 'object' ? w : {}) as Record<string, unknown>;
    return { award: clip(r.award, 120), name: clip(r.name, 120), department: clip(r.department, 120) };
  }).filter((w) => w.award || w.name);
  if (winners.some((w) => !w.award || !w.name)) throw new AppError('Each winner needs both an award and a name.');
  const current = await getAfter(c);
  await c.store.putDoc('after', { ...current, subject: clip(s.subject, 120), message: String(s.message ?? '').trim().slice(0, 2000),
    albumUrl, showWinners: Boolean(s.showWinners), skipAbsent: s.skipAbsent === true, winners });
  return afterOverview(c);
}
export async function afterSchedule(c: Ctx, at: unknown) {
  const a = await getAfter(c);
  if (!a.subject || !a.message) throw new AppError('Save the thank-you message before scheduling it.');
  a.scheduledAt = validTime(c, at);
  await c.store.putDoc('after', a);
  return afterOverview(c);
}
async function thanksBatch(c: Ctx, limit: number, deadline: number) {
  return withLock(c, 'send-thanks', async () => {
    const a = await getAfter(c);
    if (!a.subject || !a.message) throw new AppError('Save the thank-you message before sending it.');
    const due = (await realGuests(c)).filter((g) => thanksDue(c, a, g));
    const res = await sendTo(c, due, 'thanksSentAt', (g) => thanksEmail(c.event, g, a, a.winners), limit, deadline);
    if (res.sent && !a.sentAt) { a.sentAt = iso(c); await c.store.putDoc('after', a); }
    return res;
  });
}
export async function afterSend(c: Ctx, limit: number, deadline: number) {
  const res = await thanksBatch(c, limit, deadline);
  const overview = await afterOverview(c);
  return { ...overview, ...res, remaining: overview.stats.waiting };
}
/** Public: the winners HR has chosen to show on the home page. */
export async function publicWinners(c: Ctx) {
  const a = await getAfter(c);
  return { ok: true, winners: a.showWinners ? a.winners : [] };
}

/* ------------------------------------------------------------ automatic emails, run every hour */
type AutoDoc = { on: boolean; lastRun?: string; lastResult?: string };
export async function automationStatus(c: Ctx) {
  const a = (await c.store.getDoc<AutoDoc>('automation')) ?? { on: false };
  return { ok: true, on: a.on, lastRun: a.lastRun ?? '', lastResult: a.lastResult ?? '', quotaLeft: await c.mailer.quotaLeft() };
}
export async function automationSet(c: Ctx, on: boolean) {
  const a = (await c.store.getDoc<AutoDoc>('automation')) ?? { on: false };
  await c.store.putDoc('automation', { ...a, on });
  return automationStatus(c);
}
/**
 * Called by EventBridge Scheduler every hour. Marks absences after the cut-off whatever the switch says;
 * sends nothing while HR has automatic emails switched off.
 */
export async function hourly(c: Ctx, deadline: number) {
  let absent = '';
  try { const n = await markAbsent(c); if (n) absent = `${n} marked absent`; }
  catch (e) { absent = `Attendance: ${(e as Error).message}`; }
  const auto = (await c.store.getDoc<AutoDoc>('automation')) ?? { on: false };
  if (!auto.on) return absent || 'Automatic emails are off';
  const notes: string[] = absent ? [absent] : [];
  const t = now(c);
  try {
    const hour = colomboHour(t);
    if (hour >= 9 && hour < 20) { const n = await sendReminders(c, deadline); if (n) notes.push(`${n} countdown`); }
  } catch (e) { notes.push(`Countdown: ${(e as Error).message}`); }
  try {
    const s = await c.store.getDoc<SurveyDoc>('survey');
    if (s?.scheduledAt && t >= Date.parse(s.scheduledAt)) { const r = await surveyBatch(c, 500, deadline); if (r.sent) notes.push(`${r.sent} survey`); }
  } catch (e) { notes.push(`Survey: ${(e as Error).message}`); }
  try {
    const a = await getAfter(c);
    if (a.subject && a.scheduledAt && t >= Date.parse(a.scheduledAt)) { const r = await thanksBatch(c, 500, deadline); if (r.sent) notes.push(`${r.sent} thank-you`); }
  } catch (e) { notes.push(`Thank-you: ${(e as Error).message}`); }
  const result = (notes.join(', ') || 'Nothing due').slice(0, 300);
  const latest = (await c.store.getDoc<AutoDoc>('automation')) ?? auto; // HR may have switched it during the run
  await c.store.putDoc('automation', { ...latest, lastRun: iso(c), lastResult: result });
  return result;
}
