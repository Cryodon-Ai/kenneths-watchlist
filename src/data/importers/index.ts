import { parseAny, type DetectedFormat } from './detect';
import { importLegacyV1 } from './legacyV1';
import { importShelves, type ImportBundle } from './legacyShelves';
import { importV2 } from './v2';

export interface ParsedImport extends ImportBundle {
  format: DetectedFormat; feedback?: any[]; seenSuggestionKeys?: string[]; cleanupLog?: any[]; settings?: any;
}
export function parseImport(input: string | unknown): ParsedImport {
  const { data, format } = typeof input === 'string' ? parseAny(input) : { data: input, format: undefined as any };
  const fmt: DetectedFormat = format ?? (typeof input === 'string' ? 'unknown' : (require_detect(data)));
  if (fmt === 'v2') return { format: fmt, ...importV2(data) };
  if (fmt === 'legacyV1') return { format: fmt, ...importLegacyV1(data) };
  if (fmt === 'shelves') return { format: fmt, ...importShelves(data) };
  throw new Error("That doesn't look like a watchlist file. Try a JSON export from Kenneth's Watchlist (old or new), or paste the SNAPSHOT text.");
}
import { detect } from './detect';
function require_detect(d: unknown) { return detect(d); }
export { detect };
