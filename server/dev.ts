/**
 * Local API for `npm run dev`: the same routes as the Lambda, with data kept in memory and
 * emails collected, never sent. Next.js forwards /api/* here in development.
 * Staff password for local use: the DEV_ADMIN_PASSWORD environment variable, or "local-staff".
 */
import http from 'node:http';
import { eventInfo } from './config';
import { MemoryFiles } from './files';
import { handle, parseCookies, type HttpConfig } from './http';
import { MemoryMailer } from './mailer';
import { MemoryStore } from './store';

const PORT = Number(process.env.API_PORT || 3999);
const mailer = new MemoryMailer();
const files = new MemoryFiles();
const cfg: HttpConfig = {
  ctx: { store: new MemoryStore(), mailer, files, event: eventInfo(process.env.PUBLIC_BASE_URL || 'http://localhost:3000') },
  adminPassword: process.env.DEV_ADMIN_PASSWORD || 'local-staff',
  sessionSecret: 'local-development-only',
  allowedOrigins: [], originPattern: /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
  secureCookie: false, sendBudgetMs: 20_000,
};

http.createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on('data', (c: Buffer) => chunks.push(c));
  req.on('end', async () => {
    const raw = Buffer.concat(chunks);
    const url = new URL(req.url ?? '/', 'http://localhost');

    // Stand-ins for S3 in development: accept a survey file upload, and serve it back to staff.
    if (url.pathname === '/api/dev-upload' && req.method === 'POST') {
      try {
        const form = await new Request('http://local', { method: 'POST', headers: { 'content-type': String(req.headers['content-type']) }, body: raw }).formData();
        const key = String(form.get('key')); const file = form.get('file');
        const slot = files.pending.get(key);
        if (!slot || !(file instanceof Blob) || file.size > slot.max) { res.writeHead(400); res.end('Upload refused'); return; }
        files.stored.set(key, { type: slot.type, data: Buffer.from(await file.arrayBuffer()), max: slot.max });
        files.pending.delete(key);
        res.writeHead(204); res.end();
      } catch { res.writeHead(400); res.end('Bad upload'); }
      return;
    }
    if (url.pathname === '/api/dev-file') {
      const f = files.stored.get(url.searchParams.get('key') ?? '');
      if (!f) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': f.type }); res.end(f.data); return;
    }

    const headers = Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, Array.isArray(v) ? v.join(',') : v]));
    const out = await handle(cfg, { method: req.method ?? 'GET', path: url.pathname, query: url.searchParams, headers, cookies: parseCookies(req.headers.cookie), body: raw.toString('utf8') });
    const sent = mailer.sent.length;
    res.writeHead(out.status, { ...out.headers, ...(out.cookies ? { 'Set-Cookie': out.cookies } : {}) });
    res.end(out.isBase64 ? Buffer.from(out.body, 'base64') : out.body);
    if (mailer.sent.length > sent) console.log(`[dev] ${mailer.sent.length - sent} email(s) collected, not sent. Last: "${mailer.sent.at(-1)?.subject}" to ${mailer.sent.at(-1)?.to}`);
  });
}).listen(PORT, () => console.log(`[dev] local API on http://localhost:${PORT} (staff password: ${process.env.DEV_ADMIN_PASSWORD ? 'from DEV_ADMIN_PASSWORD' : 'local-staff'})`));
