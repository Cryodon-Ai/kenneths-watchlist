import type { MediaType } from '../../data/model';

export interface ParsedQuery { text: string; terms: string; decade: [number, number] | null; type: MediaType | null; aisleHint: string | null; people: string[]; preYear: number | null }

const SYNONYMS: [RegExp, string][] = [
  [/\bdirty cops?\b/g, 'dirty cop corrupt police'], [/\bcorrupt\b/g, 'corrupt dirty'], [/\btime ?loops?\b/g, 'time loop timeloop'],
  [/\btime ?travel\w*\b/g, 'time travel timetravel'], [/\bmultiverse|parallel (world|universe)s?\b/g, 'multiverse parallel'],
  [/\bsafe ?crack\w*\b/g, 'safecracker safe thief heist'], [/\bmob\b/g, 'mob mafia gangster'], [/\bpoker\b/g, 'poker gambling'],
  [/\bcards?\b/g, 'card poker blackjack'], [/\bgambl\w*\b/g, 'gambling gambler casino poker'], [/\bspanish\b/g, 'spanish spain'],
  [/\bkorean\b/g, 'korean korea'], [/\bjapanese\b/g, 'japanese japan'], [/\bmafia\b/g, 'mafia mob gangster'],
];
const TYPES: [RegExp, MediaType][] = [[/\b(tv|series|show|shows|miniseries|limited series)\b/, 'series'], [/\b(movie|film|flick)\b/, 'movie'], [/\b(doc|documentary|docuseries)\b/, 'documentary'], [/\banime\b/, 'animated'], [/\breality\b/, 'reality']];
const AISLES: [RegExp, string][] = [[/\bhorror\b/, 'horror'], [/\bcomedy|funny\b/, 'comedy'], [/\bwar\b/, 'war'], [/\bsports?\b/, 'sports'], [/\bsuperhero\w*\b/, 'superheroes']];

/** Local heuristic parser (no AI): inline filters + synonym expansion + capitalized-name detection. */
export function parseQuery(raw: string): ParsedQuery {
  let q = raw.trim(); let lower = q.toLowerCase();
  let decade: [number, number] | null = null; let preYear: number | null = null;
  const dm = lower.match(/\b(19|20)?(\d)0s\b/);
  if (dm) { const base = dm[1] ? Number(dm[1] + dm[2] + '0') : (Number(dm[2]) >= 3 ? 1900 : 2000) + Number(dm[2]) * 10; decade = [base, base + 9]; lower = lower.replace(dm[0], ' '); }
  const pm = lower.match(/\b(older|old|pre[- ]?(\d{4}))\b/);
  if (pm) { preYear = pm[2] ? Number(pm[2]) : 2000; if (pm[2]) lower = lower.replace(pm[0], ' '); }
  let type: MediaType | null = null;
  for (const [re, t] of TYPES) if (re.test(lower)) { type = t; lower = lower.replace(re, ' '); break; }
  let aisleHint: string | null = null;
  for (const [re, a] of AISLES) if (re.test(lower)) { aisleHint = a; break; }
  const people = (q.match(/\b([A-Z][a-z'’.-]+(?:\s+[A-Z][a-z'’.-]+)+)\b/g) ?? []).filter((p) => p.split(' ').length <= 3);
  let terms = lower.replace(/\b(the|a|an|with|and|about|that|who|was|in|of|on|guy|girl|one|movie|film|where|some|like|from)\b/g, ' ');
  for (const [re, rep] of SYNONYMS) terms = terms.replace(re, rep);
  return { text: raw, terms: terms.replace(/\s+/g, ' ').trim(), decade, type, aisleHint, people, preYear };
}
