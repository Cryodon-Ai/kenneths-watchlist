import { useMemo, useState } from 'react';
import { TopBar, Seg } from '../../components/common';
import { Poster } from '../../components/poster/Poster';
import { parseBulkText, type BulkRow } from '../../data/importers/bulkText';
import { addTitles, store, toast, undo, useStore } from '../../data/repo';
import { blankTitle, MEDIA_LABEL, type FocusTag, type MediaType, type Status, type Title } from '../../data/model';
import { DedupeIndex } from '../../data/merge';
import { isBlocked } from '../../data/cleanup';
import { autoFocusTags } from '../../engine/taste';
import { defaultAisleFor } from '../../data/aisles';
import { ai, completeJson } from '../../services/ai/client';
import { bulkClassifyPrompt } from '../../services/ai/prompts';
import { wikiLookup } from '../../services/wikipedia';
import { tmdbFind, hasTmdb } from '../../services/tmdb';
import { loadSeedMeta, applySeedMeta } from '../../data/seedMeta';
import { catalogTitles } from '../../engine/candidates';

interface Row extends BulkRow { id: number; include: boolean; aisleId: string; typeV: MediaType; dup: Title | null; blocked: boolean; poster: string | null; focusTags: FocusTag[]; verified: boolean }

function guessAisle(title: string, type: MediaType, aisles: { id: string }[]): { aisleId: string; focus: FocusTag[] } {
  const t = blankTitle({ title, type });
  const focus = autoFocusTags(t);
  const cat = catalogTitles([]).find((c) => c.title.toLowerCase() === title.toLowerCase());
  if (cat) return { aisleId: cat.aisleId, focus: cat.focusTags };
  const aisleId = focus.includes('gambling') ? 'gambling-cons' : focus.includes('time-travel') ? 'sci-fi-time-loops-mind-benders' : focus.includes('gangster-crime') ? (type === 'series' ? 'crime-dramas-tv' : 'mob-gangster') : focus.includes('dirty-cop') ? (type === 'series' ? 'crime-dramas-tv' : 'crime-action-movies') : defaultAisleFor(type, aisles as any);
  return { aisleId: aisles.some((a) => a.id === aisleId) ? aisleId : defaultAisleFor(type, aisles as any), focus };
}

export function BulkImport() {
  const aisles = useStore((s) => s.aisles);
  const [text, setText] = useState(''); const [def, setDef] = useState<Status>('watched');
  const [rows, setRows] = useState<Row[] | null>(null); const [busy, setBusy] = useState(''); const [committed, setCommitted] = useState(false);

  const analyze = async () => {
    const parsed = parseBulkText(text, def);
    const idx = new DedupeIndex(store.get().titles);
    let base: Row[] = parsed.map((r, i) => {
      const typeV = r.type ?? 'movie'; const g = guessAisle(r.title, typeV, aisles);
      return { ...r, id: i, include: !isBlocked(r.title, r.year, typeV), aisleId: g.aisleId, typeV, dup: idx.find(r.title, r.year) ?? null, blocked: isBlocked(r.title, r.year, typeV), poster: null, focusTags: g.focus, verified: false };
    });
    base = base.map((r) => (r.dup && r.dup.status === r.status ? { ...r, include: false } : r));
    setRows(base); setCommitted(false);
    // Local poster/meta from the bundled seed
    const meta = await loadSeedMeta();
    base = base.map((r) => { const [m] = applySeedMeta([blankTitle({ title: r.title, year: r.year })], meta); return m.posterUrl ? { ...r, poster: m.posterUrl } : r; });
    setRows(base);
    if (ai()) {
      setBusy('AI is classifying…');
      for (let i = 0; i < base.length; i += 40) {
        const chunk = base.slice(i, i + 40);
        try {
          const res = await completeJson<any[]>(bulkClassifyPrompt(chunk.map((r) => ({ line: r.raw, section: r.status })), aisles.map((a) => a.name)));
          res.forEach((x, j) => { const r = chunk[j]; if (!r || !x?.title) return;
            const aisle = aisles.find((a) => a.name === x.aisle)?.id ?? r.aisleId;
            Object.assign(r, { title: x.title, year: x.year ?? r.year, typeV: x.type ?? r.typeV, aisleId: aisle, status: x.status === 'upNext' ? 'upNext' : x.status === 'watched' ? 'watched' : r.status, focusTags: x.focusTags ?? r.focusTags, note: r.note ?? x.note ?? null, confidence: x.confidence ?? r.confidence }); });
          setRows([...base]);
        } catch { /* keep local guesses */ }
      }
    }
    if (navigator.onLine) {
      setBusy('Finding posters…');
      await Promise.all(base.map(async (r) => {
        if (hasTmdb()) { const h = await tmdbFind(r.title, r.year, r.typeV === 'series' ? 'tv' : undefined); if (h) { r.poster = h.poster; r.year = r.year ?? h.year; r.verified = true; if (h.media === 'tv') r.typeV = 'series'; } }
        else { const w = await wikiLookup(r.title, r.year, r.typeV === 'series' ? 'TV series' : ''); if (w) { r.poster = r.poster ?? w.poster; r.year = r.year ?? w.year; r.verified = true; if (w.kind === 'series' && !r.type) r.typeV = 'series'; } }
        if (r.year && r.confidence === 'low' && r.verified) r.confidence = 'high';
        const d = new DedupeIndex(store.get().titles).find(r.title, r.year); r.dup = d ?? null;
        setRows([...base]);
      }));
    }
    setBusy('');
  };
  const upd = (id: number, p: Partial<Row>) => setRows((rs) => rs!.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const sorted = useMemo(() => rows ? [...rows].sort((a, b) => Number(b.confidence === 'low') - Number(a.confidence === 'low')) : [], [rows]);
  const selected = rows?.filter((r) => r.include) ?? [];
  const commit = async () => {
    const list = selected.map((r) => blankTitle({ title: r.title.trim(), year: r.year, type: r.typeV, status: r.status, aisleId: r.aisleId, focusTags: r.focusTags, note: r.note, posterUrl: r.poster, posterSource: r.poster ? (hasTmdb() ? 'tmdb' : 'wikipedia') : null, source: 'bulk-import' }));
    await addTitles(list, `Bulk import (${list.length})`);
    setCommitted(true); toast(`Imported ${list.length} titles`, true);
  };
  return (
    <div className="wide">
      <TopBar back title="📥 BULK IMPORT" />
      {!rows && (
        <div className="stack" style={{ marginTop: 12 }}>
          <p className="muted small" style={{ margin: 0 }}>Paste any list: one per line, commas, bullets, with or without years. Headings like “WATCHED:” and “WANT TO WATCH:” split them. Typos are OK.</p>
          <textarea className="textarea" value={text} onChange={(e) => setText(e.target.value)} placeholder={'WATCHED:\nGoodfellas (1990)\nthe wire\nRounders - Matt Damon poker\n\nWANT TO WATCH:\nCroupier\nCoherence 2013'} aria-label="Titles to import" />
          <label className="btn" style={{ position: 'relative' }}>📄 Load .txt / .csv / .json<input type="file" accept=".txt,.csv,.json,text/plain" style={{ position: 'absolute', inset: 0, opacity: 0 }} onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); }} /></label>
          <div className="field">Lines without a heading are:<Seg label="Default status" value={def} onChange={setDef} options={[['watched', '✓ Watched'], ['upNext', '🍿 Want to watch']]} /></div>
          <button className="hero-btn" disabled={!text.trim()} onClick={analyze}>REVIEW {text.trim() ? parseBulkText(text, def).length : ''} TITLES</button>
        </div>
      )}
      {rows && (
        <>
          <div className="card row wrap" style={{ marginTop: 12, position: 'sticky', top: 'calc(var(--topbar-h) + var(--sat))', zIndex: 10 }}>
            <strong>{selected.length} selected</strong>
            <span className="muted small">{rows.filter((r) => r.status === 'watched' && r.include).length} watched · {rows.filter((r) => r.status === 'upNext' && r.include).length} up next · {rows.filter((r) => r.dup).length} dupes · {rows.filter((r) => r.blocked).length} blocked</span>
            <span className="spacer" />
            {busy && <span className="muted small">{busy}</span>}
          </div>
          <div className="row wrap" style={{ margin: '8px 0', gap: 6 }}>
            <button className="btn sm" onClick={() => setRows(rows.map((r) => (r.include ? { ...r, status: 'watched' } : r)))}>All → Watched</button>
            <button className="btn sm" onClick={() => setRows(rows.map((r) => (r.include ? { ...r, status: 'upNext' } : r)))}>All → Up Next</button>
            <select className="select" style={{ maxWidth: 200 }} value="" onChange={(e) => e.target.value && setRows(rows.map((r) => (r.include ? { ...r, aisleId: e.target.value } : r)))} aria-label="Set aisle for selected"><option value="">Set aisle…</option>{aisles.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          </div>
          <div className="table-cards" data-testid="review-rows">
            {sorted.map((r) => (
              <div key={r.id} className={`review-row ${r.confidence === 'low' ? 'low' : ''} ${r.blocked ? 'blocked' : ''}`}>
                <input type="checkbox" checked={r.include} onChange={(e) => upd(r.id, { include: e.target.checked })} aria-label={`Include ${r.title}`} />
                <Poster t={{ title: r.title, year: r.year, type: r.typeV, posterUrl: r.poster, focusTags: r.focusTags, aisleId: r.aisleId, rating: null }} size="w185" />
                <div className="fields">
                  <input className="input full" value={r.title} onChange={(e) => upd(r.id, { title: e.target.value })} aria-label="Title" />
                  <select className="select" value={r.aisleId} onChange={(e) => upd(r.id, { aisleId: e.target.value })} aria-label="Aisle">{aisles.map((a) => <option key={a.id} value={a.id}>{a.emoji} {a.name}</option>)}</select>
                  <input className="input" inputMode="numeric" placeholder="Year" value={r.year ?? ''} onChange={(e) => upd(r.id, { year: e.target.value ? Number(e.target.value.replace(/\D/g, '').slice(0, 4)) : null })} aria-label="Year" />
                  <select className="select" value={r.typeV} onChange={(e) => upd(r.id, { typeV: e.target.value as MediaType })} aria-label="Type">{Object.entries(MEDIA_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                  <button className="btn sm" onClick={() => upd(r.id, { status: r.status === 'watched' ? 'upNext' : 'watched' })} aria-label="Toggle status">{r.status === 'watched' ? '✓ Watched' : '🍿 Up Next'}</button>
                  <div className="full small">
                    {r.blocked && <span style={{ color: 'var(--danger)' }}>Blocked (dating reality) · </span>}
                    {r.dup && <span style={{ color: 'var(--accent)' }}>Already on your list as {r.dup.status === 'upNext' ? 'Up Next' : r.dup.status} · </span>}
                    {r.confidence === 'low' && !r.verified ? <span className="muted">low confidence, check me</span> : r.verified ? <span style={{ color: 'var(--ok)' }}>verified</span> : <span className="muted">unverified</span>}
                    {r.note && <span className="muted"> · “{r.note}”</span>}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="row" style={{ marginTop: 14, gap: 8 }}>
            {!committed ? <button className="hero-btn" style={{ flex: 1 }} disabled={!selected.length} onClick={commit}>COMMIT {selected.length}</button>
              : <><button className="btn block" onClick={async () => { await undo(); setCommitted(false); }}>↶ Undo import</button><button className="btn block primary" onClick={() => { setRows(null); setText(''); }}>Done</button></>}
          </div>
          {!committed && <button className="btn ghost block" style={{ marginTop: 8 }} onClick={() => setRows(null)}>‹ Back to edit text</button>}
        </>
      )}
    </div>
  );
}
