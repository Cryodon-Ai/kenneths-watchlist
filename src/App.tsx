import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { init, store, useStore, setSettings } from './data/repo';
import { useRoute, go } from './hooks/useRoute';
import { useKeyboardOpen } from './hooks/useKeyboardOpen';
import { ScrollCtx, Toast } from './components/common';
import { TitleDetailHost } from './components/detail/TitleDetail';
import { useUI, uiStore } from './ui';
import { DiscoverHome } from './features/discover/DiscoverHome';

const ShelvesScreen = lazy(() => import('./features/shelves/ShelvesScreen').then((m) => ({ default: m.ShelvesScreen })));
const HuntScreen = lazy(() => import('./features/hunt/HuntScreen').then((m) => ({ default: m.HuntScreen })));
const UpNextScreen = lazy(() => import('./features/upnext/UpNextScreen').then((m) => ({ default: m.UpNextScreen })));
const MoreScreen = lazy(() => import('./features/more/MoreScreen').then((m) => ({ default: m.MoreScreen })));
const TonightPicker = lazy(() => import('./features/tonight/TonightPicker').then((m) => ({ default: m.TonightPicker })));
const RateDeck = lazy(() => import('./features/rate/RateDeck').then((m) => ({ default: m.RateDeck })));
const ComingSoon = lazy(() => import('./features/upcoming/ComingSoon').then((m) => ({ default: m.ComingSoon })));
const SuggestionsScreen = lazy(() => import('./features/suggestions/SuggestionsScreen').then((m) => ({ default: m.SuggestionsScreen })));
const PassedScreen = lazy(() => import('./features/suggestions/SuggestionsScreen').then((m) => ({ default: m.PassedScreen })));
const BulkImport = lazy(() => import('./features/import/BulkImport').then((m) => ({ default: m.BulkImport })));
const FragmentsScreen = lazy(() => import('./features/fragments/FragmentsScreen').then((m) => ({ default: m.FragmentsScreen })));
const PeopleScreen = lazy(() => import('./features/fragments/FragmentsScreen').then((m) => ({ default: m.PeopleScreen })));
const PersonScreen = lazy(() => import('./features/hunt/PersonScreen').then((m) => ({ default: m.PersonScreen })));
const Settings = lazy(() => import('./features/settings/Settings').then((m) => ({ default: m.Settings })));
const Stats = lazy(() => import('./features/stats/Stats').then((m) => ({ default: m.Stats })));
const Random5Modal = lazy(() => import('./features/discover/Random5Modal').then((m) => ({ default: m.Random5Modal })));

const TABS: [string, string, string][] = [['discover', '✨', 'Discover'], ['shelves', '📼', 'Shelves'], ['hunt', '🔎', 'Hunt'], ['upnext', '🍿', 'Up Next'], ['more', '☰', 'More']];

export function App() {
  const ready = useStore((s) => s.ready); const theme = useStore((s) => s.settings.theme);
  const route = useRoute(); const kb = useKeyboardOpen(); const { random5 } = useUI();
  const mainRef = useRef<HTMLElement | null>(null);
  useEffect(() => { void init(); }, []);
  useEffect(() => {
    const apply = () => { const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches); document.documentElement.dataset.theme = dark ? 'dark' : 'light'; document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0b0b10' : '#f6f4ef'); };
    apply(); const mq = matchMedia('(prefers-color-scheme: dark)'); mq.addEventListener('change', apply); return () => mq.removeEventListener('change', apply);
  }, [theme]);
  useEffect(() => { mainRef.current?.scrollTo(0, 0); }, [route.join('/')]);
  // Global shortcuts: r = rate deck, / = hunt
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select') || e.metaKey || e.ctrlKey) return;
      if (e.key === 'r' && route[0] !== 'more') go('more/rate');
      if (e.key === '/' && route[0] !== 'hunt') { e.preventDefault(); go('hunt'); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [route]);
  // On open: ask "How was it?" for a Tonight pick
  useEffect(() => { if (!ready) return; const t = store.get().titles.find((x) => x.askRating); if (t) setTimeout(() => uiStore.set({ rateFor: t }), 800); }, [ready]);

  const tab = route[0];
  let screen: React.ReactNode;
  if (tab === 'shelves') screen = <ShelvesScreen />;
  else if (tab === 'hunt') screen = <HuntScreen />;
  else if (tab === 'upnext') screen = <UpNextScreen />;
  else if (tab === 'more') {
    const sub = route[1];
    screen = sub === 'tonight' ? <TonightPicker /> : sub === 'rate' ? <RateDeck /> : sub === 'coming' ? <ComingSoon /> : sub === 'suggestions' ? <SuggestionsScreen />
      : sub === 'import' ? <BulkImport /> : sub === 'fragments' ? <FragmentsScreen /> : sub === 'people' ? <PeopleScreen /> : sub === 'person' ? <PersonScreen name={route[2] ?? ''} />
      : sub === 'settings' ? <Settings /> : sub === 'stats' ? <Stats /> : sub === 'passed' ? <PassedScreen /> : <MoreScreen />;
  } else screen = <DiscoverHome />;

  return (
    <ScrollCtx.Provider value={mainRef}>
      <div className={`app ${kb ? 'kb-open' : ''}`}>
        <main className="main" ref={mainRef as any} id="main">
          {!ready ? <Splash /> : <Suspense fallback={<div className="empty">Loading…</div>}>{screen}</Suspense>}
          {ready && <Reminders />}
        </main>
        <nav className="tabbar" aria-label="Main">
          {TABS.map(([id, ico, label]) => <button key={id} className="tab" aria-current={tab === id || (id === 'discover' && !TABS.some((t) => t[0] === tab)) ? 'page' : undefined} onClick={() => go(id)}><span className="ico" aria-hidden>{ico}</span>{label}</button>)}
        </nav>
        <TitleDetailHost />
        {random5 && <Suspense fallback={null}><Random5Modal /></Suspense>}
        <Toast />
      </div>
    </ScrollCtx.Provider>
  );
}
function Splash() {
  return <div className="empty" style={{ paddingTop: '30dvh' }}><div style={{ font: '400 44px/1 var(--font-display)', letterSpacing: '.05em' }}>KENNETH'S <span style={{ color: 'var(--accent)' }}>WATCHLIST</span></div><p>Loading your shelves…</p></div>;
}
/** iOS "Add to Home Screen" coach mark, welcome note, and weekly backup reminder. */
function Reminders() {
  const s = useStore((x) => x.settings);
  const [hide, setHide] = useState(false);
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !(navigator as any).standalone && !matchMedia('(display-mode: standalone)').matches;
  const weekAgo = Date.now() - 7 * 86400000;
  const lastSafe = s.lastExportAt ? Date.parse(s.lastExportAt) : s.installedAt ? Date.parse(s.installedAt) : Date.now();
  const needBackup = s.firstImportDone && s.welcomeSeen && lastSafe < weekAgo && !sessionStorage.getItem('wl.backupNag');
  if (hide) return null;
  if (!s.welcomeSeen) return (
    <div className="coach card" role="dialog" aria-label="Welcome">
      <strong>👋 Your list is loaded</strong>
      <p className="small muted" style={{ margin: '4px 0 8px' }}>{store.get().titles.filter((t) => t.status === 'watched').length.toLocaleString()} watched titles and {store.get().titles.filter((t) => t.status === 'suggestion').length.toLocaleString()} suggestions, already cleaned (dating shows removed, new Gambling & Cons aisle). {ios ? 'Tip: tap Share ⎋ then “Add to Home Screen” to install the app.' : ''}</p>
      <div className="row"><button className="btn sm primary" onClick={() => void setSettings({ welcomeSeen: true })}>Let's go</button><button className="btn sm" onClick={() => { void setSettings({ welcomeSeen: true }); go('more/settings'); }}>Import a different file</button></div>
    </div>
  );
  if (ios && !s.coachDismissed) return (
    <div className="coach card" role="dialog" aria-label="Install"><strong>📲 Install on your iPhone</strong><p className="small muted" style={{ margin: '4px 0 8px' }}>In Safari, tap the Share button, then “Add to Home Screen”. It opens full screen and works offline.</p><button className="btn sm" onClick={() => void setSettings({ coachDismissed: true })}>Got it</button></div>
  );
  if (needBackup) return (
    <div className="coach card" role="dialog" aria-label="Backup reminder"><strong>💾 Weekly backup</strong><p className="small muted" style={{ margin: '4px 0 8px' }}>iOS can clear website storage. Export a copy to Files or Drive.</p>
      <div className="row"><button className="btn sm primary" onClick={() => void import('./features/settings/Settings').then((m) => m.exportNow())}>Export now</button><button className="btn sm" onClick={() => { setHide(true); sessionStorage.setItem('wl.backupNag', '1'); }}>Later</button></div></div>
  );
  return null;
}
