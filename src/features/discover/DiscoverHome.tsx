import { useEffect, useMemo, useRef, useState } from 'react';
import { TopBar, useScrollEl } from '../../components/common';
import { SuggestionCard } from '../../components/cards/SuggestionCard';
import { PosterRow } from '../../components/cards/TitleCard';
import { discover, syncSuggestionPool, type Suggestion } from '../../engine/discover';
import { store, toast, useStore, resetSeenSuggestions } from '../../data/repo';
import { FOCUS_LABEL, FOCUS_TAGS, type FocusTag, type Title } from '../../data/model';
import { uiStore } from '../../ui';
import { go } from '../../hooks/useRoute';
import { candidatePool } from '../../engine/candidates';
import { DedupeIndex } from '../../data/merge';
import { hasAi } from '../../services/ai/client';
import { hasTmdb } from '../../services/tmdb';
import { comingSoon, daysUntil, type Upcoming } from '../../engine/comingSoon';

let lastBatch: Suggestion[] = []; let lastLabel = '';
const FOCUS_ICON: Record<FocusTag, string> = { 'dirty-cop': '🚔', 'gangster-crime': '🎩', gambling: '🎰', 'time-travel': '⏳' };
const FOCUS_SEED: Record<FocusTag, string> = { 'dirty-cop': 'Training Day', 'gangster-crime': 'Goodfellas', gambling: 'Rounders', 'time-travel': 'Tenet' };

export function DiscoverHome() {
  const [batch, setBatch] = useState<Suggestion[]>(lastBatch); const [label, setLabel] = useState(lastLabel);
  const [busy, setBusy] = useState(false); const [focus, setFocus] = useState<FocusTag | null>(null);
  const titles = useStore((s) => s.titles); const settings = useStore((s) => s.settings);
  const scroll = useScrollEl(); const listRef = useRef<HTMLDivElement>(null);
  const [upcoming, setUpcoming] = useState<Upcoming[] | null>(null);

  const run = async (opts: { moreLike?: Title; focus?: FocusTag | null } = {}) => {
    setBusy(true);
    try {
      const b = await discover({ moreLike: opts.moreLike ?? null, focus: opts.focus ?? focus });
      lastBatch = b; setBatch(b);
      lastLabel = opts.moreLike ? `More like ${opts.moreLike.title}` : (opts.focus ?? focus) ? `${FOCUS_LABEL[(opts.focus ?? focus)!]} picks` : 'Fresh picks for you';
      setLabel(lastLabel);
      if (!b.length) toast("You've seen every suggestion in the pool. Add a key in Settings for more, or reset what Discover has shown.");
      requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } finally { setBusy(false); }
  };

  // Keyboard: d runs Discover
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'd' && !(e.target as HTMLElement).closest('input,textarea,select')) void run(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  // Pull to refresh on the main scroller
  useEffect(() => {
    const el = scroll.current; if (!el) return; let y0: number | null = null;
    const s = (e: TouchEvent) => { y0 = el.scrollTop <= 0 ? e.touches[0].clientY : null; };
    const end = (e: TouchEvent) => { if (y0 != null && e.changedTouches[0].clientY - y0 > 120) void run(); y0 = null; };
    el.addEventListener('touchstart', s, { passive: true }); el.addEventListener('touchend', end);
    return () => { el.removeEventListener('touchstart', s); el.removeEventListener('touchend', end); };
  });
  // Daily pool sync when online and a key exists
  useEffect(() => {
    const last = settings.lastPoolSyncAt ? Date.parse(settings.lastPoolSyncAt) : 0;
    if (navigator.onLine && (hasTmdb() || hasAi()) && Date.now() - last > 86400000) void syncSuggestionPool().then((n) => n && toast(`${n} new suggestions synced in`));
    void comingSoon().then(setUpcoming).catch(() => setUpcoming([]));
  }, []); // eslint-disable-line

  const rows = useMemo(() => {
    const onList = new DedupeIndex(titles.filter((t) => t.status !== 'suggestion'));
    const pool = candidatePool(titles).filter((t) => !onList.find(t.title, t.year));
    const pick = (f: (t: Title) => boolean) => pool.filter(f).sort((a, b) => (b.why ? 1 : 0) - (a.why ? 1 : 0) || b.becauseYouLiked.length - a.becauseYouLiked.length).slice(0, 14);
    return [...FOCUS_TAGS.map((f) => ({ key: f, title: `${FOCUS_ICON[f]} Because you loved ${FOCUS_SEED[f]}`, items: pick((t) => t.focusTags.includes(f)) })),
      { key: 'wild', title: '🃏 Wildcards', items: pick((t) => !t.focusTags.length && t.becauseYouLiked.length > 1).sort(() => Math.random() - 0.5).slice(0, 14) }];
  }, [titles]);
  const watched = titles.filter((t) => t.status === 'watched'); const rated = watched.filter((t) => t.rating).length;
  const upNext = titles.filter((t) => t.status === 'upNext').length;

  return (
    <div className="wide">
      <TopBar title={<>KENNETH'S <span className="neon">WATCHLIST</span></>} right={<button className="btn icon ghost" aria-label="Settings" onClick={() => go('more/settings')}>⚙️</button>} />
      <div style={{ height: 12 }} />
      <button className="hero-btn" onClick={() => run()} disabled={busy} aria-label="Suggest more">{busy ? '⏳ FINDING PICKS…' : '✨ SUGGEST MORE'}</button>
      <div className="chips" style={{ marginTop: 10 }} aria-label="Discover focus">
        <button className="chip" aria-pressed={!focus} onClick={() => setFocus(null)}>Mix</button>
        {FOCUS_TAGS.map((f) => <button key={f} className="chip" aria-pressed={focus === f} onClick={() => { setFocus(f); void run({ focus: f }); }}>{FOCUS_ICON[f]} {FOCUS_LABEL[f]}</button>)}
      </div>
      <div className="grid2" style={{ marginTop: 6 }}>
        <button className="btn block" style={{ minHeight: 56 }} onClick={() => uiStore.set({ random5: true })}>🎲 Random 5</button>
        <button className="btn block" style={{ minHeight: 56 }} onClick={() => go('more/tonight')}>🌙 Tonight</button>
      </div>
      {!hasAi() && !hasTmdb() && <p className="muted small" style={{ margin: '8px 2px 0' }}>Running with no keys: picks come from your {titles.filter((t) => t.status === 'suggestion').length.toLocaleString()} saved suggestions plus a built-in crime / gambling / time-travel catalog. Add free keys in <a href="#/more/settings">Settings</a> to pull in brand-new titles.</p>}

      {batch.length > 0 && (
        <section className="section" ref={listRef} aria-label="Suggestions">
          <div className="section-h"><h2>{label}</h2><button className="btn sm ghost" onClick={() => { lastBatch = []; setBatch([]); }}>Clear</button></div>
          <div className="stack" data-testid="discover-results">{batch.map((s) => <SuggestionCard key={s.id + s.title} s={s} onMoreLike={(t) => run({ moreLike: t })} />)}</div>
          <button className="btn block" style={{ marginTop: 12 }} onClick={() => run()}>Load 8 more</button>
        </section>
      )}
      {batch.length === 0 && store.get().seenSuggestionKeys.length > 1200 && <div className="banner">Discover has shown you most of the pool. <button className="btn sm" onClick={() => void resetSeenSuggestions()}>Reset</button></div>}

      <div className="grid2 section">
        <button className="card" style={{ textAlign: 'left', minHeight: 96 }} onClick={() => go('more/rate')}>
          <div style={{ fontSize: 26 }}>⚡</div><strong>Rate deck</strong>
          <div className="muted small">{rated.toLocaleString()} / {watched.length.toLocaleString()} rated</div>
        </button>
        <button className="card" style={{ textAlign: 'left', minHeight: 96 }} onClick={() => go('upnext')}>
          <div style={{ fontSize: 26 }}>🍿</div><strong>Up Next</strong><div className="muted small">{upNext} queued</div>
        </button>
      </div>
      {watched.length - rated > 0 && rated < 200 && <div className="banner">⭐ Rate {Math.max(20 - (rated % 20), 1)} more to sharpen suggestions. <span className="spacer" /><button className="btn sm" onClick={() => go('more/rate')}>Rate</button></div>}

      {upcoming && upcoming.length > 0 && (
        <section className="section">
          <div className="section-h"><h2>📅 Coming soon</h2><a href="#/more/coming" className="sub">See all</a></div>
          <PosterRow titles={upcoming.slice(0, 12).map((u) => ({ ...u.title, network: daysUntil(u.date) }))} />
        </section>
      )}
      {rows.map((r) => r.items.length > 0 && (
        <section className="section" key={r.key}>
          <div className="section-h"><h2>{r.title}</h2></div>
          <PosterRow titles={r.items} eager={r.key === 'dirty-cop'} />
        </section>
      ))}
    </div>
  );
}
