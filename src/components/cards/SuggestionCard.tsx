import { useState } from 'react';
import type { Title } from '../../data/model';
import { MEDIA_LABEL } from '../../data/model';
import { Poster } from '../poster/Poster';
import { FocusChip } from '../common';
import { openTitle, uiStore } from '../../ui';
import { addFeedback, addTitles, toast } from '../../data/repo';
import type { Suggestion } from '../../engine/discover';

export type SuggestionAction = 'added' | 'seen' | 'notForMe' | 'moreLikeThis';

/** Discover card: poster, why, "Because you loved X", and one-tap actions (44 px). */
export function SuggestionCard({ s, onMoreLike }: { s: Suggestion | (Title & { because?: string | null; verified?: boolean }); onMoreLike?: (t: Title) => void }) {
  const [done, setDone] = useState<SuggestionAction | null>(null);
  const act = async (action: SuggestionAction) => {
    setDone(action === 'moreLikeThis' ? null : action);
    const fb = { titleKey: `${s.title}|${s.year}`, action, at: new Date().toISOString(), seedIds: s.becauseYouLiked, keywords: [...s.keywords, ...s.genres, s.aisleId], focusTags: s.focusTags };
    await addFeedback(fb);
    if (action === 'added') { await addTitles([{ ...s, status: 'upNext', source: s.source === 'catalog' ? 'discover' : s.source }], `Add ${s.title}`); toast(`＋ ${s.title} added to Up Next`, true); }
    if (action === 'seen') { const [id] = await addTitles([{ ...s, status: 'watched', source: 'discover' }], `Seen ${s.title}`); toast(`✓ ${s.title} moved to Watched`, true); const { store } = await import('../../data/repo'); const t = store.get().byId.get(id); if (t) uiStore.set({ rateFor: t }); }
    if (action === 'notForMe') { await addTitles([{ ...s, status: 'dismissed', source: s.source === 'catalog' ? 'discover' : s.source }], `Not for me: ${s.title}`); toast(`Got it, less like ${s.title}`, true); }
    if (action === 'moreLikeThis') onMoreLike?.(s);
  };
  return (
    <article className={`scard ${done ? 'gone' : ''}`} aria-label={`${s.title} suggestion`}>
      <button className="tcard" onClick={() => openTitle(s)} aria-label={`Details for ${s.title}`}><Poster t={s} /></button>
      <div style={{ minWidth: 0 }}>
        <h3>{s.title}</h3>
        <div className="muted small">{[s.year, MEDIA_LABEL[s.type], s.network].filter(Boolean).join(' · ')}</div>
        <div className="row wrap" style={{ gap: 4, marginTop: 6 }}>{s.focusTags.slice(0, 2).map((f) => <FocusChip key={f} tag={f} />)}{s.verified === false && <span className="tag plain">unverified</span>}</div>
        <p className="why">{s.why}</p>
        {s.because && <div className="because">Because you loved <em>{s.because}</em></div>}
      </div>
      <div className="actions">
        <button className="btn primary" onClick={() => act('added')} aria-label={`Add ${s.title} to Up Next`}>＋ Up Next</button>
        <button className="btn" onClick={() => act('seen')} aria-label={`Seen ${s.title}`}>Seen it</button>
        <button className="btn" onClick={() => act('notForMe')} aria-label={`${s.title} is not for me`}>Nope</button>
        <button className="btn" onClick={() => act('moreLikeThis')} aria-label={`More like ${s.title}`}>More</button>
        <button className="btn icon" onClick={() => openTitle(s)} aria-label={`Info about ${s.title}`}>ⓘ</button>
      </div>
    </article>
  );
}
