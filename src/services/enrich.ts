import type { Title } from '../data/model';
import { hasTmdb, tmdbDetails, tmdbFind, TMDB_GENRES, IMG } from './tmdb';
import { tvmazeCast, tvmazeLookup } from './tvmaze';
import { wikiLookup } from './wikipedia';
import { store } from '../data/repo';

/** Metadata patch for one title using free sources: TMDB (key) → TVmaze (TV) → Wikipedia. Only fills empty fields unless overwrite. */
export async function fetchMetadata(t: Title, overwrite = false): Promise<Partial<Title>> {
  const p: Partial<Title> = {};
  const set = <K extends keyof Title>(k: K, v: Title[K] | null | undefined) => {
    if (v == null || (Array.isArray(v) && !v.length) || v === '') return;
    const cur = t[k] as any;
    if (overwrite || cur == null || cur === '' || (Array.isArray(cur) && !cur.length) || (k === 'posterSource' && t.posterSource === 'generated')) (p as any)[k] = v;
  };
  const isTv = t.type === 'series' || t.type === 'reality';
  if (hasTmdb()) {
    const hit = await tmdbFind(t.title, t.year, isTv ? 'tv' : t.type === 'movie' ? 'movie' : undefined);
    if (hit) {
      try {
        const d = await tmdbDetails(hit.media, hit.tmdbId);
        if (hit.poster) { p.posterUrl = hit.poster; p.posterSource = 'tmdb'; }
        set('tmdbId', hit.tmdbId); set('overview', d.overview); set('imdbId', d.external_ids?.imdb_id ?? d.imdb_id);
        set('cast', (d.credits?.cast ?? []).slice(0, 10).map((c: any) => c.name));
        set('directors', (d.credits?.crew ?? []).filter((c: any) => c.job === 'Director').map((c: any) => c.name));
        set('creators', (d.created_by ?? []).map((c: any) => c.name));
        set('genres', (d.genres ?? []).map((g: any) => g.name));
        set('keywords', (d.keywords?.keywords ?? d.keywords?.results ?? []).map((k: any) => k.name).slice(0, 25));
        set('runtimeMin', d.runtime ?? d.episode_run_time?.[0] ?? null); set('seasons', d.number_of_seasons ?? null);
        set('altTitles', (d.alternative_titles?.titles ?? d.alternative_titles?.results ?? []).filter((a: any) => ['US', 'GB', ''].includes(a.iso_3166_1 ?? '')).map((a: any) => a.title).slice(0, 5));
        const region = store.get().settings.region || 'US';
        const wp = d['watch/providers']?.results?.[region];
        if (wp) {
          const list: Title['whereToWatch'] = [];
          for (const kind of ['flatrate', 'free', 'ads', 'rent', 'buy'] as const) for (const x of wp[kind] ?? []) if (!list.some((l) => l.provider === x.provider_name)) list.push({ provider: x.provider_name, kind });
          p.whereToWatch = list.slice(0, 8);
        }
        p.enrichedAt = new Date().toISOString();
        (p as any)._similar = [...(d.recommendations?.results ?? []), ...(d.similar?.results ?? [])].slice(0, 20).map((r: any) => ({ title: r.title ?? r.name, year: Number((r.release_date ?? r.first_air_date ?? '').slice(0, 4)) || null, poster: IMG(r.poster_path), tmdbId: r.id, genres: (r.genre_ids ?? []).map((g: number) => TMDB_GENRES[g]) }));
        return p;
      } catch { /* fall through to free sources */ }
    }
  }
  if (isTv || !t.posterUrl) {
    const tv = isTv ? await tvmazeLookup(t.title, t.year) : null;
    if (tv) {
      if (tv.poster && (!t.posterUrl || t.posterSource === 'generated' || overwrite)) { p.posterUrl = tv.poster; p.posterSource = 'tvmaze'; }
      set('overview', tv.overview); set('genres', tv.genres); set('runtimeMin', tv.runtime); set('tvmazeId', tv.id); set('network', tv.network); set('tvStatus', tv.status);
      if (!t.cast.length) set('cast', await tvmazeCast(tv.id));
    }
  }
  if (!p.posterUrl && (!t.posterUrl || overwrite) || !t.overview) {
    const w = await wikiLookup(t.title, t.year, isTv ? 'TV series' : 'film');
    if (w) {
      if (w.poster && !p.posterUrl && (!t.posterUrl || t.posterSource === 'generated' || overwrite)) { p.posterUrl = w.poster; p.posterSource = 'wikipedia'; }
      set('overview', w.extract ?? w.description);
    }
  }
  p.enrichedAt = new Date().toISOString();
  return p;
}
