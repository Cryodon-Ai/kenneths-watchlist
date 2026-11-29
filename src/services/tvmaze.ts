import { cached, DAY } from './cache';
import { fetchJson, Queue } from './queue';
const q = new Queue(2, 550); // TVmaze: 20 calls / 10 s
const strip = (s: string | null) => (s ? s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim() : null);

export interface TvmazeShow { id: number; name: string; premiered: string | null; image?: { medium: string; original: string } | null; summary: string | null; genres: string[]; averageRuntime: number | null; status: string; network?: { name: string } | null; webChannel?: { name: string } | null; _embedded?: any }

export async function tvmazeLookup(title: string, year: number | null) {
  return cached(`tvm:${title}|${year}`, 30 * DAY, () => q.run(async () => {
    try {
      const res = await fetchJson<{ score: number; show: TvmazeShow }[]>(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(title)}`);
      const pick = res.map((r) => r.show).find((s) => !year || !s.premiered || Math.abs(Number(s.premiered.slice(0, 4)) - year) <= 2);
      if (!pick) return null;
      return { id: pick.id, name: pick.name, year: pick.premiered ? Number(pick.premiered.slice(0, 4)) : null, poster: pick.image?.medium ?? null,
        overview: strip(pick.summary), genres: pick.genres, runtime: pick.averageRuntime, status: pick.status, network: pick.network?.name ?? pick.webChannel?.name ?? null };
    } catch { return null; }
  }));
}
export async function tvmazeCast(id: number): Promise<string[]> {
  return cached(`tvmcast:${id}`, 30 * DAY, () => q.run(async () => {
    try { const r = await fetchJson<any[]>(`https://api.tvmaze.com/shows/${id}/cast`); return r.slice(0, 10).map((c) => c.person.name); } catch { return []; }
  }));
}
export async function tvmazeNextEpisode(id: number): Promise<{ airdate: string; name: string; season: number; number: number } | null> {
  return cached(`tvmnext:${id}`, DAY, () => q.run(async () => {
    try { const r = await fetchJson<any>(`https://api.tvmaze.com/shows/${id}?embed=nextepisode`); const e = r._embedded?.nextepisode; return e ? { airdate: e.airdate, name: e.name, season: e.season, number: e.number } : null; } catch { return null; }
  }));
}
export async function tvmazePersonShows(name: string): Promise<{ title: string; year: number | null; poster: string | null }[]> {
  return cached(`tvmperson:${name}`, 30 * DAY, () => q.run(async () => {
    try {
      const people = await fetchJson<any[]>(`https://api.tvmaze.com/search/people?q=${encodeURIComponent(name)}`);
      const p = people[0]?.person; if (!p) return [];
      const credits = await fetchJson<any[]>(`https://api.tvmaze.com/people/${p.id}/castcredits?embed=show`);
      return credits.map((c) => c._embedded.show).map((s: TvmazeShow) => ({ title: s.name, year: s.premiered ? Number(s.premiered.slice(0, 4)) : null, poster: s.image?.medium ?? null }));
    } catch { return []; }
  }));
}
