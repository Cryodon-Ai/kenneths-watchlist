import Dexie, { type Table } from 'dexie';
import type { Title } from './model';

export interface KV { k: string; v: unknown }
export interface Backup { id?: number; at: string; reason: string; counts: string; data: string }
export interface CacheRow { k: string; v: unknown; exp: number }

class WatchlistDB extends Dexie {
  titles!: Table<Title, string>;
  kv!: Table<KV, string>;
  backups!: Table<Backup, number>;
  cache!: Table<CacheRow, string>;
  constructor() {
    super('kenneths-watchlist');
    this.version(1).stores({ titles: 'id, status, aisleId, updatedAt', kv: 'k', backups: '++id, at', cache: 'k, exp' });
  }
}
export const db = new WatchlistDB();

export async function kvGet<T>(k: string, fallback: T): Promise<T> {
  const r = await db.kv.get(k);
  return (r?.v as T) ?? fallback;
}
export async function kvSet(k: string, v: unknown) { await db.kv.put({ k, v }); }

export async function cacheGet<T>(k: string): Promise<T | undefined> {
  try { const r = await db.cache.get(k); if (r && r.exp > Date.now()) return r.v as T; } catch { /* ignore */ }
  return undefined;
}
export async function cacheSet(k: string, v: unknown, ttlMs: number) {
  try { await db.cache.put({ k, v, exp: Date.now() + ttlMs }); } catch { /* ignore */ }
}
