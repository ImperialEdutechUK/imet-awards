/**
 * Sends email. In AWS this is Amazon SES from noreply@awards.imet.lk; in tests and local
 * development the messages are only collected in memory, so nothing real is ever sent.
 */
import { GetAccountCommand, SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';

export type Mail = {
  to: string; subject: string; html: string; text: string;
  inline?: { cid: string; filename: string; contentType: string; data: Buffer }[];
  /** Files attached to the email (the invitation card PDF). */
  attachments?: { filename: string; contentType: string; data: Buffer }[];
};

export interface Mailer {
  send(mail: Mail): Promise<void>;
  /** How many more emails may be sent in the current 24 hours. */
  quotaLeft(): Promise<number>;
}

export class MemoryMailer implements Mailer {
  sent: Mail[] = [];
  quota = 200;
  failFor = /fail@/;
  async send(mail: Mail) {
    if (this.failFor.test(mail.to)) throw new Error(`Address rejected: ${mail.to}`);
    if (this.quota <= 0) throw new Error('Daily sending quota exceeded');
    this.quota--; this.sent.push(mail);
  }
  async quotaLeft() { return this.quota; }
}

/* A MIME message built by hand: multipart/related wrapping multipart/alternative (text + HTML), with each
 * image as an inline part carrying a <Content-ID>. This is the structure Outlook needs to show embedded images. */
const wrap = (b64: string) => b64.replace(/.{1,76}/g, '$&\r\n').trimEnd();
const b64 = (v: string | Buffer) => wrap(Buffer.from(v).toString('base64'));
/** RFC 2047 encoding for header text that is not plain ASCII. */
const header = (v: string) => (/^[\x20-\x7e]*$/.test(v) ? v : `=?UTF-8?B?${Buffer.from(v).toString('base64')}?=`);
function fromHeader(from: string) {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(from);
  return m ? `${header(m[1].trim())} <${m[2]}>` : from;
}
export function buildMime(from: string, mail: Mail): string {
  const id = Math.random().toString(36).slice(2);
  const mix = `mix_${id}`, rel = `rel_${id}`, alt = `alt_${id}`;
  const files = mail.attachments ?? [];
  const lines = [
    `From: ${fromHeader(from)}`,
    `To: <${mail.to}>`,
    `Subject: ${header(mail.subject)}`,
    'MIME-Version: 1.0',
    // With attachments: multipart/mixed { multipart/related { alternative, inline images }, files }.
    ...(files.length ? [`Content-Type: multipart/mixed; boundary="${mix}"`, '', `--${mix}`] : []),
    `Content-Type: multipart/related; boundary="${rel}"; type="multipart/alternative"`,
    '',
    `--${rel}`,
    `Content-Type: multipart/alternative; boundary="${alt}"`,
    '',
    `--${alt}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(mail.text),
    `--${alt}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(mail.html),
    `--${alt}--`,
  ];
  for (const a of mail.inline ?? []) {
    lines.push(
      `--${rel}`,
      `Content-Type: ${a.contentType}; name="${a.filename}"`,
      'Content-Transfer-Encoding: base64',
      `Content-ID: <${a.cid}>`,
      `X-Attachment-Id: ${a.cid.split('@')[0]}`,
      `Content-Disposition: inline; filename="${a.filename}"`,
      '',
      wrap(a.data.toString('base64')),
    );
  }
  lines.push(`--${rel}--`);
  for (const f of files) {
    const name = header(f.filename);
    lines.push(
      `--${mix}`,
      `Content-Type: ${f.contentType}; name="${name}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${name}"`,
      '',
      wrap(f.data.toString('base64')),
    );
  }
  if (files.length) lines.push(`--${mix}--`);
  lines.push('');
  return lines.join('\r\n');
}

export class SesMailer implements Mailer {
  private ses = new SESv2Client({});
  private last = 0;
  constructor(private from: string, private perSecond = 10) {}
  async send(mail: Mail) {
    // Stay under SES's per-second sending rate (14 a second for a new production account).
    const gap = 1000 / this.perSecond - (Date.now() - this.last);
    if (gap > 0) await new Promise((r) => setTimeout(r, gap));
    this.last = Date.now();
    await this.ses.send(new SendEmailCommand({
      Destination: { ToAddresses: [mail.to] },
      Content: { Raw: { Data: Buffer.from(buildMime(this.from, mail)) } },
    }));
  }
  async quotaLeft() {
    try {
      const res = await this.ses.send(new GetAccountCommand({}));
      const q = res.SendQuota;
      if (!q || q.Max24HourSend == null || q.Max24HourSend < 0) return 9999;
      return Math.max(0, Math.floor(q.Max24HourSend - (q.SentLast24Hours ?? 0)));
    } catch { return 9999; }
  }
}
