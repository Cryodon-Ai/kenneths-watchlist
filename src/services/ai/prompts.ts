export const discoverPrompt = (profile: string, exclude: string[], n: number, focus: string | null, moreLike: string | null) => `${profile}
Suggest ${n} real movies or TV series Ken has NOT seen (any era: pre-1990 classics through titles releasing in the next few months).
${focus ? `Focus this batch on: ${focus}.` : 'About 70% from his four focus areas, at least one wildcard outside them, at least one pre-1995 title.'}
${moreLike ? `Lean heavily toward titles like "${moreLike}".` : ''}
Do not suggest any of these (already seen or shown): ${exclude.slice(0, 250).join('; ')}.
Never suggest dating or relationship reality shows, the Ocean's movies, or Hustlers. Only real, verifiable titles.
Return a JSON array of objects: {"title": string, "year": number, "type": "movie"|"series", "focusTag": "dirty-cop"|"gangster-crime"|"gambling"|"time-travel"|null, "becauseOf": string (one title from his list), "why": string (1-2 sentences, specific, no spoilers), "cast": string[] (up to 3)}.`;

export const huntParsePrompt = (q: string) => `A user is trying to recall a movie or TV show from a fragment: "${q}".
Parse it to JSON: {"people": string[], "plotKeywords": string[], "genres": string[], "era": string|null, "type": "movie"|"series"|null, "platform": string|null}.`;

export const huntCandidatesPrompt = (q: string, profile: string) => `Identify the movie or TV show from this fragment of memory: "${q}".
Context about the viewer: ${profile.slice(0, 600)}
Return a JSON array of up to 8 candidates, most likely first: {"title": string, "year": number, "type": "movie"|"series", "reason": string (one line, cite which detail matches)}. Only real titles.`;

export const fillPrompt = (items: { title: string; year: number | null; type: string; aisle: string; note: string | null }[], aisles: string[]) => `You are enriching a personal movie/TV watchlist. For each item, fill missing details.
Aisles to choose from: ${aisles.join(' | ')}.
Items: ${JSON.stringify(items)}
Return a JSON array in the same order: {"title": canonical title, "year": number, "type": "movie"|"series"|"documentary"|"reality"|"animated", "aisle": one of the aisles, "focusTags": subset of ["dirty-cop","gangster-crime","gambling","time-travel"], "summary": string (<=140 chars), "sameYearPick": a different title from the same year he'd like, "nextUp": {"title": string, "year": number} (what to watch next), "cast": string[] (top 4), "directors": string[], "runtimeMin": number|null}.`;

export const bulkClassifyPrompt = (rows: { line: string; section: string }[], aisles: string[]) => `Classify these pasted watchlist lines. Each line has the section it came from (watched or upNext).
Aisles: ${aisles.join(' | ')}.
Lines: ${JSON.stringify(rows)}
Return a JSON array in the same order: {"title": canonical title (fix typos), "year": number|null, "type": "movie"|"series"|"documentary"|"reality"|"animated", "aisle": one aisle, "status": "watched"|"upNext", "focusTags": string[], "note": string|null (<=80 chars), "confidence": "high"|"low"}.`;

export const tonightPrompt = (mood: string[], time: string, candidates: string[]) => `Pick 3 titles for tonight from this list for mood [${mood.join(', ')}] and time "${time}": ${candidates.slice(0, 80).join('; ')}.
Return JSON array: {"title": string, "reason": string (one line)}.`;
