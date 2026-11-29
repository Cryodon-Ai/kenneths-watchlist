import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseImport, detect } from '../src/data/importers';
import { parseAny } from '../src/data/importers/detect';
import { importShelves } from '../src/data/importers/legacyShelves';
import { isBlocked, FALSE_POSITIVES, runCleanup } from '../src/data/cleanup';
import { parseBulkText } from '../src/data/importers/bulkText';
import { DedupeIndex } from '../src/data/merge';
import { blankTitle } from '../src/data/model';
import { commitImport, init, planImport, snapshot, store, wipeAll } from '../src/data/repo';
import { exportLegacyV1 } from '../src/data/exporters';
import { db } from '../src/data/db';

const FILE = readFileSync(resolve(__dirname, '../public/seed/kenneths-watchlist-cleaned.json'), 'utf8');
const GODFATHER = { shelves: { 'mob-gangster': { name: 'Mob & Gangster', order: 0, items: { 'the-godfather': { t: 'The Godfather', y: 1972, k: 'M', r: 'Across 110th Street', s: 'The Godfather Part II', sy: 1974, n: '', rt: 'love' } } } },
  marks: { m: { heat: { t: 'Heat', y: 1995, at: 1, st: 'want' }, x: { t: 'Cats', y: 2019, at: 1, st: 'pass' }, y: { t: 'Alien', y: 1979, at: 1, st: 'seen' } } } };

describe('format detection', () => {
  it('detects legacy v1 (Ken file)', () => expect(parseAny(FILE).format).toBe('legacyV1'));
  it('detects bare shelves object', () => expect(detect(GODFATHER)).toBe('shelves'));
  it('detects SNAPSHOT JS text', () => expect(parseAny(`const SNAPSHOT = ${JSON.stringify(GODFATHER)};`).format).toBe('shelves'));
  it('accepts JSON5-ish snapshot text', () => expect(parseAny(`const SNAPSHOT = { shelves: { a: { name: 'A', order: 0, items: {}, }, }, };`).format).toBe('shelves'));
  it('detects v2', () => expect(detect({ app: 'kenneths-watchlist', v: 2, titles: [] })).toBe('v2'));
  it('garbage gives a friendly error', () => expect(() => parseImport('hello world')).toThrow(/doesn't look like a watchlist/));
});

describe('legacy mapping', () => {
  it('maps r/s/sy and ratings and marks', () => {
    const b = importShelves(GODFATHER);
    const g = b.titles.find((t) => t.title === 'The Godfather')!;
    expect(g.sameYearPick).toBe('Across 110th Street');
    expect(g.nextUp).toEqual({ title: 'The Godfather Part II', year: 1974 });
    expect(g.rating).toBe('loved');
    expect(b.titles.find((t) => t.title === 'Heat')!.status).toBe('upNext');
    expect(b.titles.find((t) => t.title === 'Cats')!.status).toBe('passed');
    expect(b.titles.find((t) => t.title === 'Alien')!.status).toBe('watched');
  });
  it("Ken's file imports with exact counts", () => {
    store.get().settings.firstImportDone = false;
    const plan = planImport(parseImport(FILE), 'replace');
    expect(plan.counts).toEqual({ watched: 1066, upNext: 1, suggestions: 1580, passed: 0, unclear: 77, people: 12 });
    expect(plan.cleanup!.removed).toEqual([]); // pre-cleaned
    expect(plan.aisles).toHaveLength(19);
    expect(plan.aisles[3].name).toBe('Gambling & Cons');
    const rounders = plan.result.find((t) => t.title === 'Rounders')!;
    expect(rounders.aisleId).toBe('gambling-cons');
    expect(rounders.note).toBe('you wrote "Matt Damon poker"');
  });
});

describe('dedupe', () => {
  it('Deja Vu merges with Déjà Vu; Power ≠ The Power (2021)', () => {
    const idx = new DedupeIndex([blankTitle({ id: 'a', title: 'Déjà Vu', year: 2006 }), blankTitle({ id: 'b', title: 'Power', year: 2014, type: 'series' })]);
    expect(idx.find('Deja Vu', 2006)?.id).toBe('a');
    expect(idx.find('Deja Vu', null)?.id).toBe('a');
    expect(idx.find('The Power', 2021)).toBeUndefined();
  });
});

describe('cleanup', () => {
  it('removes every dating pattern', () => {
    for (const t of ['Love Island', 'Love Island USA', 'Love Is Blind: Japan', 'Too Hot to Handle', 'Married at First Sight Australia', 'The Bachelor', 'FBoy Island', 'The Ultimatum: Queer Love', 'Perfect Match', 'Love & Hip Hop: Atlanta', "Single's Inferno", '90 Day Fiancé', 'Geordie Shore', 'Buckhead Shore', 'Married to Medicine', 'The Real Housewives of Beverly Hills', 'The Real Housewives of New Jersey', 'Maury', "Ocean's Eleven", "Ocean's 8"])
      expect(isBlocked(t, null, 'reality'), t).toBe(true);
    expect(isBlocked('Hustlers', 2019, 'movie')).toBe(true);
  });
  it('keeps the false positives', () => {
    for (const t of FALSE_POSITIVES) expect(isBlocked(t, null, 'movie'), t).toBe(false);
    expect(isBlocked('Jersey Shore', 2009, 'reality')).toBe(false);
    expect(isBlocked('The Circle', 2017, 'movie')).toBe(false);
    expect(isBlocked('Catfish', 2010, 'documentary')).toBe(false);
  });
  it('strips refs and drops orphans; idempotent', () => {
    const list = [blankTitle({ id: '1', title: 'Love Island', type: 'reality', status: 'watched' }), blankTitle({ id: '2', title: 'Orphan', status: 'suggestion', becauseYouLiked: ['Love Island'] }),
      blankTitle({ id: '3', title: 'Keep', status: 'suggestion', becauseYouLiked: ['Love Island', 'Goodfellas'] }), blankTitle({ id: '4', title: 'Pick', status: 'watched', nextUp: { title: 'Perfect Match', year: 2023 } })];
    const r = runCleanup(list);
    expect(r.kept.map((t) => t.id)).toEqual(['3', '4']);
    expect(r.kept[0].becauseYouLiked).toEqual(['Goodfellas']);
    expect(r.kept[1].nextUp).toBeNull();
    expect(runCleanup(r.kept).kept).toEqual(r.kept);
  });
});

describe('bulk text', () => {
  it('parses a messy 30-line list with sections and markers', () => {
    const text = `WATCHED:\n- Goodfellas (1990)\n• the wire\n1. Rounders - Matt Damon poker game movie\nCasino 1995\nPrimer\nTenet ✓\n\nWANT TO WATCH:\nCroupier\nCoherence 2013\nThe Card Counter (2021)\nOwning Mahowny?\nDark (series)\nLooper\n\nseen:\nHeat, Narc, Serpico\nTraining Day (2001) (watched)\n🎬 End of Watch\nLove Island\nMob Wives\n\nto watch:\nThief 1981\nThe Hustler (1961)\nTimecop\nCop Land\nState of Grace\nMean Streets\nKing of New York\nBlow`;
    const rows = parseBulkText(text);
    expect(rows.length).toBe(27);
    expect(rows.find((r) => r.title === "End of Watch")?.status).toBe("watched");
    expect(rows.find((r) => r.title === "Owning Mahowny")?.status).toBe("upNext");
    expect(rows.find((r) => r.title === 'Goodfellas')).toMatchObject({ year: 1990, status: 'watched' });
    expect(rows.find((r) => r.title === 'The Wire')?.status).toBe('watched');
    expect(rows.find((r) => r.title === 'Rounders')?.note).toMatch(/Matt Damon/);
    expect(rows.find((r) => r.title === 'Croupier')?.status).toBe('upNext');
    expect(rows.find((r) => r.title === 'Dark')?.type).toBe('series');
    expect(rows.find((r) => r.title === 'Narc')?.status).toBe('watched');
    expect(rows.find((r) => r.title === 'Thief')).toMatchObject({ year: 1981, status: 'upNext' });
  });
});

describe('store round trip', () => {
  beforeAll(async () => { await db.delete(); await db.open(); });
  it('seeds from the bundled file, exports v2, wipes, re-imports deep-equal; re-import adds 0', async () => {
    await init();
    const s = store.get();
    expect(s.titles.filter((t) => t.status === 'watched')).toHaveLength(1066);
    expect(s.titles.filter((t) => t.status === 'suggestion')).toHaveLength(1580);
    expect(s.fragments.filter((f) => f.kind === 'unclear')).toHaveLength(77);
    const exp = snapshot();
    await wipeAll();
    expect(store.get().titles).toHaveLength(0);
    await commitImport(parseImport(JSON.stringify(exp)), 'replace', { silent: true });
    const back = snapshot();
    const norm = (x: any) => JSON.stringify([...x.titles].sort((a: any, b: any) => a.id.localeCompare(b.id)));
    expect(norm(back)).toBe(norm(exp));
    expect(back.fragments).toEqual(exp.fragments);
    const plan = planImport(parseImport(FILE), 'merge');
    expect(plan.added).toBe(0);
    // legacy v1 export keeps the old shape
    const legacy = exportLegacyV1(store.get());
    expect(legacy.gems).toHaveLength(1066);
    expect(Object.values(legacy.shelves).reduce((n: number, sh: any) => n + Object.keys(sh.items).length, 0)).toBeGreaterThan(1000);
    expect(detect(legacy)).toBe('legacyV1');
  });
});
