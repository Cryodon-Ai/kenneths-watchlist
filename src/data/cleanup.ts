import type { Title, MediaType, CleanupEntry } from './model';
import { normSpaced } from './normalize';

/** §4.2 removal rule — dating / relationship reality + Ken's explicit removals. */
const STARTS = ['love island', 'love is blind', 'too hot to handle', 'married at first sight', 'the bachelor',
  'the bachelorette', 'bachelor in paradise', 'temptation island', 'are you the one', '90 day fiance',
  'love after lockup', 'love during lockup', 'ex on the beach'];
const EQUALS_SERIES = ['fboy island', 'perfect match', 'dating around', 'flavor of love', 'rock of love',
  'singles inferno', 'love on the spectrum', 'jailbreak love on the run', 'dated and related', 'the circle',
  'love island games', 'the later daters', 'farmer wants a wife', 'marriage or mortgage', 'labor of love',
  'sexy beasts', 'the one that got away', 'naked attraction', 'catfish', 'my mom your dad', 'the boyfriend',
  // Ken 2026-11-29: borderline relationship-drama reality, remove all
  'geordie shore', 'buckhead shore', 'married to medicine', 'the real housewives of beverly hills',
  'the real housewives of new jersey', 'maury',
  // orphans Ken said to keep out
  'basketball wives', 'mob wives', 'cheer', 'queer eye'];
const EQUALS_ANY_SUBTITLE = ['the ultimatum', 'love and hip hop'];
const ALWAYS = ['oceans eleven', 'oceans twelve', 'oceans thirteen', 'oceans 8'];

/** Exact false positives that must survive (test fixture). */
export const FALSE_POSITIVES = ['Love, Death & Robots', 'Love & Death', 'Love Lies Bleeding', 'Marriage Story',
  'Lovecraft Country', 'The Lovely Bones', 'I Love You Phillip Morris', 'I Love You, Man', 'Pamela, a Love Story',
  'Love Has Won', 'Shotgun Wedding', 'The Wedding Singer', 'Single White Female', 'Heart Eyes', 'The Bourne Ultimatum',
  'Wifelike', 'Jersey Shore', 'All Star Shore'];

/** Titles close to the line: surfaced for Ken, never removed silently. */
const BORDERLINE_PREFIX = ['the real housewives', 'vanderpump rules', 'below deck', 'selling sunset', 'love and marriage'];

export function isBlocked(title: string, year: number | null = null, type: MediaType | null = null): boolean {
  const t = normSpaced(title);
  if (STARTS.some((p) => t === p || t.startsWith(p + ' '))) return true;
  if (ALWAYS.includes(t)) return true;
  if (t === 'hustlers' && (year === 2019 || year == null)) return true;
  for (const p of EQUALS_ANY_SUBTITLE) if (t === p || t.startsWith(p + ' ')) {
    if (p === 'the ultimatum' && type === 'movie') return false;
    return true;
  }
  if (EQUALS_SERIES.includes(t)) {
    // equals-list applies only to series/reality (The Circle 2017 film, Catfish 2010 doc are fine)
    if (type === 'movie' || (type === 'documentary' && t === 'catfish')) return false;
    if (t === 'the circle' && year === 2017) return false;
    return true;
  }
  return false;
}
export function isBorderline(title: string): boolean {
  const t = normSpaced(title);
  return BORDERLINE_PREFIX.some((p) => t.startsWith(p));
}

/** Apply the cleanup filter to a list of titles. Idempotent. */
export function runCleanup(titles: Title[]): { kept: Title[]; log: CleanupEntry } {
  const log: CleanupEntry = { at: new Date().toISOString(), removed: [], strippedRefs: [], droppedOrphans: [], borderline: [] };
  const kept: Title[] = [];
  for (const t of titles) {
    if (isBlocked(t.title, t.year, t.type)) { log.removed.push(`${t.title} (${t.year ?? '?'})`); continue; }
    kept.push(t);
  }
  const out: Title[] = [];
  for (const t of kept) {
    let changed = false;
    const b = t.becauseYouLiked.filter((x) => !isBlocked(x));
    if (b.length !== t.becauseYouLiked.length) {
      changed = true;
      if (t.status === 'suggestion' && b.length === 0) { log.droppedOrphans.push(`${t.title} (${t.year ?? '?'})`); continue; }
    }
    const sp = t.sameYearPick && isBlocked(t.sameYearPick) ? null : t.sameYearPick;
    const nu = t.nextUp && isBlocked(t.nextUp.title) ? null : t.nextUp;
    if (sp !== t.sameYearPick || nu !== t.nextUp) changed = true;
    if (changed) { log.strippedRefs.push(t.title); out.push({ ...t, becauseYouLiked: b, sameYearPick: sp, nextUp: nu }); }
    else out.push(t);
    if (isBorderline(t.title)) log.borderline.push(t.title);
  }
  return { kept: out, log };
}
