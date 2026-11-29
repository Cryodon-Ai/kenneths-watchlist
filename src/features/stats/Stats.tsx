import { useMemo } from 'react';
import { TopBar } from '../../components/common';
import { useStore } from '../../data/repo';
import { FOCUS_LABEL, FOCUS_TAGS, MEDIA_LABEL } from '../../data/model';
import { openPerson } from '../../ui';

function Bars({ data }: { data: [string, number][] }) {
  const max = Math.max(1, ...data.map((d) => d[1]));
  return <div className="stack" style={{ gap: 6 }}>{data.map(([k, v]) => <div key={k} className="small"><div className="row"><span style={{ flex: 1 }}>{k}</span><strong>{v}</strong></div><div className="progress"><i style={{ width: `${(100 * v) / max}%` }} /></div></div>)}</div>;
}
export function Stats() {
  const titles = useStore((s) => s.titles); const aisles = useStore((s) => s.aisles);
  const w = useMemo(() => titles.filter((t) => t.status === 'watched'), [titles]);
  const by = <K extends string>(f: (t: (typeof w)[number]) => K | K[] | null) => { const m = new Map<string, number>(); for (const t of w) { const k = f(t); for (const x of Array.isArray(k) ? k : k ? [k] : []) m.set(x, (m.get(x) ?? 0) + 1); } return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  const rated = w.filter((t) => t.rating).length;
  const actors = by((t) => t.cast.slice(0, 6)).slice(0, 12);
  return (
    <div className="wide">
      <TopBar back title="📊 STATS" />
      <div className="grid2" style={{ marginTop: 12 }}>
        <div className="card"><div style={{ font: '400 40px var(--font-display)' }}>{w.length.toLocaleString()}</div><div className="muted small">watched</div></div>
        <div className="card"><div style={{ font: '400 40px var(--font-display)' }}>{w.length ? Math.round((100 * rated) / w.length) : 0}%</div><div className="muted small">rated</div></div>
      </div>
      <section className="section card"><h3 style={{ marginTop: 0 }}>Focus areas</h3><Bars data={FOCUS_TAGS.map((f) => [FOCUS_LABEL[f], w.filter((t) => t.focusTags.includes(f)).length])} /></section>
      <section className="section card"><h3 style={{ marginTop: 0 }}>By aisle</h3><Bars data={by((t) => aisles.find((a) => a.id === t.aisleId)?.name ?? 'Unsorted')} /></section>
      <section className="section card"><h3 style={{ marginTop: 0 }}>By decade</h3><Bars data={by((t) => (t.year ? `${Math.floor(t.year / 10) * 10}s` : null)).sort((a, b) => a[0].localeCompare(b[0]))} /></section>
      <section className="section card"><h3 style={{ marginTop: 0 }}>By type</h3><Bars data={by((t) => MEDIA_LABEL[t.type])} /></section>
      <section className="section card"><h3 style={{ marginTop: 0 }}>Your top actors</h3>{actors.length ? <div className="chips wrap">{actors.map(([a, n]) => <button key={a} className="person" onClick={() => openPerson(a)}>{a} · {n}</button>)}</div> : <p className="muted small">Fills in as titles get cast data.</p>}</section>
    </div>
  );
}
