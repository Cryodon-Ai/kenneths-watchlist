import { useEffect, useRef, useState } from 'react';
import { TopBar, Seg, Progress } from '../../components/common';
import { backup, commitImport, countByStatus, listBackups, planImport, resetLearning, resetSeenSuggestions, restoreBackup, setSettings, snapshot, store, toast, updateTitles, useStore, wipeAll, type ImportPlan } from '../../data/repo';
import { parseImport, type ParsedImport } from '../../data/importers';
import { exportLegacyV1 } from '../../data/exporters';
import type { Backup } from '../../data/db';
import { testTmdbKey } from '../../services/tmdb';
import { gemini } from '../../services/ai/client';
import { fetchMetadata } from '../../services/enrich';
import { sleep } from '../../services/queue';

function download(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) { void navigator.share({ files: [file], title: name }).catch(() => {}); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const today = () => new Date().toISOString().slice(0, 10);
export function exportNow() { download(`kenneths-watchlist-${today()}.json`, snapshot()); void setSettings({ lastExportAt: new Date().toISOString() }); }

export function Settings() {
  const s = useStore((x) => x.settings); const feedback = useStore((x) => x.feedback); const cleanupLog = useStore((x) => x.cleanupLog);
  useStore((x) => x.rev);
  const [tm, setTm] = useState(s.tmdbKey ?? ''); const [gk, setGk] = useState(s.geminiKey ?? '');
  const [backups, setBackups] = useState<Backup[]>([]);
  const [plan, setPlan] = useState<{ parsed: ParsedImport; mode: 'merge' | 'replace'; plan: ImportPlan } | null>(null);
  const [err, setErr] = useState(''); const [paste, setPaste] = useState(''); const [confirm, setConfirm] = useState('');
  const [posterJob, setPosterJob] = useState<{ done: number; total: number } | null>(null); const stopJob = useRef(false);
  useEffect(() => { void listBackups().then(setBackups); }, [cleanupLog.length]);
  const c = countByStatus();

  const loadImport = (text: string, mode: 'merge' | 'replace' = 'merge') => {
    setErr('');
    try { const parsed = parseImport(text); setPlan({ parsed, mode, plan: planImport(parsed, mode) }); }
    catch (e) { setErr((e as Error).message); setPlan(null); }
  };
  const posterAll = async () => {
    stopJob.current = false;
    const todo = store.get().titles.filter((t) => (!t.posterUrl || t.posterSource === 'generated') && !t.enrichedAt);
    setPosterJob({ done: 0, total: todo.length });
    for (let i = 0; i < todo.length && !stopJob.current; i += 4) {
      const chunk = todo.slice(i, i + 4);
      const patches = await Promise.all(chunk.map(async (t) => ({ id: t.id, patch: await fetchMetadata(t).catch(() => ({ enrichedAt: new Date().toISOString() })) })));
      await updateTitles(patches.map((p) => ({ id: p.id, patch: Object.fromEntries(Object.entries(p.patch).filter(([k]) => k !== '_similar')) })));
      setPosterJob({ done: Math.min(i + 4, todo.length), total: todo.length }); await sleep(100);
    }
    toast('Poster job finished'); setPosterJob(null);
  };
  const learned = Object.entries(feedback.reduce<Record<string, number>>((m, f) => { const d = f.action === 'notForMe' ? -1 : f.action === 'moreLikeThis' ? 1 : f.action === 'added' ? 0.5 : 0; for (const k of f.focusTags ?? []) m[k] = (m[k] ?? 0) + d; return m; }, {}));
  const withPoster = store.get().titles.filter((t) => t.status === 'watched' && t.posterUrl).length;

  return (
    <div className="wide">
      <TopBar back title="⚙️ SETTINGS" />
      <div className="stack" style={{ marginTop: 12 }}>
        <section className="card stack">
          <h3 style={{ margin: 0 }}>💾 Your data</h3>
          <div className="muted small">{c.watched.toLocaleString()} watched · {c.upNext} up next · {c.suggestion.toLocaleString()} suggestions · {c.passed + c.dismissed} passed. Stored only on this device (IndexedDB).{s.lastExportAt ? ` Last export ${new Date(s.lastExportAt).toLocaleDateString()}.` : ' Never exported yet.'}</div>
          <div className="grid2"><button className="btn primary" onClick={exportNow}>⬆ Export JSON</button>
            <label className="btn" style={{ position: 'relative' }}>⬇ Import JSON<input type="file" accept=".json,application/json,text/plain" style={{ position: 'absolute', inset: 0, opacity: 0 }} aria-label="Import JSON file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) loadImport(await f.text()); e.target.value = ''; }} /></label></div>
          <details><summary className="small" style={{ minHeight: 44, display: 'flex', alignItems: 'center' }}>Paste JSON or old SNAPSHOT text instead</summary>
            <textarea className="textarea" style={{ minHeight: 120 }} value={paste} onChange={(e) => setPaste(e.target.value)} aria-label="Paste export" /><button className="btn sm" onClick={() => loadImport(paste)}>Preview import</button></details>
          {err && <div className="banner" style={{ borderColor: 'var(--danger)' }}>⚠️ {err}</div>}
          {plan && (
            <div className="card stack" data-testid="import-preview">
              <strong>Import preview ({plan.plan.format})</strong>
              <div>{plan.plan.counts.watched.toLocaleString()} watched · {plan.plan.counts.upNext} up next · {plan.plan.counts.suggestions.toLocaleString()} suggestions · {plan.plan.counts.unclear} fragments · {plan.plan.counts.people} people notes</div>
              <Seg label="Import mode" value={plan.mode} onChange={(m) => setPlan({ ...plan, mode: m, plan: planImport(plan.parsed, m) })} options={[['merge', 'Merge'], ['replace', 'Replace all']]} />
              <div className="muted small">{plan.mode === 'merge' ? `${plan.plan.added} new · ${plan.plan.merged} merged · ${plan.plan.skipped} unchanged` : 'Replaces everything on this device'}. A backup is saved first.</div>
              {plan.plan.cleanup && (plan.plan.cleanup.removed.length > 0 || plan.plan.cleanup.borderline.length > 0) && <div className="small">Cleanup will remove {plan.plan.cleanup.removed.length}: {plan.plan.cleanup.removed.slice(0, 8).join(', ')}{plan.plan.cleanup.borderline.length ? ` · Borderline (kept, review): ${plan.plan.cleanup.borderline.join(', ')}` : ''}</div>}
              <div className="row"><button className="btn primary" onClick={async () => { await commitImport(plan.parsed, plan.mode); setPlan(null); setPaste(''); }}>Import</button><button className="btn ghost" onClick={() => setPlan(null)}>Cancel</button></div>
            </div>
          )}
          <button className="btn sm" onClick={() => download(`kenneths-watchlist-legacy-${today()}.json`, exportLegacyV1(store.get()))}>Export for the old app (legacy v1)</button>
          <p className="muted small" style={{ margin: 0 }}>Moving between iPhone and Chromebook: Export here (share sheet → AirDrop / Messages / Drive), then Import → Merge on the other device. Newest edit wins per title.</p>
        </section>

        <section className="card stack">
          <h3 style={{ margin: 0 }}>🔑 Free keys (optional)</h3>
          <p className="muted small" style={{ margin: 0 }}>Everything works without keys. Keys stay on this device and are never exported.</p>
          <label className="field">TMDB API key or read token — posters, cast, similar titles, coming soon
            <input className="input" value={tm} onChange={(e) => setTm(e.target.value)} placeholder="Paste TMDB key" autoComplete="off" /></label>
          <div className="muted small">Free: themoviedb.org → sign up → Settings → API → “Create” → copy the API Key. <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">Open TMDB</a></div>
          <div className="row"><button className="btn sm primary" onClick={async () => { await setSettings({ tmdbKey: tm.trim() || undefined }); toast(tm ? ((await testTmdbKey()) ? 'TMDB key works ✓' : 'TMDB key failed ✗') : 'TMDB key removed'); }}>Save & test</button></div>
          <label className="field">Google Gemini key — AI Discover, Hunt, Fill, Bulk classify
            <input className="input" value={gk} onChange={(e) => setGk(e.target.value)} placeholder="Paste Gemini key" autoComplete="off" /></label>
          <div className="muted small">Free, no card needed: <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a> → Create API key.</div>
          <label className="field">Model<input className="input" value={s.geminiModel} onChange={(e) => void setSettings({ geminiModel: e.target.value })} /></label>
          <div className="row"><button className="btn sm primary" onClick={async () => { await setSettings({ geminiKey: gk.trim() || undefined }); if (!gk) return toast('Gemini key removed'); try { const r = await gemini.complete('Reply with the single word OK.'); toast(r ? 'Gemini key works ✓' : 'No reply'); } catch (e) { toast(`Gemini failed: ${(e as Error).message.slice(0, 80)}`); } }}>Save & test</button></div>
        </section>

        <section className="card stack">
          <h3 style={{ margin: 0 }}>🎛️ Discover</h3>
          <label className="field">Focus weight: {Math.round(s.focusWeight * 100)}% from your 4 focus genres<input type="range" min={0} max={1} step={0.05} value={s.focusWeight} onChange={(e) => void setSettings({ focusWeight: Number(e.target.value) })} /></label>
          <label className="field">Picks per tap: {s.discoverCount}<input type="range" min={5} max={10} step={1} value={s.discoverCount} onChange={(e) => void setSettings({ discoverCount: Number(e.target.value) })} /></label>
          <label className="check"><input type="checkbox" checked={s.hideReality} onChange={(e) => void setSettings({ hideReality: e.target.checked })} /> Hide all reality TV from Discover</label>
          <label className="field">Region (where-to-watch)<input className="input" value={s.region} maxLength={2} onChange={(e) => void setSettings({ region: e.target.value.toUpperCase() })} /></label>
          <div><strong className="small">What Discover has learned</strong>
            <div className="muted small">{feedback.length} reactions. {learned.length ? learned.map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v.toFixed(1)}`).join(' · ') : 'Nothing yet: tap Nope / More on suggestions.'}</div>
            <div className="row" style={{ marginTop: 6, flexWrap: "wrap" }}><button className="btn sm" onClick={() => void resetLearning()}>Reset learning</button><button className="btn sm" onClick={() => void resetSeenSuggestions()}>Let Discover repeat old picks</button></div></div>
        </section>

        <section className="card stack">
          <h3 style={{ margin: 0 }}>🎨 Look</h3>
          <Seg label="Theme" value={s.theme} onChange={(v) => void setSettings({ theme: v })} options={[['dark', 'Dark'], ['light', 'Light'], ['system', 'System']]} />
        </section>

        <section className="card stack">
          <h3 style={{ margin: 0 }}>🖼️ Posters</h3>
          <div className="muted small">{withPoster.toLocaleString()} / {c.watched.toLocaleString()} watched titles have a real poster; the rest get a generated cover.</div>
          {posterJob ? <><Progress value={posterJob.done} max={posterJob.total} /><div className="row"><span className="muted small">{posterJob.done} / {posterJob.total}</span><span className="spacer" /><button className="btn sm" onClick={() => { stopJob.current = true; }}>Pause</button></div></>
            : <button className="btn sm" onClick={posterAll}>Get all posters & details (background)</button>}
          <button className="btn sm ghost" onClick={async () => { const k = await caches.keys(); await Promise.all(k.filter((x) => x === 'posters').map((x) => caches.delete(x))); toast('Poster cache cleared'); }}>Clear poster cache</button>
        </section>

        <section className="card stack">
          <h3 style={{ margin: 0 }}>🗂️ Backups</h3>
          <div className="muted small">Saved automatically before every import, restore or wipe (last 5).</div>
          {backups.map((b) => <div key={b.id} className="row small"><span style={{ flex: 1 }}>{new Date(b.at).toLocaleString()} · {b.reason}<div className="muted">{b.counts}</div></span><button className="btn sm" onClick={() => void restoreBackup(b.id!)}>Restore</button></div>)}
          <button className="btn sm" onClick={async () => { await backup('Manual backup'); setBackups(await listBackups()); toast('Backup saved'); }}>Back up now</button>
        </section>

        <section className="card stack">
          <h3 style={{ margin: 0 }}>🧹 Cleanup report</h3>
          {cleanupLog.length === 0 && <div className="muted small">No cleanup runs yet.</div>}
          {cleanupLog.slice().reverse().map((l, i) => <div key={i} className="small"><strong>{new Date(l.at).toLocaleString()}</strong>: removed {l.removed.length}{l.removed.length ? ` (${l.removed.join(', ')})` : ''}; refs stripped {l.strippedRefs.length}; orphans dropped {l.droppedOrphans.length}{l.borderline.length ? `; borderline kept: ${l.borderline.join(', ')}` : ''}</div>)}
          <div className="muted small">The bundled list was pre-cleaned on 2026-11-29: all Love Island versions, Love Is Blind, Too Hot to Handle, Married at First Sight, FBoy Island, Perfect Match, The Ultimatum, Dating Around and similar shows, plus Geordie Shore, Buckhead Shore, Married to Medicine, Real Housewives (BH, NJ), Maury, Hustlers and the Ocean's movies. Dating shows are blocked from every future suggestion.</div>
        </section>

        <section className="card stack" style={{ borderColor: 'var(--danger)' }}>
          <h3 style={{ margin: 0 }}>⚠️ Danger zone</h3>
          <input className="input" placeholder='Type DELETE to wipe everything' value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <button className="btn danger" disabled={confirm !== 'DELETE'} onClick={async () => { await wipeAll(); setConfirm(''); toast('Wiped. A backup was saved first.'); }}>Wipe all data</button>
        </section>
        <p className="muted small" style={{ textAlign: 'center' }}>Privacy: no account, no server. Keys and data never leave this device except calls you trigger to TMDB, TVmaze, Wikipedia or Gemini.</p>
      </div>
    </div>
  );
}
