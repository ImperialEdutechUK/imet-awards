/**
 * Files the server needs for the PDF card (fonts, background). They live in public/email on the website.
 * Locally (dev server and tests) they are read from the project folder; on AWS Lambda they are fetched
 * once from the website and kept in memory for the life of the container.
 */
import fs from 'node:fs';
import path from 'node:path';

const cache = new Map<string, Promise<Buffer>>();

export function asset(file: string, baseUrl: string): Promise<Buffer> {
  const key = file.replace(/^\/+/, '');
  let hit = cache.get(key);
  if (!hit) {
    hit = (async () => {
      const local = path.join(__dirname, '..', 'public', key);
      if (fs.existsSync(local)) return fs.readFileSync(local);
      const res = await fetch(`${baseUrl}/${key}`, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`Could not load ${key} (${res.status})`);
      return Buffer.from(await res.arrayBuffer());
    })().catch((e) => { cache.delete(key); throw e; });
    cache.set(key, hit);
  }
  return hit;
}
