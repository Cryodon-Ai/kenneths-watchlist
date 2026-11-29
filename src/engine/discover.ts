import { blankTitle, FOCUS_LABEL, FOCUS_TAGS, type FocusTag, type Title } from '../data/model';
import { store, markSuggestionsSeen } from '../data/repo';
import { isBlocked } from '../data/cleanup';
import { normTitle } from '../data/normalize';
import { DedupeIndex } from '../data/merge';
import { buildTaste, compactProfile, autoFocusTags, type Taste } from './taste';
import { candidatePool, keyOf } from './candidates';
import { ai, completeJson } from '../services/ai/client';
import { discoverPrompt } from '../services/ai/prompts';
import { hasTmdb, tmdb, tmdbKeywordIds, toHit, tmdbFind } from '../services/tmdb';
import { wikiLookup } from '../services/wikipedia';

export interface Suggestion extends Title { because: string | null; score: number; verified: boolean; origin: 'pool' | 'catalog' | 'ai' | 'tmdb' }

const FOCUS_KEYWORDS: Record<FocusTag, string[]> = {
  'dirty-cop': ['corrupt cop', 'police corruption', 'undercover cop', 'dirty cop'],
  'gangster-crime': ['mafia', 'gangster', 'drug lord', 'organized crime'],
  gambling: ['poker', 'gambling', 'casino', 'card game', 'con artist'],
  'time-travel': ['time travel', 'time loop', 'parallel universe', 'multiverse'],
};

function score(t: Title, taste: Taste, focusWeight: number, rnd: () => number): number {
  let s = 0;
  const fw = t.focusTags.reduce((m, f) => Math.max(m, taste.focusWeight[f]), 0);
  if (t.focusTags.length) s += 10 * focusWeight * fw;
  s += Math.log2(1 + t.becauseYouLiked.length) * 2.5;
  if (t.source === 'catalog' || t.why) s += 2.5;
  if (t.posterUrl) s += 1.5;
  const aw = taste.aisleWeight.get(t.aisleId) ?? 0; s += Math.min(3, aw / 60);
  for (const w of [...t.keywords, ...t.genres, t.aisleId]) s += (taste.wordWeight.get(w) ?? 0) * 1.5;
  const yr = new Date().getFullYear();
  if (t.year && t.year >= yr - 1) s += 2;
  return s + rnd() * 6; // jitter keeps batches fresh
}

function becauseFor(t: Title, watched: Map<string, Title>, taste: Taste): string | null {
  const opts = t.becauseYouLiked.map((b) => watched.get(normTitle(b))).filter(Boolean) as Title[];
  if (opts.length) {
    opts.sort((a, b) => (r(b) - r(a)));
    return opts[0].title;
  }
  for (const f of t.focusTags) { const s = taste.seeds.find((x) => x.focusTags.includes(f)); if (s) return s.title; }
  return null;
  function r(x: Title) { return (x.rating === 'loved' ? 4 : x.rating === 'liked' ? 2 : 0) + x.focusTags.length; }
}

function whyFor(t: Title, because: string | null): string {
  if (t.why) return t.why;
  const first = t.overview?.split(/(?<=[.!?])\s/)[0]?.slice(0, 180);
  const n = t.becauseYouLiked.length;
  const tail = n > 1 ? ` ${n} titles you've watched point here.` : '';
  if (first) return `${first}${tail}`;
  return because ? `Fans of ${because} tend to rate this highly.${tail}` : `A strong match for your shelves.${tail}`;
}

/** Diversity-constrained pick: ≤3 per focus area, ≥1 wildcard, ≥1 pre-1995 when available, ~focusWeight share focus. */
export function pickDiverse(ranked: Suggestion[], n: number, focusWeight: number, forcedFocus?: FocusTag | null): Suggestion[] {
  const out: Suggestion[] = []; const per: Record<string, number> = {};
  const wantFocus = forcedFocus ? n : Math.round(n * focusWeight);
  const isFocus = (s: Suggestion) => s.focusTags.length > 0;
  const take = (s: Suggestion) => { out.push(s); for (const f of s.focusTags) per[f] = (per[f] ?? 0) + 1; };
  const cap = forcedFocus ? n : 3;
  const ok = (s: Suggestion) => !out.includes(s) && s.focusTags.every((f) => (per[f] ?? 0) < cap);
  for (const s of ranked) { if (out.filter(isFocus).length >= wantFocus) break; if (isFocus(s) && ok(s) && (!forcedFocus || s.focusTags.includes(forcedFocus))) take(s); }
  if (!forcedFocus) {
    for (const s of ranked) { if (out.length >= n) break; if (!isFocus(s) && ok(s)) take(s); }
    if (!out.some((s) => s.year && s.year < 1995)) {
      const old = ranked.find((s) => s.year && s.year < 1995 && ok(s));
      if (old) { const i = out.findIndex((s) => isFocus(s) && out.filter(isFocus).length > 1) ; if (out.length >= n && i >= 0) out.splice(i, 1); take(old); }
    }
  }
  for (const s of ranked) { if (out.length >= n) break; if (ok(s)) take(s); }
  return out.slice(0, n);
}

export interface DiscoverOpts { count?: number; moreLike?: Title | null; focus?: FocusTag | null; markSeen?: boolean; rnd?: () => number; online?: boolean }

/** One Discover batch. Works with zero keys (local pool + catalog); adds TMDB/AI candidates when keys exist. */
export async function discover(opts: DiscoverOpts = {}): Promise<Suggestion[]> {
  const st = store.get();
  const n = opts.count ?? st.settings.discoverCount ?? 8;
  const rnd = opts.rnd ?? Math.random;
  const taste = buildTaste(st.titles, st.feedback);
  const seen = new Set(st.seenSuggestionKeys);
  const onList = new DedupeIndex(st.titles.filter((t) => t.status !== 'suggestion'));
  const dismissedWords = new Set(st.feedback.filter((f) => f.action === 'notForMe').flatMap((f) => f.keywords ?? []));
  const watched = new Map(st.titles.filter((t) => t.status === 'watched').map((t) => [normTitle(t.title), t]));
  const allowed = (t: Title) => !isBlocked(t.title, t.year, t.type) && !seen.has(keyOf(t)) && !onList.find(t.title, t.year)
    && !(st.settings.hideReality && t.type === 'reality');

  let pool: Title[] = candidatePool(st.titles).filter(allowed);
  if (opts.moreLike) {
    const ml = opts.moreLike; const tags = new Set(ml.focusTags);
    pool = pool.filter((t) => t.focusTags.some((f) => tags.has(f)) || t.aisleId === ml.aisleId || t.becauseYouLiked.some((b) => normTitle(b) === normTitle(ml.title)));
  }
  if (opts.focus) pool = pool.filter((t) => t.focusTags.includes(opts.focus!));

  // Remote candidates (best effort, never blocks the local result for long)
  const online = opts.online ?? (typeof navigator === 'undefined' || navigator.onLine);
  if (online) {
    const remote = await Promise.race([remoteCandidates(n, taste, opts, [...seen, ...st.titles.map((t) => t.title)]), new Promise<Title[]>((r) => setTimeout(() => r([]), 9000))]);
    pool = [...remote.filter(allowed), ...pool];
  }
  const dedupe = new DedupeIndex(); const uniq: Title[] = [];
  for (const t of pool) if (!dedupe.find(t.title, t.year)) { dedupe.add(t); uniq.push(t); }
  const ranked: Suggestion[] = uniq.map((t) => {
    const because = becauseFor(t, watched, taste);
    let s = score(t, taste, st.settings.focusWeight, rnd);
    if (opts.moreLike && t.becauseYouLiked.some((b) => normTitle(b) === normTitle(opts.moreLike!.title))) s += 8;
    if ([...t.keywords, ...t.genres].some((k) => dismissedWords.has(k))) s -= 6;
    if (t.source === 'discover') s += 4; // fresh remote candidates
    const origin = (t as any)._origin ?? (t.source === 'catalog' ? 'catalog' : 'pool');
    return { ...t, because, why: whyFor(t, because), score: s, verified: (t as any)._verified ?? true, origin };
  }).sort((a, b) => b.score - a.score);
  const batch = pickDiverse(ranked, n, opts.moreLike || opts.focus ? 1 : st.settings.focusWeight, opts.focus);
  if (opts.markSeen !== false) await markSuggestionsSeen(batch.map(keyOf));
  return batch;
}

async function remoteCandidates(n: number, taste: Taste, opts: DiscoverOpts, exclude: string[]): Promise<Title[]> {
  const out: Title[] = [];
  const tasks: Promise<void>[] = [];
  if (hasTmdb()) tasks.push((async () => {
    try {
      const seeds = opts.moreLike ? [opts.moreLike] : [...taste.seeds.slice(0, 12)].sort(() => Math.random() - 0.5).slice(0, 3);
      for (const s of seeds) {
        const hit = s.tmdbId ? { tmdbId: s.tmdbId, media: s.type === 'series' || s.type === 'reality' ? 'tv' : 'movie' } as const : await tmdbFind(s.title, s.year);
        if (!hit) continue;
        const r = await tmdb<any>(`/${hit.media}/${hit.tmdbId}/recommendations`);
        for (const x of (r.results ?? []).slice(0, 8)) {
          const h = toHit(x, hit.media);
          if (h.adult) continue;
          out.push(remoteTitle(h.title, h.year, hit.media === 'tv' ? 'series' : 'movie', h.poster, h.overview, [s.title], 'tmdb', h.tmdbId));
        }
      }
      const focus = opts.focus ?? (['dirty-cop', 'gangster-crime', 'gambling', 'time-travel'] as FocusTag[])[Math.floor(Math.random() * 4)];
      const kw = await tmdbKeywordIds(FOCUS_KEYWORDS[focus]);
      if (kw.length) {
        const decades = [1970, 1980, 1990, 2000, 2010, 2020];
        const d = decades[Math.floor(Math.random() * decades.length)];
        const r = await tmdb<any>('/discover/movie', { with_keywords: kw.join('|'), 'primary_release_date.gte': `${d}-01-01`, 'primary_release_date.lte': `${d + 9}-12-31`, sort_by: 'vote_average.desc', 'vote_count.gte': 150, page: 1 + Math.floor(Math.random() * 2), include_adult: 'false' });
        const seed = taste.seeds.find((x) => x.focusTags.includes(focus))?.title;
        for (const x of (r.results ?? []).slice(0, 10)) { const h = toHit(x, 'movie'); out.push(remoteTitle(h.title, h.year, 'movie', h.poster, h.overview, seed ? [seed] : [], 'tmdb', h.tmdbId, [focus])); }
      }
    } catch { /* ignore */ }
  })());
  if (ai()) tasks.push((async () => {
    try {
      const st = store.get();
      const items = await completeJson<any[]>(discoverPrompt(compactProfile(st.titles), exclude, Math.max(n, 8), opts.focus ? FOCUS_LABEL[opts.focus] : null, opts.moreLike?.title ?? null));
      const verified = await Promise.all(items.slice(0, 12).map(async (it) => {
        if (!it?.title || isBlocked(it.title, it.year)) return null;
        // Verify every AI title (TMDB with key, else Wikipedia) so made-up titles never show.
        if (hasTmdb()) { const h = await tmdbFind(it.title, it.year ?? null, it.type === 'series' ? 'tv' : 'movie'); if (!h) return null;
          return remoteTitle(h.title, h.year, it.type === 'series' ? 'series' : 'movie', h.poster, h.overview, it.becauseOf ? [it.becauseOf] : [], 'ai', h.tmdbId, it.focusTag ? [it.focusTag] : [], it.why, it.cast); }
        const w = await wikiLookup(it.title, it.year ?? null, it.type === 'series' ? 'TV series' : 'film');
        if (!w) return null;
        return remoteTitle(it.title, it.year ?? w.year, it.type === 'series' ? 'series' : 'movie', w.poster, w.extract, it.becauseOf ? [it.becauseOf] : [], 'ai', null, it.focusTag ? [it.focusTag] : [], it.why, it.cast);
      }));
      out.push(...(verified.filter(Boolean) as Title[]));
    } catch { /* AI optional */ }
  })());
  await Promise.all(tasks);
  return out;
}

function remoteTitle(title: string, year: number | null, type: 'movie' | 'series', poster: string | null, overview: string | null, because: string[], origin: 'tmdb' | 'ai', tmdbId: number | null, focus: FocusTag[] = [], why?: string, cast?: string[]): Title {
  const t = blankTitle({ title, year, type, status: 'suggestion', posterUrl: poster, posterSource: poster ? (tmdbId ? 'tmdb' : 'wikipedia') : null, overview, becauseYouLiked: because, source: 'discover', tmdbId, why: why ?? null, cast: cast ?? [], aisleId: 'dramas-thrillers' });
  t.focusTags = Array.from(new Set([...focus.filter((f) => FOCUS_TAGS.includes(f)), ...autoFocusTags(t)]));
  (t as any)._origin = origin; (t as any)._verified = true;
  return t;
}

/** "Refresh suggestion pool": pull fresh candidates into the Suggestions shelf (deduped). */
export async function syncSuggestionPool(): Promise<number> {
  const st = store.get();
  const taste = buildTaste(st.titles, st.feedback);
  const remote = await remoteCandidates(10, taste, {}, st.titles.map((t) => t.title));
  const idx = new DedupeIndex(st.titles);
  const fresh = remote.filter((t) => !idx.find(t.title, t.year) && !isBlocked(t.title, t.year, t.type));
  if (fresh.length) { const { addTitles } = await import('../data/repo'); await addTitles(fresh.map((t) => ({ ...t, source: 'discover' as const })), 'Sync suggestions'); }
  const { setSettings } = await import('../data/repo'); await setSettings({ lastPoolSyncAt: new Date().toISOString() });
  return fresh.length;
}
