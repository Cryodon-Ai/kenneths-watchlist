import type { Aisle, MediaType } from './model';
import { slugify } from './normalize';

/** Default 19 aisles (Gambling & Cons added 2026-11-29). */
export const DEFAULT_AISLES: Aisle[] = [
  ['Mob & Gangster', '🎩'], ['Crime Dramas (TV)', '🚔'], ['Crime & Action Movies', '💥'], ['Gambling & Cons', '🎰'],
  ['Thrillers, Spies & Detectives (TV)', '🕵️'], ['Horror Movies', '🔪'], ['Asian Horror & Korean/Japanese Picks', '🏮'],
  ['Horror & Weird TV', '👁️'], ['Sci-Fi, Time Loops & Mind-Benders', '⏳'], ['Superheroes & Comic Book', '🦸'],
  ['Anime & Animation', '🎌'], ['Comedy Movies', '😂'], ['Comedy Series', '📺'], ['Dramas & Thrillers', '🎭'],
  ['Drama Series', '🎬'], ['War & Military', '🎖️'], ['Docs & True Crime', '🔎'], ['Sports', '🏆'], ['Reality TV', '🎤'],
].map(([name, emoji], order) => ({ id: slugify(name), name, order, emoji }));

export const AISLE_COLORS: Record<string, [string, string]> = {
  'mob-and-gangster': ['#5a0d12', '#c9a227'], 'mob-gangster': ['#5a0d12', '#c9a227'],
  'crime-dramas-tv': ['#0d1f5a', '#e2343f'], 'crime-and-action-movies': ['#1a1f3a', '#ff5a36'],
  'crime-action-movies': ['#1a1f3a', '#ff5a36'], 'gambling-and-cons': ['#0c3b24', '#e8c14a'], 'gambling-cons': ['#0c3b24', '#e8c14a'],
  'horror-movies': ['#1a0507', '#b3121b'], 'sci-fi-time-loops-mind-benders': ['#1d0b45', '#2de2e6'],
};

export function emojiFor(aisleId: string, aisles: Aisle[]): string {
  return aisles.find((a) => a.id === aisleId)?.emoji ?? '🎞️';
}

/** Fallback aisle by media type when nothing better is known. */
export function defaultAisleFor(type: MediaType, aisles: Aisle[]): string {
  const want = { movie: 'dramas', series: 'drama-series', documentary: 'docs', reality: 'reality', animated: 'anime' }[type];
  return aisles.find((a) => a.id.startsWith(want))?.id ?? aisles[0]?.id ?? 'unsorted';
}
