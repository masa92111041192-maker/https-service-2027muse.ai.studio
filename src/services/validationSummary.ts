import type { FrozenPrediction } from '../utils/predictionFreezeStorage';
import type { RaceResultRecord } from '../utils/raceResultStorage';
import type { ComparisonResult } from './predictionComparison';
import { latestComparisonsOnly } from './predictionComparison';
import {
  comparisonIdOf,
  latestCauseClassifications,
  type CauseCode,
  type ComparisonItem,
} from '../utils/causeClassificationStorage';

/**
 * 実レース検証の集計。既存データを読み取って計算するのみで、保存はしない。
 * レース前予測と過去レース後登録、エンジンバージョンは混ぜない。
 * 通常集計は最新の有効な実結果に対する比較だけを採用する。
 */
export interface ItemTally {
  match: number;
  mismatch: number;
  excluded: number;
  pending: number;
  comparable: number;
  rate: number | null; // null = データ不足
}

export interface GroupSummary {
  timing: FrozenPrediction['timing'];
  engineVersion: string;
  raceCount: number;
  escape: ItemTally;
  formation: ItemTally;
  pace: ItemTally;
  causes: Record<CauseCode, Record<ComparisonItem, number>>;
  unclassifiedItems: number;
}

export interface ValidationOverview {
  groups: GroupSummary[];
  /** 最新判定ができない比較（実結果通し番号なし等）の件数 */
  needsReviewCount: number;
  totalFrozen: number;
}

function tally(verdicts: string[]): ItemTally {
  const match = verdicts.filter((v) => v === '一致').length;
  const mismatch = verdicts.filter((v) => v === '不一致').length;
  const excluded = verdicts.filter((v) => v === '比較対象外').length;
  const pending = verdicts.filter((v) => v === '判定保留').length;
  const comparable = match + mismatch;
  return {
    match, mismatch, excluded, pending, comparable,
    rate: comparable > 0 ? match / comparable : null,
  };
}

export function buildValidationOverview(
  frozenList: FrozenPrediction[],
  comparisons: ComparisonResult[],
): ValidationOverview {
  const frozenById = new Map(frozenList.map((f) => [f.id, f]));
  const needsReview = comparisons.filter((c) => c.raceResultSequence === undefined);
  const usable = comparisons.filter((c) => c.raceResultSequence !== undefined);
  const latest = latestComparisonsOnly(usable);

  const groupMap = new Map<string, ComparisonResult[]>();
  for (const c of latest) {
    const version = frozenById.get(c.frozenPredictionId)?.engineVersion || 'バージョン未確認';
    const key = `${c.timing}|${version}`;
    groupMap.set(key, [...(groupMap.get(key) ?? []), c]);
  }

  const groups: GroupSummary[] = [];
  for (const [key, list] of groupMap.entries()) {
    const [timing, engineVersion] = key.split('|') as [FrozenPrediction['timing'], string];
    const formation: ItemTally = {
      match: list.reduce((s, c) => s + c.formation.match, 0),
      mismatch: list.reduce((s, c) => s + c.formation.mismatch, 0),
      excluded: list.reduce((s, c) => s + c.formation.excluded, 0),
      pending: list.reduce((s, c) => s + c.formation.pending, 0),
      comparable: 0,
      rate: null,
    };
    formation.comparable = formation.match + formation.mismatch;
    formation.rate = formation.comparable > 0 ? formation.match / formation.comparable : null;

    const causes: GroupSummary['causes'] = {
      A: { escape: 0, formation: 0, pace: 0 },
      B: { escape: 0, formation: 0, pace: 0 },
      C: { escape: 0, formation: 0, pace: 0 },
      D: { escape: 0, formation: 0, pace: 0 },
      E: { escape: 0, formation: 0, pace: 0 },
    };
    let unclassifiedItems = 0;
    for (const c of list) {
      const latestCauses = latestCauseClassifications(
        comparisonIdOf(c.frozenPredictionId, c.raceResultId),
      );
      for (const item of ['escape', 'formation', 'pace'] as ComparisonItem[]) {
        const record = latestCauses[item];
        if (!record || record.causes.length === 0) {
          unclassifiedItems += 1;
        } else {
          for (const cause of record.causes) causes[cause.code][item] += 1;
        }
      }
    }

    groups.push({
      timing,
      engineVersion,
      raceCount: list.length,
      escape: tally(list.map((c) => c.escape.verdict)),
      formation,
      pace: tally(list.map((c) => c.pace.verdict)),
      causes,
      unclassifiedItems,
    });
  }

  return { groups, needsReviewCount: needsReview.length, totalFrozen: frozenList.length };
}

export interface RaceListRow {
  frozen: FrozenPrediction;
  resultCount: number;
  latestComparison: ComparisonResult | null;
  causeRegisteredItems: number;
}

export function buildRaceList(
  frozenList: FrozenPrediction[],
  results: RaceResultRecord[],
  comparisons: ComparisonResult[],
): RaceListRow[] {
  return frozenList.map((frozen) => {
    const raceResults = results.filter((r) => r.frozenPredictionId === frozen.id);
    const usable = comparisons.filter(
      (c) => c.frozenPredictionId === frozen.id && c.raceResultSequence !== undefined,
    );
    const latestComparison = latestComparisonsOnly(usable)[0] ?? null;
    let causeRegisteredItems = 0;
    if (latestComparison) {
      const latestCauses = latestCauseClassifications(
        comparisonIdOf(latestComparison.frozenPredictionId, latestComparison.raceResultId),
      );
      causeRegisteredItems = (['escape', 'formation', 'pace'] as ComparisonItem[]).filter(
        (item) => (latestCauses[item]?.causes.length ?? 0) > 0,
      ).length;
    }
    return { frozen, resultCount: raceResults.length, latestComparison, causeRegisteredItems };
  });
}
