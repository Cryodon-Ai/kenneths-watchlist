import { blankTitle, type Aisle, type Fragment, type Title } from '../model';
import { localId, slugify } from '../normalize';
import { DEFAULT_AISLES } from '../aisles';
import { toRating, toType } from './common';

export interface LegacyItem { t: string; y: number; k: string; r?: string; s?: string; sy?: number; n?: string; rt?: string; at?: number; pend?: boolean }
export interface LegacyShelf { name: string; order: number; items: Record<string, LegacyItem> }
export interface LegacyMark { t: string; y: number; at: number; st: 'seen' | 'want' | 'pass'; type?: string; n?: string; rt?: string; src?: string }

export interface ImportBundle { titles: Title[]; aisles: Aisle[]; fragments: Fragment[] }

export function aislesFromShelves(shelves: Record<string, LegacyShelf>, names?: string[]): Aisle[] {
  const list = Object.entries(shelves).map(([slug, s], i) => ({ id: slug, name: s.name, order: typeof s.order === 'number' ? s.order : (names?.indexOf(s.name) ?? i) }));
  list.sort((a, b) => a.order - b.order);
  for (const n of names ?? []) if (!list.some((a) => a.name === n)) list.push({ id: slugify(n), name: n, order: list.length });
  return list.map((a, i) => ({ ...a, order: i, emoji: DEFAULT_AISLES.find((d) => d.name === a.name)?.emoji }));
}

export function itemToTitle(it: LegacyItem, aisleId: string): Title {
  const at = it.at ? new Date(it.at).toISOString() : new Date().toISOString();
  return blankTitle({
    id: localId(it.t, it.y), title: it.t, year: it.y || null, type: toType(it.k), status: 'watched', aisleId,
    rating: toRating(it.rt), note: it.n || null, sameYearPick: it.r || null,
    nextUp: it.s ? { title: it.s, year: it.sy || null } : null, source: 'legacy', addedAt: at, updatedAt: at,
    needsPicks: !!it.pend,
  });
}

export function marksToTitles(marks: Record<string, LegacyMark> | undefined, fallbackAisle: string): Title[] {
  const out: Title[] = [];
  for (const m of Object.values(marks ?? {})) {
    if (!m?.t) continue;
    const status = m.st === 'want' ? 'upNext' : m.st === 'pass' ? 'passed' : 'watched';
    const at = m.at ? new Date(m.at).toISOString() : new Date().toISOString();
    out.push(blankTitle({ id: localId(m.t, m.y), title: m.t, year: m.y || null, type: toType(m.type), status,
      aisleId: fallbackAisle, rating: toRating(m.rt), note: m.n || null, source: 'legacy', addedAt: at, updatedAt: at }));
  }
  return out;
}

export function fragmentsFrom(unclear: string[] = [], people: string[] = []): Fragment[] {
  const f = (text: string, kind: 'unclear' | 'person'): Fragment => ({ id: `${kind}:${slugify(text)}`, text, kind, resolvedTitleId: null, candidates: [], lastHuntAt: null });
  return [...unclear.map((t) => f(t, 'unclear')), ...people.map((t) => f(t, 'person'))];
}

/** Format B: { shelves, marks?, inbox?, v? } with marks/inbox at top level or under meta */
export function importShelves(o: any): ImportBundle {
  const shelves: Record<string, LegacyShelf> = o.shelves ?? {};
  const aisles = aislesFromShelves(shelves);
  const titles: Title[] = [];
  for (const [slug, s] of Object.entries(shelves)) for (const it of Object.values(s.items ?? {})) titles.push(itemToTitle(it, slug));
  const marksRoot = o.marks ?? o.meta?.marks; const marks = marksRoot?.m ?? marksRoot;
  titles.push(...marksToTitles(marks, aisles[0]?.id ?? 'unsorted'));
  const inbox = o.inbox ?? o.meta?.inbox ?? {};
  return { titles, aisles, fragments: fragmentsFrom(inbox.unclear, inbox.people) };
}
