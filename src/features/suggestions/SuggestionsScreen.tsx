import { ShelvesScreen } from '../shelves/ShelvesScreen';
import { syncSuggestionPool } from '../../engine/discover';
import { toast } from '../../data/repo';
import { useState } from 'react';
import { hasAi } from '../../services/ai/client';
import { hasTmdb } from '../../services/tmdb';

export function SuggestionsScreen() {
  const [busy, setBusy] = useState(false);
  return (
    <ShelvesScreen status="suggestion" title="💡 SUGGESTIONS" back extra={<>
      <div className="banner">
        <span style={{ flex: 1 }}>Saved picks from your old app plus anything synced in.</span>
        <button className="btn sm" disabled={busy || (!hasAi() && !hasTmdb())} onClick={async () => { setBusy(true); try { const n = await syncSuggestionPool(); toast(n ? `${n} new suggestions synced in` : 'No new titles this time'); } finally { setBusy(false); } }}>{busy ? '…' : '🔄 Sync new'}</button>
      </div>
      {!hasAi() && !hasTmdb() && <p className="muted small">Sync needs a free TMDB or Gemini key (Settings).</p>}
    </>} />
  );
}
export function PassedScreen() {
  return <ShelvesScreen status="passed" title="🚫 PASSED" back extra={<p className="muted small">Titles you passed on. “Not for me” picks from Discover are kept hidden so they never come back.</p>} />;
}
