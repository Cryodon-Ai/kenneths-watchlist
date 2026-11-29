import type { DiscoverFeedback, FocusTag, MediaType, Title } from '../data/model';
import { normTitle } from '../data/normalize';
import { CATALOG_ROWS } from './catalog';

/** Ken's named seeds per focus area (§2). */
export const FOCUS_SEEDS: Record<FocusTag, string[]> = {
  'dirty-cop': ['Training Day', 'End of Watch', 'We Own This City', 'The Shield', 'The Departed', 'Dark Blue', 'Narc', 'Cop Land', 'Serpico', 'Bad Lieutenant', 'Street Kings', 'Rampart', 'The Wire', 'Den of Thieves', 'Heat', 'Sicario', 'S.W.A.T.', 'Bad Boys', 'Copshop', 'Mr Inbetween', 'Bosch', 'Southland', 'Line of Duty'],
  'gangster-crime': ['Goodfellas', 'The Wire', 'The Sopranos', 'Casino', 'Power', 'Power Book II: Ghost', 'Power Book III: Raising Kanan', 'Power Book IV: Force', 'BMF', 'The Godfather', 'The Godfather Part II', 'The Godfather Part III', 'Scarface', 'Heat', 'The Departed', 'Godfather of Harlem', 'Snowfall', 'Peaky Blinders', 'Boardwalk Empire', 'Narcos', 'Mike & Nick & Nick & Alice', 'Mr Inbetween', 'Gomorrah', 'American Gangster', 'Blow', 'Ozark', 'Breaking Bad', 'Better Call Saul', 'Uncut Gems', 'Lord of War', 'Money Heist', 'Paid in Full'],
  gambling: ['Rounders', '21', 'Uncut Gems', "Molly's Game", 'Casino', 'The Cooler', 'Poker Face', 'Sneaky Pete', 'Now You See Me', 'Queenpins', 'Owning Mahowny', 'The Cincinnati Kid', 'Croupier', 'The Card Counter', 'Mississippi Grind', 'The Gambler'],
  'time-travel': ['Primer', 'Tenet', 'Interstellar', 'Predestination', 'Donnie Darko', 'The Butterfly Effect', 'The Butterfly Effect 2', 'The Butterfly Effect 3: Revelations', 'Timecrimes', 'Triangle', 'Frequency', 'Déjà Vu', 'The Tomorrow War', 'Edge of Tomorrow', 'Source Code', 'The Terminator', 'Terminator 2: Judgment Day', 'Mike & Nick & Nick & Alice', 'Looper', 'Dark', 'Coherence', 'Inception', 'Arrival', 'Palm Springs', 'Happy Death Day', 'Groundhog Day', 'Back to the Future', '12 Monkeys', 'Russian Doll', 'Hot Tub Time Machine', 'Next', 'Paycheck', 'Boss Level', 'Loki', 'Everything Everywhere All at Once', 'Steins;Gate', 'Tokyo Revengers', 'The Adam Project', 'Run Lola Run', 'Mr. Nobody', 'Another Earth'],
};
/** GOAT / top-5 seeds: weighted extra in Discover. */
export const GOATS = ['Goodfellas', 'Primer', 'Tenet', 'Rounders', 'Training Day', 'The Wire', 'The Sopranos', 'Power'];

const FOCUS_RE: Record<FocusTag, RegExp> = {
  'dirty-cop': /\b(corrupt (cop|police|officer|detective)s?|dirty cops?|police corruption|crooked (cop|police)|bent cop|undercover (cop|officer|agent)|narcotics (detective|officer)|internal affairs|gun trace task force|rogue cops?|lapd|nypd)\b/i,
  'gangster-crime': /\b(gangsters?|mobsters?|mafia|mob boss|the mob|crime (family|boss|lord)|organized crime|drug (lord|dealer|kingpin|empire|trade)|cartel|yakuza|triad|camorra|kingpin|crack (cocaine|epidemic)|heroin|cocaine|hustler|street gang|gang war|bootlegg)/i,
  gambling: /\b(gambl\w*|poker|blackjack(?! (?:films|productions|entertainment|pictures))|casino|card (shark|counter|counting|game|player)|bookie|bookmaker|betting|sports bet\w*|high[- ]stakes|con (man|men|artist)s?|grift\w*|swindl\w*|hustle\w* pool|craps|roulette|las vegas)\b/i,
  'time-travel': /\b(time[- ]travel\w*|time loop|time machine|causal loop|multiverse|parallel (universe|world|realit)\w*|alternate (timeline|reality|universe)|timelines?|relives? the same day|paradox|back in time|through time|wormhole|from the future|to the past)\b/i,
};

const seedIdx: Map<string, FocusTag[]> = (() => {
  const m = new Map<string, FocusTag[]>();
  const add = (t: string, f: FocusTag) => { const k = normTitle(t); const a = m.get(k) ?? []; if (!a.includes(f)) a.push(f); m.set(k, a); };
  for (const [f, list] of Object.entries(FOCUS_SEEDS) as [FocusTag, string[]][]) for (const t of list) add(t, f);
  const code: Record<string, FocusTag> = { c: 'dirty-cop', g: 'gangster-crime', b: 'gambling', t: 'time-travel' };
  for (const r of CATALOG_ROWS) for (const ch of r[3]) add(r[0], code[ch]);
  return m;
})();

const AISLE_TAG: Record<string, FocusTag> = { 'mob-gangster': 'gangster-crime', 'mob-and-gangster': 'gangster-crime', 'gambling-cons': 'gambling', 'gambling-and-cons': 'gambling' };

/** Auto-assign focus tags from curated seeds, aisle, Ken's note, overview, keywords and genres. */
export function autoFocusTags(t: Pick<Title, 'title' | 'aisleId' | 'note' | 'overview' | 'keywords' | 'genres'>): FocusTag[] {
  const out = new Set<FocusTag>(seedIdx.get(normTitle(t.title)) ?? []);
  const at = AISLE_TAG[t.aisleId]; if (at) out.add(at);
  const text = [t.note, t.overview, t.keywords.join(' '), t.genres.join(' ')].filter(Boolean).join(' ');
  for (const [f, re] of Object.entries(FOCUS_RE) as [FocusTag, RegExp][]) if (re.test(text)) out.add(f);
  // time-loop aisle titles only get time-travel when text supports it (aisle holds generic sci-fi too)
  return [...out];
}

/** Taste weights learned from ratings and Discover feedback. */
export interface Taste {
  focusWeight: Record<FocusTag, number>;
  aisleWeight: Map<string, number>;
  wordWeight: Map<string, number>;
  seeds: Title[]; // weighted seeds: loved/GOAT first, then focus titles
  watchedCount: number; ratedCount: number;
}
const RATING_W = { loved: 3, liked: 1.5, meh: -0.5, disliked: -2 } as const;

export function buildTaste(titles: Title[], feedback: DiscoverFeedback[]): Taste {
  const watched = titles.filter((t) => t.status === 'watched');
  const focusWeight: Record<FocusTag, number> = { 'dirty-cop': 1, 'gangster-crime': 1, gambling: 1, 'time-travel': 1 };
  const aisleWeight = new Map<string, number>();
  for (const t of watched) {
    const w = t.rating ? RATING_W[t.rating] : 0.5;
    aisleWeight.set(t.aisleId, (aisleWeight.get(t.aisleId) ?? 0) + w);
    for (const f of t.focusTags) focusWeight[f] += t.rating ? RATING_W[t.rating] * 0.05 : 0;
  }
  const wordWeight = new Map<string, number>();
  for (const fb of feedback) {
    const d = fb.action === 'notForMe' ? -1 : fb.action === 'moreLikeThis' ? 1 : fb.action === 'added' ? 0.5 : 0;
    for (const k of fb.keywords ?? []) wordWeight.set(k, (wordWeight.get(k) ?? 0) + d);
    for (const f of fb.focusTags ?? []) focusWeight[f] = Math.max(0.3, focusWeight[f] + d * 0.08);
  }
  const goat = new Set(GOATS.map(normTitle));
  const seeds = watched.filter((t) => t.rating !== 'disliked')
    .map((t) => ({ t, s: (t.rating === 'loved' ? 5 : t.rating === 'liked' ? 3 : t.rating === 'meh' ? -1 : 1) + (goat.has(normTitle(t.title)) ? 4 : 0) + t.focusTags.length * 2 }))
    .sort((a, b) => b.s - a.s).map((x) => x.t);
  return { focusWeight, aisleWeight, wordWeight, seeds, watchedCount: watched.length, ratedCount: watched.filter((t) => t.rating).length };
}

export function mediaFromCode(c: string): MediaType {
  return c === 's' ? 'series' : c === 'a' ? 'animated' : c === 'd' ? 'documentary' : 'movie';
}
export function compactProfile(titles: Title[]): string {
  const watched = titles.filter((t) => t.status === 'watched');
  const loved = watched.filter((t) => t.rating === 'loved').map((t) => t.title).slice(0, 40);
  const liked = watched.filter((t) => t.rating === 'liked').map((t) => t.title).slice(0, 30);
  const disliked = watched.filter((t) => t.rating === 'disliked' || t.rating === 'meh').map((t) => t.title).slice(0, 20);
  return [
    "Ken's taste: heavy lean (~70%) toward (1) dirty cops / epic action cops (Training Day, End of Watch, We Own This City),",
    '(2) gangster/crime (Goodfellas = all-time top 5, The Wire, The Sopranos, Casino, the whole Power universe incl. Raising Kanan, Force, Ghost, BMF; pre-1990 classics welcome),',
    "(3) gambling (Rounders, 21, Uncut Gems, Molly's Game, Casino; NOT the Ocean's series, NOT Hustlers),",
    '(4) time travel / multiverse / time loops (Primer and Tenet are GOATs, Interstellar, Predestination, Donnie Darko, Butterfly Effect 1-3, Timecrimes, Triangle, Frequency, Deja Vu, Edge of Tomorrow, Source Code, Terminator).',
    'He also watches horror, comedy, anime, war, docs, sports, competition reality. Never suggest dating/relationship reality shows.',
    loved.length ? `Loved: ${loved.join('; ')}.` : '', liked.length ? `Liked: ${liked.join('; ')}.` : '',
    disliked.length ? `Not for him: ${disliked.join('; ')}.` : '',
  ].filter(Boolean).join(' ');
}
