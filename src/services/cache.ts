import { cacheGet, cacheSet } from '../data/db';
export const DAY = 86400000;
/** Cached JSON fetch through IndexedDB (30 day default TTL). */
export async function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  const hit = await cacheGet<T>(key);
  if (hit !== undefined) return hit;
  const v = await fn();
  await cacheSet(key, v, ttl);
  return v;
}
