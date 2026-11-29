import type { Status, Title } from './model';
import { normTitle } from './normalize';

const PRIORITY: Record<Status, number> = { watched: 5, upNext: 4, suggestion: 3, passed: 2, dismissed: 1 };

/** Dedupe index: normalized title -> titles; match when year within ±1 (or year missing and single candidate). */
export class DedupeIndex {
  private m = new Map<string, Title[]>();
  constructor(titles: Iterable<Title> = []) { for (const t of titles) this.add(t); }
  add(t: Title) { const k = normTitle(t.title); const a = this.m.get(k); if (a) a.push(t); else this.m.set(k, [t]); }
  remove(t: Title) { const k = normTitle(t.title); const a = this.m.get(k); if (a) this.m.set(k, a.filter((x) => x.id !== t.id)); }
  find(title: string, year: number | null): Title | undefined {
    const cands = this.m.get(normTitle(title)) ?? [];
    if (!cands.length) return undefined;
    if (year == null) return cands.length === 1 ? cands[0] : cands.find((c) => c.status === 'watched') ?? cands[0];
    return cands.find((c) => c.year == null ? cands.length === 1 : Math.abs(c.year - year) <= 1);
  }
}

const isEmpty = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0);

/** Merge incoming into existing: richest fields win, Ken's notes/ratings are never blanked. */
export function mergeTitle(existing: Title, incoming: Title, opts: { lastWriteWins?: boolean } = {}): Title {
  const newer = opts.lastWriteWins && Date.parse(incoming.updatedAt) > Date.parse(existing.updatedAt);
  const out: any = { ...existing };
  for (const [k, v] of Object.entries(incoming)) {
    if (k === 'id' || k === 'addedAt') continue;
    if (isEmpty(v)) continue;
    const cur = (existing as any)[k];
    if (k === 'status') {
      if (newer) out.status = v;
      else if (PRIORITY[v as Status] > PRIORITY[existing.status]) out.status = v;
      continue;
    }
    if (k === 'becauseYouLiked' || k === 'altTitles' || k === 'focusTags' || k === 'cast' || k === 'keywords' || k === 'genres') {
      out[k] = Array.from(new Set([...(cur ?? []), ...(v as any[])]));
      continue;
    }
    if (k === 'updatedAt') continue;
    if (isEmpty(cur) || newer) out[k] = v;
  }
  if (newer) out.updatedAt = incoming.updatedAt;
  if (!existing.year && incoming.year) out.year = incoming.year;
  return out as Title;
}

export function sameContent(a: Title, b: Title): boolean {
  const strip = ({ updatedAt: _u, ...r }: Title) => r;
  return JSON.stringify(strip(a)) === JSON.stringify(strip(b));
}
