import { memo } from 'react';
import type { Title } from '../../data/model';
import { MEDIA_LABEL } from '../../data/model';
import { Poster } from '../poster/Poster';
import { openTitle } from '../../ui';

export const TitleCard = memo(function TitleCard({ t, eager, sub }: { t: Title; eager?: boolean; sub?: string }) {
  const label = `${t.title}, ${t.year ?? 'year unknown'}, ${MEDIA_LABEL[t.type]}, ${t.status === 'upNext' ? 'up next' : t.status}${t.rating ? `, ${t.rating}` : ''}`;
  return (
    <button type="button" className="tcard" onClick={() => openTitle(t)} aria-label={label}>
      <Poster t={t} eager={eager} />
      <div className="t">{t.title}</div>
      <div className="m">{sub ?? [t.year, MEDIA_LABEL[t.type]].filter(Boolean).join(' · ')}</div>
    </button>
  );
});
export function PosterRow({ titles, eager }: { titles: Title[]; eager?: boolean }) {
  return <div className="prow">{titles.map((t, i) => <TitleCard key={t.id + i} t={t} eager={eager && i < 4} />)}</div>;
}
