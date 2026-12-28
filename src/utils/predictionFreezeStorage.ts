import type { RaceData } from '../types/racing';
import { predictDeployment, ENGINE_VERSION, type DeploymentPrediction } from '../services/deploymentEngine';

/**
 * 予測凍結記録。新しい保存キーのみを使用し、既存キーには触れない。
 * 凍結済み記録は編集・上書き・削除しない。再予測は別記録として追加する。
 */
const FREEZE_KEY = 'jra_turf_prediction_freeze_v1';

export type PredictionTiming = 'pre-race' | 'post-race-registered';

export interface FrozenPrediction {
  id: string;
  raceId: string;
  raceTitle: string;
  raceDate: string;
  venue: string;
  distance: number;
  predictedAt: string;
  engineVersion: string;
  timing: PredictionTiming;
  /** 同一レースでの通し番号。1=初回予測、2以降=再計算 */
  sequence: number;
  /** 予測時点の出走馬スナップショット一式（コピー） */
  entriesSnapshot: RaceData['entries'];
  prediction: {
    escapeCandidateNames: string[];
    formation: Record<string, string[]>;
    paceLabel: string;
    paceReasons: string[];
    competitionRisk: string;
    advanceNames: string[];
    makuriNames: string[];
    notes: string[];
  };
}

function loadAll(): FrozenPrediction[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(FREEZE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FrozenPrediction[]) : [];
  } catch {
    return [];
  }
}

export function listFrozenPredictions(raceId?: string): FrozenPrediction[] {
  const all = loadAll();
  return raceId ? all.filter((f) => f.raceId === raceId) : all;
}

export function freezePrediction(
  race: RaceData,
  timing: PredictionTiming,
): { ok: boolean; record: FrozenPrediction | null; error: string | null } {
  try {
    const prediction: DeploymentPrediction = predictDeployment(race);
    const existing = loadAll();
    const sequence = existing.filter((f) => f.raceId === race.id).length + 1;
    const record: FrozenPrediction = {
      id: `${race.id}-${Date.now()}-${sequence}`,
      raceId: race.id,
      raceTitle: race.title,
      raceDate: race.date,
      venue: race.venue,
      distance: race.distance,
      predictedAt: new Date().toISOString(),
      engineVersion: ENGINE_VERSION,
      timing,
      sequence,
      entriesSnapshot: JSON.parse(JSON.stringify(race.entries)) as RaceData['entries'],
      prediction: {
        escapeCandidateNames: prediction.escapeCandidates.map((a) => a.entry.horseName),
        formation: Object.fromEntries(
          Object.entries(prediction.formation).map(([g, list]) => [
            g,
            list.map((a) => `${a.entry.horseNumber}番 ${a.entry.horseName}`),
          ]),
        ),
        paceLabel: prediction.pace.label,
        paceReasons: prediction.pace.reasons,
        competitionRisk: prediction.pace.competitionRisk,
        advanceNames: prediction.moveCandidates.advance.map((a) => a.entry.horseName),
        makuriNames: prediction.moveCandidates.makuri.map((a) => a.entry.horseName),
        notes: prediction.notes,
      },
    };
    window.localStorage.setItem(FREEZE_KEY, JSON.stringify([...existing, record]));
    return { ok: true, record, error: null };
  } catch (e) {
    return { ok: false, record: null, error: e instanceof Error ? e.message : '保存に失敗しました' };
  }
}
