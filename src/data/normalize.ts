/** Title normalization used for dedupe keys, search and blocklist checks. */
export function stripAccents(s: string): string {
  return s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
}
/** "The Déjà Vu & Co." -> "dejavuandco" (lowercase, accents/punct stripped, leading "the" dropped, & -> and) */
export function normTitle(s: string | null | undefined): string {
  let t = stripAccents(s ?? '').toLowerCase().replace(/&/g, ' and ');
  t = t.replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(/^the /, '');
  return t.replace(/ /g, '');
}
/** Normalized with spaces kept (for prefix rules like "love island ...") */
export function normSpaced(s: string | null | undefined): string {
  return stripAccents(s ?? '').toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}
export function slugify(s: string): string {
  return stripAccents(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
export function titleKey(title: string, year: number | null | undefined): string {
  return `${normTitle(title)}|${year || 0}`;
}
export function localId(title: string, year: number | null | undefined): string {
  return `local:${slugify(title) || 'untitled'}-${year || 0}`;
}
/** legacy mark key: lowercase alphanumerics */
export function markKey(title: string): string {
  return stripAccents(title).toLowerCase().replace(/[^a-z0-9]/g, '');
}
