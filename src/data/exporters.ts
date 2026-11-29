import type { Aisle, CleanupEntry, DiscoverFeedback, ExportV2, Fragment, Settings, Title } from './model';
import { markKey, slugify } from './normalize';

export function exportV2(s: { titles: Title[]; aisles: Aisle[]; fragments: Fragment[]; feedback: DiscoverFeedback[]; settings: Settings; seenSuggestionKeys: string[]; cleanupLog: CleanupEntry[] }): ExportV2 {
  const { tmdbKey: _a, geminiKey: _b, ...settings } = s.settings;
  return { app: 'kenneths-watchlist', v: 2, exportedAt: new Date().toISOString(), titles: s.titles, aisles: s.aisles,
    fragments: s.fragments, feedback: s.feedback, settings, seenSuggestionKeys: s.seenSuggestionKeys, cleanupLog: s.cleanupLog };
}

const TYPE_NAME = { movie: 'Movie', series: 'Series', documentary: 'Documentary', reality: 'Reality', animated: 'Animated' } as const;
const KCODE = { movie: 'M', series: 'S', documentary: 'D', reality: 'R', animated: 'A' } as const;
const RT = (r: Title['rating']) => (r === 'loved' ? 'Loved' : r === 'liked' ? 'Liked' : null);

/** Legacy v1 export so the old single-HTML app's Restore can still read it. */
export function exportLegacyV1(s: { titles: Title[]; aisles: Aisle[]; fragments: Fragment[] }) {
  const aisleName = new Map(s.aisles.map((a) => [a.id, a.name] as const));
  const watched = s.titles.filter((t) => t.status === 'watched');
  const gems = watched.map((t) => ({ title: t.title, year: t.year, type: TYPE_NAME[t.type], aisle: aisleName.get(t.aisleId) ?? s.aisles[0]?.name,
    rating: RT(t.rating), sameYearPick: t.sameYearPick, nextUp: t.nextUp?.title ?? null, nextUpYear: t.nextUp?.year ?? null, note: t.note, needsPicks: !!t.needsPicks }));
  const shelves: Record<string, any> = {};
  for (const a of s.aisles) shelves[a.id] = { name: a.name, order: a.order, items: {} };
  for (const t of watched) {
    const sh = shelves[t.aisleId] ?? shelves[s.aisles[0].id];
    sh.items[slugify(t.title)] = { t: t.title, y: t.year ?? 0, k: KCODE[t.type], r: t.sameYearPick ?? '', s: t.nextUp?.title ?? '', sy: t.nextUp?.year ?? 0, n: t.note ?? '',
      ...(t.rating === 'loved' ? { rt: 'love' } : t.rating === 'liked' ? { rt: 'like' } : {}), at: Date.parse(t.updatedAt) || Date.now(), ...(t.needsPicks ? { pend: true } : {}) };
  }
  const upNext = s.titles.filter((t) => t.status === 'upNext').map((t) => ({ title: t.title, year: t.year, type: TYPE_NAME[t.type], added: t.addedAt, source: 'You added this', note: t.note }));
  const m: Record<string, any> = {};
  for (const t of s.titles.filter((x) => x.status === 'upNext' || x.status === 'passed')) m[markKey(t.title)] = { t: t.title, y: t.year ?? 0, at: Date.parse(t.updatedAt) || Date.now(), st: t.status === 'upNext' ? 'want' : 'pass', type: KCODE[t.type] };
  const sugg = s.titles.filter((t) => t.status === 'suggestion').map((t) => ({ title: t.title, year: t.year, favoritesPointingHere: t.becauseYouLiked.length, becauseYouLiked: t.becauseYouLiked }));
  const unclear = s.fragments.filter((f) => f.kind === 'unclear' && !f.resolvedTitleId).map((f) => f.text);
  const people = s.fragments.filter((f) => f.kind === 'person').map((f) => f.text);
  return {
    app: 'kenneths-watchlist', v: 1, exportedAt: new Date().toISOString(),
    _restore: 'The fields below let the offline watchlist file load this backup (exported from Watchlist 2.0).',
    summary: { gems: gems.length, loved: gems.filter((g) => g.rating === 'Loved').length, liked: gems.filter((g) => g.rating === 'Liked').length,
      upNext: upNext.length, seenOrPassed: 0, suggestions: sugg.length, couldntPinDown: unclear.length },
    aisles: s.aisles.map((a) => a.name), gems, upNext, seenOrPassed: [], mightHaveMissed: sugg, couldntPinDown: unclear, peopleAndMusic: people,
    shelves, meta: { marks: { m }, inbox: { people, unclear } },
  };
}
