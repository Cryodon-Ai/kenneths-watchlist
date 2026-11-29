import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { FOCUS_LABEL, type FocusTag } from '../../data/model';
import { store, undo, useStore } from '../../data/repo';

export const ScrollCtx = createContext<{ current: HTMLElement | null }>({ current: null });
export const useScrollEl = () => useContext(ScrollCtx);

export function FocusChip({ tag }: { tag: FocusTag }) { return <span className={`tag ${tag}`}>{FOCUS_LABEL[tag]}</span>; }
export function Chip({ on, onClick, children, label }: { on?: boolean; onClick: () => void; children: ReactNode; label?: string }) {
  return <button type="button" className="chip" aria-pressed={!!on} onClick={onClick} aria-label={label}>{children}</button>;
}
export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([v, l]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
export function Empty({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
  return <div className="empty"><div className="big" aria-hidden>{icon}</div><p><strong>{title}</strong></p>{children}</div>;
}
export function Progress({ value, max }: { value: number; max: number }) {
  return <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemax={max}><i style={{ width: `${max ? (100 * value) / max : 0}%` }} /></div>;
}

/** Bottom sheet (side panel on desktop). Swipe down on the grab handle or tap the scrim to close; Esc closes. */
export function Sheet({ onClose, children, label, className = 'sheet' }: { onClose: () => void; children: ReactNode; label: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null); const startY = useRef<number | null>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', k); const prev = document.activeElement as HTMLElement | null; ref.current?.focus();
    return () => { removeEventListener('keydown', k); prev?.focus?.(); };
  }, [onClose]);
  return (
    <>
      <div className="scrim" onClick={onClose} aria-hidden />
      <div className={className} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} ref={ref}
        onTouchStart={(e) => { if ((ref.current?.scrollTop ?? 0) <= 0) startY.current = e.touches[0].clientY; }}
        onTouchMove={(e) => { if (startY.current != null && ref.current) { const dy = e.touches[0].clientY - startY.current; if (dy > 0) ref.current.style.transform = `translateY(${dy}px)`; } }}
        onTouchEnd={(e) => { if (startY.current != null && ref.current) { const dy = e.changedTouches[0].clientY - startY.current; ref.current.style.transform = ''; if (dy > 110) onClose(); } startY.current = null; }}>
        <div className="grab" aria-hidden />
        <button className="btn icon ghost sheet-close" onClick={onClose} aria-label="Close">✕</button>
        {children}
      </div>
    </>
  );
}

export function Toast() {
  const t = useStore((s) => s.toast);
  if (!t) return null;
  return <div className="toast" role="status" aria-live="polite">{t.text}{t.undo && store.get().undoStack.length > 0 && <button onClick={() => void undo()}>UNDO</button>}</div>;
}
export function TopBar({ title, right, back }: { title: ReactNode; right?: ReactNode; back?: boolean }) {
  return (
    <header className="topbar">
      {back && <button className="btn icon ghost" aria-label="Back" onClick={() => history.length > 1 ? history.back() : (location.hash = '#/more')}>‹</button>}
      <h1>{title}</h1>{right}
    </header>
  );
}
