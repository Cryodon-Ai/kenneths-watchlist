import { useMemo } from 'react';
import { TopBar, Empty } from '../../components/common';
import { Poster } from '../../components/poster/Poster';
import { useStore, updateTitle, toast } from '../../data/repo';
import { MEDIA_LABEL } from '../../data/model';
import { openTitle, uiStore } from '../../ui';
import { daysUntil } from '../../engine/comingSoon';
import { go } from '../../hooks/useRoute';

export function UpNextScreen() {
  const titles = useStore((s) => s.titles);
  const list = useMemo(() => titles.filter((t) => t.status === 'upNext').sort((a, b) => b.addedAt.localeCompare(a.addedAt)), [titles]);
  return (
    <div className="wide">
      <TopBar title="🍿 UP NEXT" right={<span className="muted small">{list.length}</span>} />
      {!list.length && <Empty icon="🍿" title="Nothing queued">Tap ＋ Up Next on any Discover pick.<div style={{ marginTop: 12 }}><button className="btn primary" onClick={() => go('discover')}>Open Discover</button></div></Empty>}
      <div className="stack" style={{ marginTop: 12 }}>
        {list.map((t) => (
          <div key={t.id} className="scard" style={{ gridTemplateColumns: '80px 1fr' }}>
            <button className="tcard" onClick={() => openTitle(t)} aria-label={`Details for ${t.title}`}><Poster t={t} size="w185" /></button>
            <div style={{ minWidth: 0 }}>
              <h3>{t.title}</h3>
              <div className="muted small">{[t.year, MEDIA_LABEL[t.type], t.runtimeMin ? `${t.runtimeMin} min` : null].filter(Boolean).join(' · ')}</div>
              {t.releaseDate && <span className="tag plain" style={{ marginTop: 4 }}>{daysUntil(t.releaseDate) === 'Out now' ? '🟢 Out now' : `📅 ${daysUntil(t.releaseDate)}`}</span>}
              {t.becauseYouLiked[0] && <div className="small" style={{ color: 'var(--accent)', marginTop: 4 }}>Because you liked {t.becauseYouLiked[0]}</div>}
              <div className="row" style={{ marginTop: 8, gap: 6 }}>
                <button className="btn sm primary" onClick={async () => { await updateTitle(t.id, { status: 'watched' }, `Watched ${t.title}`); toast(`✓ ${t.title} watched`, true); uiStore.set({ rateFor: { ...t, status: 'watched' } }); }}>✓ Watched</button>
                <button className="btn sm" onClick={async () => { await updateTitle(t.id, { status: 'passed' }, `Passed ${t.title}`); toast(`Passed on ${t.title}`, true); }}>Pass</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
