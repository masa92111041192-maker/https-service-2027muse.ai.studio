/**
 * Core data models for JRA turf race deployment simulator.
 * Designed so future formation calculation, AI analysis, and animation
 * modules can consume these types without breaking stored user data.
 */

export type ScreenId = 'home' | 'horses' | 'race' | 'analysis' | 'simulation';

/** Preset running style labels (custom strings are also supported). */
export const DEFAULT_RUNNING_STYLES = [
  '逃げ',
  '先行',
  '差し',
  '追込',
] as const;

/** 脚質とは別に持つ、道中の動き。 */
export const DEFAULT_MOVE_TYPES = ['進出', '捲り'] as const;

/** Preset start dash labels (custom strings are also supported). */
export const DEFAULT_START_DASHES = [
  '普通',
  '速い',
  '二の足ある',
  'やや速い',
  'やや遅い',
  '遅い',
] as const;

/** Preset horse type labels (freely editable by user). */
export const DEFAULT_HORSE_TYPES = [
  'ド瞬発力',
  '瞬発力',
  '瞬発力寄り',
  'ハマり待ち型',
] as const;

export interface HorseProfile {
  id: string;
  name: string;
  runningStyle: string;
  moveType: string;
  paceRecord: string;
  paceControl: string;
  startDash: string;
  horseType: string;
  memo: string;
  createdAt: string;
  updatedAt: string;
}

export type HorseProfileDraft = Omit<HorseProfile, 'id' | 'createdAt' | 'updatedAt'>;

export type TurfCondition = '良' | '稍重' | '重' | '不良';

export type TrackDirection = '右' | '左' | '直線';

export type CourseLayout = '内' | '外' | 'A' | 'B' | 'C' | 'D' | '標準';

export type RaceEntryMatchStatus = 'matched' | 'unregistered' | 'ambiguous';

export interface RaceEntry {
  id: string;
  /** References HorseProfile.id (kept nullable if profile was later deleted or unregistered). */
  horseId: string | null;
  /** Snapshot of horse name so entries remain readable even if profile changes. */
  horseName: string;
  frameNumber: number; // 枠番 1-8
  horseNumber: number; // 馬番 1-18
  runningStyleSnapshot: string;
  moveTypeSnapshot: string;
  paceRecordSnapshot: string;
  paceControlSnapshot: string;
  startDashSnapshot: string;
  horseTypeSnapshot: string;
  memoSnapshot?: string;
  matchStatus?: RaceEntryMatchStatus;
  note: string;
}

export interface RaceData {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  venue: string; // e.g., 東京, 中山, 阪神, 京都
  distance: number; // meters, e.g., 1600, 2000
  surface: '芝';
  direction: TrackDirection;
  courseLayout: CourseLayout;
  condition: TurfCondition;
  weather: string;
  expectedFieldSize?: number; // 出走頭数 (1-18)
  memo: string;
  entries: RaceEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface AppPreferences {
  customRunningStyles: string[];
  customStartDashes: string[];
  customHorseTypes: string[];
}

export interface PersistedAppData {
  schemaVersion: number;
  horses: HorseProfile[];
  races: RaceData[];
  activeRaceId: string | null;
  preferences: AppPreferences;
}

/** Future module output contracts (not implemented in current phase). */
export interface FormationPosition {
  entryId: string;
  phase: 'start' | 'early' | 'middle' | 'late' | 'finish';
  rankOrder: number;
  lateralLane: number;
  progressRatio: number;
}

export interface DeploymentAnalysisResult {
  raceId: string;
  generatedAt: string;
  paceLabel: string;
  summary: string;
  source: 'program' | 'ai';
}

export interface SimulationTimeline {
  raceId: string;
  durationSec: number;
  positions: FormationPosition[];
}

export type CsvDuplicatePolicy = 'skip' | 'overwrite';

export type CsvDuplicateSource = 'existing' | 'inFile' | null;

export interface CsvImportRow {
  lineNumber: number;
  draft: HorseProfileDraft;
  isDuplicate: boolean;
  duplicateSource: CsvDuplicateSource;
  error?: string;
}

export interface CsvImportPlan {
  newItems: HorseProfileDraft[];
  overwriteItems: Array<{ existingId: string; draft: HorseProfileDraft }>;
  skippedCount: number;
  errorCount: number;
  inFileDuplicateCount: number;
  existingDuplicateCount: number;
}

export interface CsvImportSummary {
  added: number;
  updated: number;
  skipped: number;
  errors: number;
}
