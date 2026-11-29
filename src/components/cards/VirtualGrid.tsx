import { useLayoutEffect, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { Title } from '../../data/model';
import { MEDIA_LABEL } from '../../data/model';
import { TitleCard } from './TitleCard';
import { Poster } from '../poster/Poster';
import { useScrollEl } from '../common';
import { openTitle } from '../../ui';

function useCols(ref: React.RefObject<HTMLDivElement | null>, compact = false) {
  const [w, setW] = useState(360);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth);
    return () => ro.disconnect();
  }, [ref]);
  const cols = w < 480 ? (compact ? 3 : 2) : w < 700 ? (compact ? 4 : 3) : w < 900 ? 4 : w < 1200 ? 5 : 6;
  return { cols, w };
}

/** Virtualized poster grid over the app's main scroll container (handles 1,000+ titles smoothly). */
export function VirtualGrid({ titles, sub, compact }: { titles: Title[]; sub?: (t: Title) => string; compact?: boolean }) {
  const ref = useRef<HTMLDivElement>(null); const scroll = useScrollEl();
  const { cols, w } = useCols(ref, compact);
  const gap = 12; const cardW = (w - gap * (cols - 1)) / cols; const rowH = cardW * 1.5 + 54;
  const rows = Math.ceil(titles.length / cols);
  const [margin, setMargin] = useState(0);
  useLayoutEffect(() => { if (ref.current && scroll.current) setMargin(ref.current.getBoundingClientRect().top - scroll.current.getBoundingClientRect().top + scroll.current.scrollTop); }, [scroll, titles.length]);
  const v = useVirtualizer({ count: rows, getScrollElement: () => scroll.current, estimateSize: () => rowH + gap, overscan: 4, scrollMargin: margin });
  return (
    <div ref={ref} style={{ height: v.getTotalSize(), position: 'relative' }}>
      {v.getVirtualItems().map((r) => (
        <div key={r.key} className="pgrid" style={{ ['--cols' as any]: cols, position: 'absolute', top: 0, left: 0, right: 0, transform: `translateY(${r.start - margin}px)` }}>
          {titles.slice(r.index * cols, r.index * cols + cols).map((t, i) => <TitleCard key={t.id} t={t} eager={r.index < 2 && i < 6} sub={sub?.(t)} />)}
        </div>
      ))}
    </div>
  );
}
const STATUS = { watched: 'Watched', upNext: 'Up Next', suggestion: 'Suggestion', passed: 'Passed', dismissed: 'Not for me' } as const;
export function VirtualList({ titles, meta }: { titles: Title[]; meta?: (t: Title) => string }) {
  const ref = useRef<HTMLDivElement>(null); const scroll = useScrollEl();
  const [margin, setMargin] = useState(0);
  useLayoutEffect(() => { if (ref.current && scroll.current) setMargin(ref.current.getBoundingClientRect().top - scroll.current.getBoundingClientRect().top + scroll.current.scrollTop); }, [scroll, titles.length]);
  const v = useVirtualizer({ count: titles.length, getScrollElement: () => scroll.current, estimateSize: () => 96, overscan: 8, scrollMargin: margin });
  return (
    <div ref={ref} style={{ height: v.getTotalSize(), position: 'relative' }}>
      {v.getVirtualItems().map((r) => { const t = titles[r.index]; return (
        <button key={t.id} type="button" className="list-row" onClick={() => openTitle(t)} style={{ position: 'absolute', top: 0, left: 0, right: 0, transform: `translateY(${r.start - margin}px)` }}>
          <Poster t={t} size="w185" />
          <div style={{ minWidth: 0 }}>
            <div className="t">{t.title}</div>
            <div className="m">{[t.year, MEDIA_LABEL[t.type], meta ? meta(t) : STATUS[t.status]].filter(Boolean).join(' · ')}</div>
            {t.note && <div className="m" style={{ fontStyle: 'italic' }}>“{t.note}”</div>}
          </div>
        </button>
      ); })}
    </div>
  );
}
