import { useSyncExternalStore } from 'react';
import type { Title } from './data/model';

interface UI { detail: Title | null; random5: boolean; rateFor: Title | null; person: string | null }
let ui: UI = { detail: null, random5: false, rateFor: null, person: null };
const ls = new Set<() => void>();
export const uiStore = { get: () => ui, set: (p: Partial<UI>) => { ui = { ...ui, ...p }; ls.forEach((l) => l()); }, sub: (l: () => void) => { ls.add(l); return () => ls.delete(l); } };
export function useUI() { return useSyncExternalStore(uiStore.sub, uiStore.get, uiStore.get); }
export const openTitle = (t: Title) => uiStore.set({ detail: t });
export const closeTitle = () => uiStore.set({ detail: null });
export const openPerson = (name: string) => { uiStore.set({ detail: null }); location.hash = `#/more/person/${encodeURIComponent(name)}`; };
