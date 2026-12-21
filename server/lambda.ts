/**
 * AWS Lambda entry point. One function serves two callers:
 *  - CloudFront, for every /api/* request (through the function URL), and
 *  - EventBridge Scheduler, once an hour, for the automatic emails.
 *
 * Environment: TABLE_NAME, UPLOAD_BUCKET, PUBLIC_BASE_URL, MAIL_FROM, PARAM_PREFIX (SSM path holding the secrets).
 */
import { GetParametersCommand, SSMClient } from '@aws-sdk/client-ssm';
import type { LambdaFunctionURLEvent, LambdaFunctionURLResult } from 'aws-lambda';
import { hourly } from './app';
import { eventInfo } from './config';
import { S3Files } from './files';
import { handle, parseCookies, type HttpConfig } from './http';
import { SesMailer } from './mailer';
import { DynamoStore } from './store';

const env = (k: string) => { const v = process.env[k]; if (!v) throw new Error(`Missing ${k}`); return v; };

// Secrets are read once per container from SSM Parameter Store (standard tier, free).
let ready: Promise<{ cfg: HttpConfig; originSecret: string }> | null = null;
function setup() {
  ready ??= (async () => {
    const prefix = env('PARAM_PREFIX');
    const names = ['admin-password', 'session-secret', 'origin-secret'].map((n) => `${prefix}/${n}`);
    const res = await new SSMClient({}).send(new GetParametersCommand({ Names: names, WithDecryption: true }));
    const get = (n: string) => res.Parameters?.find((p) => p.Name === `${prefix}/${n}`)?.Value ?? '';
    const base = env('PUBLIC_BASE_URL');
    const cfg: HttpConfig = {
      ctx: { store: new DynamoStore(env('TABLE_NAME')), mailer: new SesMailer(env('MAIL_FROM')), files: new S3Files(env('UPLOAD_BUCKET')), event: eventInfo(base) },
      adminPassword: get('admin-password'), sessionSecret: get('session-secret'),
      allowedOrigins: [new URL(base).origin], secureCookie: true, sendBudgetMs: 22_000,
    };
    return { cfg, originSecret: get('origin-secret') };
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

type SchedulerEvent = { task: 'hourly' };

export async function handler(e: LambdaFunctionURLEvent | SchedulerEvent): Promise<LambdaFunctionURLResult | string> {
  const { cfg, originSecret } = await setup();

  if ('task' in e && e.task === 'hourly') {
    const result = await hourly(cfg.ctx, Date.now() + 12 * 60_000);
    console.log('hourly:', result);
    return result;
  }

  const ev = e as LambdaFunctionURLEvent;
  const headers = Object.fromEntries(Object.entries(ev.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  // Only CloudFront knows this secret header, so the function URL cannot be called directly.
  if (!originSecret || headers['x-origin-verify'] !== originSecret) {
    return { statusCode: 403, headers: { 'content-type': 'application/json' }, body: '{"ok":false,"error":"Forbidden"}' };
  }
  const res = await handle(cfg, {
    method: ev.requestContext.http.method,
    path: ev.rawPath,
    query: new URLSearchParams(ev.rawQueryString ?? ''),
    headers,
    cookies: parseCookies(ev.cookies ?? headers.cookie),
    body: ev.body ? (ev.isBase64Encoded ? Buffer.from(ev.body, 'base64').toString('utf8') : ev.body) : '',
  });
  return { statusCode: res.status, headers: res.headers, body: res.body, isBase64Encoded: Boolean(res.isBase64), cookies: res.cookies };
}
