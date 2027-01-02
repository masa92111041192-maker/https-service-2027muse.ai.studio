import { useEffect, useState } from 'react';
import type { RaceData } from '../types/racing';
import { TrackView, type Pos } from './TrackView';
import { parsePassing } from '../utils/passing';

// 展開再生。保存先は専用キーで、今あるデータには触りません。
const KEY = 'tenkai-replay-v1';
const SCENES = ['1コーナー', '向正面', '3〜4コーナー', '直線', 'ゴール'];
const PATTERNS = ['A', 'B', 'C'];
const FRAME = ['#fff', '#fff', '#222', '#d33', '#26c', '#ec3', '#292', '#e80', '#f7a'];

// 録画用の自動再生。場面ごとの秒数（1コーナー, 向正面, 3〜4コーナー, 直線, ゴール）。
// 最終版: Aは4・4・3・5・ゴール6秒、B・Cは3〜4コーナーから3・直線5・ゴール5秒。
// ゴールは自動で止まらないので、録画側で秒数分映して止める。
const AUTO_A = [4, 4, 4, 5, 5];
const AUTO_BC = [0, 0, 4, 5, 4];
// B・Cで分かれ目が向正面から早い場合: 向正面3・3〜4角3・直線4・ゴール3秒（13秒）。
const AUTO_BC_EARLY = [0, 3, 3, 4, 3];

type Scene = { order: string[]; caption: string; pos?: Pos };
type Store = { nick: Record<string, string>; scenes: Record<string, Scene[]>; focus?: Record<string, string[]>; summary?: Record<string, { hit: string; miss: string }> };

function load(): Store {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '');
    return { nick: v.nick ?? {}, scenes: v.scenes ?? {}, focus: v.focus ?? {}, summary: v.summary ?? {} };
  } catch {
    return { nick: {}, scenes: {} };
  }
}

const blank = (): Scene[] => SCENES.map(() => ({ order: [], caption: '' }));

/** 話した文章から並びを作る。出てこない馬は勝手に置かない。 */
function parse(text: string, horses: { id: string; names: string[] }[]): string[] {
  let rest = text.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  const hits: { id: string; at: number; len: number }[] = [];
  const all = horses
    .flatMap((h) => h.names.filter(Boolean).map((n) => ({ id: h.id, n })))
    .sort((a, b) => b.n.length - a.n.length);
  for (const { id, n } of all) {
    const at = rest.indexOf(n);
    if (at < 0 || hits.some((h) => h.id === id)) continue;
    hits.push({ id, at, len: n.length });
    rest = rest.slice(0, at) + '\u0000'.repeat(n.length) + rest.slice(at + n.length);
  }
  hits.sort((a, b) => a.at - b.at);
  const order = hits.map((h) => h.id);
  const move = (id: string, to: number) => {
    order.splice(order.indexOf(id), 1);
    order.splice(to, 0, id);
  };
  for (const h of hits) {
    const before = rest.slice(0, h.at).match(/(\d+)番手(は|が|に)?$/);
    const after = rest.slice(h.at + h.len).match(/^(は|が|も)?(\d+)番手/);
    const n = Number(before?.[1] ?? after?.[2] ?? 0);
    if (n > 0) move(h.id, n - 1);
    else if (/^(は|が)?(逃げ|ハナ)/.test(rest.slice(h.at + h.len))) move(h.id, 0);
  }
  return order;
}

export function ReplayPanel({ race }: { race: RaceData }) {
  const [store, setStore] = useState<Store>(load);
  const [pattern, setPattern] = useState('A');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [auto, setAuto] = useState(false);
  const [autoEarly, setAutoEarly] = useState(false);
  const [voice, setVoice] = useState('');
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);
  const [passing, setPassing] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(false);

  // 自動再生中は時間で次の場面へ。ゴールで止まる。
  useEffect(() => {
    if (!playing || !auto || step >= SCENES.length - 1) return;
    const sec = (pattern === 'A' ? AUTO_A : autoEarly ? AUTO_BC_EARLY : AUTO_BC)[step];
    const timer = window.setTimeout(() => setStep(step + 1), sec * 1000);
    return () => window.clearTimeout(timer);
  }, [playing, auto, autoEarly, step, pattern]);

  const listen = () => {
    const w = window as any;
    const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Recognition) {
      setError('このブラウザは音声入力に対応していません。Chromeで開いてください。');
      return;
    }
    const r = new Recognition();
    r.lang = 'ja-JP';
    r.onresult = (ev: any) => setVoice((v) => v + ev.results[0][0].transcript);
    r.onerror = (ev: any) =>
      setError(
        ev.error === 'not-allowed'
          ? 'マイクが許可されていません。ブラウザの設定で許可してください。'
          : '聞き取れませんでした。もう一度押して話してください。',
      );
    r.onend = () => setListening(false);
    setError('');
    setListening(true);
    r.start();
  };

  const key = `${race.id}:${pattern}`;
  const scenes = store.scenes[key] ?? blank();
  const scene = scenes[step] ?? scenes[SCENES.length - 1];
  const byId = new Map(race.entries.map((e) => [e.id, e]));
  const order = scene.order.filter((id) => byId.has(id));
  const unknown = race.entries.filter((e) => !order.includes(e.id));

  const focus = store.focus?.[race.id] ?? [];
  // ゴールの次に出す「まとめ」。何も書いていなければ出さない。
  const summary = store.summary?.[key] ?? { hit: '', miss: '' };
  const hasSummary = Boolean(summary.hit.trim() || summary.miss.trim());
  const last = SCENES.length - (hasSummary ? 0 : 1);
  const isSummary = step === SCENES.length;
  const setSummary = (patch: Partial<typeof summary>) =>
    save({ ...store, summary: { ...store.summary, [key]: { ...summary, ...patch } } });
  const toggleFocus = (id: string) =>
    save({ ...store, focus: { ...store.focus, [race.id]: focus.includes(id) ? focus.filter((x) => x !== id) : [...focus, id].slice(-3) } });

  const save = (next: Store) => {
    setStore(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      setError('');
    } catch {
      setError('保存できませんでした。端末の空き容量を確認してください。');
    }
  };
  const update = (patch: Partial<Scene>) =>
    save({ ...store, scenes: { ...store.scenes, [key]: scenes.map((s, i) => (i === step ? { ...s, ...patch } : s)) } });

  const read = () =>
    update({
      pos: {},
      order: parse(voice, race.entries.map((e) => ({
        id: e.id,
        names: [e.horseName, ...(store.nick[e.horseName] ?? '').split(/[、,\s]+/)],
      }))),
    });

  // 行の頭の言葉で場面を決めて、まとめて並べる。解説文は残す。
  const applyPassing = () => {
    const heads = [/^1コーナー/, /^2コーナー|^向正面/, /^3コーナー/, /^4コーナー|^直線/, /^ゴール|^着順/];
    const lines = passing.split('\n').map((l) => l.trim());
    const done: string[] = [];
    const next = scenes.map((sc, i) => {
      const isCaption = (l: string) => /^[^\s:：]*解説[:：]/.test(l);
      const note = lines.find((l) => heads[i].test(l) && isCaption(l));
      if (note) {
        sc = { ...sc, caption: note.replace(/^[^:：]*[:：]/, '').trim() };
        done.push(`${SCENES[i]}の解説`);
      }
      const line = lines.find((l) => heads[i].test(l) && !isCaption(l));
      if (!line) return sc;
      const spots = parsePassing(line.replace(heads[i], ''), race.direction !== '左');
      const pos: Pos = {};
      const ids: string[] = [];
      for (const p of spots) {
        const e = race.entries.find((x) => x.horseNumber === p.num);
        if (!e || ids.includes(e.id)) continue;
        ids.push(e.id);
        pos[e.id] = { x: p.x, y: p.y };
      }
      if (!ids.length) return sc;
      done.push(`${SCENES[i]} ${ids.length}頭`);
      return { ...sc, order: ids, pos };
    });
    save({ ...store, scenes: { ...store.scenes, [key]: next } });
    setNotice(done.length ? `並べました：${done.join('、')}` : '読み取れる行がありません。行の頭に「1コーナー」などを付けてください。');
  };

  const up = (i: number) => {
    const o = [...order];
    [o[i - 1], o[i]] = [o[i], o[i - 1]];
    update({ order: o, pos: {} });
  };

  const btn = 'min-h-[44px] px-3 rounded-lg border border-[#DFE4DF] bg-white text-[14px] font-bold disabled:opacity-40';
  const on = ' !bg-[#1A221E] text-white';

  if (playing) {
    // 録画しやすいようにボタンは出さない。右を押すと次、左を押すと前。
    const tap = (ev: React.MouseEvent) =>
      auto ? (setPlaying(false), setAuto(false), setAutoEarly(false), setStep(0)) : setStep(ev.clientX < window.innerWidth / 3 ? Math.max(step - 1, 0) : Math.min(step + 1, last));
    return (
      <div className="fixed inset-0 z-[100] flex flex-col gap-3 bg-[#0d1410] p-3 text-white select-none" onClick={tap}>
        {!isSummary && (
          <div className="pointer-events-none absolute left-3 top-[42%] z-10 flex -translate-y-1/2 flex-col items-center rounded-2xl bg-black/60 px-2 py-2 font-black text-yellow-300">
            <span className="text-[48px] leading-none">↑</span>
            <span className="text-[16px] leading-tight">上</span>
          </div>
        )}
        <div className="flex items-center justify-between">
          <p className="text-[28px] font-black text-yellow-300">{isSummary ? 'まとめ' : SCENES[step]}</p>
          <p className="text-[13px] font-bold text-white/80">{race.venue} 芝{race.distance}m</p>
          <button className={'px-3 py-2 text-[16px] text-white/30' + (auto ? ' invisible' : '')} onClick={(ev) => { ev.stopPropagation(); setPlaying(false); setStep(0); }} aria-label="閉じる">×</button>
        </div>
        <div className="flex gap-1">
          {(hasSummary ? [...SCENES, 'まとめ'] : SCENES).map((s, i) => <span key={s} className={'h-1 flex-1 rounded ' + (i <= step ? 'bg-yellow-300' : 'bg-white/20')} />)}
        </div>
        {isSummary ? (
          <div className="flex-1 flex flex-col justify-center gap-6 w-full max-w-md mx-auto">
            {([['合ってた点', summary.hit, 'text-yellow-300'], ['ズレた点', summary.miss, 'text-sky-300']] as const)
              .filter(([, text]) => text.trim())
              .map(([title, text, color]) => (
                <div key={title} className="rounded-xl bg-[#1b5230] p-4">
                  <p className={'text-[26px] font-black ' + color}>{title}</p>
                  <p className="mt-2 whitespace-pre-wrap text-[22px] font-bold leading-snug">{text}</p>
                </div>
              ))}
          </div>
        ) : (
          <>
            <div className="flex-1 min-h-0 w-full max-w-md mx-auto">
              <TrackView race={race} order={order} pos={scene.pos ?? {}} focus={focus} />
            </div>
            <p className="min-h-[96px] flex items-center justify-center whitespace-pre-wrap text-center text-[24px] font-black leading-snug">{scene.caption}</p>
          </>
        )}
      </div>
    );
  }

  return (
    <section className="bg-white rounded-2xl border border-[#DFE4DF] p-4 space-y-3 text-[#1A221E]">
      <div className="flex gap-2 items-center justify-between">
        <p className="text-[16px] font-bold">展開再生（{race.venue} {race.distance}m）</p>
        <div className="flex gap-2">
          <button className={btn} onClick={() => { setAuto(false); setPlaying(true); setStep(0); }}>
            再生する
          </button>
          <button className={btn} onClick={() => { setAuto(true); setAutoEarly(false); setPlaying(true); setStep(pattern === 'A' ? 0 : 2); }}>
            自動再生
          </button>
          {pattern !== 'A' && (
            <button className={btn} onClick={() => { setAuto(true); setAutoEarly(true); setPlaying(true); setStep(1); }}>
              自動再生（向正面から）
            </button>
          )}
        </div>
      </div>
      {(
        <div className="flex gap-2 flex-wrap">
          {PATTERNS.map((p) => (
            <button key={p} className={btn + (p === pattern ? on : '')} onClick={() => setPattern(p)}>{p}</button>
          ))}
          {SCENES.map((s, i) => (
            <button key={s} className={btn + (i === step ? on : '')} onClick={() => { setStep(i); setVoice(''); }}>{s}</button>
          ))}
        </div>
      )}
      <p className="text-[18px] font-bold">{SCENES[step]} <span className="text-[12px] text-[#5C6963]">上が前</span></p>
      <div className="h-[420px] max-w-md">
        <TrackView race={race} order={order} pos={scene.pos ?? {}} focus={focus} onMove={editing ? (pos) => update({ pos }) : undefined} />
      </div>
      {scene.caption && !editing && <p className="whitespace-pre-wrap text-[16px] font-bold">{scene.caption}</p>}
      <button className={btn + ' w-full'} onClick={() => setEditing(!editing)}>{editing ? '編集を閉じる' : '並びを直す'}</button>
      {editing && (
        <>
      <div className="relative bg-[#E8F0E4] rounded-xl" style={{ height: order.length * 30 + 8 }}>
        {race.entries.filter((e) => order.includes(e.id)).map((e) => {
          const i = order.indexOf(e.id);
          return (
            <div key={e.id} className="absolute left-2 right-2 flex items-center gap-2 h-[28px] transition-all duration-1000" style={{ top: i * 30 + 4 }}>
              <span className="w-6 h-6 rounded-full border border-black/40 text-[12px] font-bold flex items-center justify-center" style={{ background: FRAME[e.frameNumber] ?? '#fff', color: [2, 3, 4, 6].includes(e.frameNumber) ? '#fff' : '#000' }}>{e.horseNumber}</span>
              <span className="text-[14px] font-bold flex-1 truncate">{e.horseName}</span>
              <button className="px-2 text-[18px]" onClick={() => toggleFocus(e.id)} aria-label="注目">{focus.includes(e.id) ? '★' : '☆'}</button>
              {i > 0 && <button className="px-3 text-[14px]" onClick={() => up(i)} aria-label="前へ">▲</button>}
              <button className="px-2 text-[14px]" onClick={() => update({ order: order.filter((x) => x !== e.id) })} aria-label="外す">×</button>
            </div>
          );
        })}
      </div>
        <>
          <details>
            <summary className="text-[14px] font-bold py-2">通過順位を貼って自動で並べる（答え合わせ用）</summary>
            <textarea className="w-full border rounded-lg p-2 text-[16px]" rows={6} value={passing} onChange={(ev) => setPassing(ev.target.value)} placeholder={'1コーナー 8=7,3-1,2\n2コーナー …\n3コーナー …\n4コーナー …\nゴール 1,15,2'} />
            <button className={btn + ' w-full'} disabled={!passing.trim()} onClick={applyPassing}>パターン{pattern}の全場面に並べる</button>
            {notice && <p className="text-[13px] font-bold">{notice}</p>}
          </details>
          {unknown.length > 0 && (
            <div className="space-y-2">
              <p className="text-[13px] font-bold">場所が分からない馬（押すと最後尾に入ります）</p>
              <div className="flex flex-wrap gap-2">
                {unknown.map((e) => (
                  <button key={e.id} className={btn} onClick={() => update({ order: [...order, e.id] })}>{e.horseNumber} {e.horseName}</button>
                ))}
              </div>
            </div>
          )}
          <button className={btn + ' w-full'} disabled={listening} onClick={listen}>{listening ? '聞き取り中…' : '🎤話す'}</button>
          {error && <p className="text-[13px] text-red-700">{error}</p>}
          <textarea className="w-full border rounded-lg p-2 text-[16px]" rows={3} value={voice} onChange={(ev) => setVoice(ev.target.value)} placeholder="例：タバルが逃げて、2番手はクロワ" />
          <button className={btn + ' w-full'} disabled={!voice.trim()} onClick={read}>この文で並べる（並び直し）</button>
          {step > 0 && <button className={btn + ' w-full'} onClick={() => update({ order: scenes[step - 1].order, pos: scenes[step - 1].pos })}>前の場面の並びをコピー</button>}
          <textarea className="w-full border rounded-lg p-2 text-[16px]" rows={3} value={scene.caption} onChange={(ev) => update({ caption: ev.target.value })} placeholder="この場面の解説文" />
          <p className="text-[13px] font-bold">まとめ（ゴールの次に出ます）</p>
          <textarea className="w-full border rounded-lg p-2 text-[16px]" rows={3} value={summary.hit} onChange={(ev) => setSummary({ hit: ev.target.value })} placeholder="合ってた点" />
          <textarea className="w-full border rounded-lg p-2 text-[16px]" rows={3} value={summary.miss} onChange={(ev) => setSummary({ miss: ev.target.value })} placeholder="ズレた点" />
          <details>
            <summary className="text-[14px] font-bold py-2">呼び名の登録</summary>
            {race.entries.map((e) => (
              <label key={e.id} className="flex items-center gap-2 py-1 text-[13px]">
                <span className="w-32 truncate">{e.horseName}</span>
                <input className="flex-1 border rounded p-2 text-[16px]" value={store.nick[e.horseName] ?? ''} onChange={(ev) => save({ ...store, nick: { ...store.nick, [e.horseName]: ev.target.value } })} placeholder="例：タバル" />
              </label>
            ))}
          </details>
        </>
        </>
      )}
    </section>
  );
}
