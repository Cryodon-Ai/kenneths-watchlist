import { store } from '../../data/repo';
import { sleep } from '../queue';

export interface AiProvider { name: string; available(): boolean; complete(prompt: string, opts?: { json?: boolean }): Promise<string> }
export class AiRateLimit extends Error {}
export class NoAiKey extends Error { constructor() { super('Add a free Gemini key in Settings to use AI features.'); } }

/** Gemini free tier, called client-side (key stays on the device). */
export const gemini: AiProvider = {
  name: 'Gemini',
  available: () => !!store.get().settings.geminiKey?.trim(),
  async complete(prompt, opts = {}) {
    const { geminiKey, geminiModel } = store.get().settings;
    if (!geminiKey) throw new NoAiKey();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel || 'gemini-2.5-flash'}:generateContent?key=${encodeURIComponent(geminiKey.trim())}`;
    const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.8, ...(opts.json ? { responseMimeType: 'application/json' } : {}) } };
    for (let attempt = 0; attempt < 3; attempt++) {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (r.status === 429) { aiStatus.emit('Free-tier limit reached, resuming in 30 s…'); await sleep(30000); aiStatus.emit(''); continue; }
      if (!r.ok) throw new Error(`Gemini error ${r.status}: ${(await r.text()).slice(0, 200)}`);
      const j = await r.json();
      return j.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') ?? '';
    }
    throw new AiRateLimit('Gemini free-tier limit reached. Try again in a minute.');
  },
};

/** Claude artifact provider (Phase 1 compatibility; present only inside claude.ai). */
export const claudeArtifact: AiProvider = {
  name: 'Claude',
  available: () => typeof (globalThis as any).window?.claude?.complete === 'function',
  complete: (prompt) => (window as any).claude.complete(prompt),
};

export function ai(): AiProvider | null { return [claudeArtifact, gemini].find((p) => p.available()) ?? null; }
export const hasAi = () => !!ai();

export const aiStatus = (() => { const ls = new Set<(s: string) => void>(); return { on: (f: (s: string) => void) => { ls.add(f); return () => ls.delete(f); }, emit: (s: string) => ls.forEach((f) => f(s)) }; })();

/** Defensive JSON parse: strips fences and finds the first JSON array/object. */
export function parseJsonLoose<T = any>(text: string): T {
  const t = text.replace(/```(?:json)?/gi, '').trim();
  try { return JSON.parse(t); } catch { /* fall through */ }
  const a = Math.min(...['[', '{'].map((c) => { const i = t.indexOf(c); return i < 0 ? Infinity : i; }));
  const b = Math.max(t.lastIndexOf(']'), t.lastIndexOf('}'));
  if (a === Infinity || b < a) throw new Error('AI did not return JSON');
  return JSON.parse(t.slice(a, b + 1));
}
export async function completeJson<T = any>(prompt: string): Promise<T> {
  const p = ai(); if (!p) throw new NoAiKey();
  const full = `${prompt}\n\nRespond with JSON only. No prose, no code fences.`;
  try { return parseJsonLoose<T>(await p.complete(full, { json: true })); }
  catch (e) { if (e instanceof NoAiKey || e instanceof AiRateLimit) throw e; return parseJsonLoose<T>(await p.complete(full + '\nYour last reply was not valid JSON. Return valid JSON.', { json: true })); }
}
