import { blankTitle, type FocusTag, type Title } from '../data/model';
import { localId, normTitle, titleKey } from '../data/normalize';
import { CATALOG_ROWS } from './catalog';
import { mediaFromCode, FOCUS_SEEDS } from './taste';
import { DedupeIndex } from '../data/merge';

const CODE: Record<string, FocusTag> = { c: 'dirty-cop', g: 'gangster-crime', b: 'gambling', t: 'time-travel' };

/** Catalog rows as Title objects (status suggestion, source catalog). Seeds resolved against Ken's watched list. */
export function catalogTitles(titles: Title[]): Title[] {
  const watched = new Set(titles.filter((t) => t.status === 'watched').map((t) => normTitle(t.title)));
  const watchedTitle = new Map(titles.filter((t) => t.status === 'watched').map((t) => [normTitle(t.title), t.title]));
  return CATALOG_ROWS.map(([title, year, type, tags, seed, cast, why]) => {
    const focusTags = [...tags].map((c) => CODE[c]);
    let because = watched.has(normTitle(seed)) ? watchedTitle.get(normTitle(seed))! : null;
    if (!because) for (const f of focusTags) { const s = FOCUS_SEEDS[f].find((x) => watched.has(normTitle(x))); if (s) { because = watchedTitle.get(normTitle(s))!; break; } }
    const aisleId = focusTags.includes('gambling') ? 'gambling-cons' : focusTags.includes('time-travel') ? (type === 'a' ? 'anime-animation' : 'sci-fi-time-loops-mind-benders')
      : focusTags.includes('gangster-crime') && type === 'm' ? 'mob-gangster' : type === 's' ? 'crime-dramas-tv' : 'crime-action-movies';
    return blankTitle({ id: localId(title, year), title, year, type: mediaFromCode(type), status: 'suggestion', aisleId, focusTags,
      cast: cast ? cast.split(', ') : [], why, becauseYouLiked: because ? [because] : [], source: 'catalog' });
  });
}

/** Discover/Random pool: Ken's stored suggestions + catalog titles not already on his list (catalog data joined in). */
export function candidatePool(titles: Title[]): Title[] {
  const idx = new DedupeIndex(titles);
  const out: Title[] = titles.filter((t) => t.status === 'suggestion');
  const pos = new Map(out.map((t, i) => [t.id, i]));
  for (const c of catalogTitles(titles)) {
    const ex = idx.find(c.title, c.year);
    if (!ex) { out.push(c); continue; }
    if (ex.status === 'suggestion') {
      const i = pos.get(ex.id)!;
      out[i] = { ...ex, why: ex.why ?? c.why, cast: ex.cast.length ? ex.cast : c.cast, focusTags: Array.from(new Set([...ex.focusTags, ...c.focusTags])),
        becauseYouLiked: ex.becauseYouLiked.length ? ex.becauseYouLiked : c.becauseYouLiked };
    }
  }
  return out;
}
export const keyOf = (t: { title: string; year: number | null }) => titleKey(t.title, t.year);
