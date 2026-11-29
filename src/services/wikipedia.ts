import { cached, DAY } from './cache';
import { fetchJson, Queue } from './queue';
import { normTitle } from '../data/normalize';
const q = new Queue(2, 300);
const API = 'https://en.wikipedia.org/w/api.php';
const FILM = /film|movie|documentary/i; const TV = /series|television|tv show|sitcom|miniseries|anime|docuseries/i;

export interface WikiHit { title: string; year: number | null; poster: string | null; description: string | null; extract: string | null; kind: 'movie' | 'series' }

function parse(p: any): WikiHit | null {
  const desc: string = p.description ?? ''; const ex: string = p.extract ?? '';
  const text = `${desc} ${ex.slice(0, 300)}`;
  if (!FILM.test(text) && !TV.test(text)) return null;
  if (/^list of|filmography|discography|soundtrack|\(franchise\)|\(character\)/i.test(p.title) || /^(list|franchise|character|album|song|novel|book)/i.test(desc)) return null;
  const y = text.match(/\b(19\d\d|20\d\d)\b/);
  const kind = TV.test(desc) && !FILM.test(desc) ? 'series' : /television series|tv series|miniseries/i.test(text) ? 'series' : 'movie';
  return { title: p.title.replace(/\s*\((\d{4} )?(American |British )?(film|TV series|miniseries|series|television series)\)$/i, ''), year: y ? Number(y[1]) : null,
    poster: p.thumbnail?.source?.split('?')[0] ?? null, description: desc || null, extract: ex.slice(0, 420) || null, kind };
}
const params = (search: string, limit: number) => new URLSearchParams({ action: 'query', generator: 'search', gsrsearch: search, gsrlimit: String(limit),
  prop: 'pageimages|description|extracts', exintro: '1', explaintext: '1', exsentences: '3', exlimit: String(limit), piprop: 'thumbnail', pithumbsize: '342', pilicense: 'any', format: 'json', origin: '*' });

/** Look up one known title (accept only if the name matches and the year is within ±1). */
export async function wikiLookup(title: string, year: number | null, hint: 'film' | 'TV series' | '' = ''): Promise<WikiHit | null> {
  return cached(`wiki:${title}|${year}|${hint}`, 30 * DAY, () => q.run(async () => {
    try {
      const r = await fetchJson<any>(`${API}?${params(`${title} ${year ?? ''} ${hint}`.trim(), 4)}`);
      const pages = Object.values<any>(r.query?.pages ?? {}).sort((a, b) => a.index - b.index);
      for (const p of pages) {
        const h = parse(p); if (!h) continue;
        const a = normTitle(h.title), b = normTitle(title);
        if (a !== b && !(b.length > 3 && (a.startsWith(b) || b.startsWith(a)))) continue;
        if (year && h.year && Math.abs(h.year - year) > 1) continue;
        return h;
      }
      return null;
    } catch { return null; }
  }));
}
/** Free-text search for Hunt ("safecracker gambling movie"): returns film/series pages. */
export async function wikiSearch(query: string, limit = 12): Promise<WikiHit[]> {
  return cached(`wikis:${query}`, 7 * DAY, () => q.run(async () => {
    try {
      const r = await fetchJson<any>(`${API}?${params(query, limit)}`);
      return Object.values<any>(r.query?.pages ?? {}).sort((a, b) => a.index - b.index).map(parse).filter(Boolean) as WikiHit[];
    } catch { return []; }
  }));
}
