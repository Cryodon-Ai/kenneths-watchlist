import { useEffect, useMemo, useRef, useState } from 'react';
import { TopBar, Progress, Empty, Chip } from '../../components/common';
import { Poster } from '../../components/poster/Poster';
import { rate, store, updateTitle, useStore, toast } from '../../data/repo';
import { FOCUS_LABEL, FOCUS_TAGS, MEDIA_LABEL, type FocusTag, type Rating, type Title } from '../../data/model';
import { openTitle } from '../../ui';

type R = Exclude<Rating, null>;
const HINT: Record<R, [string, string]> = { liked: ['LIKED', '#3ddc97'], loved: ['LOVED', '#ff4d8d'], meh: ['MEH', '#ffb547'], disliked: ['NOPE', '#ff4d5e'] };

/** Rapid rate: swipe right = Liked, up = Loved, left = Meh, down = Didn't like. Buttons + keys 1–4, Space skip, Backspace undo. */
export function RateDeck() {
  const titles = useStore((s) => s.titles); const aisles = useStore((s) => s.aisles);
  const [focus, setFocus] = useState<FocusTag | ''>(''); const [aisle, setAisle] = useState('');
  const [skipped, setSkipped] = useState<Set<string>>(new Set()); const [history, setHistory] = useState<{ id: string; prev: Rating; prevStatus?: Title['status'] }[]>([]);
  const [streak, setStreak] = useState(0);
  const queue = useMemo(() => {
    const q = titles.filter((t) => t.status === 'watched' && !t.rating && !skipped.has(t.id) && (!focus || t.focusTags.includes(focus)) && (!aisle || t.aisleId === aisle));
    return q.sort((a, b) => b.focusTags.length - a.focusTags.length || (b.posterUrl ? 1 : 0) - (a.posterUrl ? 1 : 0));
  }, [titles, skipped, focus, aisle]); // eslint-disable-line
  const watched = titles.filter((t) => t.status === 'watched'); const rated = watched.filter((t) => t.rating).length;
  const cur = queue[0];
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null); const start = useRef<{ x: number; y: number } | null>(null);
  const [fly, setFly] = useState<R | 'skip' | null>(null);

  const doRate = async (r: R) => {
    if (!cur) return; setFly(r); navigator.vibrate?.(8);
    setHistory((h) => [...h.slice(-9), { id: cur.id, prev: cur.rating }]); setStreak((s) => s + 1);
    setTimeout(() => { setFly(null); setDrag(null); }, 180);
    await rate(cur.id, r);
  };
  const skip = () => { if (!cur) return; setFly('skip'); setTimeout(() => { setFly(null); setDrag(null); setSkipped((s) => new Set([...s, cur.id])); }, 150); };
  const notSeen = async () => { if (!cur) return; setHistory((h) => [...h.slice(-9), { id: cur.id, prev: cur.rating, prevStatus: 'watched' }]); await updateTitle(cur.id, { status: 'upNext' }); toast(`${cur.title} moved to Up Next`); };
  const undoLast = async () => {
    const last = history[history.length - 1]; if (!last) return;
    setHistory((h) => h.slice(0, -1));
    await updateTitle(last.id, last.prevStatus ? { status: last.prevStatus, rating: last.prev } : { rating: last.prev });
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select')) return;
      const m: Record<string, R> = { '1': 'loved', '2': 'liked', '3': 'meh', '4': 'disliked' };
      if (m[e.key]) { e.preventDefault(); void doRate(m[e.key]); }
      else if (e.key === ' ') { e.preventDefault(); skip(); } else if (e.key === 'Backspace') { e.preventDefault(); void undoLast(); }
      else if (e.key === 'ArrowRight') void doRate('liked'); else if (e.key === 'ArrowUp') void doRate('loved'); else if (e.key === 'ArrowLeft') void doRate('meh'); else if (e.key === 'ArrowDown') void doRate('disliked');
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });
  const dir = (d: { x: number; y: number } | null): R | null => { if (!d) return null; const ax = Math.abs(d.x), ay = Math.abs(d.y); if (Math.max(ax, ay) < 70) return null; return ax > ay ? (d.x > 0 ? 'liked' : 'meh') : d.y < 0 ? 'loved' : 'disliked'; };
  const hint = fly && fly !== 'skip' ? fly : dir(drag);
  const flyT = fly === 'liked' ? 'translate(120vw, 0) rotate(20deg)' : fly === 'meh' ? 'translate(-120vw, 0) rotate(-20deg)' : fly === 'loved' ? 'translate(0, -120vh)' : fly === 'disliked' ? 'translate(0, 120vh)' : fly === 'skip' ? 'scale(.8)' : null;

  return (
    <div className="wide">
      <TopBar back title="RATE DECK" right={<span className="muted small">🔥 {streak}</span>} />
      <div style={{ padding: '10px 0' }}>
        <div className="row small muted" style={{ marginBottom: 6 }}><span>{rated.toLocaleString()} / {watched.length.toLocaleString()} rated</span><span className="spacer" /><span>{queue.length.toLocaleString()} to go</span></div>
        <Progress value={rated} max={watched.length} />
      </div>
      <div className="chips">
        <Chip on={!focus} onClick={() => setFocus('')}>All</Chip>
        {FOCUS_TAGS.map((f) => <Chip key={f} on={focus === f} onClick={() => setFocus(f)}>{FOCUS_LABEL[f]}</Chip>)}
      </div>
      <select className="select" value={aisle} onChange={(e) => setAisle(e.target.value)} aria-label="Aisle"><option value="">All aisles</option>{aisles.map((a) => <option key={a.id} value={a.id}>{a.emoji} {a.name}</option>)}</select>
      {!cur ? <Empty icon="🏁" title="All caught up">Everything in this filter is rated.</Empty> : (
        <>
          <div className="deck" data-testid="rate-deck">
            {queue.slice(1, 4).reverse().map((t, i, arr) => <div key={t.id} className="deck-card" style={{ transform: `scale(${0.92 + 0.03 * (i - arr.length + 3)}) translateY(${(arr.length - i) * 10}px)`, opacity: 0.6 }}><Poster t={t} /></div>)}
            <div key={cur.id} className={`deck-card ${drag ? 'dragging' : ''}`} role="group" aria-label={`${cur.title}, ${cur.year ?? ''}`}
              style={{ transform: flyT ?? (drag ? `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 18}deg)` : undefined), opacity: fly ? 0 : 1 }}
              onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); start.current = { x: e.clientX, y: e.clientY }; setDrag({ x: 0, y: 0 }); }}
              onPointerMove={(e) => { if (start.current) setDrag({ x: e.clientX - start.current.x, y: e.clientY - start.current.y }); }}
              onPointerUp={() => { const d = dir(drag); const moved = drag && Math.hypot(drag.x, drag.y) > 8; start.current = null; if (d) void doRate(d); else { setDrag(null); if (!moved) openTitle(cur); } }}
              onPointerCancel={() => { start.current = null; setDrag(null); }}>
              {hint && <div className="deck-hint" style={{ opacity: 1, color: HINT[hint][1], borderColor: HINT[hint][1] }}>{HINT[hint][0]}</div>}
              <Poster t={cur} eager size="w500" showRating={false} />
              <div style={{ textAlign: 'center', marginTop: 10 }}><strong style={{ fontSize: 18 }}>{cur.title}</strong><div className="muted small">{[cur.year, MEDIA_LABEL[cur.type]].filter(Boolean).join(' · ')}</div></div>
            </div>
            {queue.slice(1, 6).map((t) => t.posterUrl && <link key={t.id} rel="prefetch" href={t.posterUrl} />)}
          </div>
          <div className="rate-actions">
            <button className="btn" onClick={() => doRate('disliked')} aria-label="Didn't like (4)">👎<span className="small">Nope</span></button>
            <button className="btn" onClick={() => doRate('meh')} aria-label="Meh (3)">😐<span className="small">Meh</span></button>
            <button className="btn" onClick={() => doRate('liked')} aria-label="Liked (2)">👍<span className="small">Liked</span></button>
            <button className="btn primary" onClick={() => doRate('loved')} aria-label="Loved (1)">❤️<span className="small">Loved</span></button>
          </div>
          <div className="row" style={{ marginTop: 8, gap: 6 }}>
            <button className="btn sm" onClick={skip}>Skip</button>
            <button className="btn sm" onClick={notSeen}>Haven't seen it</button>
            <span className="spacer" />
            <button className="btn sm ghost" onClick={undoLast} disabled={!history.length}>↶ Undo</button>
          </div>
          <p className="muted small" style={{ textAlign: 'center' }}>Swipe → liked · ↑ loved · ← meh · ↓ nope. Keys 1–4, Space, ⌫.</p>
        </>
      )}
    </div>
  );
}
export const _unused = store;
