import { cached, DAY } from './cache';
import { fetchJson, Queue } from './queue';
import { store } from '../data/repo';
const q = new Queue(4, 260); // ~40 req / 10 s
const BASE = 'https://api.themoviedb.org/3';
export const IMG = (p: string | null | undefined, size = 'w342') => (p ? `https://image.tmdb.org/t/p/${size}${p}` : null);

export function hasTmdb() { return !!store.get().settings.tmdbKey?.trim(); }
function auth(): { qs: string; headers: Record<string, string> } {
  const k = store.get().settings.tmdbKey?.trim() ?? '';
  return k.length > 40 ? { qs: '', headers: { Authorization: `Bearer ${k}` } } : { qs: `api_key=${k}`, headers: {} };
}
export async function tmdb<T = any>(path: string, params: Record<string, string | number> = {}, ttl = 30 * DAY): Promise<T> {
  const a = auth();
  const qs = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), language: 'en-US' }).toString();
  const url = `${BASE}${path}?${[a.qs, qs].filter(Boolean).join('&')}`;
  return cached(`tmdb:${path}?${qs}`, ttl, () => q.run(() => fetchJson<T>(url, { headers: a.headers })));
}
export async function testTmdbKey(): Promise<boolean> { try { await tmdb('/configuration', {}, 0); return true; } catch { return false; } }

export interface TmdbHit { tmdbId: number; media: 'movie' | 'tv'; title: string; year: number | null; poster: string | null; overview: string | null; vote: number; votes: number; genreIds: number[]; popularity: number; releaseDate: string | null; adult?: boolean }
export const toHit = (r: any, media?: 'movie' | 'tv'): TmdbHit => {
  const m = (media ?? r.media_type) as 'movie' | 'tv'; const d = r.release_date ?? r.first_air_date ?? null;
  return { tmdbId: r.id, media: m, title: r.title ?? r.name, year: d ? Number(d.slice(0, 4)) : null, poster: IMG(r.poster_path), overview: r.overview || null,
    vote: r.vote_average ?? 0, votes: r.vote_count ?? 0, genreIds: r.genre_ids ?? [], popularity: r.popularity ?? 0, releaseDate: d, adult: r.adult };
};

export async function tmdbFind(title: string, year: number | null, type?: 'movie' | 'tv'): Promise<TmdbHit | null> {
  try {
    const path = type ? `/search/${type}` : '/search/multi';
    const p: Record<string, string | number> = { query: title, include_adult: 'false' };
    if (year && type === 'movie') p.year = year; if (year && type === 'tv') p.first_air_date_year = year;
    let r = await tmdb<any>(path, p);
    let hits = (r.results ?? []).filter((x: any) => x.media_type !== 'person').map((x: any) => toHit(x, type));
    if (!hits.length && year) { r = await tmdb<any>(path, { query: title }); hits = (r.results ?? []).filter((x: any) => x.media_type !== 'person').map((x: any) => toHit(x, type)); }
    return hits.find((h: TmdbHit) => !year || !h.year || Math.abs(h.year - year) <= 1) ?? null;
  } catch { return null; }
}
export async function tmdbDetails(media: 'movie' | 'tv', id: number) {
  return tmdb<any>(`/${media}/${id}`, { append_to_response: 'credits,keywords,recommendations,similar,watch/providers,external_ids,alternative_titles' });
}
export async function tmdbKeywordIds(words: string[]): Promise<number[]> {
  const ids: number[] = [];
  for (const w of words) { try { const r = await tmdb<any>('/search/keyword', { query: w }, 90 * DAY); const k = r.results?.find((x: any) => x.name.toLowerCase() === w.toLowerCase()) ?? r.results?.[0]; if (k) ids.push(k.id); } catch { /* ignore */ } }
  return ids;
}
export async function tmdbPerson(name: string) {
  const r = await tmdb<any>('/search/person', { query: name }); const p = r.results?.[0]; if (!p) return null;
  const c = await tmdb<any>(`/person/${p.id}/combined_credits`);
  const credits = [...(c.cast ?? []), ...(c.crew ?? []).filter((x: any) => x.job === 'Director' || x.job === 'Creator')];
  return { id: p.id, name: p.name, photo: IMG(p.profile_path, 'w185'), credits: credits.map((x: any) => ({ ...toHit(x), character: x.character ?? x.job ?? null })) };
}
export const TMDB_GENRES: Record<number, string> = { 28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance', 878: 'Science Fiction', 53: 'Thriller', 10752: 'War', 37: 'Western', 10759: 'Action & Adventure', 10762: 'Kids', 10763: 'News', 10764: 'Reality', 10765: 'Sci-Fi & Fantasy', 10766: 'Soap', 10767: 'Talk', 10768: 'War & Politics' };
