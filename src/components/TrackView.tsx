import { useEffect, useRef, useState } from 'react';
import type { RaceData, RaceEntry } from '../types/racing';

export type Pos = Record<string, { x: number; y: number }>;
const FRAME = ['#fff', '#fff', '#222', '#d33', '#26c', '#ec3', '#292', '#e80', '#f7a'];

/** 上から見た馬群。上が前。指で動かした位置があれば優先する。 */
export function TrackView({ race, order, pos, focus, onMove }: {
  race: RaceData; order: string[]; pos: Pos; focus: string[];
  onMove?: (pos: Pos) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const insideRight = race.direction !== '左';
  const at = (id: string) => {
    if (pos[id]) return pos[id];
    const i = order.indexOf(id);
    // 一直線のジグザグに見えないように、内外と前後を少し崩す
    const lane = [78, 62, 74, 48, 66, 80, 54, 70][i % 8];
    const jitter = [0, 1, -0.5, 0.5][i % 4];
    return { x: insideRight ? lane : 100 - lane, y: 7 + i * (86 / Math.max(order.length - 1, 9)) + jitter };
  };
  const drag = (id: string, ev: React.PointerEvent) => {
    if (!onMove || !box.current || !ev.currentTarget.hasPointerCapture(ev.pointerId)) return;
    const r = box.current.getBoundingClientRect();
    const clamp = (v: number) => Math.min(95, Math.max(5, v));
    onMove({ ...pos, [id]: { x: clamp(((ev.clientX - r.left) / r.width) * 100), y: clamp(((ev.clientY - r.top) / r.height) * 100) } });
  };
  const entries = race.entries.filter((e: RaceEntry) => order.includes(e.id));

  // 場面が変わったら、前の隊列から今の隊列へ短く補間してつなぐ。
  // 向正面の縦長から3〜4コーナーの横並びへ「別の図に飛ぶ」見え方を避けるため。
  const target: Pos = {};
  for (const e of entries) target[e.id] = at(e.id);
  const targetKey = entries.map((e) => e.id + ':' + target[e.id].x.toFixed(1) + ',' + target[e.id].y.toFixed(1)).join('|');
  const [shown, setShown] = useState<Pos>(target);
  const shownRef = useRef<Pos>(target);
  useEffect(() => {
    if (onMove) { shownRef.current = target; setShown(target); return; }
    const from = shownRef.current;
    const start = performance.now();
    const dur = 1600;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const k = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const next: Pos = {};
      for (const e of entries) {
        const a = from[e.id] ?? target[e.id];
        const b = target[e.id];
        next[e.id] = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      }
      shownRef.current = next;
      setShown(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey, Boolean(onMove)]);

  return (
    <div ref={box} className="relative w-full h-full overflow-hidden rounded-xl select-none"
      style={{ background: 'repeating-linear-gradient(180deg,#1f5c33 0 40px,#1b5230 40px 80px)' }}>
      {race.direction !== '直線' && (
        <>
          <div className={'absolute top-0 bottom-0 w-1 bg-white/80 ' + (insideRight ? 'right-1' : 'left-1')} />
          <span className={'absolute bottom-1 text-white/70 text-[12px] ' + (insideRight ? 'right-3' : 'left-3')}>内</span>
        </>
      )}
      {entries.map((e) => {
        const p = shown[e.id] ?? at(e.id);
        const hot = focus.includes(e.id);
        return (
          <div key={e.id}
            className={'absolute -translate-x-1/2 -translate-y-1/2 ' + (onMove ? 'touch-none' : '')}
            style={{ left: p.x + '%', top: p.y + '%', zIndex: hot ? 2 : 1 }}
            onPointerDown={(ev) => ev.currentTarget.setPointerCapture(ev.pointerId)}
            onPointerMove={(ev) => drag(e.id, ev)}>
            <span className={'flex items-center justify-center rounded-full font-bold border-2 ' + (hot ? 'w-9 h-9 text-[16px] border-yellow-300 shadow-[0_0_14px_6px_rgba(253,224,71,0.75)]' : 'w-7 h-7 text-[13px] border-white/70')}
              style={{ background: FRAME[e.frameNumber] ?? '#fff', color: [2, 3, 4, 6].includes(e.frameNumber) ? '#fff' : '#000' }}>
              {e.horseNumber}
            </span>
            {hot && (
              <span className={'absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded bg-black/75 px-2 py-0.5 text-[13px] font-bold text-yellow-200 ' + (p.x > 52 ? 'right-11' : 'left-11')}>
                {e.horseName}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
