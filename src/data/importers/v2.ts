import { ExportV2Schema, blankTitle, type Title } from '../model';
import type { ImportBundle } from './legacyShelves';

export function importV2(o: any): ImportBundle & { feedback: any[]; seenSuggestionKeys: string[]; cleanupLog: any[]; settings: any } {
  const parsed = ExportV2Schema.parse(o);
  const titles = (parsed.titles as any[]).map((t) => blankTitle({ ...t }) as Title);
  return { titles, aisles: parsed.aisles as any, fragments: (o.fragments ?? []) as any, feedback: o.feedback ?? [],
    seenSuggestionKeys: o.seenSuggestionKeys ?? [], cleanupLog: o.cleanupLog ?? [], settings: o.settings ?? {} };
}
