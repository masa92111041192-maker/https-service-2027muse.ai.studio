import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { getEngineAvailability } from '../services/engineContracts';
import { predictDeployment, type FormationGroup } from '../services/deploymentEngine';
import {
  freezePrediction,
  listFrozenPredictions,
  type FrozenPrediction,
  type PredictionTiming,
} from '../utils/predictionFreezeStorage';
import {
  listRaceResults,
  saveRaceResult,
  type RaceResultRecord,
} from '../utils/raceResultStorage';
import { comparePrediction, type ComparisonResult } from '../services/predictionComparison';
import { listComparisons, saveComparison } from '../utils/comparisonStorage';
import { buildRaceList, buildValidationOverview } from '../services/validationSummary';
import {
  CAUSE_LABELS,
  comparisonIdOf,
  latestCauseClassifications,
  listCauseClassifications,
  saveCauseClassification,
  type CauseCode,
  type ComparisonItem,
} from '../utils/causeClassificationStorage';
import type { HorseProfile, RaceData, ScreenId } from '../types/racing';

interface AnalysisViewProps {
  horses: HorseProfile[];
  activeRace: RaceData | null;
  onNavigate: (screen: ScreenId) => void;
}

export function AnalysisView({ horses, activeRace, onNavigate }: AnalysisViewProps) {
  const engines = getEngineAvailability();
  const [frozen, setFrozen] = useState<FrozenPrediction[]>(() =>
    activeRace ? listFrozenPredictions(activeRace.id) : [],
  );
  const [freezeMessage, setFreezeMessage] = useState('');
  const [selectedFrozenId, setSelectedFrozenId] = useState('');
  const [results, setResults] = useState<RaceResultRecord[]>([]);
  const [resultForm, setResultForm] = useState({
    enteredBy: '', correctionReason: '', firstCornerLeader: '', actualEscapeHorse: '',
    netkeibaPace: '' as '' | 'S' | 'M' | 'H', passing1000m: '',
    corner1: '', corner2: '', corner3: '', corner4: '', finishOrder: '',
  });
  const [resultMessage, setResultMessage] = useState('');
  const [comparison, setComparison] = useState<ComparisonResult | null>(null);
  const [causeSelection, setCauseSelection] = useState<Record<ComparisonItem, CauseCode[]>>({
    escape: [], formation: [], pace: [],
  });
  const [causeMemos, setCauseMemos] = useState<Record<ComparisonItem, string>>({
    escape: '', formation: '', pace: '',
  });
  const [causeMessage, setCauseMessage] = useState('');
  const toggleCause = (item: ComparisonItem, code: CauseCode) => {
    setCauseSelection((prev) => ({
      ...prev,
      [item]: prev[item].includes(code)
        ? prev[item].filter((c) => c !== code)
        : [...prev[item], code],
    }));
  };
  const handleSaveCauses = (item: ComparisonItem) => {
    if (!comparison) return;
    const r = saveCauseClassification({
      frozenPredictionId: comparison.frozenPredictionId,
      raceResultId: comparison.raceResultId,
      item,
      causes: causeSelection[item].map((code) => ({ code, memo: causeMemos[item] })),
      enteredBy: resultForm.enteredBy,
    });
    setCauseMessage(
      r.ok && r.record
        ? r.record.sequence > 1
          ? `原因分類を変更として保存しました（${r.record.sequence}件目、履歴保持）`
          : '原因分類を保存しました'
        : `保存に失敗しました：${r.error ?? '不明'}`,
    );
  };
  const handleCompare = (r: RaceResultRecord) => {
    if (!selectedFrozen) return;
    const c = comparePrediction(selectedFrozen, r);
    const saved = saveComparison(c);
    setComparison(c);
    setResultMessage(saved.saved ? '比較結果を保存しました' : '同じ組み合わせの比較は保存済みです（重複保存しません）');
  };
  const selectedFrozen = frozen.find((f) => f.id === selectedFrozenId) ?? frozen[frozen.length - 1] ?? null;
  const handleSelectFrozen = (id: string) => {
    setSelectedFrozenId(id);
    setResults(listRaceResults(id));
  };
  const handleSaveResult = () => {
    if (!selectedFrozen) return;
    const r = saveRaceResult({
      frozenPredictionId: selectedFrozen.id,
      raceId: selectedFrozen.raceId,
      raceTitle: selectedFrozen.raceTitle,
      ...resultForm,
    });
    if (r.ok && r.record) {
      setResults(listRaceResults(selectedFrozen.id));
      setResultMessage(
        r.record.sequence > 1
          ? `訂正として保存しました（${r.record.sequence}件目、以前の記録は履歴として保持）`
          : '実結果を保存しました',
      );
    } else {
      setResultMessage(`保存に失敗しました：${r.error ?? '不明'}`);
    }
  };
  const handleFreeze = (timing: PredictionTiming) => {
    if (!activeRace) return;
    const result = freezePrediction(activeRace, timing);
    if (result.ok) {
      setFrozen(listFrozenPredictions(activeRace.id));
      setFreezeMessage(
        result.record && result.record.sequence > 1
          ? `再計算として凍結保存しました（${result.record.sequence}件目、以前の記録は保持）`
          : '初回予測を凍結保存しました',
      );
    } else {
      setFreezeMessage(`保存に失敗しました：${result.error ?? '不明'}`);
    }
  };
  const overview = useMemo(
    () => buildValidationOverview(listFrozenPredictions(), listComparisons()),
    [frozen, comparison],
  );
  const raceList = useMemo(
    () => buildRaceList(listFrozenPredictions(), listRaceResults(), listComparisons()),
    [frozen, comparison, results],
  );
  const prediction = useMemo(
    () => (activeRace && activeRace.entries.length > 0 ? predictDeployment(activeRace) : null),
    [activeRace],
  );

  const styleBreakdown = useMemo(() => {
    const source = activeRace && activeRace.entries.length > 0
      ? activeRace.entries.map((e) => e.runningStyleSnapshot.trim() || '未設定')
      : horses.map((h) => h.runningStyle.trim() || '未設定');

    const counts = new Map<string, number>();
    for (const label of source) {
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return {
      total: source.length,
      scope: activeRace && activeRace.entries.length > 0 ? '選択中レースの出走馬' : '登録済み馬プロフィール全体',
      rows: Array.from(counts.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [activeRace, horses]);

  return (
    <div className="space-y-5 md:space-y-6">
      <div>
        <h2 className="hidden md:block text-[26px] font-bold tracking-tight text-[#1A221E]">
          展開分析
        </h2>
        <p className="text-[14px] md:text-[15px] text-[#4A5751] mt-0 md:mt-1 leading-relaxed">
          プログラムによる隊列計算とAIによる展開分析を今後組み込むための専用画面です。
        </p>
      </div>

      {/* Phase Notice */}
      <section className="bg-white rounded-2xl border border-[#DFE4DF] p-5 md:p-6 space-y-4">
        <div>
          <h3 className="text-[18px] font-bold text-[#1A221E]">展開予想エンジン（基礎・本線1パターン）</h3>
          <p className="mt-2 text-[15px] text-[#4A5751] leading-relaxed">
            保存済みレースのスナップショット（脚質・スタートダッシュ）から、逃げ候補・序盤隊列・ペース基礎・進出/捲り候補を計算します。未確認の情報は推測で補完しません。
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="p-4 rounded-xl bg-[#F5F6F4] border border-[#E2E6E2]">
            <p className="text-[15px] font-bold text-[#1A221E]">隊列計算プログラム</p>
            <p className="mt-1 text-[13px] text-[#5C6963]">
              状態：{engines.formationEngineReady ? '利用可能' : '未実装（準備中）'}
            </p>
            <p className="mt-1.5 text-[14px] text-[#4A5751] leading-relaxed">
              枠順・スタートダッシュ・脚質データをもとに序盤から直線の位置取りを算出します。
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F5F6F4] border border-[#E2E6E2]">
            <p className="text-[15px] font-bold text-[#1A221E]">AI展開分析モジュール</p>
            <p className="mt-1 text-[13px] text-[#5C6963]">
              状態：{engines.aiAnalyzerReady ? '利用可能' : '未実装（準備中）'}
            </p>
            <p className="mt-1.5 text-[14px] text-[#4A5751] leading-relaxed">
              ペース想定や隊列の傾向、各馬のメモを踏まえた展開コメント生成を接続します。
            </p>
          </div>
        </div>
      </section>


      {prediction && (
        <section className="bg-white rounded-2xl border border-[#DFE4DF] p-5 md:p-6 space-y-4">
          <h3 className="text-[18px] font-bold text-[#1A221E]">展開予測（基礎）</h3>
          <p className="text-[15px] text-[#4A5751]">
            ペース基礎判定：<span className="font-bold text-[#1A221E]">{prediction.pace.label}</span>
            （{prediction.pace.reasons.join(' / ')}）
          </p>
          {(['逃げ候補','先行集団','中団','後方','未確認'] as FormationGroup[]).map((g) => (
            prediction.formation[g].length > 0 && (
              <div key={g}>
                <p className="text-[14px] font-bold text-[#1B5E3C]">{g}（{prediction.formation[g].length}頭）</p>
                <ul className="mt-1 space-y-1">
                  {prediction.formation[g].map((a) => (
                    <li key={a.entry.id} className="text-[14px] text-[#1A221E]">
                      {a.entry.horseNumber}番 {a.entry.horseName}
                      <span className="text-[#5C6963]">（脚質 {a.styleLabel} / スタート {a.startDashLabel}{a.unknownFields.length > 0 ? ` / ${a.unknownFields.join('・')}` : ''}）</span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          ))}
          <div className="text-[14px] text-[#4A5751] space-y-1">
            <p>進出候補：{prediction.moveCandidates.advance.map((a) => a.entry.horseName).join('、') || 'なし'}</p>
            <p>捲り候補：{prediction.moveCandidates.makuri.map((a) => a.entry.horseName).join('、') || 'なし'}</p>
            {prediction.notes.map((n) => <p key={n} className="text-[13px] text-[#5C6963]">{n}</p>)}
          </div>
        </section>
      )}


      {prediction && activeRace && (
        <section className="bg-white rounded-2xl border border-[#DFE4DF] p-5 md:p-6 space-y-4">
          <h3 className="text-[18px] font-bold text-[#1A221E]">予測凍結（検証用）</h3>
          <p className="text-[14px] text-[#4A5751]">
            現在の予測を凍結保存します。凍結済み記録は編集・上書きされず、再予測は別記録になります。
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={() => handleFreeze('pre-race')}
              className="min-h-[44px] px-4 rounded-xl bg-[#1B5E3C] text-white text-[14px] font-bold cursor-pointer">
              レース前予測として凍結
            </button>
            <button type="button" onClick={() => handleFreeze('post-race-registered')}
              className="min-h-[44px] px-4 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] text-[14px] font-medium cursor-pointer">
              過去レース後登録として凍結
            </button>
          </div>
          {freezeMessage && <p className="text-[14px] text-[#1B5E3C]">{freezeMessage}</p>}
          {frozen.length === 0 ? (
            <p className="text-[14px] text-[#5C6963]">凍結済み予測はまだありません。</p>
          ) : (
            <ul className="space-y-3">
              {frozen.map((f) => (
                <li key={f.id} className="p-4 rounded-xl bg-[#F5F6F4] border border-[#E2E6E2] text-[14px] text-[#1A221E] space-y-1">
                  <p className="font-bold">
                    {f.raceTitle || '無題レース'}（{f.venue} 芝{f.distance}m）
                    <span className="ml-2 text-[#1B5E3C]">凍結済み</span>
                  </p>
                  <p className="text-[#5C6963]">
                    {f.sequence === 1 ? '初回予測' : `再計算（${f.sequence}件目）`} /
                    {f.timing === 'pre-race' ? 'レース前予測' : '過去レース後登録'} /
                    予測日時 {new Date(f.predictedAt).toLocaleString('ja-JP')} /
                    エンジン {f.engineVersion}
                  </p>
                  <p>逃げ候補：{f.prediction.escapeCandidateNames.join('、') || 'なし'}</p>
                  {Object.entries(f.prediction.formation).map(([g, names]) =>
                    names.length > 0 ? <p key={g}>{g}：{names.join('、')}</p> : null,
                  )}
                  <p>ペース判定：{f.prediction.paceLabel}（競り合い {f.prediction.competitionRisk}）</p>
                  <p>進出候補：{f.prediction.advanceNames.join('、') || 'なし'} / 捲り候補：{f.prediction.makuriNames.join('、') || 'なし'}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}


      {frozen.length > 0 && (
        <section className="bg-white rounded-2xl border border-[#DFE4DF] p-5 md:p-6 space-y-4">
          <h3 className="text-[18px] font-bold text-[#1A221E]">実結果入力（検証用）</h3>
          <label className="block text-[14px] text-[#4A5751]">
            対象の凍結予測
            <select
              value={selectedFrozen?.id ?? ''}
              onChange={(e) => handleSelectFrozen(e.target.value)}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-[#CBD2CC] px-3 text-[15px] text-[#1A221E] bg-white"
            >
              {frozen.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.raceTitle || '無題レース'} / {f.sequence === 1 ? '初回予測' : `再計算${f.sequence}件目`} / {new Date(f.predictedAt).toLocaleString('ja-JP')}
                </option>
              ))}
            </select>
          </label>
          {selectedFrozen && (
            <div className="p-4 rounded-xl bg-[#F5F6F4] border border-[#E2E6E2] text-[14px] text-[#1A221E] space-y-1">
              <p className="font-bold">{selectedFrozen.raceTitle || '無題レース'}（凍結済み・編集不可）</p>
              <p>逃げ候補：{selectedFrozen.prediction.escapeCandidateNames.join('、') || 'なし'} / ペース判定：{selectedFrozen.prediction.paceLabel}</p>
              <p className="text-[#5C6963]">予測ID：{selectedFrozen.id}</p>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {([
              ['firstCornerLeader', '実際の1角先頭馬'],
              ['actualEscapeHorse', '実際の逃げ馬（判断できる場合）'],
              ['passing1000m', '1000m通過タイム'],
              ['enteredBy', '結果入力者'],
            ] as const).map(([key, label]) => (
              <label key={key} className="block text-[14px] text-[#4A5751]">
                {label}
                <input
                  value={resultForm[key]}
                  onChange={(e) => setResultForm({ ...resultForm, [key]: e.target.value })}
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-[#CBD2CC] px-3 text-[15px] text-[#1A221E]"
                />
              </label>
            ))}
            <label className="block text-[14px] text-[#4A5751]">
              netkeiba掲載ペース
              <select
                value={resultForm.netkeibaPace}
                onChange={(e) => setResultForm({ ...resultForm, netkeibaPace: e.target.value as '' | 'S' | 'M' | 'H' })}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-[#CBD2CC] px-3 text-[15px] text-[#1A221E] bg-white"
              >
                <option value="">未確認（空欄）</option>
                <option value="S">S</option>
                <option value="M">M</option>
                <option value="H">H</option>
              </select>
            </label>
          </div>
          {([
            ['corner1', '1角通過順位（1行に「順位 馬名」）'],
            ['corner2', '2角通過順位'],
            ['corner3', '3角通過順位'],
            ['corner4', '4角通過順位'],
            ['finishOrder', '着順（1行に「着順 馬名」）'],
            ['correctionReason', '訂正理由（訂正時のみ）'],
          ] as const).map(([key, label]) => (
            <label key={key} className="block text-[14px] text-[#4A5751]">
              {label}
              <textarea
                value={resultForm[key]}
                onChange={(e) => setResultForm({ ...resultForm, [key]: e.target.value })}
                rows={key === 'correctionReason' ? 2 : 4}
                className="mt-1 w-full rounded-xl border border-[#CBD2CC] px-3 py-2 text-[15px] text-[#1A221E]"
              />
            </label>
          ))}
          <p className="text-[13px] text-[#5C6963]">確認できない項目は空欄のまま保存できます。推測で補完しません。</p>
          <button type="button" onClick={handleSaveResult}
            className="min-h-[44px] px-4 rounded-xl bg-[#1B5E3C] text-white text-[14px] font-bold cursor-pointer">
            実結果を保存
          </button>
          {resultMessage && <p className="text-[14px] text-[#1B5E3C]">{resultMessage}</p>}
          {(results.length > 0 ? results : selectedFrozen ? listRaceResults(selectedFrozen.id) : []).map((r) => (
            <div key={r.id} className="p-4 rounded-xl bg-[#F5F6F4] border border-[#E2E6E2] text-[14px] text-[#1A221E] space-y-1">
              <p className="font-bold">{r.sequence === 1 ? '初回入力' : `訂正（${r.sequence}件目）`}</p>
              <p className="text-[#5C6963]">入力日時 {new Date(r.enteredAt).toLocaleString('ja-JP')} / 入力者 {r.enteredBy || '未記入'}{r.correctionReason ? ` / 訂正理由：${r.correctionReason}` : ''}</p>
              <p>1角先頭：{r.firstCornerLeader || '未確認'} / 逃げ馬：{r.actualEscapeHorse || '未確認'} / ペース：{r.netkeibaPace || '未確認'} / 1000m通過：{r.passing1000m || '未確認'}</p>
              <button type="button" onClick={() => handleCompare(r)}
                className="min-h-[44px] px-4 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] text-[14px] font-medium cursor-pointer">
                この実結果と比較
              </button>
            </div>
          ))}
          {comparison && (
            <div className="p-4 rounded-xl bg-[#EEF4EE] border border-[#CBD8CC] text-[14px] text-[#1A221E] space-y-1">
              <p className="font-bold">項目別比較結果（{comparison.timing === 'pre-race' ? 'レース前予測' : '過去レース後登録'}）</p>
              <p>逃げ候補：{comparison.escape.verdict}（候補{comparison.escape.candidateCount}頭、{comparison.escape.detail}）</p>
              <p>
                序盤隊列：一致{comparison.formation.match} / 不一致{comparison.formation.mismatch} /
                判定保留{comparison.formation.pending} / 比較対象外{comparison.formation.excluded}
                （比較可能{comparison.formation.comparable}頭
                {comparison.formation.rate !== null ? `、一致率${Math.round(comparison.formation.rate * 100)}%` : ''}）
              </p>
              <p className="text-[#5C6963]">隊列表示は順位を保証するものではありません。集団区分の粗い対応で比較しています。</p>
              <p>ペース：{comparison.pace.verdict}（{comparison.pace.detail}）</p>
              <div className="pt-2 space-y-4">
                <p className="font-bold">原因分類（手動選択・複数可・未分類でも可）</p>
                {([
                  ['escape', '逃げ候補'],
                  ['formation', '序盤隊列'],
                  ['pace', 'ペース'],
                ] as [ComparisonItem, string][]).map(([item, label]) => {
                  const latest = latestCauseClassifications(
                    comparisonIdOf(comparison.frozenPredictionId, comparison.raceResultId),
                  )[item];
                  const historyCount = listCauseClassifications(
                    comparisonIdOf(comparison.frozenPredictionId, comparison.raceResultId),
                  ).filter((c) => c.item === item).length;
                  return (
                    <div key={item} className="space-y-2">
                      <p className="font-medium">
                        {label}
                        {latest
                          ? `：登録済み ${latest.causes.map((c) => CAUSE_LABELS[c.code]).join('、') || '未分類'}（履歴${historyCount}件）`
                          : '：未登録'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {(Object.keys(CAUSE_LABELS) as CauseCode[]).map((code) => (
                          <button
                            key={code}
                            type="button"
                            onClick={() => toggleCause(item, code)}
                            className={`min-h-[44px] px-3 rounded-xl text-[13px] font-medium cursor-pointer border ${
                              causeSelection[item].includes(code)
                                ? 'bg-[#1B5E3C] text-white border-[#1B5E3C]'
                                : 'bg-white text-[#1A221E] border-[#CBD2CC]'
                            }`}
                          >
                            {CAUSE_LABELS[code]}
                          </button>
                        ))}
                      </div>
                      <textarea
                        value={causeMemos[item]}
                        onChange={(e) => setCauseMemos({ ...causeMemos, [item]: e.target.value })}
                        placeholder="具体的な説明メモ（任意）"
                        rows={2}
                        className="w-full rounded-xl border border-[#CBD2CC] px-3 py-2 text-[15px] text-[#1A221E] bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveCauses(item)}
                        className="min-h-[44px] px-4 rounded-xl bg-[#1B5E3C] text-white text-[14px] font-bold cursor-pointer"
                      >
                        {label}の原因分類を保存
                      </button>
                    </div>
                  );
                })}
                {causeMessage && <p className="text-[#1B5E3C]">{causeMessage}</p>}
              </div>
            </div>
          )}
        </section>
      )}


      <section className="bg-white rounded-2xl border border-[#DFE4DF] p-5 md:p-6 space-y-4">
        <h3 className="text-[18px] font-bold text-[#1A221E]">実レース検証 一覧集計</h3>
        <p className="text-[13px] text-[#5C6963]">
          現段階の一致率は暫定値であり、エンジン性能を保証するものではありません。
          {overview.totalFrozen < 10 ? '検証データ蓄積中（10件未満）。' : ''}
          {overview.needsReviewCount > 0 ? `集計対象外・要確認 ${overview.needsReviewCount}件。` : ''}
        </p>
        {overview.groups.length === 0 ? (
          <p className="text-[14px] text-[#5C6963]">集計対象の比較結果はまだありません（データ不足）。</p>
        ) : (
          overview.groups.map((g) => (
            <div key={`${g.timing}-${g.engineVersion}`} className="p-4 rounded-xl bg-[#F5F6F4] border border-[#E2E6E2] text-[14px] text-[#1A221E] space-y-2">
              <p className="font-bold">
                {g.timing === 'pre-race' ? 'レース前予測' : '過去レース後登録'} / {g.engineVersion}
                <span className="ml-2">検証レース {g.raceCount}件</span>
                {g.raceCount < 10 && <span className="ml-2 text-[#5C6963]">検証データ蓄積中</span>}
              </p>
              {([
                ['逃げ候補', g.escape],
                ['序盤隊列', g.formation],
                ['S/M/Hペース', g.pace],
              ] as const).map(([label, t]) => (
                <p key={label}>
                  {label}：比較可能 <span className="font-bold">{t.comparable}件</span>
                  （一致{t.match} / 不一致{t.mismatch} / 判定保留{t.pending} / 比較対象外{t.excluded}）
                  一致率 {t.rate === null ? 'データ不足' : `${Math.round(t.rate * 100)}%`}
                </p>
              ))}
              <p>
                原因分類：
                {(['A', 'B', 'C', 'D', 'E'] as const).map((code) => {
                  const c = g.causes[code];
                  const total = c.escape + c.formation + c.pace;
                  return `${code} ${total}件（逃げ${c.escape}・隊列${c.formation}・ペース${c.pace}）`;
                }).join(' / ')}
                {' / '}未分類 {g.unclassifiedItems}項目
              </p>
            </div>
          ))
        )}
        {raceList.length > 0 && (
          <div className="space-y-2">
            <p className="font-bold text-[15px] text-[#1A221E]">検証レース一覧</p>
            {raceList.map((row) => (
              <div key={row.frozen.id} className="p-3 rounded-xl border border-[#E2E6E2] text-[14px] text-[#1A221E] space-y-0.5">
                <p className="font-medium">
                  {row.frozen.raceTitle || '無題レース'}
                  <span className="text-[#5C6963]">
                    {' '}/ {row.frozen.timing === 'pre-race' ? 'レース前予測' : '過去レース後登録'}
                    {' '}/ {row.frozen.engineVersion}
                    {' '}/ 予測 {new Date(row.frozen.predictedAt).toLocaleString('ja-JP')}
                  </span>
                </p>
                <p className="text-[#4A5751]">
                  実結果 登録・訂正 {row.resultCount}回
                  {row.latestComparison
                    ? ` / 逃げ ${row.latestComparison.escape.verdict}・隊列 一致${row.latestComparison.formation.match}/不一致${row.latestComparison.formation.mismatch}/対象外${row.latestComparison.formation.excluded}・ペース ${row.latestComparison.pace.verdict}`
                    : ' / 比較未実施'}
                  {' '}/ 原因分類 登録 {row.causeRegisteredItems}/3項目
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Current Input Data Readiness (Factual Counts Only) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white rounded-2xl border border-[#DFE4DF] p-5 space-y-4">
          <h3 className="text-[17px] font-bold text-[#1A221E]">分析対象データの状況</h3>

          {activeRace ? (
            <dl className="divide-y divide-[#ECEFE9] text-[15px]">
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#5C6963]">選択レース</dt>
                <dd className="font-bold text-[#1A221E] text-right">{activeRace.title || '無題レース'}</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#5C6963]">コース条件</dt>
                <dd className="font-medium text-[#1A221E] tabular-nums text-right">
                  {activeRace.venue} 芝{activeRace.distance}m（{activeRace.direction}・{activeRace.courseLayout}）
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#5C6963]">馬場・天候</dt>
                <dd className="font-medium text-[#1A221E] text-right">
                  {activeRace.condition} · {activeRace.weather}
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#5C6963]">出走登録頭数</dt>
                <dd className="font-mono tabular-nums font-bold text-[#1A221E]">
                  {activeRace.entries.length}頭
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-[14px] text-[#5C6963] leading-relaxed">
              レースデータがまだ作成されていません。先にレース条件と出走馬を登録すると、分析対象としてここに表示されます。
            </p>
          )}

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('race')}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#1B5E3C] text-white text-[14px] font-bold hover:bg-[#14482E] cursor-pointer"
            >
              レースデータ入力へ
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('horses')}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] text-[14px] font-medium hover:bg-[#ECEFE9] cursor-pointer"
            >
              馬プロフィール管理へ
            </button>
          </div>
        </section>

        <section className="bg-white rounded-2xl border border-[#DFE4DF] p-5 space-y-4">
          <div>
            <h3 className="text-[17px] font-bold text-[#1A221E]">脚質データの集計</h3>
            <p className="mt-0.5 text-[13px] text-[#5C6963]">
              対象：{styleBreakdown.scope}（計 {styleBreakdown.total}頭）
            </p>
          </div>

          {styleBreakdown.total === 0 ? (
            <p className="py-6 text-center text-[14px] text-[#5C6963]">
              集計対象の馬データがまだありません。
            </p>
          ) : (
            <ul className="space-y-3">
              {styleBreakdown.rows.map(([label, count]) => {
                const ratio = Math.round((count / styleBreakdown.total) * 100);
                return (
                  <li key={label} className="space-y-1">
                    <div className="flex items-center justify-between text-[14px]">
                      <span className="font-medium text-[#1A221E]">{label}</span>
                      <span className="font-mono tabular-nums text-[#4A5751]">
                        {count}頭（{ratio}%）
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#ECEFE9] overflow-hidden">
                      <div
                        className="h-full bg-[#1B5E3C] rounded-full"
                        style={{ width: `${ratio}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
