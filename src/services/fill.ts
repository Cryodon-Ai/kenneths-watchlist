import type { Title, FocusTag } from '../data/model';
import { FOCUS_TAGS } from '../data/model';
import { store } from '../data/repo';
import { fetchMetadata } from './enrich';
import { ai, completeJson } from './ai/client';
import { fillPrompt } from './ai/prompts';

export interface FieldDiff { field: keyof Title; label: string; old: unknown; next: unknown }
const LABELS: Partial<Record<keyof Title, string>> = { title: 'Title', year: 'Year', type: 'Type', aisleId: 'Aisle', focusTags: 'Focus tags', overview: 'Overview', sameYearPick: 'Same-year pick', nextUp: 'Next up', cast: 'Cast', directors: 'Director', creators: 'Creators', runtimeMin: 'Runtime', posterUrl: 'Poster', genres: 'Genres', keywords: 'Keywords', altTitles: 'Alt titles', whereToWatch: 'Where to watch', tmdbId: 'TMDB id', imdbId: 'IMDb id', tvmazeId: 'TVmaze id', network: 'Network', seasons: 'Seasons' };
const empty = (v: unknown) => v == null || v === '' || (Array.isArray(v) && !v.length);

/** Fill with AI: free metadata sources + AI (Gemini / Claude) for picks, aisle, tags. Returns field diffs for preview. */
export async function fillTitles(list: Title[], overwrite = false, onProgress?: (i: number) => void): Promise<Map<string, FieldDiff[]>> {
  const out = new Map<string, FieldDiff[]>();
  const st = store.get();
  const aiPatch = new Map<string, Partial<Title>>();
  if (ai()) {
    for (let i = 0; i < list.length; i += 40) {
      const batch = list.slice(i, i + 40);
      try {
        const res = await completeJson<any[]>(fillPrompt(batch.map((t) => ({ title: t.title, year: t.year, type: t.type, aisle: st.aisles.find((a) => a.id === t.aisleId)?.name ?? '', note: t.note })), st.aisles.map((a) => a.name)));
        res.forEach((r, j) => {
          const t = batch[j]; if (!t || !r) return;
          const aisle = st.aisles.find((a) => a.name === r.aisle)?.id;
          aiPatch.set(t.id, {
            year: r.year ?? undefined, type: r.type, aisleId: aisle, focusTags: (r.focusTags ?? []).filter((f: FocusTag) => FOCUS_TAGS.includes(f)),
            overview: r.summary, sameYearPick: r.sameYearPick, nextUp: r.nextUp?.title ? { title: r.nextUp.title, year: r.nextUp.year ?? null } : undefined,
            cast: r.cast, directors: r.directors, runtimeMin: r.runtimeMin,
          });
        });
      } catch { /* AI optional */ }
    }
  }
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    const meta = await fetchMetadata(t, overwrite).catch(() => ({} as Partial<Title>));
    const merged: Partial<Title> = { ...(aiPatch.get(t.id) ?? {}), ...Object.fromEntries(Object.entries(meta).filter(([, v]) => !empty(v))) };
    const diffs: FieldDiff[] = [];
    for (const [k, v] of Object.entries(merged) as [keyof Title, unknown][]) {
      if (!(k in LABELS) || empty(v)) continue;
      const cur = t[k];
      if (!overwrite && !empty(cur) && !(k === 'posterUrl' && t.posterSource === 'generated') && k !== 'focusTags') continue;
      if (k === 'focusTags') { const add = (v as FocusTag[]).filter((f) => !t.focusTags.includes(f)); if (!add.length) continue; diffs.push({ field: k, label: LABELS[k]!, old: cur, next: [...t.focusTags, ...add] }); continue; }
      if (JSON.stringify(cur) === JSON.stringify(v)) continue;
      diffs.push({ field: k, label: LABELS[k]!, old: cur, next: v });
    }
    if (meta.posterSource && diffs.some((d) => d.field === 'posterUrl')) diffs.push({ field: 'posterSource', label: 'Poster source', old: t.posterSource, next: meta.posterSource });
    if (meta.enrichedAt) diffs.push({ field: 'enrichedAt', label: '', old: t.enrichedAt, next: meta.enrichedAt });
    out.set(t.id, diffs);
    onProgress?.(i + 1);
  }
  return out;
}
export const fmt = (v: unknown): string => v == null ? '—' : Array.isArray(v) ? v.map((x) => (typeof x === 'object' ? (x as any).provider ?? JSON.stringify(x) : x)).join(', ') : typeof v === 'object' ? `${(v as any).title ?? ''}${(v as any).year ? ` (${(v as any).year})` : ''}` : String(v);
