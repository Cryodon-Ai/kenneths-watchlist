import { useState } from 'react';
import { TopBar, Chip, Seg, Empty } from '../../components/common';
import { Poster } from '../../components/poster/Poster';
import { MOODS, TIMES, tonight, type TonightSource } from '../../engine/tonight';
import type { Title } from '../../data/model';
import { addTitles, toast } from '../../data/repo';
import { openTitle } from '../../ui';

export function TonightPicker() {
  const [moods, setMoods] = useState<string[]>(['gritty']); const [time, setTime] = useState('any');
  const [src, setSrc] = useState<TonightSource>('anything'); const [others, setOthers] = useState(false);
  const [picks, setPicks] = useState<{ title: Title; reason: string }[] | null>(null);
  const spin = () => setPicks(tonight(moods, time, src, others));
  const watch = async (t: Title) => {
    await addTitles([{ ...t, status: 'watched', askRating: true, source: t.source === 'catalog' ? 'discover' : t.source }], `Watching ${t.title}`);
    toast(`Enjoy ${t.title}! I'll ask how it was next time.`);
  };
  return (
    <div className="wide">
      <TopBar back title="🌙 TONIGHT" />
      <h3 style={{ margin: '14px 0 4px' }}>Mood</h3>
      <div className="chips wrap">{MOODS.map((m) => <Chip key={m.id} on={moods.includes(m.id)} onClick={() => setMoods(moods.includes(m.id) ? moods.filter((x) => x !== m.id) : [...moods, m.id])}>{m.label}</Chip>)}</div>
      <h3 style={{ margin: '10px 0 4px' }}>Time</h3>
      <div className="chips wrap">{TIMES.map((t) => <Chip key={t.id} on={time === t.id} onClick={() => setTime(t.id)}>{t.label}</Chip>)}</div>
      <h3 style={{ margin: '10px 0 4px' }}>Who's watching</h3>
      <Seg label="Who" value={others ? 'others' : 'solo'} onChange={(v) => setOthers(v === 'others')} options={[['solo', 'Solo'], ['others', 'With others']]} />
      <h3 style={{ margin: '10px 0 4px' }}>From</h3>
      <Seg label="Source" value={src} onChange={setSrc} options={[['upNext', 'Up Next'], ['suggestions', 'Suggestions'], ['rewatch', 'Rewatch'], ['anything', 'Anything']]} />
      <button className="hero-btn" style={{ marginTop: 16 }} onClick={spin}>{picks ? '🔄 SPIN AGAIN' : '🎬 PICK 3 FOR TONIGHT'}</button>
      {picks && !picks.length && <Empty icon="🤷" title="No matches">Loosen the mood or time.</Empty>}
      <div className="stack" style={{ marginTop: 14 }} data-testid="tonight-picks">
        {picks?.map(({ title: t, reason }) => (
          <div key={t.id} className="scard">
            <button className="tcard" onClick={() => openTitle(t)} aria-label={`Details for ${t.title}`}><Poster t={t} /></button>
            <div><h3>{t.title}</h3><div className="muted small">{t.year}</div><p className="why">{reason}</p></div>
            <div className="actions" style={{ gridTemplateColumns: '1fr 1fr' }}><button className="btn primary" onClick={() => watch(t)}>▶ Watch this</button><button className="btn" onClick={() => addTitles([{ ...t, status: 'upNext' }]).then(() => toast('Saved to Up Next'))}>＋ Up Next</button></div>
          </div>
        ))}
      </div>
    </div>
  );
}
