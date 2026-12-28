import type { FrozenPrediction } from '../utils/predictionFreezeStorage';
import type { RaceResultRecord } from '../utils/raceResultStorage';

/**
 * 凍結予測と実結果の項目別自動比較。元データは変更しない。
 * 隊列表示は順位を保証するものではないため、集団区分の粗い対応で比較する。
 */
export type Verdict = '一致' | '不一致' | '比較対象外' | '判定保留';

export interface ItemComparison {
  verdict: Verdict;
  detail: string;
}

export interface FormationHorseComparison {
  horseName: string;
  predictedGroup: string;
  actualRank: number | null;
  verdict: Verdict;
}

export interface ComparisonResult {
  frozenPredictionId: string;
  raceResultId: string;
  /** 実結果の通し番号（訂正履歴）。集計では最新のみ採用する設計用 */
  raceResultSequence?: number;
  timing: FrozenPrediction['timing'];
  escape: ItemComparison & { candidateCount: number };
  formation: {
    horses: FormationHorseComparison[];
    match: number;
    mismatch: number;
    excluded: number;
    pending: number;
    comparable: number;
    rate: number | null;
  };
  pace: ItemComparison;
  comparedAt: string;
}

function parseOrder(text: string): Map<string, number> {
  const map = new Map<string, number>();
  for (const line of text.split('\n')) {
    const m = line.trim().match(/^(\d+)\s+(.+)$/);
    if (m) map.set(m[2].trim(), Number(m[1]));
  }
  return map;
}

/** 1角順位を集団区分へ粗く対応付ける。境界付近は判定保留の対象にする。 */
function actualGroup(rank: number, fieldSize: number): { group: string; borderline: boolean } {
  const ratio = rank / Math.max(fieldSize, 1);
  if (rank === 1) return { group: '逃げ候補', borderline: false };
  if (ratio <= 0.3) return { group: '先行集団', borderline: ratio > 0.25 };
  if (ratio <= 0.7) return { group: '中団', borderline: ratio < 0.35 || ratio > 0.65 };
  return { group: '後方', borderline: ratio < 0.75 };
}

export function comparePrediction(
  frozen: FrozenPrediction,
  result: RaceResultRecord,
): ComparisonResult {
  // 1. 逃げ候補
  const candidates = frozen.prediction.escapeCandidateNames;
  const actualEscape = result.actualEscapeHorse.trim();
  let escape: ComparisonResult['escape'];
  if (candidates.length === 0 || !actualEscape) {
    escape = {
      verdict: '比較対象外',
      candidateCount: candidates.length,
      detail: candidates.length === 0 ? '予測候補が未確認' : '実際の逃げ馬が未確認',
    };
  } else if (candidates.includes(actualEscape)) {
    escape = { verdict: '一致', candidateCount: candidates.length, detail: `候補${candidates.length}頭に実際の逃げ馬を含む` };
  } else {
    escape = { verdict: '不一致', candidateCount: candidates.length, detail: `候補${candidates.length}頭に実際の逃げ馬を含まない` };
  }

  // 2. 序盤隊列 vs 1角通過順位
  const corner1 = parseOrder(result.corner1);
  const fieldSize = frozen.entriesSnapshot.length;
  const horses: FormationHorseComparison[] = [];
  for (const [group, names] of Object.entries(frozen.prediction.formation)) {
    for (const label of names) {
      const horseName = label.replace(/^\d+番\s*/, '');
      const rank = corner1.get(horseName) ?? null;
      let verdict: Verdict;
      if (group === '未確認' || rank === null) {
        verdict = '比較対象外';
      } else {
        const actual = actualGroup(rank, fieldSize);
        if (actual.group === group) verdict = '一致';
        else if (actual.borderline) verdict = '判定保留';
        else verdict = '不一致';
      }
      horses.push({ horseName, predictedGroup: group, actualRank: rank, verdict });
    }
  }
  const match = horses.filter((h) => h.verdict === '一致').length;
  const mismatch = horses.filter((h) => h.verdict === '不一致').length;
  const excluded = horses.filter((h) => h.verdict === '比較対象外').length;
  const pending = horses.filter((h) => h.verdict === '判定保留').length;
  const comparable = match + mismatch;

  // 3. ペース
  let pace: ItemComparison;
  if (frozen.prediction.paceLabel === '未確認' || !result.netkeibaPace) {
    pace = { verdict: '比較対象外', detail: '予測または実ペースが未確認' };
  } else if (frozen.prediction.paceLabel === result.netkeibaPace) {
    pace = { verdict: '一致', detail: `予測${frozen.prediction.paceLabel} / 実${result.netkeibaPace}` };
  } else {
    pace = { verdict: '不一致', detail: `予測${frozen.prediction.paceLabel} / 実${result.netkeibaPace}` };
  }

  return {
    frozenPredictionId: frozen.id,
    raceResultId: result.id,
    raceResultSequence: result.sequence,
    timing: frozen.timing,
    escape,
    formation: {
      horses, match, mismatch, excluded, pending, comparable,
      rate: comparable > 0 ? match / comparable : null,
    },
    pace,
    comparedAt: new Date().toISOString(),
  };
}

export interface ComparisonSummary {
  timing: FrozenPrediction['timing'];
  escape: { match: number; mismatch: number; excluded: number; comparable: number; rate: number | null };
  formation: { match: number; mismatch: number; excluded: number; pending: number; comparable: number; rate: number | null };
  pace: { match: number; mismatch: number; excluded: number; comparable: number; rate: number | null };
}

/** 過去レース後登録とレース前予測を混ぜずに集計する。 */
export function summarizeComparisons(
  results: ComparisonResult[],
  timing: FrozenPrediction['timing'],
): ComparisonSummary {
  const target = results.filter((r) => r.timing === timing);
  const tally = (verdicts: Verdict[]) => {
    const match = verdicts.filter((v) => v === '一致').length;
    const mismatch = verdicts.filter((v) => v === '不一致').length;
    const excluded = verdicts.filter((v) => v === '比較対象外').length;
    const comparable = match + mismatch;
    return { match, mismatch, excluded, comparable, rate: comparable > 0 ? match / comparable : null };
  };
  const formation = {
    match: target.reduce((s, r) => s + r.formation.match, 0),
    mismatch: target.reduce((s, r) => s + r.formation.mismatch, 0),
    excluded: target.reduce((s, r) => s + r.formation.excluded, 0),
    pending: target.reduce((s, r) => s + r.formation.pending, 0),
    comparable: 0,
    rate: null as number | null,
  };
  formation.comparable = formation.match + formation.mismatch;
  formation.rate = formation.comparable > 0 ? formation.match / formation.comparable : null;
  return {
    timing,
    escape: tally(target.map((r) => r.escape.verdict)),
    formation,
    pace: tally(target.map((r) => r.pace.verdict)),
  };
}

/**
 * 通常集計用：同一凍結予測については、最新の有効な実結果に対する比較だけを採用する。
 * 訂正前後の比較記録自体は両方保持され、ここでは集計対象の絞り込みだけを行う。
 */
export function latestComparisonsOnly(results: ComparisonResult[]): ComparisonResult[] {
  const byFrozen = new Map<string, ComparisonResult>();
  for (const r of results) {
    const current = byFrozen.get(r.frozenPredictionId);
    if (!current || (r.raceResultSequence ?? 0) > (current.raceResultSequence ?? 0)) {
      byFrozen.set(r.frozenPredictionId, r);
    }
  }
  return Array.from(byFrozen.values());
}
