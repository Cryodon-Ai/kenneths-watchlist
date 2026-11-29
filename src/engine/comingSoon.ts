import { blankTitle, type Title } from '../data/model';
import { store } from '../data/repo';
import { hasTmdb, tmdb, toHit, tmdbKeywordIds } from '../services/tmdb';
import { tvmazeNextEpisode } from '../services/tvmaze';
import { isBlocked } from '../data/cleanup';
import { DedupeIndex } from '../data/merge';
import { autoFocusTags } from './taste';

export interface Upcoming { title: Title; date: string; label: string; why: string; kind: 'new-season' | 'release' }

export async function comingSoon(): Promise<Upcoming[]> {
  const st = store.get(); const out: Upcoming[] = [];
  const today = new Date().toISOString().slice(0, 10);
  const until = new Date(Date.now() + 182 * 86400000).toISOString().slice(0, 10);
  // New episodes of shows on Ken's list (TVmaze, no key)
  const shows = st.titles.filter((t) => (t.type === 'series' || t.type === 'reality') && (t.status === 'watched' || t.status === 'upNext') && t.tvmazeId && (t.tvStatus ?? 'Running') === 'Running')
    .sort((a, b) => b.focusTags.length - a.focusTags.length).slice(0, 40);
  const eps = await Promise.all(shows.map(async (t) => ({ t, e: await tvmazeNextEpisode(t.tvmazeId!) })));
  for (const { t, e } of eps) if (e?.airdate && e.airdate >= today && e.airdate <= until)
    out.push({ title: t, date: e.airdate, label: `S${e.season}E${e.number}${e.name ? ` · ${e.name}` : ''}`, why: `New episode of a show on your list`, kind: 'new-season' });
  if (hasTmdb()) {
    try {
      const idx = new DedupeIndex(st.titles);
      const kw = await tmdbKeywordIds(['corrupt cop', 'mafia', 'gangster', 'poker', 'gambling', 'time travel', 'time loop', 'parallel universe', 'heist']);
      const reqs = [
        tmdb<any>('/discover/movie', { 'primary_release_date.gte': today, 'primary_release_date.lte': until, with_keywords: kw.join('|'), sort_by: 'popularity.desc', region: st.settings.region }, 86400000),
        tmdb<any>('/discover/movie', { 'primary_release_date.gte': today, 'primary_release_date.lte': until, with_genres: '80|878|53', sort_by: 'popularity.desc', region: st.settings.region }, 86400000),
        tmdb<any>('/discover/tv', { 'first_air_date.gte': today, 'first_air_date.lte': until, with_genres: '80|10765', sort_by: 'popularity.desc' }, 86400000),
      ];
      const res = await Promise.allSettled(reqs);
      res.forEach((r, i) => {
        if (r.status !== 'fulfilled') return;
        for (const x of r.value.results ?? []) {
          const h = toHit(x, i === 2 ? 'tv' : 'movie'); if (!h.releaseDate || idx.find(h.title, h.year) || isBlocked(h.title, h.year)) continue;
          const t = blankTitle({ title: h.title, year: h.year, type: i === 2 ? 'series' : 'movie', status: 'suggestion', posterUrl: h.poster, posterSource: 'tmdb', overview: h.overview, tmdbId: h.tmdbId, releaseDate: h.releaseDate, source: 'coming-soon', aisleId: i === 2 ? 'crime-dramas-tv' : 'crime-action-movies' });
          t.focusTags = autoFocusTags(t);
          if (out.some((o) => o.title.title === t.title)) continue;
          out.push({ title: t, date: h.releaseDate, label: i === 2 ? 'Series premiere' : 'In theaters / streaming', why: t.focusTags.length ? 'Matches your focus genres' : 'Crime / sci-fi / thriller you might like', kind: 'release' });
        }
      });
    } catch { /* ignore */ }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
export function daysUntil(date: string): string {
  const d = Math.round((Date.parse(date) - Date.parse(new Date().toISOString().slice(0, 10))) / 86400000);
  return d <= 0 ? 'Out now' : d === 1 ? 'tomorrow' : `in ${d} days`;
}
