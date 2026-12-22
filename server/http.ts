/**
 * The website's /api routes. Same addresses and replies as before, so the pages did not change.
 * Staff routes need the signed staff cookie; routes that change data must come from the site itself.
 */
import crypto from 'node:crypto';
import * as app from './app';
import { passUrl, qrPng } from './qr';

export type Req = { method: string; path: string; query: URLSearchParams; headers: Record<string, string | undefined>; cookies: Record<string, string>; body: string };
export type Res = { status: number; headers: Record<string, string>; body: string; isBase64?: boolean; cookies?: string[] };
export type HttpConfig = {
  ctx: app.Ctx;
  adminPassword: string; sessionSecret: string;
  allowedOrigins: string[]; // e.g. https://awards.imet.lk
  /** Development only: also accept these origins (any localhost port). */
  originPattern?: RegExp;
  secureCookie: boolean;
  /** Time each staff request may spend sending emails before it replies (CloudFront waits at most 60 s). */
  sendBudgetMs: number;
};

const COOKIE = 'evt_admin';
const SESSION_SECONDS = 7 * 24 * 60 * 60; // a week: HR signs in once before the event
const json = (status: number, data: unknown, extra: Record<string, string> = {}): Res => ({
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra }, body: JSON.stringify(data),
});

const sign = (cfg: HttpConfig, payload: string) => crypto.createHmac('sha256', cfg.sessionSecret).update(payload).digest('hex');
function isAdmin(cfg: HttpConfig, req: Req) {
  if (!cfg.sessionSecret) return false;
  const m = /^(v1:(\d+)):([a-f0-9]{64})$/.exec(req.cookies[COOKIE] ?? '');
  if (!m || Number(m[2]) < Date.now()) return false;
  const a = Buffer.from(m[3]), b = Buffer.from(sign(cfg, m[1]));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const cookie = (cfg: HttpConfig, value: string, maxAge: number) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${cfg.secureCookie ? '; Secure' : ''}`;

function sameSite(cfg: HttpConfig, req: Req) {
  const origin = req.headers.origin;
  if (!origin) return true; // non-browser clients
  return cfg.allowedOrigins.includes(origin) || Boolean(cfg.originPattern?.test(origin));
}

function parseBody(req: Req): Record<string, unknown> {
  try { const b = JSON.parse(req.body || '{}'); return b && typeof b === 'object' ? b : {}; } catch { return {}; }
}

/** Only the fields that say who is answering a survey; the rest of the body is ignored here. */
const access = (b: Record<string, unknown>): app.Access => ({ token: b.token, link: b.link, email: b.email, client: b.client });

export async function handle(cfg: HttpConfig, req: Req): Promise<Res> {
  const c = cfg.ctx;
  const route = req.path.replace(/^\/api\/?/, '').replace(/\/$/, '');
  const post = req.method === 'POST';
  if (post && !sameSite(cfg, req)) return json(403, { ok: false, error: 'Invalid origin' });
  const body = post ? parseBody(req) : {};
  const staff = () => isAdmin(cfg, req);
  const deadline = () => Date.now() + cfg.sendBudgetMs;
  const denied = () => json(401, { ok: false, error: 'Staff sign-in required' });

  try {
    switch (`${req.method} ${route}`) {
      /* ---------- guests */
      case 'GET invite': {
        const token = req.query.get('token');
        if (!app.validToken(token)) return json(400, { ok: false, error: 'Invalid invitation link' });
        return json(200, await app.lookup(c, token));
      }
      case 'POST invite/find':
        return json(200, await app.findInvite(c, body.email));
      case 'GET qr': {
        const token = req.query.get('token');
        if (!app.validToken(token)) return json(400, { ok: false, error: 'Invalid event pass' });
        const png = await qrPng(passUrl(c.event, token));
        return { status: 200, headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, no-store' }, body: png.toString('base64'), isBase64: true };
      }
      case 'GET card': {
        // The guest's personalised invitation card (PDF), shown and downloaded from their invitation page.
        const token = req.query.get('token');
        if (!app.validToken(token)) return json(400, { ok: false, error: 'Invalid invitation link' });
        const card = await app.invitationPdf(c, token);
        return { status: 200, isBase64: true, body: card.pdf.toString('base64'),
          headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${card.filename}"`, 'Cache-Control': 'private, no-store' } };
      }
      /* The survey opens from a personal email link (token) or from the share link HR posts in Teams (link). */
      case 'GET survey': {
        const q = (k: string) => req.query.get(k) ?? undefined;
        if (!q('token') && !q('link')) return json(400, { ok: false, error: 'Invalid survey link' });
        return json(200, await app.surveyForm(c, { token: q('token'), link: q('link'), client: q('client') }));
      }
      case 'POST survey/who':
        return json(200, await app.surveyWho(c, access(body)));
      case 'POST survey': {
        if (!body.answers || typeof body.answers !== 'object' || Array.isArray(body.answers)) return json(400, { ok: false, error: 'Invalid answers' });
        return json(200, await app.surveySubmit(c, access(body), body.answers));
      }
      case 'POST survey/upload':
        return json(200, await app.surveyUpload(c, access(body), body));
      case 'GET survey/media': {
        // A photo HR added to the survey: public, like the form itself.
        const url = await app.surveyMediaUrl(c, req.query.get('key'));
        return { status: 302, headers: { Location: url, 'Cache-Control': 'private, max-age=1800' }, body: '' };
      }
      case 'GET survey/file': {
        if (!staff()) return denied();
        const url = await app.surveyFileUrl(c, req.query.get('key'));
        return { status: 302, headers: { Location: url, 'Cache-Control': 'no-store' }, body: '' };
      }
      case 'GET winners':
        // Public and the same for everyone, so CloudFront may keep it for a minute.
        return json(200, await app.publicWinners(c), { 'Cache-Control': 'public, max-age=60, s-maxage=60' });

      /* ---------- staff sign-in */
      case 'POST login': {
        const provided = String(body.password ?? '');
        if (!cfg.adminPassword || !cfg.sessionSecret || provided.length > 200) return json(503, { ok: false, error: 'Staff access is not configured' });
        const a = crypto.createHash('sha256').update(provided).digest(), b = crypto.createHash('sha256').update(cfg.adminPassword).digest();
        if (!crypto.timingSafeEqual(a, b)) return json(401, { ok: false, error: 'Incorrect staff password' });
        const payload = `v1:${Date.now() + SESSION_SECONDS * 1000}`;
        return { ...json(200, { ok: true }), cookies: [cookie(cfg, `${payload}:${sign(cfg, payload)}`, SESSION_SECONDS)] };
      }
      case 'POST logout':
        return { ...json(200, { ok: true }), cookies: [cookie(cfg, '', 0)] };

      /* ---------- staff dashboard */
      case 'GET summary':
        return staff() ? json(200, await app.summary(c)) : denied();
      case 'GET guests':
        return staff() ? json(200, await app.guestList(c)) : denied();
      case 'POST guests':
        if (!staff()) return denied();
        if (body.action === 'import') return json(200, await app.importGuests(c, body.guests));
        if (body.action === 'remove') return json(200, await app.removeGuest(c, body.email));
        if (body.action === 'invite') return json(200, await app.sendInvites(c, 40, deadline()));
        if (body.action === 'test') return json(200, await app.sendTestInvite(c, body));
        if (body.action === 'testWeekly') return json(200, await app.sendTestWeekly(c, body));
        if (body.action === 'testList') return json(200, await app.testGuests(c));
        if (body.action === 'testRemove') return json(200, await app.removeTestGuest(c, body.email));
        return json(400, { ok: false, error: 'Unknown request' });
      /* ---------- attendance: HR's check-in scanner (staff only) */
      case 'GET checkin':
        return staff() ? json(200, await app.checkinList(c)) : denied();
      case 'POST checkin':
        return staff() ? json(200, await app.checkIn(c, body.entries)) : denied();
      case 'GET automation':
        return staff() ? json(200, await app.automationStatus(c)) : denied();
      case 'POST automation':
        if (!staff()) return denied();
        if (typeof body.on !== 'boolean') return json(400, { ok: false, error: 'Unknown request' });
        return json(200, await app.automationSet(c, body.on));
      case 'GET survey/manage':
        if (!staff()) return denied();
        return json(200, req.query.get('view') === 'responses' ? await app.surveyResponses(c) : await app.surveyOverview(c));
      case 'POST survey/manage':
        if (!staff()) return denied();
        if (body.action === 'save') return json(200, await app.surveySave(c, body.survey));
        if (body.action === 'schedule') return json(200, await app.surveySchedule(c, body.at));
        if (body.action === 'send') return json(200, await app.surveySend(c, 60, deadline()));
        if (body.action === 'open') return json(200, await app.surveyOpen(c));
        if (body.action === 'newLink') return json(200, await app.surveyNewLink(c));
        if (body.action === 'media') return json(200, await app.surveyMediaUpload(c, body));
        return json(400, { ok: false, error: 'Unknown request' });
      case 'GET after-event':
        return staff() ? json(200, await app.afterOverview(c)) : denied();
      case 'POST after-event':
        if (!staff()) return denied();
        if (body.action === 'save') return json(200, await app.afterSave(c, body.after));
        if (body.action === 'schedule') return json(200, await app.afterSchedule(c, body.at));
        if (body.action === 'send') return json(200, await app.afterSend(c, 60, deadline()));
        return json(400, { ok: false, error: 'Unknown request' });
      default:
        return json(404, { ok: false, error: 'Not found' });
    }
  } catch (e) {
    if (e instanceof app.AppError) return json(e.status, { ok: false, error: e.message, ...(e.details ? { errors: e.details } : {}) });
    console.error(e);
    return json(500, { ok: false, error: 'Something went wrong on the server. Please try again.' });
  }
}

export function parseCookies(header: string | string[] | undefined): Record<string, string> {
  const parts = Array.isArray(header) ? header : String(header ?? '').split(';');
  return Object.fromEntries(parts.map((p) => p.trim().split('=')).filter((kv) => kv[0]).map(([k, ...v]) => [k, v.join('=')]));
}
