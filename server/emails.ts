/**
 * Every email the event sends, in the Crystal look of the ballroom's LED wall and the printed pieces:
 * pure black, gold capitals, ivory for reading, and the white iMET mark with its coral full stop. The
 * invitation is a short notice with an "Open invitation" button; the QR pass is on the personalised PDF
 * card that is attached. The button opens the guest's invitation page on the website (guests can also
 * open it there by typing their email address). HR scans that QR pass at the reception desk. There is no RSVP: guests are
 * not asked to reply and cannot decline through the system.
 *
 * Every email is pictures-free and uses no web fonts: many guests' Outlook blocks all pictures from a
 * sender outside the organisation (even pictures inside the email) and shows an "Images and scripts have
 * been blocked" bar. With nothing to block, each email shows in full. The iMET mark is typed, not
 * pictured, and the crystal artwork stays on the website and the card. Sent from a no-reply address.
 */
import { cardFilename, invitationCard } from './card';
import type { Mail } from './mailer';
import type { Guest } from './store';

export type EventInfo = {
  title: string; dateText: string; timeText: string; venue: string; startISO: string; baseUrl: string;
  /** Guests not checked in by this time are marked Absent. */
  attendanceClosesISO: string;
  day: string; dayNum: string; month: string; year: string; startTime: string; endTime: string;
  ballroom: string; level: string; venueName: string; address: string; place: string;
  dressCode: string; theme: { name: string; colour: string }[]; checkInNote: string;
  route: { heading: string; detail: string }[];
};
type Body = {
  masthead: 'full' | 'compact';
  heading?: string;               // e.g. "13 days to go"; the invitation has none
  person?: string; paras: string[];
  details?: boolean;              // date, time, venue and dress code, as on the invitation
  route?: boolean;                // "Your way to the ballroom"
  button?: { text: string; url: string };
  secondary?: { lead: string; text: string; url: string };
  extraHtml?: string; extraText?: string; footnote?: string;
  /** The big countdown: "40 days to go". */
  countdown?: number;
};

/*
 * Type. Mail apps do not download fonts (Outlook ignores them, and linking them is what makes Outlook
 * show its "blocked content" bar), so each stack names the pieces' face first and then the nearest face
 * already on readers' computers: Century Gothic comes with Microsoft Office and is the closest geometric
 * to Jost; Avenir Next and Futura cover Apple devices. The iMET mark is set in the sturdy sans it is drawn in.
 */
const CAPS = "Jost,'Century Gothic','Avenir Next',Futura,'Segoe UI',Arial,sans-serif";
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI','SF Pro Text',Helvetica,Arial,sans-serif";
const MARK = "'Helvetica Neue',Helvetica,Arial,sans-serif";

/* The Crystal palette. Gold for capitals and rules, ivory for reading, black everywhere. */
const PAGE = '#000000', PANEL = '#0b0907', RULE = '#3d3220', CARD_EDGE = '#e9e4d8';
const GOLD = '#c9a55f', GOLD_LIGHT = '#e6cd8c', CHAMPAGNE = '#dccfa8', IVORY = '#e6e1d3', SOFT = '#aaa08a', CORAL = '#ef4a4b';
const NO_REPLY = 'This mailbox is not monitored, so please do not reply to this email.';
export const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const PAD = '0 44px';
/* Every email is a centred card: each row's content sits on the card's centre line, like the printed invitation. */
const row = (inner: string, pad = PAD) => `<tr><td class="px" align="center" style="padding:${pad};text-align:center">${inner}</td></tr>`;
const gap = (h: number) => `<tr><td style="height:${h}px;line-height:${h}px;font-size:0">&nbsp;</td></tr>`;
const caps = (text: string, size: number, color: string, spacing: number, weight = 'normal', extra = '') =>
  `<div style="font-family:${CAPS};font-size:${size}px;line-height:1.5;font-weight:${weight};letter-spacing:${spacing}px;text-transform:uppercase;color:${color};${extra}">${esc(text)}</div>`;
/** A gold hairline, brightest at the centre and fading out to both edges of the card. */
const rule = () => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td bgcolor="${RULE}" style="height:1px;line-height:1px;font-size:0;background-color:${RULE};background-image:linear-gradient(90deg,${PAGE} 0%,${GOLD} 50%,${PAGE} 100%)">&nbsp;</td></tr></table>`;

/** The iMET mark, typed: white "iMET", the coral full stop, and "Imperial EduTech" beneath. */
function mark(size: number) {
  return `<div style="font-family:${MARK};font-size:${size}px;line-height:1;font-weight:bold;letter-spacing:-${(size * 0.035).toFixed(1)}px;color:#ffffff">iMET<span style="color:${CORAL}">.</span></div>
    <div style="margin-top:${Math.round(size * 0.12)}px;font-family:${MARK};font-size:${Math.round(size * 0.33)}px;line-height:1.1;font-weight:bold;color:#ffffff">Imperial EduTech</div>`;
}

/** The title lockup: IMPERIAL light, EXCELLENCE bold gold, AWARDS & GALA beside the gold 2026 tag. */
function lockup(ev: EventInfo, full: boolean) {
  const year = ev.title.match(/\d{4}$/)?.[0] ?? ev.year;
  const k = full ? 1 : 0.82;
  return `${caps('Imperial', Math.round(36 * k), GOLD_LIGHT, Math.round(7 * k), 'normal', 'line-height:1.1')}
    ${caps('Excellence', Math.round(38 * k), GOLD, Math.round(6 * k), 'bold', 'line-height:1.15;margin-top:2px')}
    <table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:${Math.round(14 * k)}px auto 0"><tr>
      <td style="padding-right:12px">${caps('Awards & Gala', Math.round(12 * k) + 1, IVORY, Math.round(7 * k))}</td>
      <td bgcolor="${GOLD}" style="background-color:${GOLD};background-image:linear-gradient(180deg,#f0dc9e,#c9a55f 55%,#b89040);padding:4px 12px">${caps(year, Math.round(12 * k) + 1, '#0b0906', 3, 'bold')}</td>
    </tr></table>`;
}

/** Date, time, venue and dress code, two by two, as on the invitation. */
function details(ev: EventInfo) {
  const cell = (label: string, value: string, sub = '') => `<td class="cell" width="50%" align="center" valign="top" style="padding:0 8px 26px;vertical-align:top;text-align:center">
      ${caps(label, 11, GOLD, 4, 'bold')}
      <div style="margin-top:6px;font-family:${CAPS};font-size:18px;line-height:1.35;color:${IVORY}">${esc(value)}</div>
      ${sub ? `<div style="margin-top:4px;font-family:${SANS};font-size:14px;line-height:1.45;color:${SOFT}">${sub}</div>` : ''}</td>`;
  const swatches = ev.theme.map((t) => `<span style="display:inline-block;width:10px;height:10px;border-radius:5px;background-color:${t.colour};border:1px solid ${GOLD};vertical-align:middle"></span>&nbsp;${esc(t.name)}`).join('&nbsp;&nbsp; ');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    <tr>${cell('Date', `${ev.day} ${ev.dayNum} ${ev.month} ${ev.year}`)}${cell('Time', `${ev.startTime} to ${ev.endTime}`, 'Sri Lanka time')}</tr>
    <tr>${cell('Venue', `${ev.ballroom}, ${ev.level.replace(/ /g, '\u00a0')}`, esc(`${ev.venueName}, ${ev.place.split(',')[0]}`))}${cell('Dress code', ev.dressCode, swatches)}</tr>
  </table>
  ${caps(ev.checkInNote, 11, GOLD, 4, 'bold', 'margin-top:4px')}`;
}

/** "Your way to the ballroom": the route card's four steps, numbered in gold rings. */
function route(ev: EventInfo) {
  return `${caps('Your way to the ballroom', 15, CHAMPAGNE, 5, 'normal', 'margin-bottom:20px')}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${ev.route.map((r, i) => `<tr>
    <td align="center" valign="top" style="padding:0 0 22px;text-align:center">
      <div style="width:32px;height:32px;line-height:32px;margin:0 auto 10px;border:1px solid ${GOLD};border-radius:17px;text-align:center;font-family:${CAPS};font-size:14px;color:${GOLD_LIGHT}">${i + 1}</div>
      <div style="font-family:${CAPS};font-size:17px;line-height:1.35;color:${IVORY}">${esc(r.heading)}</div>
      <div style="margin-top:2px;font-family:${SANS};font-size:14px;line-height:1.45;color:${SOFT}">${esc(r.detail)}</div></td></tr>`).join('')}
  </table>`;
}

/** The countdown: the number of days in large light gold figures. */
function countdown(ev: EventInfo, days: number) {
  return `<div style="font-family:${CAPS};font-size:104px;line-height:1;font-weight:normal;letter-spacing:2px;color:${GOLD_LIGHT}">${days}</div>
    ${caps(days === 1 ? 'day to go' : 'days to go', 15, IVORY, 7, 'normal', 'margin-top:12px')}
    ${caps(`${ev.day} ${ev.dayNum} ${ev.month} ${ev.year} · from ${ev.startTime}`, 11, GOLD, 4, 'bold', 'margin-top:16px')}
    ${caps(`${ev.ballroom}, ${ev.level}`, 11, GOLD, 4, 'bold', 'margin-top:4px')}`;
}

function html(b: Body, ev: EventInfo) {
  const para = (t: string) => `<p style="margin:0 0 16px;font-family:${SANS};font-size:17px;line-height:1.65;color:${IVORY}">${esc(t)}</p>`;
  const full = b.masthead === 'full';
  const parts: string[] = [gap(48), row(mark(full ? 40 : 32)), gap(full ? 48 : 38)];
  if (full) { parts.push(row(caps('You are invited to', 15, CHAMPAGNE, 6))); parts.push(gap(16)); }
  parts.push(row(lockup(ev, full)));
  parts.push(gap(36), row(rule()), gap(36));
  if (b.countdown != null) { parts.push(row(countdown(ev, b.countdown))); parts.push(gap(36), row(rule()), gap(36)); }
  if (b.heading) { parts.push(row(caps(b.heading, 24, CHAMPAGNE, 4, 'normal', 'line-height:1.3'))); parts.push(gap(18)); }
  if (b.person) { parts.push(row(`<div style="font-family:${CAPS};font-size:21px;line-height:1.3;color:${IVORY}">Dear ${esc(b.person)},</div>`)); parts.push(gap(14)); }
  parts.push(row(b.paras.map(para).join('')));
  if (b.details) { parts.push(gap(14), row(details(ev))); }
  if (b.route) { parts.push(gap(30), row(rule()), gap(30), row(route(ev))); }
  if (b.extraHtml) parts.push(row(b.extraHtml, '6px 44px 0'));
  if (b.button) {
    parts.push(gap(30));
    parts.push(row(`<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr>
      <td bgcolor="${GOLD}" style="background-color:${GOLD};background-image:linear-gradient(180deg,#f0dc9e 0%,#d4b367 50%,#b89040 100%)">
        <a href="${esc(b.button.url)}" style="display:inline-block;padding:17px 36px;font-family:${CAPS};font-size:14px;font-weight:bold;letter-spacing:4px;text-transform:uppercase;color:#0b0906;text-decoration:none">${esc(b.button.text)}</a>
      </td></tr></table>`));
  }
  if (b.secondary) {
    parts.push(gap(18));
    parts.push(row(`<p style="margin:0;font-family:${SANS};font-size:16px;line-height:1.6;color:${SOFT}">${esc(b.secondary.lead)} <a href="${esc(b.secondary.url)}" style="color:${GOLD_LIGHT};text-decoration:underline">${esc(b.secondary.text)}</a></p>`));
  }
  parts.push(gap(44), row(rule()), gap(26));
  parts.push(row(`<p style="margin:0;font-family:${SANS};font-size:14px;line-height:1.6;color:${SOFT}">${esc([b.footnote, NO_REPLY].filter(Boolean).join(' '))}</p>`));
  parts.push(gap(22));
  parts.push(row(`<a href="${esc(ev.baseUrl)}" style="font-family:${CAPS};font-size:12px;font-weight:bold;letter-spacing:4px;color:${GOLD};text-decoration:none">${esc(ev.baseUrl.replace(/^https?:\/\//, '').toUpperCase())}</a>`));
  parts.push(gap(48));
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${esc(ev.title)}</title>
<style>@media (max-width:520px){ .cell{display:block !important;width:100% !important;padding-left:0 !important;padding-right:0 !important} .px{padding-left:22px !important;padding-right:22px !important} .frame{padding:20px 10px !important} }</style></head>
<body style="margin:0;padding:0;background:${PAGE}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${PAGE}" style="background-color:${PAGE}"><tr><td class="frame" align="center" style="padding:44px 16px">
  <!-- The card: a soft white light around a fine ivory edge, so it stands off the black page. Mail apps
       without box-shadow (Outlook for Windows) still show the edge. -->
  <table role="presentation" align="center" width="600" cellpadding="0" cellspacing="0" bgcolor="${PAGE}" style="width:100%;max-width:600px;margin:0 auto;background-color:${PAGE};border:1px solid ${CARD_EDGE};border-radius:14px;box-shadow:0 0 0 5px rgba(255,255,255,0.05),0 0 26px rgba(255,255,255,0.34),0 0 64px rgba(255,255,255,0.14)">
    ${parts.join('\n    ')}
  </table>
</td></tr></table></body></html>`;
}

function text(b: Body, ev: EventInfo) {
  return [
    b.heading ?? ev.title,
    b.person ? `Dear ${b.person},` : '', ...b.paras,
    b.details ? `Date: ${ev.dateText}\nTime: ${ev.startTime} to ${ev.endTime}, Sri Lanka time\nVenue: ${ev.venue}\nDress code: ${ev.dressCode}\n${ev.checkInNote}.` : '',
    b.route ? `Your way to the ballroom:\n${ev.route.map((r, i) => `${i + 1}. ${r.heading}. ${r.detail}.`).join('\n')}` : '',
    b.extraText ?? '', b.button ? `${b.button.text}: ${b.button.url}` : '',
    b.secondary ? `${b.secondary.lead} ${b.secondary.url}` : '', b.footnote ?? '', NO_REPLY,
  ].filter(Boolean).join('\n\n');
}

async function build(to: string, subject: string, b: Body, ev: EventInfo, card?: Guest): Promise<Mail> {
  const mail: Mail = { to, subject, html: html(b, ev), text: text(b, ev) };
  if (card) mail.attachments = [{ filename: cardFilename(card), contentType: 'application/pdf', data: await invitationCard(ev, card) }];
  return mail;
}

/** The guest's invitation page. Opening it once saves the pass on the device, so it opens again from the home page, offline too. */
export const inviteUrl = (ev: EventInfo, g: Guest) => `${ev.baseUrl}/invite?token=${encodeURIComponent(g.token)}`;

export const inviteEmail = (ev: EventInfo, g: Guest) => build(g.email, `You are invited | ${ev.title}`, {
  masthead: 'full', person: g.name,
  paras: ['You are warmly invited to an evening of recognition and celebration, honouring the people who make iMET exceptional.',
    'Your personal invitation card is attached to this email. Please bring it on the evening, on your phone or printed: HR will scan its QR code at the reception desk.'],
  details: true,
  button: { text: 'Open invitation', url: inviteUrl(ev, g) },
  footnote: 'This invitation is personal to you. Please keep it private.',
}, ev, g);

export function reminderEmail(ev: EventInfo, g: Guest, days: number) {
  const lead = days === 1 ? 'Tomorrow night is the night' : `${days} days to go`;
  return build(g.email, `${lead} | ${ev.title}`, {
    masthead: 'compact', heading: lead, person: g.name,
    paras: [days === 1 ? 'The outfit is chosen (right?), the ballroom is dressed and the trophies have been polished to a blinding shine. All that is missing is you.'
        : 'The evening is creeping closer, and the excitement in the office is becoming hard to hide.',
      days === 1 ? 'Your invitation card is attached once more. Keep its QR code ready on your phone or printed, so HR can scan you in and you can get straight to the good part.'
        : 'Your invitation card holds your QR pass: it is your ticket in, so keep it handy for the scan at reception.'],
    details: true, route: days === 1,
    button: { text: 'Open invitation', url: inviteUrl(ev, g) },
    footnote: 'This message is personal to you.',
  }, ev, days === 1 ? g : undefined); // the card is attached again the day before
}

export const surveyEmail = (ev: EventInfo, g: Guest, survey: { title: string; message: string; anonymous?: boolean }) => build(g.email, `${survey.title} | ${ev.title}`, {
  masthead: 'compact', heading: survey.title, person: g.name,
  paras: [survey.message || 'Thank you for joining us. We would be grateful for a few minutes of your time to tell us how the evening went.'],
  button: { text: 'Open the survey', url: `${ev.baseUrl}/survey?token=${encodeURIComponent(g.token)}` },
  footnote: survey.anonymous
    ? 'This survey is anonymous: HR sees your answers without your name, email or department.'
    : 'This link is personal to you. Your answers are recorded by HR with your name.',
}, ev);

/* ------------------------------------------------------------ the Monday countdown */
/**
 * The Monday emails carry no pictures at all: many guests' Outlook blocks every picture from a sender
 * outside the organisation, even ones inside the email. The countdown number, the colours and the
 * words do the work, and each week has its own heading and message.
 */
type Week = { title: string; paras: string[]; swatches?: boolean; route?: boolean };
/** One theme per Monday, chosen by how many weeks are left, so each week's email reads differently. */
const WEEKS: Week[] = [
  { title: 'Yes, this Saturday', route: true,
    paras: ['This is the last Monday email, we promise. On Saturday evening the Celestine Ballroom fills up with the people who made 2026 worth celebrating, and you are one of them.',
      'Press the outfit, charge your phone (your pass lives on it) and leave the Monday-morning face at home.'] },
  { title: 'Two Saturdays and counting',
    paras: ['Two Saturdays from now, Level 22 of Cinnamon Life gets a lot more glamorous. We have checked: the lifts go all the way up.',
      'Awards, dinner and a dance floor that has been waiting all year. Your colleagues will be there too, looking suspiciously well dressed.'] },
  { title: 'Who will take the stage?',
    paras: ['Nineteen awards. Nineteen envelopes. A room full of people pretending not to be nervous.',
      'It could be the person who sits next to you. It could be you. Either way, you will want a good seat when the name is called.'] },
  { title: 'Dress to impress (yourself)', swatches: true,
    paras: ['Black, burgundy and gold: the official colours of the evening, and, conveniently, of looking fabulous.',
      'You have a few weeks, which is just enough time to try on everything you own and then buy something new anyway.'] },
  { title: 'Remember last year?',
    paras: ['Last year gave us the photos we still scroll past at lunch. This year, you get to make the new ones.',
      'Same sparkle, new stories. The awards are lined up, the dinner is planned and the playlist is being argued about.'] },
  { title: 'Clear your Saturday',
    paras: ['Something sparkly is heading your way: the Imperial Excellence Awards & Gala, one evening to celebrate the year we have all had.',
      'Put the date in your calendar now, before anything else claims it. We will be back every Monday to count down with you.'] },
];
export const weekFor = (days: number) => WEEKS[Math.min(WEEKS.length, Math.max(1, Math.ceil(days / 7))) - 1];

export function weeklyEmail(ev: EventInfo, g: Guest, days: number) {
  const w = weekFor(days);
  const swatch = (name: string, colour: string) => `<td style="padding:0 11px;text-align:center"><div style="width:40px;height:40px;margin:0 auto;border-radius:20px;background-color:${colour};border:1px solid ${GOLD}">&nbsp;</div><div style="margin-top:10px">${caps(name, 11, IVORY, 3)}</div></td>`;
  const swatches = w.swatches ? `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:6px auto 10px"><tr>${ev.theme.map((t) => swatch(t.name, t.colour)).join('')}</tr></table>` : '';
  return build(g.email, `${days} days to go: ${w.title.toLowerCase()} | ${ev.title}`, {
    masthead: 'compact', countdown: days, heading: w.title, person: g.name,
    paras: [...w.paras, 'Your invitation card holds your QR pass: it is your ticket in, so keep it handy for the scan at reception.'],
    extraHtml: swatches || undefined, route: w.route,
    extraText: `${days} days to go. ${ev.dateText}, from ${ev.startTime}, ${ev.venue}. Dress code: ${ev.dressCode}.`,
    button: { text: 'Open invitation', url: inviteUrl(ev, g) },
    footnote: 'A countdown email arrives every Monday until the big night. Think of it as a very well-dressed alarm clock.',
  }, ev);
}

export type Winner = { award: string; name: string; department: string };
export function thanksEmail(ev: EventInfo, g: Guest, after: { subject: string; message: string; albumUrl: string }, winners: Winner[]) {
  // The winners on a slightly raised black panel, one under another, set apart by hairlines.
  const winnersHtml = winners.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td bgcolor="${PANEL}" align="center" style="background-color:${PANEL};border:1px solid #1d1912;padding:24px 24px 8px;text-align:center">
      ${caps('The award winners', 12, GOLD, 5, 'bold')}${winners.map((w) => `
      <div style="padding:16px 0;border-bottom:1px solid #1d1912">${caps(w.award, 11, SOFT, 3)}
        <div style="margin-top:4px;font-family:${CAPS};font-size:21px;line-height:1.3;color:${IVORY}">${esc(w.name)}</div>
        ${w.department ? `<div style="font-family:${SANS};font-size:15px;color:${SOFT}">${esc(w.department)}</div>` : ''}</div>`).join('')}
    </td></tr></table>` : '';
  return build(g.email, `${after.subject} | ${ev.title}`, {
    masthead: 'compact', heading: after.subject, person: g.name,
    paras: after.message.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
    extraHtml: winnersHtml,
    extraText: winners.length ? 'The award winners:\n' + winners.map((w) => `- ${w.award}: ${w.name}${w.department ? ` (${w.department})` : ''}`).join('\n') : '',
    button: after.albumUrl ? { text: 'View the photos', url: after.albumUrl } : { text: 'Visit the event website', url: ev.baseUrl },
    footnote: `Sent by HR to guests of ${ev.title}.`,
  }, ev);
}
