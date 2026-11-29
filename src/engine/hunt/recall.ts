import { blankTitle, type Title } from '../../data/model';
import { store } from '../../data/repo';
import { DedupeIndex } from '../../data/merge';
import { isBlocked } from '../../data/cleanup';
import { ai, completeJson } from '../../services/ai/client';
import { huntCandidatesPrompt } from '../../services/ai/prompts';
import { compactProfile } from '../taste';
import { hasTmdb, tmdb, tmdbFind, tmdbPerson, toHit } from '../../services/tmdb';
import { wikiLookup, wikiSearch } from '../../services/wikipedia';
import { parseQuery } from './parseQuery';

export interface RemoteHit { title: Title; reason: string; onList: Title | null; source: 'ai' | 'tmdb' | 'wikipedia' }

/** "Find something new": AI + databases. Zero-key fallback = Wikipedia full-text search. */
export async function recallRemote(query: string, onPartial?: (hits: RemoteHit[]) => void): Promise<RemoteHit[]> {
  const st = store.get(); const idx = new DedupeIndex(st.titles);
  const hits: RemoteHit[] = []; const seen = new Set<string>();
  const push = (t: Title, reason: string, source: RemoteHit['source']) => {
    const k = `${t.title.toLowerCase()}|${t.year}`; if (seen.has(k) || isBlocked(t.title, t.year, t.type)) return;
    seen.add(k); hits.push({ title: t, reason, onList: idx.find(t.title, t.year) ?? null, source }); onPartial?.([...hits]);
  };
  const pq = parseQuery(query);
  const jobs: Promise<void>[] = [];
  if (ai()) jobs.push((async () => {
    try {
      const c = await completeJson<any[]>(huntCandidatesPrompt(query, compactProfile(st.titles)));
      await Promise.all(c.slice(0, 8).map(async (x) => {
        if (!x?.title) return;
        if (hasTmdb()) { const h = await tmdbFind(x.title, x.year ?? null, x.type === 'series' ? 'tv' : 'movie'); if (h) push(mk(h.title, h.year, x.type, h.poster, h.overview, h.tmdbId), x.reason, 'ai'); return; }
        const w = await wikiLookup(x.title, x.year ?? null, x.type === 'series' ? 'TV series' : 'film');
        if (w) push(mk(x.title, x.year ?? w.year, x.type ?? w.kind, w.poster, w.extract), x.reason ?? 'AI match', 'ai');
      }));
    } catch { /* ignore */ }
  })());
  if (hasTmdb()) jobs.push((async () => {
    try {
      for (const name of pq.people.slice(0, 2)) {
        const p = await tmdbPerson(name); if (!p) continue;
        const words = pq.terms.toLowerCase().split(' ').filter((w) => w.length > 3 && !name.toLowerCase().includes(w));
        const ranked = p.credits.filter((c) => c.title).map((c) => ({ c, s: c.votes / 100 + words.filter((w) => (c.overview ?? '').toLowerCase().includes(w)).length * 50 })).sort((a, b) => b.s - a.s);
        for (const { c } of ranked.slice(0, 10)) push(mk(c.title, c.year, c.media === 'tv' ? 'series' : 'movie', c.poster, c.overview, c.tmdbId), `${p.name}${(c as any).character ? ` as ${(c as any).character}` : ''}`, 'tmdb');
      }
      const r = await tmdb<any>('/search/multi', { query });
      for (const x of (r.results ?? []).filter((x: any) => x.media_type !== 'person').slice(0, 6)) { const h = toHit(x); push(mk(h.title, h.year, h.media === 'tv' ? 'series' : 'movie', h.poster, h.overview, h.tmdbId), 'title/keyword match', 'tmdb'); }
    } catch { /* ignore */ }
  })());
  jobs.push((async () => {
    const base = query.replace(/\b(movie|film|show|series)\b/gi, '').trim();
    const qs = pq.type === 'series' ? [`${base} television series`] : pq.type === 'movie' ? [`${base} film`] : [`${base} film`, `${base} television series`];
    const res = await Promise.all(qs.map((q) => wikiSearch(q, 10)));
    for (const w of res.flat().slice(0, 14)) push(mk(w.title, w.year, w.kind, w.poster, w.extract), w.description ?? 'Wikipedia match', 'wikipedia');
  })());
  await Promise.all(jobs);
  return hits;
}
function mk(title: string, year: number | null, type: string, poster: string | null, overview: string | null, tmdbId: number | null = null): Title {
  return blankTitle({ title, year, type: type === 'series' ? 'series' : 'movie', status: 'suggestion', posterUrl: poster, posterSource: poster ? (tmdbId ? 'tmdb' : 'wikipedia') : null, overview, tmdbId, source: 'hunt', aisleId: 'dramas-thrillers' });
}
