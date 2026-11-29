import type { Title } from '../data/model';
import { store } from '../data/repo';
import { candidatePool } from './candidates';

export const MOODS: { id: string; label: string; test: (t: Title, x: string) => boolean }[] = [
  { id: 'gritty', label: 'Gritty', test: (t, x) => t.focusTags.some((f) => f !== 'time-travel') || /crime|gang|cop|police|war|drug/.test(x) },
  { id: 'mind', label: 'Mind-bending', test: (t, x) => t.focusTags.includes('time-travel') || /mind|twist|psycholog|sci-fi|science fiction|mystery|dream/.test(x) },
  { id: 'tense', label: 'Tense', test: (_t, x) => /thrill|suspense|tense|heist|hostage|chase|spy/.test(x) },
  { id: 'funny', label: 'Funny', test: (t, x) => t.aisleId.startsWith('comedy') || /comedy|funny|sitcom/.test(x) },
  { id: 'scary', label: 'Scary', test: (t, x) => t.aisleId.includes('horror') || /horror|haunt|slasher|demon/.test(x) },
  { id: 'comfort', label: 'Comfort rewatch', test: (t) => t.status === 'watched' && (t.rating === 'loved' || t.rating === 'liked' || !t.rating) },
  { id: 'epic', label: 'Epic', test: (_t, x) => /epic|saga|war|empire|decades|space|battle/.test(x) },
];
export const TIMES = [
  { id: 'lt90', label: '< 90 min' }, { id: 'lt120', label: '< 2 h' }, { id: 'any', label: 'Any' }, { id: 'episode', label: 'One episode' }, { id: 'binge', label: 'Binge' },
];
export type TonightSource = 'upNext' | 'suggestions' | 'rewatch' | 'anything';

function fitsTime(t: Title, time: string): boolean {
  const series = t.type === 'series' || t.type === 'reality';
  const rt = t.runtimeMin ?? (series ? 45 : t.type === 'animated' ? 95 : 115);
  switch (time) {
    case 'lt90': return !series && rt <= 95;
    case 'lt120': return !series && rt <= 125;
    case 'episode': return series || t.type === 'documentary' && rt <= 60;
    case 'binge': return series;
    default: return true;
  }
}

export function tonight(moods: string[], time: string, source: TonightSource, withOthers: boolean, rnd: () => number = Math.random): { title: Title; reason: string }[] {
  const st = store.get();
  let pool: Title[] =
    source === 'upNext' ? st.titles.filter((t) => t.status === 'upNext')
    : source === 'rewatch' ? st.titles.filter((t) => t.status === 'watched' && t.rating !== 'disliked' && t.rating !== 'meh')
    : source === 'suggestions' ? candidatePool(st.titles)
    : [...st.titles.filter((t) => t.status === 'upNext'), ...candidatePool(st.titles), ...st.titles.filter((t) => t.status === 'watched' && (t.rating === 'loved' || t.rating === 'liked'))];
  const ms = MOODS.filter((m) => moods.includes(m.id));
  pool = pool.filter((t) => fitsTime(t, time));
  const scored = pool.map((t) => {
    const x = `${t.genres.join(' ')} ${t.keywords.join(' ')} ${t.overview ?? ''} ${t.aisleId}`.toLowerCase();
    const hits = ms.filter((m) => m.test(t, x));
    let s = hits.length * 3 + rnd() * 3 + (t.status === 'upNext' ? 2 : 0) + (t.rating === 'loved' ? 2 : 0) + t.focusTags.length;
    if (withOthers && t.aisleId.includes('horror') && !moods.includes('scary')) s -= 1;
    return { t, s, hits };
  }).filter((x) => !ms.length || x.hits.length).sort((a, b) => b.s - a.s);
  const top = scored.slice(0, 12); const out: typeof scored = [];
  while (out.length < 3 && top.length) out.push(top.splice(Math.floor(rnd() * Math.min(top.length, 5)), 1)[0]);
  return out.map(({ t, hits }) => ({ title: t, reason: reasonFor(t, hits.map((h) => h.label)) }));
}
function reasonFor(t: Title, moods: string[]): string {
  const bits: string[] = [];
  if (moods.length) bits.push(moods.join(' + ').toLowerCase());
  if (t.status === 'upNext') bits.push('already on your Up Next');
  if (t.status === 'watched') bits.push(t.rating === 'loved' ? 'you loved it' : 'a rewatch');
  if (t.becauseYouLiked[0]) bits.push(`because you liked ${t.becauseYouLiked[0]}`);
  if (t.runtimeMin) bits.push(t.type === 'series' ? `~${t.runtimeMin} min episodes` : `${t.runtimeMin} min`);
  return bits.length ? bits.join(' · ').replace(/^./, (c) => c.toUpperCase()) : 'A good fit for tonight';
}
