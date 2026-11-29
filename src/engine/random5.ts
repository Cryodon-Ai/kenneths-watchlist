import type { Title } from '../data/model';
import { store } from '../data/repo';
import { candidatePool } from './candidates';
import { isBlocked } from '../data/cleanup';
import { DedupeIndex } from '../data/merge';

export interface Chip { id: string; label: string; test: (t: Title) => boolean }
const txt = (t: Title) => `${t.genres.join(' ')} ${t.keywords.join(' ')} ${t.overview ?? ''} ${t.aisleId}`.toLowerCase();
export const RANDOM_CHIPS: Chip[] = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'cop', label: '🚔 Cop', test: (t) => t.focusTags.includes('dirty-cop') || /\b(cop|police|detective)\b/.test(txt(t)) },
  { id: 'gangster', label: '🎩 Gangster', test: (t) => t.focusTags.includes('gangster-crime') || t.aisleId.startsWith('mob') },
  { id: 'gambling', label: '🎰 Gambling', test: (t) => t.focusTags.includes('gambling') || t.aisleId.startsWith('gambling') },
  { id: 'time', label: '⏳ Time travel', test: (t) => t.focusTags.includes('time-travel') },
  { id: 'horror', label: '🔪 Horror', test: (t) => t.aisleId.includes('horror') || /horror/.test(txt(t)) },
  { id: 'comedy', label: '😂 Comedy', test: (t) => t.aisleId.startsWith('comedy') || /comedy/.test(txt(t)) },
  { id: 'scifi', label: '🚀 Sci-Fi', test: (t) => t.aisleId.startsWith('sci-fi') || /science fiction|sci-fi/.test(txt(t)) },
  { id: 'anime', label: '🎌 Anime', test: (t) => t.aisleId.startsWith('anime') || t.type === 'animated' || /anime/.test(txt(t)) },
  { id: 'war', label: '🎖️ War', test: (t) => t.aisleId.startsWith('war') || /\bwar\b/.test(txt(t)) },
  { id: 'docs', label: '🔎 Docs', test: (t) => t.type === 'documentary' || t.aisleId.startsWith('docs') },
];
export type RandomSource = 'suggestions' | 'anything' | 'rewatch';

export function random5(chipId: string, source: RandomSource, rnd: () => number = Math.random, aisleId?: string): Title[] {
  const st = store.get();
  const chip = RANDOM_CHIPS.find((c) => c.id === chipId) ?? RANDOM_CHIPS[0];
  let pool: Title[];
  if (source === 'rewatch') pool = st.titles.filter((t) => t.status === 'watched' && t.rating !== 'disliked' && t.rating !== 'meh');
  else {
    const onList = new DedupeIndex(st.titles.filter((t) => t.status !== 'suggestion'));
    pool = candidatePool(st.titles).filter((t) => !onList.find(t.title, t.year));
    if (source === 'suggestions') pool = pool.filter((t) => t.source !== 'catalog');
  }
  pool = pool.filter((t) => chip.test(t) && (!aisleId || t.aisleId === aisleId) && !isBlocked(t.title, t.year, t.type) && !(st.settings.hideReality && t.type === 'reality'));
  const a = [...pool];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, 5);
}
