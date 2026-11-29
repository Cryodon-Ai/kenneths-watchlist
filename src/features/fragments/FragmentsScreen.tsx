import { useMemo, useRef, useState } from 'react';
import { TopBar, Progress, Empty } from '../../components/common';
import { Poster } from '../../components/poster/Poster';
import { addTitles, setFragments, store, toast, useStore } from '../../data/repo';
import { blankTitle, type Fragment, type Title } from '../../data/model';
import { useHuntIndex } from '../../hooks/useSearch';
import { recallRemote } from '../../engine/hunt/recall';
import { openTitle, openPerson } from '../../ui';
import { sleep } from '../../services/queue';

interface Cand { title: string; year: number | null; poster: string | null; reason: string; type: string; onList?: string | null }
const parse = (f: Fragment): Cand[] => f.candidates.map((c) => { try { return JSON.parse(c); } catch { return { title: c, year: null, poster: null, reason: '', type: 'movie' }; } });

/** The 77 "couldn't pin down" notes: Hunt all (resumable), then This one / None of these / Delete note. */
export function FragmentsScreen() {
  const fragments = useStore((s) => s.fragments); const idx = useHuntIndex();
  const list = useMemo(() => fragments.filter((f) => f.kind === 'unclear'), [fragments]);
  const open = list.filter((f) => !f.resolvedTitleId);
  const [running, setRunning] = useState(false); const [done, setDone] = useState(0); const stop = useRef(false);

  const huntOne = async (f: Fragment): Promise<Fragment> => {
    const q = `${f.text} ${f.hint ?? ''}`.trim();
    const local = idx.search(q, { limit: 3 }).map((r) => ({ title: r.title.title, year: r.title.year, poster: r.title.posterUrl, reason: `✓ on your list · ${r.reasons.join(' · ')}`, type: r.title.type, onList: r.title.id }));
    let remote: Cand[] = [];
    if (navigator.onLine) { const hits = await recallRemote(q).catch(() => []); remote = hits.slice(0, 4).map((h) => ({ title: h.title.title, year: h.title.year, poster: h.title.posterUrl, reason: h.reason, type: h.title.type, onList: h.onList?.id ?? null })); }
    const merged: Cand[] = []; for (const c of [...remote, ...local]) if (!merged.some((m) => m.title.toLowerCase() === c.title.toLowerCase())) merged.push(c);
    return { ...f, candidates: merged.slice(0, 3).map((c) => JSON.stringify(c)), lastHuntAt: new Date().toISOString() };
  };
  const huntAll = async () => {
    setRunning(true); stop.current = false; setDone(0);
    const todo = store.get().fragments.filter((f) => f.kind === 'unclear' && !f.resolvedTitleId && !f.lastHuntAt);
    for (let i = 0; i < todo.length && !stop.current; i++) {
      const upd = await huntOne(todo[i]);
      await setFragments(store.get().fragments.map((x) => (x.id === upd.id ? upd : x)));
      setDone(i + 1); await sleep(400);
    }
    setRunning(false);
  };
  const resolve = async (f: Fragment, c: Cand, status: 'watched' | 'upNext') => {
    const [id] = c.onList ? [c.onList] : await addTitles([blankTitle({ title: c.title, year: c.year, type: c.type === 'series' ? 'series' : 'movie', status, posterUrl: c.poster, posterSource: c.poster ? 'wikipedia' : null, note: `you wrote "${f.text}"`, source: 'hunt', aisleId: 'dramas-thrillers' })], `Resolve "${f.text}"`);
    await setFragments(store.get().fragments.map((x) => (x.id === f.id ? { ...x, resolvedTitleId: id } : x)), 'Resolve note');
    toast(`Resolved: ${c.title}`, true);
  };
  const pending = open.filter((f) => !f.lastHuntAt).length;
  return (
    <div className="wide">
      <TopBar back title="🧩 COULDN'T PIN DOWN" />
      <p className="muted small">Notes you typed when you couldn't remember a title. Hunt all runs each one through your list, Wikipedia, and AI/TMDB when you have keys.</p>
      <div className="card stack">
        <div className="row"><strong>{open.length} open · {list.length - open.length} resolved</strong><span className="spacer" />
          {running ? <button className="btn sm" onClick={() => { stop.current = true; }}>Pause</button> : <button className="btn sm primary" onClick={huntAll} disabled={!pending}>{pending === open.length ? '🔎 Hunt all' : pending ? `Resume (${pending})` : 'All hunted'}</button>}
        </div>
        {running && <><Progress value={done} max={pending + done} /><div className="muted small">{done} hunted…</div></>}
      </div>
      {!list.length && <Empty icon="🧩" title="No notes" />}
      <div className="stack" style={{ marginTop: 12 }}>
        {open.map((f) => <FragmentCard key={f.id} f={f} cands={parse(f)} onResolve={resolve} onHunt={async () => { const u = await huntOne(f); await setFragments(store.get().fragments.map((x) => (x.id === u.id ? u : x))); }} />)}
        {list.filter((f) => f.resolvedTitleId).map((f) => { const t = store.get().byId.get(f.resolvedTitleId!); return (
          <div key={f.id} className="card row"><span style={{ flex: 1 }}><s className="muted">{f.text}</s> → <strong>{t?.title ?? 'resolved'}</strong></span>{t && <button className="btn sm ghost" onClick={() => openTitle(t)}>Open</button>}</div>
        ); })}
      </div>
    </div>
  );
}
function FragmentCard({ f, cands, onResolve, onHunt }: { f: Fragment; cands: Cand[]; onResolve: (f: Fragment, c: Cand, s: 'watched' | 'upNext') => void; onHunt: () => Promise<void> }) {
  const [hint, setHint] = useState(f.hint ?? ''); const [busy, setBusy] = useState(false); const [showHint, setShowHint] = useState(false);
  return (
    <div className="card">
      <div className="row"><strong style={{ flex: 1 }}>“{f.text}”</strong><button className="btn sm ghost" aria-label="Delete note" onClick={() => setFragments(store.get().fragments.filter((x) => x.id !== f.id), 'Delete note')}>🗑</button></div>
      {cands.length > 0 ? (
        <div className="stack" style={{ marginTop: 8 }}>
          {cands.map((c) => (
            <div key={c.title + c.year} className="row" style={{ alignItems: 'flex-start' }}>
              <div style={{ width: 54, flex: 'none' }}><Poster t={{ title: c.title, year: c.year, type: c.type === 'series' ? 'series' : 'movie', posterUrl: c.poster, focusTags: [], aisleId: '', rating: null }} size="w185" /></div>
              <div style={{ flex: 1, minWidth: 0 }}><strong>{c.title}</strong> <span className="muted small">{c.year}</span><div className="muted small">{c.reason}</div>
                <div className="row" style={{ gap: 6, marginTop: 4 }}><button className="btn sm primary" onClick={() => onResolve(f, c, 'watched')}>This one</button>{!c.onList && <button className="btn sm" onClick={() => onResolve(f, c, 'upNext')}>Up Next</button>}</div></div>
            </div>
          ))}
          <button className="btn sm ghost" onClick={() => setShowHint(true)}>None of these</button>
        </div>
      ) : <div className="row" style={{ marginTop: 6 }}><span className="muted small" style={{ flex: 1 }}>{f.lastHuntAt ? 'No candidates found.' : 'Not hunted yet.'}</span><button className="btn sm" disabled={busy} onClick={async () => { setBusy(true); await onHunt(); setBusy(false); }}>{busy ? '…' : 'Hunt'}</button></div>}
      {showHint && <div className="row" style={{ marginTop: 6 }}><input className="input" placeholder="Extra hint (actor, year, where you saw it)" value={hint} onChange={(e) => setHint(e.target.value)} /><button className="btn sm" onClick={async () => { await setFragments(store.get().fragments.map((x) => (x.id === f.id ? { ...x, hint, candidates: [], lastHuntAt: null } : x))); setShowHint(false); }}>Save</button></div>}
    </div>
  );
}
export function PeopleScreen() {
  const fr = useStore((s) => s.fragments).filter((f) => f.kind === 'person');
  return (
    <div className="wide">
      <TopBar back title="🎤 PEOPLE & MUSIC" />
      <p className="muted small">Actors, comedians, music and fights you noted. Tap a person to explore their titles.</p>
      <div className="chips wrap">{fr.map((f) => <button key={f.id} className="person" onClick={() => openPerson(f.text)}>{f.text}</button>)}</div>
      {!fr.length && <Empty icon="🎤" title="No people notes" />}
    </div>
  );
}
export type _T = Title;
