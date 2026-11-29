import type { MediaType, Title } from './model';
import { normTitle } from './normalize';

/** Build-time enrichment from Wikipedia + TVmaze (no keys), keyed "normtitle|year". */
export interface SeedMeta { p?: string; ps?: 'wikipedia' | 'tvmaze'; o?: string; d?: string; c?: string[]; g?: string[]; rt?: number; net?: string; tm?: number; st?: string; k?: 'movie' | 'series' | null }
let metaPromise: Promise<Record<string, SeedMeta>> | null = null;
let metaByTitle: Map<string, SeedMeta[]> | null = null;

export function loadSeedMeta(): Promise<Record<string, SeedMeta>> {
  if (!metaPromise) metaPromise = fetch(`${import.meta.env.BASE_URL}seed/seed-meta.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return metaPromise;
}
// The python enrichment normalizes like normTitle (accents stripped, & -> and, leading "the" dropped).
function metaFor(meta: Record<string, SeedMeta>, title: string, year: number | null): SeedMeta | undefined {
  const exact = meta[`${normTitle(title)}|${year || 0}`];
  if (exact) return exact;
  if (!metaByTitle) {
    metaByTitle = new Map();
    for (const [k, v] of Object.entries(meta)) { const t = k.split('|')[0]; const a = metaByTitle.get(t) ?? []; a.push({ ...v, y: Number(k.split('|')[1]) } as any); metaByTitle.set(t, a); }
  }
  const c = metaByTitle.get(normTitle(title)) ?? [];
  return c.find((m: any) => year == null || Math.abs(m.y - year) <= 1);
}

/** Fill empty fields on titles from the seed meta. Never overwrites Ken's data. */
export function applySeedMeta(titles: Title[], meta: Record<string, SeedMeta>): Title[] {
  return titles.map((t) => {
    const m = metaFor(meta, t.title, t.year);
    if (!m) return t;
    const out = { ...t };
    if (!out.posterUrl && m.p) { out.posterUrl = m.p; out.posterSource = m.ps ?? 'wikipedia'; }
    if (!out.overview && (m.o || m.d)) out.overview = m.o ?? m.d ?? null;
    if (!out.cast.length && m.c) out.cast = m.c;
    if (!out.genres.length && m.g) out.genres = m.g;
    if (!out.runtimeMin && m.rt) out.runtimeMin = m.rt;
    if (!out.tvmazeId && m.tm) out.tvmazeId = m.tm;
    if (m.st && !out.tvStatus) out.tvStatus = m.st;
    if (m.net && !out.network) out.network = m.net;
    if (t.source === 'legacy' && t.status === 'suggestion' && m.k) out.type = (m.k === 'series' ? 'series' : 'movie') as MediaType;
    return out;
  });
}
