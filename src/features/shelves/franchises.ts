import type { Title } from '../../data/model';
import { normSpaced } from '../../data/normalize';

/** Franchise grouping: Power universe, Butterfly Effect, Terminator, Godfather, etc. */
export const FRANCHISES: { name: string; test: RegExp }[] = [
  { name: 'Power universe', test: /^(power( book [ivx]+.*)?|bmf)$/ },
  { name: 'The Butterfly Effect', test: /^the butterfly effect/ },
  { name: 'Terminator', test: /^(the )?terminator/ },
  { name: 'The Godfather', test: /^the godfather/ },
  { name: 'Back to the Future', test: /^back to the future/ },
  { name: 'John Wick', test: /^john wick/ },
  { name: 'Bad Boys', test: /^bad boys/ },
  { name: 'Saw', test: /^saw\b/ },
  { name: 'The Conjuring universe', test: /^(the conjuring|annabelle|the nun)/ },
  { name: 'Scream', test: /^scream\b/ },
  { name: 'Final Destination', test: /^final destination/ },
  { name: 'Halloween', test: /^halloween\b/ },
  { name: 'The Purge', test: /^the (first )?purge/ },
  { name: 'Friday', test: /^(next )?friday( after next)?$/ },
  { name: 'Den of Thieves', test: /^den of thieves/ },
];
export function franchiseOf(t: Title): string | null {
  const n = normSpaced(t.title);
  return FRANCHISES.find((f) => f.test.test(n))?.name ?? null;
}
export function groupFranchises(titles: Title[]): Map<string, Title[]> {
  const m = new Map<string, Title[]>();
  for (const t of titles) { const f = franchiseOf(t); if (!f) continue; const a = m.get(f) ?? []; a.push(t); m.set(f, a); }
  for (const [k, v] of m) { if (v.length < 2) m.delete(k); else v.sort((a, b) => (a.year ?? 0) - (b.year ?? 0)); }
  return m;
}
