import { blankTitle, type Title } from '../model';
import { localId, normTitle, titleKey } from '../normalize';
import { defaultAisleFor } from '../aisles';
import { toRating, toType } from './common';
import { aislesFromShelves, fragmentsFrom, itemToTitle, marksToTitles, type ImportBundle } from './legacyShelves';

/** Format A: the Claude-synced export (app "kenneths-watchlist", v 1). gems are the source of truth. */
export function importLegacyV1(o: any): ImportBundle {
  const aisles = o.shelves ? aislesFromShelves(o.shelves, o.aisles) : (o.aisles ?? []).map((n: string, i: number) => ({ id: n.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name: n, order: i }));
  const byName = new Map(aisles.map((a: any) => [a.name, a.id] as const));
  const now = o.exportedAt ?? new Date().toISOString();
  const titles: Title[] = [];
  const shelfIdx = new Map<string, any>();
  for (const s of Object.values<any>(o.shelves ?? {})) for (const it of Object.values<any>(s.items ?? {})) shelfIdx.set(titleKey(it.t, it.y), it);
  const seen = new Set<string>();
  for (const g of o.gems ?? []) {
    const it = shelfIdx.get(titleKey(g.title, g.year));
    const at = it?.at ? new Date(it.at).toISOString() : now;
    const t = blankTitle({
      id: localId(g.title, g.year), title: g.title, year: g.year ?? null, type: toType(g.type), status: 'watched',
      aisleId: byName.get(g.aisle) ?? aisles[0]?.id, rating: toRating(g.rating) ?? toRating(it?.rt), note: g.note ?? null,
      sameYearPick: g.sameYearPick ?? null, nextUp: g.nextUp ? { title: g.nextUp, year: g.nextUpYear ?? null } : null,
      source: 'legacy', addedAt: at, updatedAt: at, needsPicks: !!g.needsPicks,
    });
    titles.push(t); seen.add(titleKey(g.title, g.year));
  }
  // shelves fill gaps
  for (const [slug, s] of Object.entries<any>(o.shelves ?? {})) for (const it of Object.values<any>(s.items ?? {})) {
    if (!seen.has(titleKey(it.t, it.y))) { titles.push(itemToTitle(it, slug)); seen.add(titleKey(it.t, it.y)); }
  }
  const watchedAisle = new Map(titles.map((t) => [normTitle(t.title), t.aisleId] as const));
  for (const u of o.upNext ?? []) {
    const type = toType(u.type);
    titles.push(blankTitle({ id: localId(u.title, u.year), title: u.title, year: u.year ?? null, type, status: 'upNext',
      aisleId: defaultAisleFor(type, aisles), note: u.note ?? null, source: 'legacy', addedAt: u.added ?? now, updatedAt: u.added ?? now }));
  }
  for (const s of o.seenOrPassed ?? []) {
    titles.push(blankTitle({ id: localId(s.title, s.year), title: s.title, year: s.year ?? null, status: s.status === 'Passed' ? 'passed' : 'watched',
      aisleId: defaultAisleFor('movie', aisles), source: 'legacy', addedAt: s.date ?? now, updatedAt: s.date ?? now }));
  }
  for (const m of o.mightHaveMissed ?? []) {
    // aisle: majority aisle of the watched titles that point here
    const votes = new Map<string, number>();
    for (const b of m.becauseYouLiked ?? []) { const a = watchedAisle.get(normTitle(b)); if (a) votes.set(a, (votes.get(a) ?? 0) + 1); }
    const aisle = [...votes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? defaultAisleFor('movie', aisles);
    titles.push(blankTitle({ id: localId(m.title, m.year), title: m.title, year: m.year ?? null, status: 'suggestion', aisleId: aisle,
      becauseYouLiked: m.becauseYouLiked ?? [], source: 'legacy', addedAt: now, updatedAt: now }));
  }
  titles.push(...marksToTitles(o.meta?.marks?.m, defaultAisleFor('movie', aisles)));
  const unclear: string[] = o.couldntPinDown ?? o.meta?.inbox?.unclear ?? [];
  const people: string[] = o.peopleAndMusic ?? o.meta?.inbox?.people ?? [];
  return { titles, aisles, fragments: fragmentsFrom(unclear, people) };
}
