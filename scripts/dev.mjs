// Starts the local API (server/dev.ts, data in memory, emails never sent) and the Next.js dev server together.
import { spawn } from 'node:child_process';

const run = (cmd, args) => spawn(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });
const api = run('npx', ['tsx', 'watch', 'server/dev.ts']);
const web = run('npx', ['next', 'dev', ...process.argv.slice(2)]);
const stop = () => { api.kill(); web.kill(); process.exit(); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
web.on('exit', stop); api.on('exit', (code) => { if (code) stop(); });
