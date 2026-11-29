import type { MediaType, Status } from '../model';

export interface BulkRow {
  raw: string; title: string; year: number | null; status: Status; type: MediaType | null;
  confidence: 'high' | 'low'; note: string | null;
}
const WATCHED_HDR = /^(watched|seen|gems?|already (seen|watched)|done|finished|have seen|✓|✅)\b/i;
const WANT_HDR = /^(want( to)?( watch)?|to ?watch|up ?next|watchlist|wishlist|queue|later|haven'?t seen|not seen)\b/i;

/** Split a messy pasted list into rows. Section headers set the default status; per-line markers override. */
export function parseBulkText(text: string, defaultStatus: Status = 'watched'): BulkRow[] {
  let section: Status = defaultStatus;
  const rows: BulkRow[] = [];
  const lines = text.replace(/\r/g, '').split('\n');
  for (let line of lines) {
    line = line.trim();
    if (!line) continue;
    const hdr = line.replace(/[:\-–—=#*]+$/g, '').replace(/^[#*\s]+/, '').trim();
    if (/[:]$/.test(line) || /^#+\s/.test(line) || (hdr.length < 30 && (WATCHED_HDR.test(hdr) || WANT_HDR.test(hdr)) && hdr.split(' ').length <= 4)) {
      if (WANT_HDR.test(hdr)) { section = 'upNext'; continue; }
      if (WATCHED_HDR.test(hdr)) { section = 'watched'; continue; }
      if (/:$/.test(line)) continue; // other heading
    }
    // a single line can hold several comma/semicolon/pipe-separated titles when there are no years inside
    const parts = /[;|]/.test(line) || (line.split(',').length > 2 && !/\(\d{4}\)/.test(line)) ? line.split(/[;|,]/) : [line];
    for (let p of parts) {
      p = p.trim(); if (!p) continue;
      rows.push(parseLine(p, section));
    }
  }
  return rows;
}

export function parseLine(raw: string, section: Status): BulkRow {
  let s = raw.replace(/^[\s\-–—•*·>\d]+[.)]\s+/, '').replace(/^[\s\-–—•*·>]+/, '');
  let status = section; let confidence: 'high' | 'low' = 'high';
  if (/(^|\s)(✓|✅|☑)|\((seen|watched)\)|\b(seen it|watched)\s*$/i.test(s)) status = 'watched';
  if (/\((want|to watch)\)|\bwant\s*$|\?\s*$|🍿/i.test(s)) status = 'upNext';
  s = s.replace(/(✓|✅|☑|🍿)/g, '').replace(/\((seen|watched|want|to watch)\)/gi, '').replace(/\b(seen it|watched|want)\s*$/i, '').replace(/\?+\s*$/, '');
  s = s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').trim();
  let year: number | null = null;
  const ym = s.match(/[([]\s*((?:19|20)\d{2})\s*[)\]]/) ?? s.match(/\s[-–—]\s*((?:19|20)\d{2})\s*$/) ?? s.match(/\s((?:19|20)\d{2})\s*$/);
  if (ym) { year = Number(ym[1]); s = s.replace(ym[0], '').trim(); }
  let type: MediaType | null = null;
  if (/\b(tv|series|show|season \d+|s\d+)\b/i.test(s)) { type = 'series'; s = s.replace(/\s*[([]?\b(tv|series|show)\b[)\]]?\s*/ig, ' ').trim(); }
  if (/\b(movie|film)\b/i.test(s)) { type = 'movie'; s = s.replace(/\s*[([]?\b(movie|film)\b[)\]]?\s*/ig, ' ').trim(); }
  let note: string | null = null;
  const nm = s.match(/\s[-–—:]\s(.+)$/);
  if (nm && nm[1].split(' ').length > 2) { note = nm[1].trim(); s = s.slice(0, nm.index).trim(); }
  s = s.replace(/\s{2,}/g, ' ').replace(/^["'“”]+|["'“”]+$/g, '').trim();
  if (!year || s.length < 2 || s === s.toLowerCase()) confidence = 'low';
  // Title-case all-lowercase input
  if (s === s.toLowerCase()) s = s.replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(Of|The|A|An|And|In|On|To|For)\b/g, (w, _1, i) => (i === 0 ? w : w.toLowerCase()));
  return { raw, title: s, year, status, type, confidence, note };
}
