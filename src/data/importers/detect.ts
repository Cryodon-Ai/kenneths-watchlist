import { tolerantParse } from './common';

export type DetectedFormat = 'v2' | 'legacyV1' | 'shelves' | 'unknown';
export function detect(input: unknown): DetectedFormat {
  if (!input || typeof input !== 'object') return 'unknown';
  const o = input as Record<string, unknown>;
  if (o.app === 'kenneths-watchlist' && o.v === 2 && Array.isArray(o.titles)) return 'v2';
  if (Array.isArray(o.gems) || Array.isArray(o.mightHaveMissed)) return 'legacyV1';
  if (o.shelves && typeof o.shelves === 'object') return 'shelves';
  return 'unknown';
}
export function parseAny(text: string): { data: unknown; format: DetectedFormat } {
  let data: unknown;
  try { data = tolerantParse(text); } catch { return { data: null, format: 'unknown' }; }
  return { data, format: detect(data) };
}
