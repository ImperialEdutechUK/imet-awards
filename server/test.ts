/**
 * End-to-end checks of the event backend with in-memory storage and email: `npm run test:server`.
 * Covers upload, invitations, the Monday countdown, attendance check-in (QR, name, offline sync, absences), survey (scheduled, share link, anonymous),
 * answers, survey photos, thank-you email with winners, staff sign-in and the route guards.
 */
import assert from 'node:assert/strict';
import * as app from './app';
import { eventInfo } from './config';
import { handle, type HttpConfig, type Req } from './http';
import { blankQuestion, type QType } from '../src/lib/survey';
import { MemoryFiles } from './files';
import { MemoryMailer, buildMime } from './mailer';
import { MemoryStore } from './store';

let clock = Date.parse('2026-12-26T10:00:00+05:30'); // 14 days before the event, 10 AM in Colombo
const store = new MemoryStore();
const mailer = new MemoryMailer();
const ctx: app.Ctx = { store, mailer, files: new MemoryFiles(), event: eventInfo('https://gala.example.test'), now: () => clock };
const cfg: HttpConfig = { ctx, adminPassword: 'pw-test', sessionSecret: 'secret-test', allowedOrigins: ['https://gala.example.test'], secureCookie: true, sendBudgetMs: 20_000 };
const far = () => Date.now() + 60_000;

let cookie = '';
async function call(method: string, path: string, body?: unknown, extra: Partial<Req> = {}) {
  const url = new URL(path, 'https://gala.example.test');
  const res = await handle(cfg, {
    method, path: url.pathname, query: url.searchParams, body: body ? JSON.stringify(body) : '',
    headers: { origin: 'https://gala.example.test' }, cookies: cookie ? { evt_admin: cookie } : {}, ...extra,
  });
  return { status: res.status, data: res.isBase64 || !res.body ? null : JSON.parse(res.body), res };
}

async function main() {
  // Staff routes are closed until sign-in; wrong password and foreign origins are refused.
  assert.equal((await call('GET', '/api/summary')).status, 401);
  assert.equal((await call('POST', '/api/login', { password: 'nope' })).status, 401);
  assert.equal((await call('POST', '/api/login', { password: 'pw-test' }, { headers: { origin: 'https://evil.example' } })).status, 403);
  const login = await call('POST', '/api/login', { password: 'pw-test' });
  assert.equal(login.status, 200);
  assert.match(login.res.cookies![0], /HttpOnly; SameSite=Strict; Max-Age=604800; Secure/);
  cookie = /evt_admin=([^;]+)/.exec(login.res.cookies![0])![1];

  // 1. Upload: adds, de-duplicates, skips bad rows; re-upload updates instead of duplicating. Guests have a table, no seat.
  let r = (await call('POST', '/api/guests', { action: 'import', guests: [
    { firstName: 'Jane', lastName: 'Perera', email: 'Jane.Perera@example.com', department: 'Finance', table: '3', seat: 'A12' }, // a seat sent by an older page is ignored
    { name: 'Ruwan Silva', email: 'ruwan@example.com', department: 'Engineering' },
    { name: 'Dup', email: 'jane.perera@example.com' }, { name: '', email: 'x@example.com' }, { name: 'Bad', email: 'nope' },
    { name: '=HYPERLINK("x")', email: 'formula@example.com' }, { name: 'Will Fail', email: 'fail@example.com' },
  ] })).data;
  assert.deepEqual([r.added, r.updated, r.skipped], [4, 0, 3]);
  r = (await call('POST', '/api/guests', { action: 'import', guests: [{ name: 'Ruwan Silva', email: 'RUWAN@example.com', table: '5' }] })).data;
  assert.deepEqual([r.added, r.updated, r.counts.total], [0, 1, 4]);
  const list = (await call('GET', '/api/guests')).data.guests;
  assert.equal(list[0].name, 'Jane Perera', 'upload order kept; full name from first and last name');
  assert.deepEqual([list[0].firstName, list[0].lastName, list[0].table, list[0].seat], ['Jane', 'Perera', '3', undefined]);
  assert.ok(!(await store.listGuests()).some((g) => g.seat), 'no seat is stored');
  assert.deepEqual([list[1].firstName, list[1].lastName], ['Ruwan', 'Silva'], 'one Name column is split for the sheet');
  assert.equal(list.find((g: { email: string }) => g.email === 'ruwan@example.com').department, 'Engineering', 'blank keeps old department');
  const tok = async (email: string) => (await store.listGuests()).find((g) => g.email === email)!.token;
  // A guest added only to try the system can be taken off the list; uploading them again adds them afresh.
  await call('POST', '/api/guests', { action: 'import', guests: [{ name: 'Trial Person', email: 'trial@example.com', table: '9' }] });
  await store.updateGuest(await tok('trial@example.com'), { checkedInAt: '2027-01-09T13:00:00.000Z', invitedAt: '2026-12-20T10:00:00.000Z' });
  r = (await call('POST', '/api/guests', { action: 'remove', email: 'TRIAL@example.com' })).data;
  assert.deepEqual([r.removed, r.counts.total], ['Trial Person', 4]);
  assert.ok(!(await store.listGuests()).some((g) => g.email === 'trial@example.com'), 'removed with their check-in');
  assert.equal((await call('POST', '/api/guests', { action: 'remove', email: 'trial@example.com' })).status, 404);
  assert.equal((await call('POST', '/api/guests', { action: 'remove', email: 'jane.perera@example.com' }, { cookies: {} })).status, 401, 'staff only');

  // 2. Invitations: one bad address fails and is reported; QR embedded; names escaped.
  r = (await call('POST', '/api/guests', { action: 'invite' })).data;
  assert.deepEqual([r.sent, r.failed, r.remaining, r.counts.problems], [3, 1, 1, 1]);
  const invite = mailer.sent.find((m) => m.to === 'jane.perera@example.com')!;
  // A short notice; the details and QR pass are on the attached PDF card.
  assert.match(invite.subject, /^You are invited/);
  assert.ok(invite.html.includes('Open invitation') && invite.html.includes('/invite?token=') && !invite.html.includes('/api/card') && invite.html.includes('Cinnamon Life') && invite.html.includes('January'));
  const pdf = invite.attachments?.[0];
  assert.ok(pdf && pdf.contentType === 'application/pdf' && pdf.filename === 'Invitation - Jane Perera.pdf');
  assert.equal(pdf!.data.subarray(0, 5).toString(), '%PDF-');
  assert.ok(pdf!.data.length > 50_000, 'card carries its fonts and background');
  // The same card opens from the website.
  const cardRes = await call('GET', `/api/card?token=${await tok('jane.perera@example.com')}`);
  assert.equal(cardRes.res.headers['Content-Type'], 'application/pdf');
  assert.equal(Buffer.from(cardRes.res.body, 'base64').subarray(0, 5).toString(), '%PDF-');
  assert.equal((await call('GET', `/api/card?token=${'0'.repeat(32)}`)).status, 404);
  // And the email as sent is one MIME message with the PDF attached.
  const mime = buildMime('"Imperial Excellence Awards" <noreply@example.test>', invite);
  assert.match(mime, /Content-Type: multipart\/mixed/); assert.match(mime, /Content-Disposition: attachment; filename="Invitation - Jane Perera.pdf"/);
  assert.ok(invite.text.includes('https://gala.example.test/invite?token='));
  assert.ok(mailer.sent.find((m) => m.to === 'formula@example.com')!.html.includes('=HYPERLINK(&quot;x&quot;)'));
  assert.ok(invite.html.includes('not monitored'), 'no-reply notice');
  assert.ok(!/reply to the invitation|attend:/i.test(invite.html + invite.text), 'no RSVP: guests cannot decline through the system');
  assert.ok(!/<img|cid:|@font-face|url\(|background="/.test(invite.html), 'no email carries pictures or web fonts');

  // Guest side: lookup, QR image, bad tokens. There is no RSVP any more.
  const janeLookup = (await call('GET', `/api/invite?token=${await tok('jane.perera@example.com')}`)).data.guest;
  assert.deepEqual([janeLookup.table, janeLookup.seat, janeLookup.rsvp], ['3', undefined, undefined]);
  assert.equal((await call('GET', '/api/invite?token=bad')).status, 400);
  assert.equal((await call('GET', `/api/invite?token=${'0'.repeat(32)}`)).status, 404);
  assert.equal((await call('POST', '/api/invite', { token: await tok('ruwan@example.com'), action: 'rsvp', answer: 'No' })).status, 404, 'declining is gone');
  // A guest can open their invitation by typing their email instead of using the link.
  const found = (await call('POST', '/api/invite/find', { email: '  Jane.Perera@Example.com ' })).data;
  assert.equal(found.token, await tok('jane.perera@example.com'), 'found by email, any case');
  assert.equal(found.guest.name, janeLookup.name); assert.equal(found.guest.email, undefined, 'the email is not sent back');
  const notFound = await call('POST', '/api/invite/find', { email: 'nobody@example.com' });
  assert.equal(notFound.status, 404); assert.match(notFound.data.error, /could not find/);
  assert.equal((await call('POST', '/api/invite/find', { email: 'not-an-email' })).status, 400);
  assert.equal((await call('POST', '/api/invite/find', { email: 'jane.perera@example.com' }, { headers: { origin: 'https://evil.example' } })).status, 403, 'only from the site');
  const qr = await call('GET', `/api/qr?token=${await tok('jane.perera@example.com')}`);
  assert.equal(qr.res.headers['Content-Type'], 'image/png');
  assert.equal(Buffer.from(qr.res.body, 'base64').subarray(1, 4).toString(), 'PNG');

  // 2b. A test invitation: a real email with a working link, but the test guest never counts.
  const countsBefore = (await call('GET', '/api/summary')).data.counts;
  assert.match((await call('POST', '/api/guests', { action: 'test', email: 'not-an-email' })).data.error, /valid email/);
  let t = (await call('POST', '/api/guests', { action: 'test', email: 'Tester@Example.com', name: 'Nandika' })).data;
  assert.equal(t.tests.length, 1); assert.match(t.note, /tester@example.com/);
  const testMail = mailer.sent.at(-1)!;
  assert.match(testMail.subject, /^\[Test\] You are invited/); assert.ok(testMail.attachments?.length, 'invitation card attached');
  assert.ok(testMail.html.includes('Dear Nandika'));
  const testToken = /token=([a-f0-9]{32})/.exec(testMail.text)![1];
  assert.equal((await call('GET', `/api/invite?token=${testToken}`)).data.guest.table, '1 (sample)', 'link works');
  assert.deepEqual((await call('GET', '/api/summary')).data.counts, countsBefore, 'not counted');
  assert.ok(!(await call('GET', '/api/guests')).data.guests.some((g: { email: string }) => g.email === 'tester@example.com'), 'not in the guest list');
  t = (await call('POST', '/api/guests', { action: 'test', email: 'tester@example.com', name: 'Nandika' })).data;
  assert.equal(t.tests.length, 1, 'sending again reuses the same test guest');
  assert.equal((await call('POST', '/api/invite/find', { email: 'tester@example.com' })).data.token, testToken, 'a test guest can find their invitation too');

  // 3. Automation off: the hourly run does nothing. On: a countdown email every Monday, and the day before.
  assert.equal(await app.hourly(ctx, far()), 'Automatic emails are off');
  assert.equal((await call('POST', '/api/automation', { on: true })).data.on, true);
  let before = mailer.sent.length;
  await app.hourly(ctx, far());
  assert.equal(mailer.sent.length, before, 'nothing on a Saturday, nor on the day of the invitation');
  clock = Date.parse('2026-12-27T10:00:00+05:30');
  await app.hourly(ctx, far());
  assert.equal(mailer.sent.length, before, 'no 13-day reminder any more: Sundays are quiet');
  clock = Date.parse('2026-12-28T08:30:00+05:30');
  await app.hourly(ctx, far());
  assert.equal(mailer.sent.length, before, 'not before 9 AM on Monday');
  clock = Date.parse('2026-12-28T10:00:00+05:30');
  await app.hourly(ctx, far());
  const rem = mailer.sent.slice(before);
  assert.deepEqual(rem.map((m) => m.to).sort(), ['formula@example.com', 'jane.perera@example.com', 'ruwan@example.com'], 'every invited guest');
  assert.ok(rem[0].subject.startsWith('12 days to go: two saturdays and counting'), rem[0].subject);
  // The Monday emails carry nothing Outlook can block: no pictures and no web fonts.
  assert.ok(rem[0].html.includes('days to go') && rem[0].html.includes('Two Saturdays and counting'));
  assert.ok(!/<img|cid:|@font-face|url\(|background="/.test(rem[0].html), 'no pictures, backdrops or web fonts');
  assert.equal(rem[0].inline, undefined);
  assert.ok(rem.every((m) => m.html.includes('Open invitation') && !/reply/i.test(m.html.replace('do not reply', ''))), 'everyone gets the card button; no one is asked to reply');
  await app.hourly(ctx, far());
  assert.equal(mailer.sent.length, before + 3, 'once each Monday');
  clock = Date.parse('2026-12-29T10:00:00+05:30');
  await app.hourly(ctx, far()); assert.equal(mailer.sent.length, before + 3, 'nothing on Tuesday');
  // HR can see this week's email first.
  t = (await call('POST', '/api/guests', { action: 'testWeekly', email: 'tester@example.com', name: 'Nandika' })).data;
  assert.match(t.note, /countdown email sent/);
  assert.match(mailer.sent.at(-1)!.subject, /^\[Test\] 11 days to go/);
  clock = Date.parse('2027-01-04T10:00:00+05:30'); before = mailer.sent.length;
  await app.hourly(ctx, far());
  assert.deepEqual(mailer.sent.slice(before).map((m) => m.subject.split(':')[0]), ['5 days to go', '5 days to go', '5 days to go'], 'the last Monday');
  assert.ok(mailer.sent.at(-1)!.subject.includes('yes, this saturday'));
  clock = Date.parse('2027-01-02T02:00:00+05:30'); before = mailer.sent.length;
  await app.hourly(ctx, far()); assert.equal(mailer.sent.length, before, 'quiet at night');
  clock = Date.parse('2027-01-08T09:30:00+05:30');
  await app.hourly(ctx, far());
  const last = mailer.sent.slice(before).filter((m) => m.subject.startsWith('Tomorrow'));
  assert.equal(last.length, 3);
  assert.ok(last.every((m) => m.attachments?.length), 'card attached again for everyone');
  assert.match((await call('GET', '/api/automation')).data.lastResult, /countdown/);

  assert.ok(!mailer.sent.some((m) => m.to === 'tester@example.com' && !m.subject.startsWith('[Test]')), 'no reminders to the test guest');
  t = (await call('POST', '/api/guests', { action: 'testRemove', email: 'tester@example.com' })).data;
  assert.equal(t.tests.length, 0, 'test guest removed');
  assert.equal((await call('GET', `/api/invite?token=${testToken}`)).status, 404);

  // 3b. Attendance on the night. HR's scanner keeps the list on the phone and checks guests in by QR
  // or by name, saving check-ins while offline and sending them later.
  clock = Date.parse('2027-01-09T18:30:00+05:30');
  const roster = (await call('GET', '/api/checkin')).data;
  assert.equal(roster.guests.length, 4);
  assert.ok(roster.guests.every((g: Record<string, unknown>) => /^[a-f0-9]{24}$/.test(String(g.id)) && !('token' in g) && !('email' in g)), 'phones never hold pass codes or emails');
  const [janeId, ruwanId, failId, formulaId] = await Promise.all(['jane.perera@example.com', 'ruwan@example.com', 'fail@example.com', 'formula@example.com'].map(async (e) => app.checkinId(await tok(e))));
  assert.equal(roster.guests.find((g: { id: string }) => g.id === janeId).table, '3');
  r = (await call('POST', '/api/checkin', { entries: [{ id: janeId, at: new Date(clock).toISOString(), via: 'QR' }] })).data;
  assert.equal(r.saved, 1);
  // Two phones were offline and both checked Ruwan in: the earliest time is kept. Unknown codes are ignored.
  const t1 = '2027-01-09T12:40:00.000Z', t2 = '2027-01-09T12:35:00.000Z';
  r = (await call('POST', '/api/checkin', { entries: [{ id: ruwanId, at: t1, via: 'Name' }, { id: 'f'.repeat(24), at: t1 }] })).data;
  assert.deepEqual([r.saved, r.unknown], [1, 1]);
  await call('POST', '/api/checkin', { entries: [{ id: ruwanId, at: t2, via: 'QR' }, { id: formulaId, at: t2, via: 'Name' }, { id: failId, at: t2, via: 'QR' }] });
  // HR picked the wrong name for "formula" and undid it.
  await call('POST', '/api/checkin', { entries: [{ id: formulaId, at: '2027-01-09T12:36:00.000Z', undo: true }] });
  const gl = (await call('GET', '/api/guests')).data.guests as Record<string, string>[];
  const row = (e: string) => gl.find((g) => g.email === e)!;
  assert.deepEqual([row('ruwan@example.com').attendance, row('ruwan@example.com').checkedInAt, row('ruwan@example.com').checkInVia], ['Present', t2, 'QR']);
  assert.equal(row('formula@example.com').attendance, 'Not arrived');
  // Only signed-in staff can see the list or check anyone in.
  const staffCookie = cookie; cookie = '';
  assert.equal((await call('GET', '/api/checkin')).status, 401);
  assert.equal((await call('POST', '/api/checkin', { entries: [{ id: formulaId, at: t1 }] })).status, 401);
  cookie = staffCookie;
  r = (await call('GET', '/api/summary')).data.counts;
  assert.deepEqual([r.present, r.notArrived, r.absent], [3, 1, 0], 'nobody is absent before the cut-off');
  // From 2 AM on 10 January the hourly run records Absent on everyone not checked in.
  clock = Date.parse('2027-01-10T02:05:00+05:30');
  assert.match(await app.hourly(ctx, far()), /1 marked absent/);
  assert.equal((await store.listGuests()).find((g) => g.email === 'formula@example.com')!.attendance, 'Absent');
  r = (await call('GET', '/api/summary')).data.counts;
  assert.deepEqual([r.present, r.notArrived, r.absent], [3, 0, 1]);

  // 4. Survey (Microsoft Forms-style): every question type, sections and branching.
  clock = Date.parse('2027-01-10T08:00:00+05:30');
  const Q = (type: string, patch: Record<string, unknown>) => ({ ...blankQuestion(type as QType), ...patch });
  const form = {
    title: 'Your feedback', message: 'Tell us', thankYou: 'Thanks a lot!', showProgress: true, accepting: true, shuffleQuestions: false, closesAt: '',
    questions: [
      Q('choice', { id: 'qattend', title: 'Did you stay for dinner?', required: true, options: ['Yes', 'No'], branch: { No: 'end' } }),
      Q('rating', { id: 'qrate', title: 'Rate the food', required: true, levels: 10, symbol: 'number' }),
      Q('section', { id: 'send', title: 'About the evening' }),
      Q('choice', { id: 'qfav', title: 'Favourite parts', multiple: true, other: true, options: ['Awards', 'Dancing', 'Dinner'] }),
      Q('text', { id: 'qnum', title: 'How many hours did you stay?', restriction: 'between', min: 1, max: 8 }),
      Q('likert', { id: 'qlik', title: 'Agree?', statements: ['Venue', 'Music'] }),
      Q('ranking', { id: 'qrank', title: 'Rank these', options: ['A', 'B', 'C'] }),
      Q('nps', { id: 'qnps', required: true }),
      Q('date', { id: 'qdate', title: 'Best date for next year?' }),
      Q('file', { id: 'qfile', title: 'Share a photo', fileKind: 'image', maxSizeMb: 10, maxFiles: 2 }),
    ],
  };
  // HR's mistakes are explained: missing options, bad restriction.
  assert.match((await call('POST', '/api/survey/manage', { action: 'save', survey: { ...form, questions: [Q('choice', { title: 'X', options: ['only one'] })] } })).data.error, /two options/);
  assert.match((await call('POST', '/api/survey/manage', { action: 'save', survey: { ...form, questions: [Q('text', { title: 'N', restriction: 'gt' })] } })).data.error, /number/);
  assert.match((await call('POST', '/api/survey/manage', { action: 'save', survey: { ...form, questions: [Q('choice', { title: 'Pick', options: ['A', 'B'], pictures: true, optionImages: { A: '/survey-art/awards.svg' } })] } })).data.error, /every option needs a photo/);
  r = (await call('POST', '/api/survey/manage', { action: 'save', survey: form })).data;
  assert.equal(r.survey.questions.length, 10);
  assert.deepEqual(r.survey.questions[0].branch, { No: 'end' });
  assert.equal((await call('POST', '/api/survey/manage', { action: 'schedule', at: '2027-01-01T10:00:00+05:30' })).status, 400);
  assert.ok((await call('POST', '/api/survey/manage', { action: 'schedule', at: '2027-01-10T10:00:00+05:30' })).data.scheduledAt);
  const jane = await tok('jane.perera@example.com'), ruwan = await tok('ruwan@example.com');
  assert.equal((await call('GET', `/api/survey?token=${jane}`)).status, 404, 'closed before sending');
  before = mailer.sent.length;
  await app.hourly(ctx, far()); assert.equal(mailer.sent.length, before, 'not before its time');
  clock = Date.parse('2027-01-10T10:05:00+05:30');
  await app.hourly(ctx, far());
  assert.equal(mailer.sent.length - before, 3, 'survey to everyone on the list');
  // After sending, questions are fixed but settings (like the thank-you message) can change.
  r = (await call('POST', '/api/survey/manage', { action: 'save', survey: { ...form, thankYou: 'Updated thanks', questions: [Q('text', { title: 'sneaky' })] } })).data;
  assert.equal(r.survey.thankYou, 'Updated thanks'); assert.equal(r.survey.questions.length, 10, 'questions locked');

  const g = (await call('GET', `/api/survey?token=${jane}`)).data;
  assert.deepEqual([g.answered, g.closed], [false, false]);
  // Required questions and restrictions are enforced on the server.
  let bad = await call('POST', '/api/survey', { token: jane, answers: { qattend: { selected: ['Yes'] } } });
  assert.equal(bad.status, 400); assert.ok(bad.data.errors.qrate && bad.data.errors.qnps);
  bad = await call('POST', '/api/survey', { token: jane, answers: { qattend: { selected: ['Yes'] }, qrate: 9, qnps: 10, qnum: '12' } });
  assert.match(bad.data.error, /between 1 and 8/);
  // Files must have been uploaded by this guest for this question.
  bad = await call('POST', '/api/survey', { token: jane, answers: { qattend: { selected: ['Yes'] }, qrate: 9, qnps: 10, qfile: [{ key: `survey/${ruwan}/qfile/x-a.jpg`, name: 'a.jpg', size: 10 }] } });
  assert.match(bad.data.error, /could not be verified/);
  assert.match((await call('POST', '/api/survey/upload', { token: jane, questionId: 'qfile', name: 'doc.pdf', type: 'application/pdf', size: 100 })).data.error, /images only/);
  assert.match((await call('POST', '/api/survey/upload', { token: jane, questionId: 'qfile', name: 'big.jpg', type: 'image/jpeg', size: 11 * 1024 * 1024 })).data.error, /at most 10 MB/);
  const up = (await call('POST', '/api/survey/upload', { token: jane, questionId: 'qfile', name: 'night out.jpg', type: 'image/jpeg', size: 2048 })).data;
  assert.ok(up.key.startsWith(`survey/${jane}/qfile/`) && up.url && up.fields);
  const full = await call('POST', '/api/survey', { token: jane, answers: {
    qattend: { selected: ['Yes'] }, qrate: 9, qfav: { selected: ['Awards', '__other'], other: 'The photo booth' }, qnum: '5',
    qlik: ['Agree', 'Strongly agree'], qrank: ['B', 'A', 'C'], qnps: 10, qdate: '2028-01-08',
    qfile: [{ key: up.key, name: up.name, size: up.size }], qbogus: 'ignored',
  } });
  assert.equal(full.status, 200, JSON.stringify(full.data)); assert.equal(full.data.thankYou, 'Updated thanks');
  // Branching: "No" ends the form after the first page; answers on pages never shown are dropped.
  assert.equal((await call('POST', '/api/survey', { token: ruwan, answers: { qattend: { selected: ['No'] }, qrate: 2, qnps: 3 } })).status, 200);
  const ans = (await call('GET', '/api/survey/manage?view=responses')).data;
  assert.equal(ans.responses.length, 2);
  const rj = ans.responses.find((x: { name: string }) => x.name === 'Jane Perera');
  assert.equal(rj.email, 'jane.perera@example.com'); assert.equal(rj.answers.qbogus, undefined);
  const rr = ans.responses.find((x: { name: string }) => x.name === 'Ruwan Silva').answers;
  assert.equal(rr.qrate, 2); assert.equal(rr.qnps, undefined, 'skipped page dropped');
  const ov = (await call('GET', '/api/survey/manage')).data;
  const res = (id: string) => ov.results.find((x: { id: string }) => x.id === id);
  assert.equal(ov.stats.responses, 2);
  assert.equal(res('qrate').average, 5.5);
  assert.equal(res('qnps').score, 100, 'only the guest who saw it answered');
  assert.deepEqual(res('qfav').others, ['The photo booth']);
  assert.equal(res('qrank').order[0].option, 'B');
  assert.deepEqual(res('qlik').rows[1].counts, [0, 0, 0, 0, 1]);
  assert.equal(res('qfile').files, 1);
  // Staff download a file through a short-lived link; guests cannot.
  const dl = await call('GET', `/api/survey/file?key=${encodeURIComponent(up.key)}`);
  assert.equal(dl.status, 302);
  // 4b. The share link for a Teams chat. Names are recorded, so people give the email HR invited.
  const code = ov.shareCode as string;
  assert.match(code, /^[a-f0-9]{32}$/);
  let sl = (await call('GET', `/api/survey?link=${code}`)).data;
  assert.deepEqual([sl.needsEmail, sl.anonymous, sl.previous, sl.guest], [true, false, null, null]);
  assert.equal((await call('GET', `/api/survey?link=${'f'.repeat(32)}`)).status, 404, 'a wrong link is refused');
  assert.equal((await call('POST', '/api/survey/who', { link: code, email: 'stranger@example.com' })).status, 404);
  const who = (await call('POST', '/api/survey/who', { link: code, email: 'Jane.Perera@example.com' })).data;
  assert.deepEqual([who.name, who.answered], ['Jane Perera', true]);
  assert.equal((await call('POST', '/api/survey', { link: code, email: 'formula@example.com', answers: { qattend: { selected: ['No'] }, qrate: 4 } })).status, 200);
  const viaLink = (await call('GET', '/api/survey/manage?view=responses')).data.responses.find((x: { email: string }) => x.email === 'formula@example.com');
  assert.equal(viaLink.via, 'link');
  assert.equal((await call('GET', '/api/survey/manage')).data.stats.viaLink, 1);
  // A new link replaces the old one at once.
  const fresh = (await call('POST', '/api/survey/manage', { action: 'newLink' })).data.shareCode;
  assert.notEqual(fresh, code);
  assert.equal((await call('GET', `/api/survey?link=${code}`)).status, 404);
  assert.equal((await call('GET', `/api/survey?link=${fresh}`)).status, 200);

  // 4c. Photos HR adds to the survey: images only, shown through a short-lived link.
  assert.match((await call('POST', '/api/survey/manage', { action: 'media', type: 'application/pdf', size: 100 })).data.error, /JPEG, PNG/);
  assert.match((await call('POST', '/api/survey/manage', { action: 'media', type: 'image/png', size: 9 * 1024 * 1024 })).data.error, /at most 8 MB/);
  const media = (await call('POST', '/api/survey/manage', { action: 'media', type: 'image/png', size: 1000 })).data;
  assert.match(media.key, /^media\/[a-f0-9]{16}\.png$/);
  assert.equal((await call('GET', `/api/survey/media?key=${encodeURIComponent(media.key)}`)).status, 302);
  assert.equal((await call('GET', '/api/survey/media?key=survey%2Fsecret.pdf')).status, 400, 'only survey photos are public');

  // Switching off "Accept responses" closes the form.
  await call('POST', '/api/survey/manage', { action: 'save', survey: { ...form, thankYou: 'Updated thanks', accepting: false } });
  assert.equal((await call('GET', `/api/survey?token=${jane}`)).data.closed, true);
  assert.equal((await call('POST', '/api/survey', { token: jane, answers: { qattend: { selected: ['No'] }, qnps: 5 } })).status, 403);

  // 4d. An anonymous survey: answers are kept without a name, from the share link or an email link.
  await store.putDoc('survey', null); store.responses.clear();
  const anonForm = { ...form, accepting: true, anonymous: true, cover: '/gallery/2025/001-l.webp',
    questions: [Q('choice', { id: 'qpic', title: 'Best moment', required: true, pictures: true, options: ['Awards', 'Dancing'],
      optionImages: { Awards: '/survey-art/awards.svg', Dancing: '/survey-art/dance.svg' } }), Q('text', { id: 'qtxt', title: 'Anything else?', image: '/gallery/2025/057-l.webp' }), Q('rating', { id: 'qface', title: 'Overall', symbol: 'face' })] };
  r = (await call('POST', '/api/survey/manage', { action: 'save', survey: anonForm })).data;
  assert.deepEqual([r.survey.anonymous, r.survey.cover, r.survey.questions.find((x: { id: string }) => x.id === 'qface').symbol, r.locked], [true, '/gallery/2025/001-l.webp', 'face', false]);
  assert.equal((await call('GET', `/api/survey?link=${r.shareCode}`)).status, 404, 'not open until HR opens it');
  r = (await call('POST', '/api/survey/manage', { action: 'open' })).data;
  assert.equal(r.locked, true);
  assert.equal(r.survey.questions.find((x: { id: string }) => x.id === 'qtxt').image, '', 'real photos are not allowed on questions');
  assert.equal((await call('POST', '/api/survey/manage', { action: 'save', survey: { ...anonForm, anonymous: false } })).data.survey.anonymous, true, 'anonymity is fixed once open');
  const anonCode = r.shareCode as string;
  const c1 = 'a'.repeat(32), c2 = 'b'.repeat(32), c3 = 'c'.repeat(32), c4 = 'd'.repeat(32);
  sl = (await call('GET', `/api/survey?link=${anonCode}&client=${c1}`)).data;
  assert.deepEqual([sl.anonymous, sl.needsEmail, sl.answered], [true, false, false]);
  assert.equal((await call('POST', '/api/survey', { link: anonCode, answers: { qpic: { selected: ['Awards'] } } })).status, 400, 'a browser id is needed');
  assert.equal((await call('POST', '/api/survey', { link: anonCode, client: c1, answers: { qpic: { selected: ['Awards'] }, qface: 4 } })).status, 200);
  assert.equal((await call('POST', '/api/survey', { link: anonCode, client: c1, answers: { qpic: { selected: ['Dancing'] }, qface: 5 } })).status, 200);
  assert.deepEqual((await call('GET', `/api/survey?link=${anonCode}&client=${c1}`)).data.previous, { qpic: { selected: ['Dancing'] }, qface: 5 }, 'same device sees and replaces its answers');
  assert.equal((await call('POST', '/api/survey', { link: anonCode, client: c2, answers: { qpic: { selected: ['Awards'] } } })).status, 200);
  // An email link on an anonymous survey: one answer per guest, never stored with their name.
  assert.equal((await call('POST', '/api/survey', { token: jane, client: c3, answers: { qpic: { selected: ['Dancing'] } } })).status, 200);
  assert.equal((await store.getGuest(jane))!.anonAnswered, true);
  assert.equal((await call('POST', '/api/survey', { token: jane, client: c4, answers: { qpic: { selected: ['Awards'] } } })).status, 409, 'not again from another device');
  assert.equal((await call('GET', `/api/survey?token=${jane}&client=${c4}`)).data.done, true);
  const anonAns = (await call('GET', '/api/survey/manage?view=responses')).data;
  assert.equal(anonAns.anonymous, true); assert.equal(anonAns.responses.length, 3);
  assert.ok(anonAns.responses.every((x: { name: string; email: string; department: string }) => !x.name && !x.email && !x.department));
  assert.ok(!(await store.listResponses()).some((x) => x.name || x.department || x.token === jane), 'nothing stored links an answer to Jane');
  assert.deepEqual((await call('GET', '/api/survey/manage')).data.results[0].counts.map((x: { n: number }) => x.n), [1, 2]);

  // 5. Thank-you with album and winners; absent guests left out when chosen; winners public only when switched on.
  assert.equal((await call('POST', '/api/after-event', { action: 'save', after: { subject: 'T', message: 'M', albumUrl: 'http://x' } })).status, 400);
  r = (await call('POST', '/api/after-event', { action: 'save', after: { subject: 'Thank you for a wonderful evening', message: 'Para one.\n\nPara two.', albumUrl: 'https://photos.example.com/a',
    showWinners: false, skipAbsent: true, winners: [{ award: 'Employee of the Year', name: 'Jane Perera', department: 'Finance' }, { award: 'Rising Star', name: 'Ruwan Silva', department: '' }] } })).data;
  assert.deepEqual([r.winners.length, r.stats.waiting], [2, 3]);
  assert.deepEqual((await call('GET', '/api/winners')).data.winners, [], 'hidden until switched on');
  await call('POST', '/api/after-event', { action: 'save', after: { ...r.after, showWinners: true, winners: r.winners } });
  const pub = await call('GET', '/api/winners');
  assert.equal(pub.data.winners.length, 2); assert.match(pub.res.headers['Cache-Control'], /public/);
  before = mailer.sent.length;
  r = (await call('POST', '/api/after-event', { action: 'send' })).data;
  assert.deepEqual([r.sent, r.failed, r.remaining], [2, 1, 1]);
  const thanks = mailer.sent[before];
  assert.ok(thanks.html.includes('Employee of the Year') && thanks.html.includes('https://photos.example.com/a'));
  assert.ok(thanks.text.includes('Rising Star: Ruwan Silva'));
  assert.ok(!mailer.sent.slice(before).some((m) => m.to === 'formula@example.com'), 'absent guest not thanked');

  // 6. Locks: a send already running is refused rather than doubled.
  await store.lock('send-invites', 60_000);
  assert.equal((await call('POST', '/api/guests', { action: 'invite' })).status, 409);
  await store.unlock('send-invites');

  // 7. Sign out ends the session.
  const out = await call('POST', '/api/logout');
  assert.match(out.res.cookies![0], /Max-Age=0/);
  r = (await call('GET', '/api/summary')).data;
  assert.deepEqual([r.counts.total, r.counts.present, r.counts.absent], [4, 3, 1]);
  // No email of any kind carries something Outlook could block.
  assert.deepEqual(mailer.sent.filter((m) => /<img|cid:|@font-face|url\(|background="/.test(m.html)).map((m) => m.subject), []);
  console.log(`ALL SERVER TESTS PASSED; ${mailer.sent.length} emails collected`);
}

main().catch((e) => { console.error(e); process.exit(1); });
