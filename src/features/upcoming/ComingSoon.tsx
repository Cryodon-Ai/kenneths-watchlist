import { useEffect, useState } from 'react';
import { TopBar, Empty } from '../../components/common';
import { Poster } from '../../components/poster/Poster';
import { comingSoon, daysUntil, type Upcoming } from '../../engine/comingSoon';
import { addTitles, toast } from '../../data/repo';
import { openTitle } from '../../ui';
import { hasTmdb } from '../../services/tmdb';

export function ComingSoon() {
  const [items, setItems] = useState<Upcoming[] | null>(null);
  useEffect(() => { void comingSoon().then(setItems).catch(() => setItems([])); }, []);
  return (
    <div className="wide">
      <TopBar back title="📅 COMING SOON" />
      {!hasTmdb() && <div className="banner">Showing new episodes of shows on your list (TVmaze, no key). Add a free TMDB key in Settings for upcoming movies and series in your genres.</div>}
      {!items && <p className="muted">Checking release calendars…</p>}
      {items && !items.length && <Empty icon="📭" title="Nothing scheduled yet">{navigator.onLine ? 'No upcoming dates found for your shows.' : "You're offline."}</Empty>}
      <div className="stack" style={{ marginTop: 12 }}>
        {items?.map((u) => (
          <div key={u.title.title + u.date} className="scard" style={{ gridTemplateColumns: '80px 1fr' }}>
            <button className="tcard" onClick={() => openTitle(u.title)} aria-label={`Details for ${u.title.title}`}><Poster t={u.title} size="w185" /></button>
            <div>
              <h3>{u.title.title}</h3>
              <div className="small" style={{ color: 'var(--accent)' }}>{new Date(u.date + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} · {daysUntil(u.date)}</div>
              <div className="muted small">{u.label}</div><p className="why">{u.why}</p>
              {u.kind === 'release' && <button className="btn sm" onClick={async () => { await addTitles([{ ...u.title, status: 'upNext', releaseDate: u.date, source: 'coming-soon' }]); toast('Reminder set: added to Up Next with its release date'); }}>🔔 Remind me</button>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
