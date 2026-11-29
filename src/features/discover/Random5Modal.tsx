import { useEffect, useState } from 'react';
import { Chip, Seg, Sheet, Empty } from '../../components/common';
import { Poster } from '../../components/poster/Poster';
import { RANDOM_CHIPS, random5, type RandomSource } from '../../engine/random5';
import type { Title } from '../../data/model';
import { addTitles, toast, useStore } from '../../data/repo';
import { openTitle, uiStore } from '../../ui';

export function Random5Modal() {
  const [chip, setChip] = useState('all'); const [src, setSrc] = useState<RandomSource>('anything'); const [aisle, setAisle] = useState('');
  const [picks, setPicks] = useState<Title[]>([]); const [added, setAdded] = useState<Set<string>>(new Set());
  const aisles = useStore((s) => s.aisles);
  const shuffle = () => { setPicks(random5(chip, src, Math.random, aisle || undefined)); setAdded(new Set()); };
  useEffect(shuffle, [chip, src, aisle]);
  const close = () => uiStore.set({ random5: false });
  const add = async (t: Title) => {
    await addTitles([{ ...t, status: 'upNext', source: 'random5' }], `Add ${t.title}`);
    setAdded(new Set([...added, t.id])); toast(`＋ ${t.title} added to Up Next`, true);
  };
  return (
    <Sheet onClose={close} label="Random 5" className="modal">
      <h2 style={{ font: "400 32px/1 var(--font-display)", letterSpacing: '.05em', margin: '4px 0 10px' }}>🎲 Random 5</h2>
      <div className="chips">{RANDOM_CHIPS.map((c) => <Chip key={c.id} on={chip === c.id} onClick={() => setChip(c.id)}>{c.label}</Chip>)}</div>
      <div className="row" style={{ marginBottom: 10 }}>
        <select className="select" value={aisle} onChange={(e) => setAisle(e.target.value)} aria-label="Aisle">
          <option value="">Any aisle</option>{aisles.map((a) => <option key={a.id} value={a.id}>{a.emoji} {a.name}</option>)}
        </select>
      </div>
      <Seg label="Source" value={src} onChange={setSrc} options={[['suggestions', 'Suggestions'], ['anything', 'Anything new'], ['rewatch', 'Rewatch Gems']]} />
      <div className="pgrid" style={{ ['--cols' as any]: 3, marginTop: 14 }} data-testid="random5-grid">
        {picks.map((t) => (
          <div key={t.id}>
            <button className="tcard" onClick={() => openTitle(t)} aria-label={`Details for ${t.title}`}><Poster t={t} /><div className="t">{t.title}</div><div className="m">{t.year}</div></button>
            {src !== 'rewatch' && <button className="btn sm block" style={{ marginTop: 6 }} disabled={added.has(t.id)} onClick={() => add(t)} aria-label={`Add ${t.title} to Up Next`}>{added.has(t.id) ? '✓ Added' : '＋ Up Next'}</button>}
          </div>
        ))}
      </div>
      {!picks.length && <Empty icon="🫙" title="Nothing matches that combo">Try another genre or source.</Empty>}
      <button className="hero-btn" style={{ marginTop: 16 }} onClick={shuffle}>🔀 SHUFFLE</button>
    </Sheet>
  );
}
