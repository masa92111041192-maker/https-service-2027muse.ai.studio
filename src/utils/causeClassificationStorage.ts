/**
 * 原因分類（A〜E）。比較結果とは別の新しい保存キーで管理し、
 * 凍結予測・実結果・比較結果は変更しない。登録・変更は履歴として追加する。
 */
const CAUSE_KEY = 'jra_turf_cause_classification_v1';

export type CauseCode = 'A' | 'B' | 'C' | 'D' | 'E';
export type ComparisonItem = 'escape' | 'formation' | 'pace';

export const CAUSE_LABELS: Record<CauseCode, string> = {
  A: 'A：入力不足',
  B: 'B：入力誤り',
  C: 'C：ロジック不足',
  D: 'D：レース固有事情',
  E: 'E：境界の曖昧さ',
};

export interface CauseEntry {
  code: CauseCode;
  memo: string;
}

export interface CauseClassificationRecord {
  id: string;
  /** 比較結果の識別子（凍結予測ID:実結果ID） */
  comparisonId: string;
  frozenPredictionId: string;
  raceResultId: string;
  item: ComparisonItem;
  causes: CauseEntry[];
  enteredAt: string;
  enteredBy: string;
  /** 同一比較・同一項目での通し番号。1=初回登録、2以降=変更履歴 */
  sequence: number;
}

export function comparisonIdOf(frozenPredictionId: string, raceResultId: string): string {
  return `${frozenPredictionId}:${raceResultId}`;
}

function loadAll(): CauseClassificationRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(CAUSE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CauseClassificationRecord[]) : [];
  } catch {
    return [];
  }
}

export function listCauseClassifications(comparisonId?: string): CauseClassificationRecord[] {
  const all = loadAll();
  return comparisonId ? all.filter((c) => c.comparisonId === comparisonId) : all;
}

/** 項目ごとの最新記録だけを返す（履歴は listCauseClassifications で全件取得）。 */
export function latestCauseClassifications(
  comparisonId: string,
): Partial<Record<ComparisonItem, CauseClassificationRecord>> {
  const result: Partial<Record<ComparisonItem, CauseClassificationRecord>> = {};
  for (const record of listCauseClassifications(comparisonId)) {
    const current = result[record.item];
    if (!current || record.sequence > current.sequence) result[record.item] = record;
  }
  return result;
}

export function saveCauseClassification(input: {
  frozenPredictionId: string;
  raceResultId: string;
  item: ComparisonItem;
  causes: CauseEntry[];
  enteredBy: string;
}): { ok: boolean; record: CauseClassificationRecord | null; error: string | null } {
  try {
    const comparisonId = comparisonIdOf(input.frozenPredictionId, input.raceResultId);
    const existing = loadAll();
    const sequence =
      existing.filter((c) => c.comparisonId === comparisonId && c.item === input.item).length + 1;
    const record: CauseClassificationRecord = {
      id: `${comparisonId}-${input.item}-${Date.now()}-${sequence}`,
      comparisonId,
      frozenPredictionId: input.frozenPredictionId,
      raceResultId: input.raceResultId,
      item: input.item,
      causes: input.causes,
      enteredAt: new Date().toISOString(),
      enteredBy: input.enteredBy,
      sequence,
    };
    window.localStorage.setItem(CAUSE_KEY, JSON.stringify([...existing, record]));
    return { ok: true, record, error: null };
  } catch (e) {
    return { ok: false, record: null, error: e instanceof Error ? e.message : '保存に失敗しました' };
  }
}
