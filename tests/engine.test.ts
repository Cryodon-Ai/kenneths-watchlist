import { describe, it, expect, beforeAll } from 'vitest';
import { db } from '../src/data/db';
import { init, store, backfillSeedMeta } from '../src/data/repo';
import { discover } from '../src/engine/discover';
import { isBlocked } from '../src/data/cleanup';
import { random5 } from '../src/engine/random5';
import { tonight } from '../src/engine/tonight';
import { HuntIndex } from '../src/engine/hunt';
import { catalogTitles } from '../src/engine/candidates';
import { DedupeIndex } from '../src/data/merge';
import { normTitle } from '../src/data/normalize';

let seq = 42; const rnd = () => { seq = (seq * 16807) % 2147483647; return seq / 2147483647; };

beforeAll(async () => { await db.delete(); await db.open(); await init(); await backfillSeedMeta(); });

describe('Discover (zero keys, offline)', () => {
  it('20 runs: no repeats, no blocklisted, ~70% focus, real because lines', async () => {
    const shown = new Set<string>(); let focus = 0, total = 0;
    const watched = new Set(store.get().titles.filter((t) => t.status === 'watched').map((t) => normTitle(t.title)));
    for (let i = 0; i < 20; i++) {
      const b = await discover({ count: 8, rnd, online: false });
      expect(b.length).toBe(8);
      for (const s of b) {
        const k = `${normTitle(s.title)}|${s.year}`;
        expect(shown.has(k), `repeat ${s.title}`).toBe(false); shown.add(k);
        expect(isBlocked(s.title, s.year, s.type)).toBe(false);
        expect(s.because, `because for ${s.title}`).toBeTruthy();
        expect(watched.has(normTitle(s.because!)), `because ${s.because} must be watched`).toBe(true);
        expect(s.why).toBeTruthy();
        total++; if (s.focusTags.length) focus++;
      }
    }
    const share = focus / total;
    expect(share).toBeGreaterThan(0.55); expect(share).toBeLessThan(0.85);
  });
});

describe('Random 5 and Tonight', () => {
  it('Random 5 returns 5 per chip/source offline', () => {
    for (const chip of ['all', 'cop', 'gangster', 'gambling', 'time', 'horror']) expect(random5(chip, 'anything', rnd)).toHaveLength(5);
    expect(random5('all', 'rewatch', rnd).every((t) => t.status === 'watched')).toBe(true);
  });
  it('Tonight returns 3 picks', () => { expect(tonight(['gritty'], 'any', 'anything', false, rnd)).toHaveLength(3); });
});

describe('Hunt acceptance (local)', () => {
  const build = () => { const t = store.get().titles; const idx = new DedupeIndex(t); return new HuntIndex([...t, ...catalogTitles(t).filter((c) => !idx.find(c.title, c.year))], store.get().aisles); };
  it('acceptance queries', () => {
    const h = build();
    const top = (q: string, n = 1) => h.search(q).slice(0, n).map((r) => r.title.title);
    expect(top('jon bernthal dirty cop')[0]).toBe('We Own This City');
    expect(top('time loop spanish', 3)).toContain('Timecrimes');
    expect(top('matt damon poker')[0]).toBe('Rounders');
    expect(top('deja')[0]).toBe('Déjà Vu');
    expect(top('intersteller')[0]).toBe('Interstellar');
    expect(top('sopranoes')[0]).toBe('The Sopranos');
  });
  it('is fast (<50 ms per keystroke)', () => {
    const h = build(); const t0 = performance.now();
    for (const q of ['g', 'go', 'goo', 'good', 'goodf', 'goodfe']) h.search(q);
    expect((performance.now() - t0) / 6).toBeLessThan(50);
  });
});
