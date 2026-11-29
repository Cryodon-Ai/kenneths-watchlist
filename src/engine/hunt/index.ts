import MiniSearch from 'minisearch';
import type { Aisle, FocusTag, Title } from '../../data/model';
import { normTitle, stripAccents } from '../../data/normalize';
import { parseQuery, type ParsedQuery } from './parseQuery';

const FOCUS_WORDS: Record<FocusTag, string> = {
  'dirty-cop': 'dirty cop cops corrupt police crooked undercover detective', 'gangster-crime': 'gangster mob mafia crime drug dealer kingpin',
  gambling: 'gambling gambler poker casino blackjack betting cards con artist', 'time-travel': 'time travel timetravel loop timeloop multiverse parallel timeline paradox',
};
export interface Doc { id: string; title: string; alt: string; note: string; cast: string; people: string; tags: string; overview: string; year: number | null }
export interface HuntResult { title: Title; score: number; reasons: string[]; onList: boolean }

const processTerm = (t: string) => { const s = stripAccents(t.toLowerCase()).replace(/[^a-z0-9]/g, ''); return s.length ? s : null; };

export class HuntIndex {
  private ms: MiniSearch<Doc>; private byId = new Map<string, Title>();
  constructor(titles: Title[], aisles: Aisle[]) {
    this.ms = new MiniSearch<Doc>({ fields: ['title', 'alt', 'note', 'cast', 'people', 'tags', 'overview'], storeFields: ['id'], processTerm,
      searchOptions: { processTerm } });
    const aisleName = new Map(aisles.map((a) => [a.id, a.name]));
    const docs: Doc[] = [];
    for (const t of titles) {
      this.byId.set(t.id, t);
      docs.push({ id: t.id, title: t.title, alt: [...t.altTitles, normTitle(t.title)].join(' '), note: t.note ?? '', cast: t.cast.join(' · '),
        people: [...t.directors, ...t.creators].join(' · '),
        tags: [t.focusTags.map((f) => FOCUS_WORDS[f]).join(' '), aisleName.get(t.aisleId) ?? '', t.genres.join(' '), t.keywords.join(' '), t.type, t.network ?? ''].join(' '),
        overview: t.overview ?? '', year: t.year });
    }
    this.ms.addAll(docs);
  }
  get size() { return this.byId.size; }

  search(raw: string, opts: { onListOnly?: boolean; limit?: number; refine?: Refine } = {}): HuntResult[] {
    const pq = parseQuery(raw);
    if (!pq.terms && !pq.decade && !pq.type) return [];
    const nterms = pq.terms.split(' ').filter(Boolean).length || 1;
    const res = pq.terms ? this.ms.search(pq.terms, { prefix: (term) => term.length >= 3, fuzzy: (term) => (term.length >= 5 ? 0.25 : term.length >= 4 ? 1 : false) as any,
      boost: { title: 5, alt: 3, note: 3.5, cast: 3, people: 2.5, tags: 1.6, overview: 0.8 }, combineWith: 'OR' }) : [...this.byId.keys()].map((id) => ({ id, score: 1, terms: [], queryTerms: [], match: {} } as any));
    const qn = normTitle(raw);
    const out: HuntResult[] = [];
    for (const r of res) {
      const t = this.byId.get(r.id); if (!t) continue;
      if (!passes(t, pq, opts.refine)) continue;
      const onList = t.source !== 'catalog';
      if (opts.onListOnly && !onList) continue;
      let score = r.score * Math.pow(Math.min(1, (r.queryTerms?.length ?? 1) / nterms), 2);
      const tn = normTitle(t.title);
      if (qn.length >= 3 && tn.startsWith(qn)) score *= 3; else if (qn.length >= 4 && tn.includes(qn)) score *= 1.8;
      if (t.status === 'watched') score *= 1.15;
      out.push({ title: t, score, reasons: reasonsFrom(r.match), onList });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, opts.limit ?? 60);
  }
}
export interface Refine { series?: boolean; older?: boolean; notIds?: string[]; actor?: string }
function passes(t: Title, pq: ParsedQuery, rf?: Refine): boolean {
  if (pq.decade && (!t.year || t.year < pq.decade[0] || t.year > pq.decade[1])) return false;
  if (pq.type && pq.type !== t.type && !(pq.type === 'series' && t.type === 'reality')) return false;
  if (pq.preYear && t.year && t.year >= pq.preYear) return false;
  if (rf?.series && t.type !== 'series' && t.type !== 'reality') return false;
  if (rf?.older && (!t.year || t.year >= 2000)) return false;
  if (rf?.notIds?.includes(t.id)) return false;
  if (rf?.actor && !t.cast.some((c) => c.toLowerCase().includes(rf.actor!.toLowerCase()))) return false;
  return true;
}
const FIELD_LABEL: Record<string, string> = { title: 'title', alt: 'title', note: 'your note', cast: 'cast', people: 'director', tags: 'tag', overview: 'plot' };
function reasonsFrom(match: Record<string, string[]>): string[] {
  const by = new Map<string, Set<string>>();
  for (const [term, fields] of Object.entries(match ?? {})) for (const f of fields) { const l = FIELD_LABEL[f] ?? f; if (!by.has(l)) by.set(l, new Set()); by.get(l)!.add(term); }
  return [...by.entries()].map(([l, terms]) => `${l}: ${[...terms].slice(0, 3).join(', ')}`);
}
