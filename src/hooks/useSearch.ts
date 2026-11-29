import { useMemo } from 'react';
import { useStore } from '../data/repo';
import { HuntIndex } from '../engine/hunt';
import { catalogTitles } from '../engine/candidates';
import { DedupeIndex } from '../data/merge';

/** Prebuilt MiniSearch index over Ken's titles + the offline catalog; rebuilt when titles change. */
export function useHuntIndex(): HuntIndex {
  const titles = useStore((s) => s.titles); const aisles = useStore((s) => s.aisles);
  return useMemo(() => {
    const idx = new DedupeIndex(titles);
    const extra = catalogTitles(titles).filter((c) => !idx.find(c.title, c.year));
    return new HuntIndex([...titles, ...extra], aisles);
  }, [titles, aisles]);
}
