import { useEffect, useMemo, useRef, useState } from 'react';
import { TopBar, Chip, Seg, Empty } from '../../components/common';
import { Poster } from '../../components/poster/Poster';
import { useHuntIndex } from '../../hooks/useSearch';
import type { Refine, HuntResult } from '../../engine/hunt';
import { recallRemote, type RemoteHit } from '../../engine/hunt/recall';
import { MEDIA_LABEL, type Title } from '../../data/model';
import { addTitles, toast, useStore } from '../../data/repo';
import { openTitle } from '../../ui';
import { hasAi } from '../../services/ai/client';
import { hasTmdb } from '../../services/tmdb';

const STATUS_LABEL = { watched: 'Watched', upNext: 'Up Next', suggestion: 'Suggestion', passed: 'Passed', dismissed: 'Not for me' } as const;
const EXAMPLES = ['jon bernthal dirty cop', 'matt damon poker', 'time loop spanish', 'safecracker gambling movie', 'show on max girl who died twice', 'intersteller'];

export function HuntScreen() {
  const idx = useHuntIndex();
  const [q, setQ] = useState(() => sessionStorage.getItem('wl.hunt') ?? '');
  const [mode, setMode] = useState<'list' | 'new'>('list');
  const [refine, setRefine] = useState<Refine>({});
  const [remote, setRemote] = useState<RemoteHit[]>([]); const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const titles = useStore((s) => s.titles);
  useEffect(() => { sessionStorage.setItem('wl.hunt', q); }, [q]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === '/' && document.activeElement !== inputRef.current) { e.preventDefault(); inputRef.current?.focus(); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);

  const local: HuntResult[] = useMemo(() => {
    if (q.trim().length < 2) return [];
    const r = idx.search(q, { refine, limit: 80 });
    return mode === 'list' ? r.filter((x) => x.onList) : r.filter((x) => !x.onList || x.title.status === 'suggestion');
  }, [q, idx, refine, mode]);

  const runRemote = async () => {
    if (q.trim().length < 3) return;
    setBusy(true); setRemote([]);
    try { await recallRemote(q, setRemote); } finally { setBusy(false); }
  };
  useEffect(() => { if (mode !== 'new') return; const t = setTimeout(() => void runRemote(), 900); return () => clearTimeout(t); }, [q, mode]); // eslint-disable-line

  const add = async (t: Title, status: 'upNext' | 'watched') => { await addTitles([{ ...t, status, source: 'hunt' }], `Add ${t.title}`); toast(`${status === 'watched' ? '✓' : '＋'} ${t.title} → ${STATUS_LABEL[status]}`, true); };
  const live = (t: Title) => titles.find((x) => x.id === t.id) ?? t;

  return (
    <div className="wide">
      <TopBar title="HUNT & RECALL" />
      <div className="searchbar">
        <input ref={inputRef} className="input" type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
          placeholder={mode === 'list' ? 'Title, actor, plot, your notes…' : 'Describe it: actor, plot, where you saw it…'}
          value={q} onChange={(e) => { setQ(e.target.value); setRefine({}); }} onKeyDown={(e) => { if (e.key === 'Enter') { (e.target as HTMLInputElement).blur(); if (mode === 'new') void runRemote(); } }} aria-label="Hunt search" />
        <div style={{ marginTop: 8 }}><Seg label="Search mode" value={mode} onChange={setMode} options={[['list', '✓ On my list'], ['new', '🔭 Find something new']]} /></div>
      </div>
      {q.trim().length >= 2 && (
        <div className="chips">
          <Chip on={!!refine.series} onClick={() => setRefine({ ...refine, series: !refine.series })}>It was a series</Chip>
          <Chip on={!!refine.older} onClick={() => setRefine({ ...refine, older: !refine.older })}>Older (pre-2000)</Chip>
          <Chip on={!!refine.actor} onClick={() => { const a = refine.actor ? '' : prompt('Actor was in…') ?? ''; setRefine({ ...refine, actor: a || undefined }); }}>{refine.actor ? `Actor: ${refine.actor}` : 'Actor was in…'}</Chip>
          {refine.notIds?.length ? <Chip on onClick={() => setRefine({ ...refine, notIds: [] })}>Reset “not this”</Chip> : null}
        </div>
      )}
      {!q && (
        <div className="card" style={{ marginTop: 8 }}>
          <strong>Can't remember the name?</strong>
          <p className="muted small" style={{ margin: '4px 0 8px' }}>Type anything you remember: an actor, a plot detail, your own note, a decade (“90s”), or “series”. Typos are fine.</p>
          <div className="chips wrap">{EXAMPLES.map((e) => <Chip key={e} onClick={() => setQ(e)}>{e}</Chip>)}</div>
          <p className="muted small" style={{ marginBottom: 0 }}>Searching {idx.size.toLocaleString()} titles. {mode === 'new' && !hasAi() && !hasTmdb() ? 'Find-new uses Wikipedia with no keys; add a free Gemini or TMDB key for sharper hunting.' : ''}</p>
        </div>
      )}
      <div className="stack" style={{ marginTop: 8 }} data-testid="hunt-results">
        {local.map((r) => <ResultRow key={r.title.id} t={live(r.title)} reasons={r.reasons} onList={r.onList} onNot={() => setRefine({ ...refine, notIds: [...(refine.notIds ?? []), r.title.id] })} onAdd={add} />)}
        {mode === 'new' && remote.map((h) => <ResultRow key={'r' + h.title.title + h.title.year} t={h.onList ?? h.title} reasons={[h.reason]} onList={!!h.onList} source={h.source} onAdd={add} />)}
        {mode === 'new' && busy && <div className="muted small" style={{ textAlign: 'center', padding: 12 }}>Searching databases…</div>}
        {q.trim().length >= 2 && !local.length && !(mode === 'new' && (remote.length || busy)) && <Empty icon="🕵️" title="No match yet">{mode === 'list' ? <button className="btn" onClick={() => setMode('new')}>Search outside my list</button> : 'Try different details.'}</Empty>}
      </div>
    </div>
  );
}

function ResultRow({ t, reasons, onList, source, onAdd, onNot }: { t: Title; reasons: string[]; onList: boolean; source?: string; onAdd: (t: Title, s: 'upNext' | 'watched') => void; onNot?: () => void }) {
  return (
    <div className="scard" style={{ gridTemplateColumns: '72px 1fr' }}>
      <button className="tcard" onClick={() => openTitle(t)} aria-label={`Details for ${t.title}`}><Poster t={t} size="w185" /></button>
      <div style={{ minWidth: 0 }}>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div style={{ flex: 1, minWidth: 0 }}><h3 style={{ fontSize: 16 }}>{t.title}</h3><div className="muted small">{[t.year, MEDIA_LABEL[t.type]].filter(Boolean).join(' · ')}</div></div>
          {onList && t.source !== 'catalog' ? <span className="tag plain" style={{ color: 'var(--ok)' }}>✓ {STATUS_LABEL[t.status]}</span> : <span className="tag plain">New</span>}
        </div>
        {reasons.filter(Boolean).length > 0 && <div className="small" style={{ color: 'var(--accent)', marginTop: 4 }}>{reasons.filter(Boolean).join(' · ')}</div>}
        {source && <div className="muted small">via {source}</div>}
        <div className="row wrap" style={{ marginTop: 6, gap: 6 }}>
          {(!onList || t.status === 'suggestion' || t.source === 'catalog') && <><button className="btn sm" onClick={() => onAdd(t, 'upNext')}>＋ Up Next</button><button className="btn sm" onClick={() => onAdd(t, 'watched')}>✓ Seen it</button></>}
          {onNot && <button className="btn sm ghost" onClick={onNot}>Not this one</button>}
        </div>
      </div>
    </div>
  );
}
