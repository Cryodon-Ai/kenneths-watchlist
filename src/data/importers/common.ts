import type { MediaType, Rating } from '../model';

export const KCODE: Record<string, MediaType> = { M: 'movie', S: 'series', D: 'documentary', R: 'reality', A: 'animated' };
export const TYPE_NAME: Record<string, MediaType> = {
  movie: 'movie', series: 'series', documentary: 'documentary', reality: 'reality', animated: 'animated',
  tv: 'series', show: 'series', doc: 'documentary', anime: 'animated',
};
export function toType(v: string | null | undefined): MediaType {
  if (!v) return 'movie';
  return KCODE[v] ?? TYPE_NAME[v.toLowerCase()] ?? 'movie';
}
export function toRating(v: string | null | undefined): Rating {
  if (!v) return null;
  const s = v.toLowerCase();
  if (s.startsWith('love')) return 'loved';
  if (s.startsWith('like')) return 'liked';
  if (s === 'meh') return 'meh';
  if (s.startsWith('dis') || s === 'didntlike') return 'disliked';
  return null;
}
/** Tolerant JSON parse: strips JS wrappers like `const SNAPSHOT = {...};`, then tries JSON, then a JSON5-ish fix-up. */
export function tolerantParse(text: string): unknown {
  const t = text.trim();
  try { return JSON.parse(t); } catch { /* fallthrough */ }
  const a = t.indexOf('{'); const b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('No JSON object found');
  const body = t.slice(a, b + 1);
  try { return JSON.parse(body); } catch { /* fallthrough */ }
  // JSON5-ish: single quotes, unquoted keys, trailing commas, comments
  const fixed = body
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'])\/\/.*$/gm, '$1')
    .replace(/'((?:[^'\\]|\\.)*)'/g, (_m, s: string) => JSON.stringify(s.replace(/\\'/g, "'")))
    .replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":')
    .replace(/,\s*([}\]])/g, '$1');
  return JSON.parse(fixed);
}
