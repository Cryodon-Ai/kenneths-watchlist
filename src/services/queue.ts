/** Small promise queue: concurrency limit + exponential backoff on 429/5xx. */
export class Queue {
  private running = 0; private q: (() => void)[] = [];
  constructor(private concurrency = 4, private minGapMs = 0) {}
  private last = 0;
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.running >= this.concurrency) await new Promise<void>((r) => this.q.push(r));
    this.running++;
    try {
      const wait = this.last + this.minGapMs - Date.now(); if (wait > 0) await sleep(wait);
      this.last = Date.now();
      return await fn();
    } finally { this.running--; this.q.shift()?.(); }
  }
}
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }

export async function fetchJson<T = any>(url: string, init?: RequestInit, retries = 3): Promise<T> {
  let delay = 800;
  for (let i = 0; ; i++) {
    const r = await fetch(url, init);
    if (r.ok) return r.json();
    if ((r.status === 429 || r.status >= 500) && i < retries) { await sleep(delay); delay *= 2; continue; }
    throw new HttpError(r.status, `${r.status} ${r.statusText}`);
  }
}
