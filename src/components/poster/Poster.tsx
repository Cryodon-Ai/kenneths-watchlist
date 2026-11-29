import { memo, useState } from 'react';
import type { Title } from '../../data/model';
import { GeneratedPoster } from './GeneratedPoster';
import { useStore } from '../../data/repo';
import { emojiFor } from '../../data/aisles';

const RATING_EMOJI = { loved: '❤️', liked: '👍', meh: '😐', disliked: '👎' } as const;

/** Poster with reserved 2:3 box, lazy image, shimmer, and a generated fallback that never looks broken. */
export const Poster = memo(function Poster({ t, eager, showRating = true, size = 'w342' }: { t: Pick<Title, 'title' | 'year' | 'type' | 'posterUrl' | 'focusTags' | 'aisleId' | 'rating'>; eager?: boolean; showRating?: boolean; size?: 'w185' | 'w342' | 'w500' }) {
  const [state, setState] = useState<'loading' | 'ok' | 'err'>('loading');
  const aisles = useStore((s) => s.aisles);
  let url = t.posterUrl;
  if (url?.includes('image.tmdb.org')) url = url.replace(/\/w\d+\//, `/${size}/`);
  const gen = !url || state === 'err';
  return (
    <div className="poster">
      {gen ? <GeneratedPoster title={t.title} year={t.year} type={t.type} focus={t.focusTags[0]} emoji={emojiFor(t.aisleId, aisles)} /> : (
        <>
          {state === 'loading' && <div className="shimmer" />}
          <img src={url!} alt={`${t.title} poster`} loading={eager ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer"
            onLoad={() => setState('ok')} onError={() => setState('err')} style={{ opacity: state === 'ok' ? 1 : 0, transition: 'opacity .25s' }} />
        </>
      )}
      {showRating && t.rating && <span className="rating-badge" aria-label={t.rating}>{RATING_EMOJI[t.rating]}</span>}
    </div>
  );
});
