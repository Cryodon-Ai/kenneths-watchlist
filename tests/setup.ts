import 'fake-indexeddb/auto';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
// Serve /seed/* from public/ so the app's seed + meta loaders work under vitest.
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: any, init?: any) => {
  const url = String(input?.url ?? input);
  const m = url.match(/seed\/(.+\.json)$/);
  if (m) {
    const p = resolve(__dirname, '../public/seed', m[1]);
    if (existsSync(p)) return new Response(readFileSync(p, 'utf8'), { status: 200, headers: { 'Content-Type': 'application/json' } });
    return new Response('{}', { status: 404 });
  }
  if (/^https?:/.test(url)) return new Response('offline in tests', { status: 503 });
  return realFetch(input, init);
}) as any;
Object.defineProperty(globalThis.navigator, 'onLine', { value: false, configurable: true });
