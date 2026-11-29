import { useEffect, useState } from 'react';
import { Sheet, FocusChip } from '../common';
import { Poster } from '../poster/Poster';
import { PosterRow } from '../cards/TitleCard';
import { closeTitle, openPerson, openTitle, useUI, uiStore } from '../../ui';
import { addTitles, deleteTitles, rate, store, toast, updateTitle, useStore } from '../../data/repo';
import { blankTitle, FOCUS_LABEL, FOCUS_TAGS, MEDIA_LABEL, type FocusTag, type Rating, type Status, type Title, type MediaType } from '../../data/model';
import { fillTitles, fmt, type FieldDiff } from '../../services/fill';
import { fetchMetadata } from '../../services/enrich';
import { DedupeIndex } from '../../data/merge';
import { hasAi } from '../../services/ai/client';
import { hasTmdb } from '../../services/tmdb';
import { candidatePool } from '../../engine/candidates';

const RATINGS: [Exclude<Rating, null>, string][] = [['loved', '❤️ Loved'], ['liked', '👍 Liked'], ['meh', '😐 Meh'], ['disliked', '👎 Nope']];
const STATUS_LABEL: Record<Status, string> = { watched: 'Watched', upNext: 'Up Next', suggestion: 'Suggestion', passed: 'Passed', dismissed: 'Not for me' };

export function TitleDetailHost() {
  const { detail, rateFor } = useUI();
  return <>{detail && <TitleDetail key={detail.id + detail.title} t0={detail} />}{rateFor && <QuickRate t={rateFor} />}</>;
}

function TitleDetail({ t0 }: { t0: Title }) {
  const stored = useStore((s) => s.byId.get(t0.id) ?? findStored(s.titles, t0));
  const t = stored ?? t0; const onList = !!stored;
  const aisles = useStore((s) => s.aisles);
  const [similar, setSimilar] = useState<Title[]>([]);
  const [diffs, setDiffs] = useState<FieldDiff[] | null>(null); const [accept, setAccept] = useState<Set<string>>(new Set());
  const [filling, setFilling] = useState(false); const [editNote, setEditNote] = useState(false); const [note, setNote] = useState(t.note ?? '');
  const [editing, setEditing] = useState(false);

  // Lazy-load richer metadata (TMDB similar picks when a key exists) and local similar picks
  useEffect(() => {
    let alive = true;
    const st = store.get();
    const pool = candidatePool(st.titles);
    const local = pool.filter((x) => x.id !== t.id && (x.becauseYouLiked.some((b) => b.toLowerCase() === t.title.toLowerCase()) || (t.focusTags.length && x.focusTags.some((f) => t.focusTags.includes(f)) && x.aisleId === t.aisleId))).slice(0, 14);
    const picks: Title[] = [];
    for (const n of [t.nextUp?.title, t.sameYearPick]) if (n) { const found = new DedupeIndex(st.titles).find(n, n === t.nextUp?.title ? t.nextUp?.year ?? null : t.year); picks.push(found ?? blankTitle({ title: n, year: n === t.nextUp?.title ? t.nextUp?.year ?? null : t.year, status: 'suggestion', source: 'manual', aisleId: t.aisleId })); }
    setSimilar([...picks, ...local]);
    if (hasTmdb()) void fetchMetadata(t).then((p: any) => {
      if (!alive) return;
      if (p._similar?.length) setSimilar((cur) => [...cur, ...p._similar.map((s: any) => blankTitle({ title: s.title, year: s.year, posterUrl: s.poster, posterSource: 'tmdb', tmdbId: s.tmdbId, status: 'suggestion', source: 'discover', aisleId: t.aisleId, genres: s.genres ?? [] }))]);
      if (onList) { const { _similar, ...patch } = p; const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v != null)); if (Object.keys(clean).length > 1) void updateTitle(t.id, clean); }
    });
    return () => { alive = false; };
  }, [t.id]); // eslint-disable-line

  const ensureStored = async (status: Status) => {
    if (onList) { await updateTitle(t.id, { status }, `${STATUS_LABEL[status]}: ${t.title}`); }
    else await addTitles([{ ...t, status }], `Add ${t.title}`);
    toast(`${t.title} → ${STATUS_LABEL[status]}`, true);
  };
  const doFill = async (overwrite = false) => {
    setFilling(true);
    try { const m = await fillTitles([t], overwrite); const d = (m.get(t.id) ?? []); setDiffs(d); setAccept(new Set(d.map((x) => x.field as string))); if (!d.filter((x) => x.label).length) toast('Nothing new to fill. Try “Overwrite”.'); }
    finally { setFilling(false); }
  };
  const applyFill = async () => {
    const patch: Partial<Title> = {};
    for (const d of diffs ?? []) if (accept.has(d.field as string) || !d.label) (patch as any)[d.field] = d.next;
    if (onList) await updateTitle(t.id, patch, `Fill ${t.title}`); else uiStore.set({ detail: { ...t, ...patch } });
    setDiffs(null); toast('Filled ✓', true);
  };
  const aisleName = aisles.find((a) => a.id === t.aisleId);

  return (
    <Sheet onClose={closeTitle} label={`${t.title} details`}>
      <div className="detail-hero">
        <Poster t={t} eager size="w500" />
        <div>
          <div className="row wrap" style={{ gap: 4, marginBottom: 6 }}>{t.focusTags.map((f) => <FocusChip key={f} tag={f} />)}</div>
          <h2>{t.title}</h2>
          <div className="muted small">{[t.year, MEDIA_LABEL[t.type], t.runtimeMin ? (t.type === 'series' ? `~${t.runtimeMin}m eps` : `${t.runtimeMin} min`) : null, t.seasons ? `${t.seasons} seasons` : null, t.network].filter(Boolean).join(' · ')}</div>
          <div className="small" style={{ marginTop: 6 }}>{onList ? <span className="tag plain">{STATUS_LABEL[t.status]}</span> : <span className="tag plain">Not on your list</span>} {aisleName && <span className="muted">{aisleName.emoji} {aisleName.name}</span>}</div>
        </div>
      </div>
      {(t.status === 'watched' || !onList) && (
        <div className="rate-btns" style={{ marginTop: 14 }} role="group" aria-label="Rating">
          {RATINGS.map(([r, l]) => <button key={r} className="btn sm" aria-pressed={t.rating === r} onClick={async () => { if (!onList) await addTitles([{ ...t, status: 'watched', rating: r }]); else await rate(t.id, t.rating === r ? null : r); }}>{l}</button>)}
        </div>
      )}
      <div className="row wrap" style={{ marginTop: 10, gap: 6 }}>
        {t.status !== 'upNext' && <button className="btn sm primary" onClick={() => ensureStored('upNext')}>＋ Up Next</button>}
        {t.status !== 'watched' && <button className="btn sm" onClick={() => ensureStored('watched')}>✓ Watched</button>}
        {onList && t.status !== 'passed' && t.status !== 'watched' && <button className="btn sm" onClick={() => ensureStored('passed')}>Pass</button>}
        <button className="btn sm" onClick={() => doFill(false)} disabled={filling}>{filling ? '…' : `✨ Fill with ${hasAi() ? 'AI' : 'free data'}`}</button>
        {onList && <button className="btn sm ghost" onClick={() => setEditing(!editing)}>✎ Edit</button>}
      </div>
      {!hasAi() && <p className="muted small" style={{ margin: '6px 0 0' }}>Fill uses Wikipedia/TVmaze now; add a free Gemini key for picks, tags and summaries.</p>}

      {diffs && diffs.filter((d) => d.label).length > 0 && (
        <div className="card" style={{ marginTop: 12 }}>
          <strong>Review changes</strong>
          <table className="diff"><tbody>{diffs.filter((d) => d.label).map((d) => (
            <tr key={d.field as string}><td><input type="checkbox" checked={accept.has(d.field as string)} onChange={(e) => { const s = new Set(accept); e.target.checked ? s.add(d.field as string) : s.delete(d.field as string); setAccept(s); }} aria-label={`Accept ${d.label}`} /></td>
              <td><strong>{d.label}</strong><div className="old">{d.field === 'posterUrl' ? (d.old ? 'old poster' : '—') : fmt(d.old)}</div><div>{d.field === 'posterUrl' ? <img src={String(d.next)} alt="" style={{ width: 60, borderRadius: 6 }} /> : d.field === 'aisleId' ? aisles.find((a) => a.id === d.next)?.name : fmt(d.next)}</div></td></tr>
          ))}</tbody></table>
          <div className="row" style={{ marginTop: 8 }}><button className="btn sm primary" onClick={applyFill}>Save selected</button><button className="btn sm" onClick={() => doFill(true)}>Overwrite all</button><button className="btn sm ghost" onClick={() => setDiffs(null)}>Cancel</button></div>
        </div>
      )}

      {editing && onList && <EditPanel t={t} onDone={() => setEditing(false)} />}

      <div style={{ marginTop: 14 }}>
        <div className="row"><strong>Your note</strong><span className="spacer" />{onList && <button className="btn sm ghost" onClick={() => { if (editNote) void updateTitle(t.id, { note: note.trim() || null }, 'Edit note'); setEditNote(!editNote); }}>{editNote ? 'Save' : '✎'}</button>}</div>
        {editNote ? <textarea className="textarea" style={{ minHeight: 80 }} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" /> : <p className="muted" style={{ margin: '4px 0', fontStyle: t.note ? 'italic' : undefined }}>{t.note ? `“${t.note}”` : 'No note'}</p>}
      </div>
      {t.why && <p style={{ margin: '10px 0' }}><strong>Why you might like it:</strong> {t.why}</p>}
      {t.becauseYouLiked.length > 0 && <p className="small" style={{ color: 'var(--accent)' }}>Because you liked {t.becauseYouLiked.slice(0, 5).join(', ')}</p>}
      {t.overview && <p style={{ color: 'var(--text-2)', fontSize: 15 }}>{t.overview}</p>}
      {t.cast.length > 0 && <><strong>Cast</strong><div className="chips">{t.cast.slice(0, 10).map((c) => <button key={c} className="person" onClick={() => openPerson(c)}>{c}</button>)}</div></>}
      <dl className="kv" style={{ marginTop: 10 }}>
        {t.directors.length > 0 && <><dt>Director</dt><dd>{t.directors.map((d) => <button key={d} className="person" style={{ marginRight: 4 }} onClick={() => openPerson(d)}>{d}</button>)}</dd></>}
        {t.creators.length > 0 && <><dt>Created by</dt><dd>{t.creators.join(', ')}</dd></>}
        {t.sameYearPick && <><dt>Same year</dt><dd>{t.sameYearPick}</dd></>}
        {t.nextUp && <><dt>Next up</dt><dd>{t.nextUp.title}{t.nextUp.year ? ` (${t.nextUp.year})` : ''}</dd></>}
        {t.whereToWatch?.length ? <><dt>Watch on</dt><dd>{t.whereToWatch.map((w) => `${w.provider}${w.kind !== 'flatrate' ? ` (${w.kind})` : ''}`).join(', ')}<div className="muted small">Data by JustWatch</div></dd></> : null}
        {t.posterSource && t.posterSource !== 'generated' && <><dt>Poster</dt><dd className="muted small">{t.posterSource}</dd></>}
      </dl>
      {similar.length > 0 && <><h3 style={{ font: '400 22px var(--font-display)', letterSpacing: '.05em', margin: '16px 0 6px' }}>Similar picks</h3><PosterRow titles={similar} /></>}
      {onList && <button className="btn sm danger" style={{ marginTop: 16 }} onClick={() => { void deleteTitles([t.id], 'Deleted'); closeTitle(); }}>🗑 Delete</button>}
    </Sheet>
  );
}
function findStored(titles: Title[], t: Title): Title | undefined {
  return new DedupeIndex(titles).find(t.title, t.year);
}

function EditPanel({ t, onDone }: { t: Title; onDone: () => void }) {
  const aisles = useStore((s) => s.aisles);
  const [f, setF] = useState({ title: t.title, year: t.year ?? '', type: t.type, aisleId: t.aisleId, focusTags: t.focusTags });
  const save = async () => { await updateTitle(t.id, { title: f.title.trim(), year: f.year ? Number(f.year) : null, type: f.type, aisleId: f.aisleId, focusTags: f.focusTags }, `Edit ${t.title}`); onDone(); };
  return (
    <div className="card stack" style={{ marginTop: 12 }}>
      <label className="field">Title<input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
      <div className="grid2">
        <label className="field">Year<input className="input" inputMode="numeric" value={f.year} onChange={(e) => setF({ ...f, year: e.target.value.replace(/\D/g, '').slice(0, 4) })} /></label>
        <label className="field">Type<select className="select" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as MediaType })}>{Object.entries(MEDIA_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      </div>
      <label className="field">Aisle (move to)<select className="select" value={f.aisleId} onChange={(e) => setF({ ...f, aisleId: e.target.value })}>{aisles.map((a) => <option key={a.id} value={a.id}>{a.emoji} {a.name}</option>)}</select></label>
      <div className="chips wrap">{FOCUS_TAGS.map((tag: FocusTag) => <button key={tag} className="chip" aria-pressed={f.focusTags.includes(tag)} onClick={() => setF({ ...f, focusTags: f.focusTags.includes(tag) ? f.focusTags.filter((x) => x !== tag) : [...f.focusTags, tag] })}>{FOCUS_LABEL[tag]}</button>)}</div>
      <div className="row"><button className="btn primary" onClick={save}>Save</button><button className="btn ghost" onClick={onDone}>Cancel</button></div>
    </div>
  );
}

/** Quick "How was it?" prompt after Seen it / Tonight. */
export function QuickRate({ t }: { t: Title }) {
  const close = () => uiStore.set({ rateFor: null });
  return (
    <Sheet onClose={close} label={`Rate ${t.title}`}>
      <div className="row" style={{ gap: 12 }}><div style={{ width: 70 }}><Poster t={t} size="w185" /></div><div><strong>How was {t.title}?</strong><div className="muted small">Ratings sharpen Discover.</div></div></div>
      <div className="rate-btns" style={{ marginTop: 14 }}>{RATINGS.map(([r, l]) => <button key={r} className="btn" onClick={async () => { await rate(t.id, r); close(); toast(`Rated ${t.title}`); }}>{l}</button>)}</div>
      <button className="btn ghost block" style={{ marginTop: 8 }} onClick={() => { void updateTitle(t.id, { askRating: false }); close(); }}>Skip</button>
    </Sheet>
  );
}
export { openTitle };
