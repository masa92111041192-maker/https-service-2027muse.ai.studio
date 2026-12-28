import type { ComparisonResult } from '../services/predictionComparison';

/** 比較結果専用の新しい保存キー。同一の予測・実結果の組み合わせでは重複保存しない。 */
const COMPARISON_KEY = 'jra_turf_prediction_comparison_v1';

function loadAll(): ComparisonResult[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(COMPARISON_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ComparisonResult[]) : [];
  } catch {
    return [];
  }
}

export function listComparisons(): ComparisonResult[] {
  return loadAll();
}

export function saveComparison(
  result: ComparisonResult,
): { ok: boolean; saved: boolean; error: string | null } {
  try {
    const existing = loadAll();
    const duplicate = existing.some(
      (c) => c.frozenPredictionId === result.frozenPredictionId && c.raceResultId === result.raceResultId,
    );
    if (duplicate) return { ok: true, saved: false, error: null };
    window.localStorage.setItem(COMPARISON_KEY, JSON.stringify([...existing, result]));
    return { ok: true, saved: true, error: null };
  } catch (e) {
    return { ok: false, saved: false, error: e instanceof Error ? e.message : '保存に失敗しました' };
  }
}
