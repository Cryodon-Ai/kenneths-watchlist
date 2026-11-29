import { useMemo, useState, useEffect, type ReactNode } from 'react';
import { TopBar, Chip, Seg, Empty } from '../../components/common';
import { PosterRow } from '../../components/cards/TitleCard';
import { VirtualGrid, VirtualList } from '../../components/cards/VirtualGrid';
import { useStore } from '../../data/repo';
import { FOCUS_LABEL, FOCUS_TAGS, MEDIA_LABEL, type FocusTag, type MediaType, type Title, type Status } from '../../data/model';
import { groupFranchises } from './franchises';
import { go } from '../../hooks/useRoute';

type View = 'shelves' | 'grid' | 'list';
type Sort = 'az' | 'year' | 'recent' | 'rating';
const RATING_ORDER = { loved: 4, liked: 3, meh: 2, disliked: 1 } as const;
const load = <T,>(k: string, d: T): T => { try { return (JSON.parse(localStorage.getItem(k) ?? 'null') as T) ?? d; } catch { return d; } };

export function ShelvesScreen({ status = 'watched', title = 'SHELVES', extra, back }: { status?: Status; title?: string; extra?: ReactNode; back?: boolean }) {
  const all = useStore((s) => s.titles); const aisles = useStore((s) => s.aisles);
  const [view, setView] = useState<View>(() => load('wl.view.' + status, status === 'watched' ? 'shelves' : 'grid'));
  const [sort, setSort] = useState<Sort>(() => load('wl.sort', 'az'));
  const [compact, setCompact] = useState(() => load('wl.compact', false));
  const [type, setType] = useState<MediaType | ''>(''); const [aisle, setAisle] = useState(''); const [focus, setFocus] = useState<FocusTag | ''>('');
  const [decade, setDecade] = useState(''); const [rating, setRating] = useState(''); const [q, setQ] = useState('');
  useEffect(() => { localStorage.setItem('wl.view.' + status, JSON.stringify(view)); localStorage.setItem('wl.sort', JSON.stringify(sort)); localStorage.setItem('wl.compact', JSON.stringify(compact)); }, [view, sort, compact, status]);

  const base = useMemo(() => all.filter((t) => t.status === status), [all, status]);
  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    let l = base.filter((t) => (!type || t.type === type) && (!aisle || t.aisleId === aisle) && (!focus || t.focusTags.includes(focus))
      && (!decade || (t.year && Math.floor(t.year / 10) * 10 === Number(decade))) && (!rating || (rating === 'unrated' ? !t.rating : t.rating === rating))
      && (!qq || t.title.toLowerCase().includes(qq)));
    const cmp: Record<Sort, (a: Title, b: Title) => number> = {
      az: (a, b) => a.title.replace(/^the /i, '').localeCompare(b.title.replace(/^the /i, '')),
      year: (a, b) => (b.year ?? 0) - (a.year ?? 0), recent: (a, b) => b.addedAt.localeCompare(a.addedAt),
      rating: (a, b) => (b.rating ? RATING_ORDER[b.rating] : 0) - (a.rating ? RATING_ORDER[a.rating] : 0),
    };
    return l.sort(cmp[sort]);
  }, [base, type, aisle, focus, decade, rating, q, sort]);
  const decades = useMemo(() => [...new Set(base.map((t) => t.year && Math.floor(t.year / 10) * 10).filter(Boolean) as number[])].sort(), [base]);
  const franchises = useMemo(() => groupFranchises(filtered), [filtered]);
  const anyFilter = type || aisle || focus || decade || rating || q;

  return (
    <div className="wide">
      <TopBar back={back} title={title} right={<>
        <span className="muted small">{filtered.length.toLocaleString()}</span>
        {status === 'watched' && <button className="btn icon ghost" aria-label="Stats" onClick={() => go('more/stats')}>📊</button>}
      </>} />
      {extra}
      <div style={{ paddingTop: 10 }}>
        <Seg label="View" value={view} onChange={setView} options={[['shelves', '📼 Shelves'], ['grid', '▦ Grid'], ['list', '☰ List']]} />
      </div>
      <input className="input" style={{ marginTop: 10 }} placeholder={`Filter ${base.length.toLocaleString()} titles by name…`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter by title" />
      <div className="chips" style={{ marginTop: 6 }}>
        {FOCUS_TAGS.map((f) => <Chip key={f} on={focus === f} onClick={() => setFocus(focus === f ? '' : f)}>{FOCUS_LABEL[f]}</Chip>)}
        {(['movie', 'series', 'documentary', 'reality', 'animated'] as MediaType[]).map((m) => <Chip key={m} on={type === m} onClick={() => setType(type === m ? '' : m)}>{MEDIA_LABEL[m]}</Chip>)}
      </div>
      <div className="row" style={{ gap: 6 }}>
        <select className="select" value={aisle} onChange={(e) => setAisle(e.target.value)} aria-label="Aisle"><option value="">All aisles</option>{aisles.map((a) => <option key={a.id} value={a.id}>{a.emoji} {a.name}</option>)}</select>
        <select className="select" value={decade} onChange={(e) => setDecade(e.target.value)} aria-label="Decade" style={{ maxWidth: 110 }}><option value="">Decade</option>{decades.map((d) => <option key={d} value={d}>{d}s</option>)}</select>
      </div>
      <div className="row" style={{ gap: 6, marginTop: 6 }}>
        <select className="select" value={rating} onChange={(e) => setRating(e.target.value)} aria-label="Rating"><option value="">Any rating</option><option value="unrated">Unrated</option><option value="loved">❤️ Loved</option><option value="liked">👍 Liked</option><option value="meh">😐 Meh</option><option value="disliked">👎 Didn't like</option></select>
        <select className="select" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort"><option value="az">A–Z</option><option value="year">Newest year</option><option value="recent">Recently added</option><option value="rating">Rating</option></select>
        {view === 'grid' && <button className="btn icon" aria-pressed={compact} aria-label="Compact grid" onClick={() => setCompact(!compact)}>{compact ? '▦' : '▢'}</button>}
      </div>
      {anyFilter && <button className="btn sm ghost" onClick={() => { setType(''); setAisle(''); setFocus(''); setDecade(''); setRating(''); setQ(''); }}>✕ Clear filters</button>}
      <div style={{ height: 8 }} />
      {!filtered.length && <Empty icon="📭" title="Nothing here">{base.length ? 'Try clearing a filter.' : 'Add titles from Discover, Hunt or Bulk Import.'}</Empty>}
      {view === 'shelves' && (
        <>
          {franchises.size > 0 && !aisle && (
            <section className="section"><div className="section-h"><span className="shelf-sign">🧩 Franchises</span></div>
              {[...franchises.entries()].map(([name, list]) => (
                <details key={name} style={{ margin: '6px 0' }}>
                  <summary className="row" style={{ minHeight: 44, cursor: 'pointer' }}><strong>{name}</strong><span className="muted small">{list.length} on this shelf</span></summary>
                  <PosterRow titles={list} />
                </details>
              ))}
            </section>
          )}
          {aisles.map((a) => { const items = filtered.filter((t) => t.aisleId === a.id); if (!items.length) return null; return (
            <section className="section" key={a.id} aria-label={a.name}>
              <div className="section-h"><span className="shelf-sign">{a.emoji} {a.name}</span><button className="btn sm ghost" onClick={() => { setAisle(a.id); setView('grid'); }}>{items.length} ›</button></div>
              <PosterRow titles={items.slice(0, 30)} />
            </section>
          ); })}
          {(() => { const orphan = filtered.filter((t) => !aisles.some((a) => a.id === t.aisleId)); return orphan.length ? <section className="section"><div className="section-h"><span className="shelf-sign">🎞️ Unsorted</span></div><PosterRow titles={orphan} /></section> : null; })()}
        </>
      )}
      {view === 'grid' && <VirtualGrid titles={filtered} compact={compact} />}
      {view === 'list' && <VirtualList titles={filtered} meta={(t) => aisles.find((a) => a.id === t.aisleId)?.name ?? ''} />}
    </div>
  );
}
