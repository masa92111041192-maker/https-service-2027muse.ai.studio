/**
 * 実結果記録。予測凍結とは別の新しい保存キーのみ使用。
 * 訂正は上書きせず、履歴として新しい記録を追加する。
 */
const RESULT_KEY = 'jra_turf_race_result_v1';

export interface RaceResultRecord {
  id: string;
  frozenPredictionId: string;
  raceId: string;
  raceTitle: string;
  enteredAt: string;
  enteredBy: string;
  /** 同一凍結予測に対する通し番号。1=初回入力、2以降=訂正 */
  sequence: number;
  correctionReason: string;
  firstCornerLeader: string;
  actualEscapeHorse: string;
  netkeibaPace: 'S' | 'M' | 'H' | '';
  passing1000m: string;
  /** 通過順位は「順位 馬名」形式の行をそのまま保持（空欄可） */
  corner1: string;
  corner2: string;
  corner3: string;
  corner4: string;
  finishOrder: string;
}

export type RaceResultInput = Omit<
  RaceResultRecord,
  'id' | 'enteredAt' | 'sequence'
>;

function loadAll(): RaceResultRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(RESULT_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RaceResultRecord[]) : [];
  } catch {
    return [];
  }
}

export function listRaceResults(frozenPredictionId?: string): RaceResultRecord[] {
  const all = loadAll();
  return frozenPredictionId
    ? all.filter((r) => r.frozenPredictionId === frozenPredictionId)
    : all;
}

export function saveRaceResult(
  input: RaceResultInput,
): { ok: boolean; record: RaceResultRecord | null; error: string | null } {
  try {
    if (!input.frozenPredictionId) {
      return { ok: false, record: null, error: '凍結予測IDが未指定です' };
    }
    const existing = loadAll();
    const sequence =
      existing.filter((r) => r.frozenPredictionId === input.frozenPredictionId).length + 1;
    const record: RaceResultRecord = {
      ...input,
      id: `${input.frozenPredictionId}-result-${Date.now()}-${sequence}`,
      enteredAt: new Date().toISOString(),
      sequence,
    };
    window.localStorage.setItem(RESULT_KEY, JSON.stringify([...existing, record]));
    return { ok: true, record, error: null };
  } catch (e) {
    return { ok: false, record: null, error: e instanceof Error ? e.message : '保存に失敗しました' };
  }
}
