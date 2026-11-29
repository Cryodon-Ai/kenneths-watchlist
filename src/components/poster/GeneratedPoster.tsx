import { memo } from 'react';
import type { FocusTag, MediaType } from '../../data/model';
import { MEDIA_LABEL } from '../../data/model';

const FOCUS_COL: Record<FocusTag, [string, string]> = { 'dirty-cop': ['#0d1f5a', '#ff3b4e'], 'gangster-crime': ['#3a070b', '#d4af37'], gambling: ['#06351f', '#e8c14a'], 'time-travel': ['#1d0b45', '#22d3ee'] };
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/** Deterministic VHS one-sheet cover: gradient from title hash, tinted by focus area, display-font title. */
export const GeneratedPoster = memo(function GeneratedPoster({ title, year, type, focus, emoji }: { title: string; year: number | null; type: MediaType; focus?: FocusTag; emoji?: string }) {
  const h = hash(title);
  const hue = h % 360; const hue2 = (hue + 40 + (h >> 8) % 80) % 360;
  const [c1, c2] = focus ? FOCUS_COL[focus] : [`hsl(${hue} 45% 14%)`, `hsl(${hue2} 70% 52%)`];
  const words = title.toUpperCase().split(/\s+/);
  const lines: string[] = []; let cur = '';
  for (const w of words) { if ((cur + ' ' + w).trim().length > 11 && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  if (cur) lines.push(cur);
  const shown = lines.slice(0, 5); const fs = shown.length > 3 ? 30 : shown.some((l) => l.length > 9) ? 34 : 40;
  const id = `g${h}`;
  const stripe = (h >> 4) % 3;
  return (
    <svg viewBox="0 0 200 300" role="img" aria-label={`${title} poster`} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c1} /><stop offset="1" stopColor="#07070a" /></linearGradient>
        <radialGradient id={`${id}r`} cx=".8" cy=".15" r=".9"><stop offset="0" stopColor={c2} stopOpacity=".75" /><stop offset="1" stopColor={c2} stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="200" height="300" fill={`url(#${id})`} />
      <rect width="200" height="300" fill={`url(#${id}r)`} />
      {stripe === 0 && <g opacity=".5">{[0, 1, 2].map((i) => <rect key={i} x="0" y={226 + i * 9} width="200" height="4" fill={c2} opacity={1 - i * 0.3} />)}</g>}
      {stripe === 1 && <circle cx="160" cy="60" r="70" fill="none" stroke={c2} strokeOpacity=".35" strokeWidth="2" />}
      {stripe === 2 && <path d="M0 250 L200 170 L200 190 L0 270Z" fill={c2} opacity=".28" />}
      <rect x="10" y="10" width="180" height="280" rx="6" fill="none" stroke="#fff" strokeOpacity=".14" />
      <text x="16" y="34" fill="#fff" fillOpacity=".75" fontFamily="Inter, sans-serif" fontSize="11" fontWeight="700" letterSpacing="2">{MEDIA_LABEL[type].toUpperCase()}{year ? ` · ${year}` : ''}</text>
      <text x="184" y="36" textAnchor="end" fontSize="20">{emoji ?? '🎞️'}</text>
      <g fontFamily="'Bebas Neue', Impact, 'Arial Narrow', sans-serif" fontSize={fs} fill="#fff" letterSpacing="1.5">
        {shown.map((l, i) => <text key={i} x="16" y={300 - 36 - (shown.length - 1 - i) * (fs * 0.92)}>{l}</text>)}
      </g>
      <text x="16" y="284" fill="#fff" fillOpacity=".5" fontFamily="Inter, sans-serif" fontSize="8" letterSpacing="3">KENNETH'S WATCHLIST</text>
    </svg>
  );
});
