import { TopBar } from '../../components/common';
import { useStore } from '../../data/repo';
import { go } from '../../hooks/useRoute';

export function MoreScreen() {
  const titles = useStore((s) => s.titles); const fr = useStore((s) => s.fragments);
  const c = (st: string) => titles.filter((t) => t.status === st).length;
  const items: [string, string, string, string][] = [
    ['tonight', '🌙', 'Tonight picker', 'Mood + time → 3 picks'],
    ['rate', '⚡', 'Rate deck', `${titles.filter((t) => t.status === 'watched' && !t.rating).length.toLocaleString()} unrated`],
    ['coming', '📅', 'Coming soon', 'New episodes & releases'],
    ['suggestions', '💡', 'Suggestions', `${c('suggestion').toLocaleString()} saved picks`],
    ['import', '📥', 'Bulk import', 'Paste a list of titles'],
    ['fragments', '🧩', "Couldn't pin down", `${fr.filter((f) => f.kind === 'unclear' && !f.resolvedTitleId).length} notes to hunt`],
    ['people', '🎤', 'People & music', `${fr.filter((f) => f.kind === 'person').length} notes`],
    ['stats', '📊', 'Stats', 'Your watching by the numbers'],
    ['passed', '🚫', 'Passed & not for me', `${c('passed') + c('dismissed')} titles`],
    ['settings', '⚙️', 'Settings & data', 'Keys, backup, export, theme'],
  ];
  return (
    <div className="wide">
      <TopBar title="MORE" />
      <div className="stack" style={{ marginTop: 12 }}>
        {items.map(([path, ico, label, sub]) => (
          <button key={path} className="card row" style={{ textAlign: 'left', minHeight: 64 }} onClick={() => go(`more/${path}`)}>
            <span style={{ fontSize: 26, width: 36 }} aria-hidden>{ico}</span>
            <span style={{ flex: 1 }}><strong>{label}</strong><div className="muted small">{sub}</div></span><span className="muted">›</span>
          </button>
        ))}
      </div>
      <p className="muted small" style={{ textAlign: 'center', marginTop: 20 }}>Kenneth's Watchlist 2.0 · local-first, your data stays on this device.<br />Posters: TMDB (with key), TVmaze, Wikipedia. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
    </div>
  );
}
