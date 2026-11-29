import { useMemo } from 'react';
import { useStore } from '../data/repo';
import type { Status, Title } from '../data/model';
export function useTitles(status?: Status): Title[] {
  const titles = useStore((s) => s.titles);
  return useMemo(() => (status ? titles.filter((t) => t.status === status) : titles), [titles, status]);
}
