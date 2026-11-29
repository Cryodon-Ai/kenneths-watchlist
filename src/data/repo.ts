import { useSyncExternalStore, useRef } from 'react';
import { db, kvGet, kvSet, type Backup } from './db';
import { DEFAULT_SETTINGS, type Aisle, type CleanupEntry, type DiscoverFeedback, type Fragment, type Rating, type Settings, type Status, type Title } from './model';
import { DedupeIndex, mergeTitle, sameContent } from './merge';
import { runCleanup } from './cleanup';
import { autoFocusTags } from '../engine/taste';
import { applySeedMeta, loadSeedMeta } from './seedMeta';
import { exportV2 } from './exporters';
import type { ParsedImport } from './importers';
import { DEFAULT_AISLES } from './aisles';
import { localId } from './normalize';

export interface State {
  ready: boolean;
  titles: Title[];
  byId: Map<string, Title>;
  aisles: Aisle[];
  fragments: Fragment[];
  feedback: DiscoverFeedback[];
  settings: Settings;
  seenSuggestionKeys: string[];
  cleanupLog: CleanupEntry[];
  undoStack: UndoEntry[];
  toast: { id: number; text: string; undo?: boolean } | null;
  rev: number;
}
interface UndoEntry { label: string; before: Title[]; addedIds: string[]; fragmentsBefore?: Fragment[] }

let state: State = {
  ready: false, titles: [], byId: new Map(), aisles: DEFAULT_AISLES, fragments: [], feedback: [], settings: DEFAULT_SETTINGS,
  seenSuggestionKeys: [], cleanupLog: [], undoStack: [], toast: null, rev: 0,
};
const listeners = new Set<() => void>();
function emit() { state = { ...state, rev: state.rev + 1 }; listeners.forEach((l) => l()); }
function setTitles(titles: Title[]) { state.titles = titles; state.byId = new Map(titles.map((t) => [t.id, t])); }

export const store = {
  get: () => state,
  subscribe: (l: () => void) => { listeners.add(l); return () => listeners.delete(l); },
};
/** Select a slice; re-renders when the selected value changes (shallow for arrays/objects by identity). */
export function useStore<T>(sel: (s: State) => T): T {
  const selRef = useRef(sel); selRef.current = sel;
  return useSyncExternalStore(store.subscribe, () => selRef.current(state), () => selRef.current(state));
}

let toastSeq = 0;
export function toast(text: string, undo = false) {
  state.toast = { id: ++toastSeq, text, undo }; emit();
  const id = toastSeq; setTimeout(() => { if (state.toast?.id === id) { state.toast = null; emit(); } }, undo ? 6000 : 3000);
}

const nowIso = () => new Date().toISOString();

async function persistTitles(changed: Title[], removedIds: string[] = []) {
  await db.transaction('rw', db.titles, async () => {
    if (removedIds.length) await db.titles.bulkDelete(removedIds);
    if (changed.length) await db.titles.bulkPut(changed);
  });
}
async function persistKV() {
  await Promise.all([
    kvSet('aisles', state.aisles), kvSet('fragments', state.fragments), kvSet('feedback', state.feedback),
    kvSet('settings', state.settings), kvSet('seenSuggestionKeys', state.seenSuggestionKeys), kvSet('cleanupLog', state.cleanupLog),
  ]);
}

function enrichLocal(t: Title): Title {
  const tags = autoFocusTags(t);
  const merged = Array.from(new Set([...t.focusTags, ...tags]));
  return merged.length === t.focusTags.length ? t : { ...t, focusTags: merged };
}

// ───────────────────────── init / seed ─────────────────────────
export async function init(opts: { seed?: boolean } = { seed: true }) {
  const [titles, aisles, fragments, feedback, settings, seen, cleanupLog] = await Promise.all([
    db.titles.toArray(), kvGet<Aisle[]>('aisles', []), kvGet<Fragment[]>('fragments', []), kvGet<DiscoverFeedback[]>('feedback', []),
    kvGet<Settings>('settings', DEFAULT_SETTINGS), kvGet<string[]>('seenSuggestionKeys', []), kvGet<CleanupEntry[]>('cleanupLog', []),
  ]);
  setTitles(titles);
  state.aisles = aisles.length ? aisles : DEFAULT_AISLES;
  state.fragments = fragments; state.feedback = feedback; state.settings = { ...DEFAULT_SETTINGS, ...settings };
  state.seenSuggestionKeys = seen; state.cleanupLog = cleanupLog;
  if (!titles.length && opts.seed !== false && !state.settings.firstImportDone) {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}seed/kenneths-watchlist-cleaned.json`);
      if (res.ok) {
        const { parseImport } = await import('./importers');
        const parsed = parseImport(await res.text());
        await commitImport(parsed, 'replace', { silent: true, reason: 'Bundled seed (cleaned data)' });
        state.settings = { ...state.settings, seededFromBundle: true, installedAt: new Date().toISOString() } as Settings;
        await kvSet('settings', state.settings);
      }
    } catch (e) { console.warn('seed failed', e); }
  }
  state.ready = true; emit();
  // Fill posters/overviews from build-time meta for anything missing (cheap, local file)
  void backfillSeedMeta();
}

export async function backfillSeedMeta() {
  const meta = await loadSeedMeta();
  if (!Object.keys(meta).length) return;
  const need = state.titles.filter((t) => !t.posterUrl || !t.overview);
  if (!need.length) return;
  const filled = applySeedMeta(need, meta).map(enrichLocal);
  const changed = filled.filter((t, i) => !sameContent(t, need[i]));
  if (!changed.length) return;
  const map = new Map(changed.map((t) => [t.id, t]));
  setTitles(state.titles.map((t) => map.get(t.id) ?? t)); emit();
  await persistTitles(changed);
}

// ───────────────────────── import ─────────────────────────
export interface ImportPlan {
  counts: { watched: number; upNext: number; suggestions: number; passed: number; unclear: number; people: number };
  added: number; merged: number; skipped: number; result: Title[]; fragments: Fragment[]; aisles: Aisle[];
  cleanup: CleanupEntry | null; format: string;
}

/** Dedupe titles within one incoming list (watched beats upNext beats suggestion beats passed). */
function dedupeList(list: Title[], lastWriteWins = false): Title[] {
  const idx = new DedupeIndex(); const out: Title[] = [];
  for (const t of list) {
    const ex = idx.find(t.title, t.year);
    if (ex) { const m = mergeTitle(ex, t, { lastWriteWins }); const i = out.indexOf(ex); out[i] = m; idx.remove(ex); idx.add(m); }
    else { out.push(t); idx.add(t); }
  }
  return out;
}

export function planImport(parsed: ParsedImport, mode: 'merge' | 'replace'): ImportPlan {
  const isV2 = parsed.format === 'v2';
  let incoming = dedupeList(parsed.titles, isV2);
  let cleanup: CleanupEntry | null = null;
  // §3.4: the cleanup filter runs on every legacy import (idempotent), and on the first import always.
  if (!isV2 || !state.settings.firstImportDone) { const r = runCleanup(incoming); incoming = r.kept; cleanup = r.log; }
  const counts = {
    watched: incoming.filter((t) => t.status === 'watched').length, upNext: incoming.filter((t) => t.status === 'upNext').length,
    suggestions: incoming.filter((t) => t.status === 'suggestion').length, passed: incoming.filter((t) => t.status === 'passed' || t.status === 'dismissed').length,
    unclear: parsed.fragments.filter((f) => f.kind === 'unclear').length, people: parsed.fragments.filter((f) => f.kind === 'person').length,
  };
  let added = 0, merged = 0, skipped = 0; let result: Title[];
  if (mode === 'replace') { result = incoming; added = incoming.length; }
  else {
    const idx = new DedupeIndex(state.titles); const byId = new Map(state.titles.map((t) => [t.id, t]));
    for (const t of incoming) {
      const ex = idx.find(t.title, t.year);
      if (!ex) { byId.set(t.id, t); idx.add(t); added++; continue; }
      const m = mergeTitle(ex, t, { lastWriteWins: isV2 });
      if (sameContent(m, ex)) skipped++; else { merged++; byId.set(ex.id, m); idx.remove(ex); idx.add(m); }
    }
    result = [...byId.values()];
  }
  const fr = new Map((mode === 'merge' ? state.fragments : []).map((f) => [f.text.toLowerCase(), f]));
  for (const f of parsed.fragments) if (!fr.has(f.text.toLowerCase())) fr.set(f.text.toLowerCase(), f);
  const aisles = mode === 'replace' && parsed.aisles.length ? parsed.aisles : mergeAisles(state.aisles, parsed.aisles);
  return { counts, added, merged, skipped, result, fragments: [...fr.values()], aisles, cleanup, format: parsed.format };
}
function mergeAisles(a: Aisle[], b: Aisle[]): Aisle[] {
  const out = [...a];
  for (const x of b) if (!out.some((y) => y.id === x.id || y.name === x.name)) out.push({ ...x, order: out.length });
  return out;
}

export async function commitImport(parsed: ParsedImport, mode: 'merge' | 'replace', opts: { silent?: boolean; reason?: string } = {}) {
  if (state.titles.length) await backup(opts.reason ?? `Before ${mode} import`);
  const plan = planImport(parsed, mode);
  const meta = await loadSeedMeta();
  const result = applySeedMeta(plan.result, meta).map(enrichLocal);
  await db.titles.clear();
  await db.titles.bulkPut(result);
  setTitles(result);
  state.fragments = plan.fragments; state.aisles = plan.aisles;
  if (parsed.format === 'v2') {
    if (parsed.feedback?.length) state.feedback = mode === 'replace' ? parsed.feedback : [...state.feedback, ...parsed.feedback];
    if (parsed.seenSuggestionKeys?.length) state.seenSuggestionKeys = Array.from(new Set([...(mode === 'replace' ? [] : state.seenSuggestionKeys), ...parsed.seenSuggestionKeys]));
    if (parsed.cleanupLog?.length && mode === 'replace') state.cleanupLog = parsed.cleanupLog;
    if (parsed.settings && mode === 'replace') { const { tmdbKey: _a, geminiKey: _b, ...rest } = parsed.settings; state.settings = { ...state.settings, ...rest }; }
  }
  if (plan.cleanup) state.cleanupLog = [...state.cleanupLog, plan.cleanup].slice(-20);
  state.settings = { ...state.settings, firstImportDone: true };
  state.undoStack = [];
  await persistKV(); emit();
  if (!opts.silent) toast(`Imported: ${plan.added} added · ${plan.merged} merged · ${plan.skipped} unchanged`);
  return plan;
}

// ───────────────────────── backups ─────────────────────────
export function snapshot() { return exportV2(state); }
export async function backup(reason: string) {
  const data = snapshot();
  const c = countByStatus();
  await db.backups.add({ at: nowIso(), reason, counts: `${c.watched} watched · ${c.upNext} up next · ${c.suggestion} suggestions`, data: JSON.stringify(data) });
  const all = await db.backups.orderBy('at').toArray();
  if (all.length > 5) await db.backups.bulkDelete(all.slice(0, all.length - 5).map((b) => b.id!));
}
export async function listBackups(): Promise<Backup[]> { return (await db.backups.orderBy('at').reverse().toArray()); }
export async function restoreBackup(id: number) {
  const b = await db.backups.get(id); if (!b) return;
  const { parseImport } = await import('./importers');
  await commitImport(parseImport(b.data), 'replace', { reason: 'Before restoring a backup' });
  toast('Backup restored');
}
export function countByStatus() {
  const c: Record<Status, number> = { watched: 0, upNext: 0, suggestion: 0, passed: 0, dismissed: 0 };
  for (const t of state.titles) c[t.status]++;
  return c;
}

// ───────────────────────── mutations ─────────────────────────
function pushUndo(e: UndoEntry) { state.undoStack = [...state.undoStack, e].slice(-30); }

export async function updateTitles(patches: { id: string; patch: Partial<Title> }[], label?: string) {
  const before: Title[] = []; const changed: Title[] = [];
  for (const { id, patch } of patches) {
    const t = state.byId.get(id); if (!t) continue;
    before.push(t);
    changed.push(enrichLocal({ ...t, ...patch, updatedAt: nowIso() }));
  }
  if (!changed.length) return;
  const map = new Map(changed.map((t) => [t.id, t]));
  setTitles(state.titles.map((t) => map.get(t.id) ?? t));
  if (label) pushUndo({ label, before, addedIds: [] });
  emit(); await persistTitles(changed);
}
export const updateTitle = (id: string, patch: Partial<Title>, label?: string) => updateTitles([{ id, patch }], label);
export const setStatus = (id: string, status: Status, label = 'Status change') => updateTitle(id, { status }, label);
export const rate = (id: string, rating: Rating) => updateTitle(id, { rating, askRating: false }, 'Rating');

/** Add (or merge) titles. Returns the stored ids. */
export async function addTitles(list: Title[], label = 'Add'): Promise<string[]> {
  const idx = new DedupeIndex(state.titles); const before: Title[] = []; const addedIds: string[] = []; const changed: Title[] = []; const ids: string[] = [];
  for (let t of list) {
    t = enrichLocal({ ...t, id: t.id || localId(t.title, t.year), updatedAt: nowIso() });
    const ex = idx.find(t.title, t.year);
    if (ex) {
      // explicit adds move status forward (e.g. suggestion -> upNext) but never downgrade watched
      const m = mergeTitle(ex, t);
      if (t.status === 'upNext' && ex.status !== 'watched') m.status = 'upNext';
      if (t.status === 'watched') m.status = 'watched';
      before.push(ex); changed.push(m); ids.push(ex.id); idx.remove(ex); idx.add(m);
    } else {
      while (state.byId.has(t.id) || changed.some((c) => c.id === t.id)) t = { ...t, id: t.id + '-x' };
      addedIds.push(t.id); changed.push(t); ids.push(t.id); idx.add(t);
    }
  }
  const map = new Map(changed.map((t) => [t.id, t]));
  const next = state.titles.map((t) => map.get(t.id) ?? t);
  for (const t of changed) if (!state.byId.has(t.id)) next.push(t);
  setTitles(next);
  pushUndo({ label, before, addedIds });
  emit(); await persistTitles(changed);
  void backfillSeedMeta();
  return ids;
}

export async function deleteTitles(ids: string[], label = 'Delete') {
  const before = ids.map((id) => state.byId.get(id)).filter(Boolean) as Title[];
  setTitles(state.titles.filter((t) => !ids.includes(t.id)));
  pushUndo({ label, before, addedIds: [] });
  emit(); await persistTitles([], ids);
  toast(`${label}: ${before.length === 1 ? before[0].title : before.length + ' titles'}`, true);
}

export async function undo(): Promise<string | null> {
  const e = state.undoStack[state.undoStack.length - 1]; if (!e) return null;
  state.undoStack = state.undoStack.slice(0, -1);
  const restore = new Map(e.before.map((t) => [t.id, t]));
  let next = state.titles.filter((t) => !e.addedIds.includes(t.id)).map((t) => restore.get(t.id) ?? t);
  for (const t of e.before) if (!next.some((x) => x.id === t.id)) next = [...next, t];
  setTitles(next);
  if (e.fragmentsBefore) state.fragments = e.fragmentsBefore;
  emit();
  await persistTitles(e.before, e.addedIds);
  if (e.fragmentsBefore) await kvSet('fragments', state.fragments);
  toast(`Undid: ${e.label}`);
  return e.label;
}

// ───────────────────────── settings, feedback, misc ─────────────────────────
export async function setSettings(patch: Partial<Settings>) { state.settings = { ...state.settings, ...patch }; emit(); await kvSet('settings', state.settings); }
export async function addFeedback(f: DiscoverFeedback) { state.feedback = [...state.feedback, f]; emit(); await kvSet('feedback', state.feedback); }
export async function resetLearning() { state.feedback = []; emit(); await kvSet('feedback', []); }
export async function markSuggestionsSeen(keys: string[]) {
  state.seenSuggestionKeys = Array.from(new Set([...state.seenSuggestionKeys, ...keys])); await kvSet('seenSuggestionKeys', state.seenSuggestionKeys);
}
export async function resetSeenSuggestions() { state.seenSuggestionKeys = []; emit(); await kvSet('seenSuggestionKeys', []); }
export async function setFragments(fr: Fragment[], label?: string) {
  if (label) pushUndo({ label, before: [], addedIds: [], fragmentsBefore: state.fragments });
  state.fragments = fr; emit(); await kvSet('fragments', fr);
}
export async function setAisles(a: Aisle[]) { state.aisles = a.map((x, i) => ({ ...x, order: i })); emit(); await kvSet('aisles', state.aisles); }
export async function wipeAll() {
  await backup('Before wipe');
  await db.titles.clear();
  setTitles([]); state.fragments = []; state.feedback = []; state.seenSuggestionKeys = []; state.cleanupLog = [];
  state.settings = { ...state.settings, firstImportDone: true };
  await persistKV(); emit();
}
