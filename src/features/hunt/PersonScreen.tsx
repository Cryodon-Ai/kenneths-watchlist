import { useEffect, useMemo, useState } from 'react';
import { TopBar, Empty } from '../../components/common';
import { PosterRow } from '../../components/cards/TitleCard';
import { useStore } from '../../data/repo';
import { blankTitle, type Title } from '../../data/model';
import { hasTmdb, tmdbPerson } from '../../services/tmdb';
import { tvmazePersonShows } from '../../services/tvmaze';
import { wikiSearch } from '../../services/wikipedia';
import { DedupeIndex } from '../../data/merge';
import { catalogTitles } from '../../engine/candidates';

/** "Your titles with X" + "Their titles you haven't seen". */
export function PersonScreen({ name }: { name: string }) {
  const titles = useStore((s) => s.titles);
  const lower = name.toLowerCase();
  const mine = useMemo(() => titles.filter((t) => t.status !== 'suggestion' && t.status !== 'dismissed' && ([...t.cast, ...t.directors, ...t.creators].some((c) => c.toLowerCase() === lower) || (t.note ?? '').toLowerCase().includes(lower) || (t.overview ?? '').toLowerCase().includes(lower))), [titles, lower]);
  const [theirs, setTheirs] = useState<Title[] | null>(null); const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const idx = new DedupeIndex(titles.filter((t) => t.status !== 'suggestion'));
      const out: Title[] = [];
      const local = [...titles.filter((t) => t.status === 'suggestion'), ...catalogTitles(titles)].filter((t) => t.cast.some((c) => c.toLowerCase() === lower) || (t.overview ?? '').toLowerCase().includes(lower));
      out.push(...local);
      if (hasTmdb()) { const p = await tmdbPerson(name).catch(() => null); if (p) { setPhoto(p.photo); for (const c of p.credits.sort((a, b) => b.votes - a.votes).slice(0, 40)) out.push(blankTitle({ title: c.title, year: c.year, type: c.media === 'tv' ? 'series' : 'movie', posterUrl: c.poster, posterSource: 'tmdb', tmdbId: c.tmdbId, overview: c.overview, status: 'suggestion', source: 'hunt', aisleId: '' })); } }
      else if (navigator.onLine) {
        const [shows, films] = await Promise.all([tvmazePersonShows(name), wikiSearch(`${name} film`, 12)]);
        for (const s of shows.slice(0, 15)) out.push(blankTitle({ title: s.title, year: s.year, type: 'series', posterUrl: s.poster, posterSource: 'tvmaze', status: 'suggestion', source: 'hunt', aisleId: '' }));
        for (const f of films) if ((f.extract ?? '').toLowerCase().includes(lower)) out.push(blankTitle({ title: f.title, year: f.year, type: f.kind, posterUrl: f.poster, posterSource: 'wikipedia', overview: f.extract, status: 'suggestion', source: 'hunt', aisleId: '' }));
      }
      const seen = new DedupeIndex(); const uniq = out.filter((t) => { if (!t.title || idx.find(t.title, t.year) || seen.find(t.title, t.year)) return false; seen.add(t); return true; });
      if (alive) setTheirs(uniq);
    })();
    return () => { alive = false; };
  }, [name]); // eslint-disable-line
  return (
    <div className="wide">
      <TopBar back title={name.toUpperCase()} />
      {photo && <img src={photo} alt={name} style={{ width: 96, borderRadius: 12, marginTop: 12 }} />}
      <section className="section"><div className="section-h"><h2>✓ Your titles with {name}</h2><span className="sub">{mine.length}</span></div>
        {mine.length ? <PosterRow titles={mine} /> : <p className="muted small">None found yet. Titles get cast lists as they're enriched (Fill with AI / TMDB key).</p>}</section>
      <section className="section"><div className="section-h"><h2>Their titles you haven't seen</h2></div>
        {theirs == null ? <p className="muted">Looking…</p> : theirs.length ? <PosterRow titles={theirs} /> : <Empty icon="🎬" title="Nothing found">{hasTmdb() ? '' : 'A free TMDB key gives full filmographies.'}</Empty>}</section>
    </div>
  );
}
