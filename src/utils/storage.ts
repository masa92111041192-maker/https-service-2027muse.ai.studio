import { renameType, splitStyle } from './normalize';
import type {
  AppPreferences,
  HorseProfile,
  PersistedAppData,
  RaceData,
  RaceEntryMatchStatus,
} from '../types/racing';

const STORAGE_KEY = 'jra_turf_deployment_app_v1';
const CURRENT_SCHEMA_VERSION = 1;

export function createEmptyPreferences(): AppPreferences {
  return {
    customRunningStyles: [],
    customStartDashes: [],
    customHorseTypes: [],
  };
}

export function createEmptyAppData(): PersistedAppData {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    horses: [],
    races: [],
    activeRaceId: null,
    preferences: createEmptyPreferences(),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function sanitizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        result.push(trimmed);
      }
    }
  }
  return result;
}

function sanitizeHorse(raw: unknown): HorseProfile | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeString(raw.id).trim();
  const name = sanitizeString(raw.name).trim();
  if (!id || !name) return null;
  const now = new Date().toISOString();
  return {
    id,
    name,
    runningStyle: splitStyle(sanitizeString(raw.runningStyle)).style,
    moveType: splitStyle(sanitizeString(raw.runningStyle), sanitizeString(raw.moveType)).move,
    paceRecord: sanitizeString(raw.paceRecord),
    paceControl: sanitizeString(raw.paceControl),
    startDash: sanitizeString(raw.startDash).trim(),
    horseType: renameType(sanitizeString(raw.horseType)),
    memo: sanitizeString(raw.memo),
    createdAt: sanitizeString(raw.createdAt, now),
    updatedAt: sanitizeString(raw.updatedAt, now),
  };
}

function sanitizeRace(raw: unknown): RaceData | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeString(raw.id).trim();
  if (!id) return null;
  const now = new Date().toISOString();
  const entries = Array.isArray(raw.entries)
    ? raw.entries
        .map((entry) => {
          if (!isRecord(entry)) return null;
          const entryId = sanitizeString(entry.id).trim();
          const horseName = sanitizeString(entry.horseName).trim();
          if (!entryId || !horseName) return null;
          const horseNumber = typeof entry.horseNumber === 'number' && Number.isFinite(entry.horseNumber)
            ? Math.max(1, Math.min(18, Math.round(entry.horseNumber)))
            : 1;
          const frameNumber = typeof entry.frameNumber === 'number' && Number.isFinite(entry.frameNumber)
            ? Math.max(1, Math.min(8, Math.round(entry.frameNumber)))
            : 1;
          const matchStatusRaw = sanitizeString(entry.matchStatus);
          const matchStatus: RaceEntryMatchStatus | undefined =
            matchStatusRaw === 'matched' ||
            matchStatusRaw === 'unregistered' ||
            matchStatusRaw === 'ambiguous'
              ? matchStatusRaw
              : undefined;
          return {
            id: entryId,
            horseId: typeof entry.horseId === 'string' && entry.horseId.trim() ? entry.horseId : null,
            horseName,
            frameNumber,
            horseNumber,
            runningStyleSnapshot: splitStyle(sanitizeString(entry.runningStyleSnapshot)).style,
            moveTypeSnapshot: splitStyle(sanitizeString(entry.runningStyleSnapshot), sanitizeString(entry.moveTypeSnapshot)).move,
            paceRecordSnapshot: sanitizeString(entry.paceRecordSnapshot),
            paceControlSnapshot: sanitizeString(entry.paceControlSnapshot),
            startDashSnapshot: sanitizeString(entry.startDashSnapshot),
            horseTypeSnapshot: renameType(sanitizeString(entry.horseTypeSnapshot)),
            memoSnapshot: typeof entry.memoSnapshot === 'string' ? entry.memoSnapshot : undefined,
            matchStatus,
            note: sanitizeString(entry.note),
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
    : [];

  const condition = raw.condition === '稍重' || raw.condition === '重' || raw.condition === '不良'
    ? raw.condition
    : '良';
  const direction = raw.direction === '左' || raw.direction === '直線' ? raw.direction : '右';
  const validLayouts = new Set(['標準', '内', '外', 'A', 'B', 'C', 'D']);
  const layoutRaw = sanitizeString(raw.courseLayout, '標準');
  const courseLayout = (validLayouts.has(layoutRaw) ? layoutRaw : '標準') as RaceData['courseLayout'];
  const distance = typeof raw.distance === 'number' && Number.isFinite(raw.distance) && raw.distance > 0
    ? Math.round(raw.distance)
    : 2000;
  const expectedFieldSize =
    typeof raw.expectedFieldSize === 'number' &&
    Number.isFinite(raw.expectedFieldSize) &&
    raw.expectedFieldSize >= 1 &&
    raw.expectedFieldSize <= 18
      ? Math.round(raw.expectedFieldSize)
      : undefined;

  return {
    id,
    title: sanitizeString(raw.title),
    date: sanitizeString(raw.date),
    venue: sanitizeString(raw.venue, '東京'),
    distance,
    surface: '芝',
    direction,
    courseLayout,
    condition,
    weather: sanitizeString(raw.weather, '晴'),
    expectedFieldSize,
    memo: sanitizeString(raw.memo),
    entries,
    createdAt: sanitizeString(raw.createdAt, now),
    updatedAt: sanitizeString(raw.updatedAt, now),
  };
}

export function loadAppData(): { data: PersistedAppData; error: string | null } {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { data: createEmptyAppData(), error: null };
    }
    const rawText = window.localStorage.getItem(STORAGE_KEY);
    if (!rawText) {
      return { data: createEmptyAppData(), error: null };
    }
    const parsed: unknown = JSON.parse(rawText);
    if (!isRecord(parsed)) {
      return { data: createEmptyAppData(), error: '保存データの形式を確認できなかったため、空の状態で開きました。' };
    }

    const horses = Array.isArray(parsed.horses)
      ? parsed.horses.map(sanitizeHorse).filter((h): h is HorseProfile => h !== null)
      : [];
    const races = Array.isArray(parsed.races)
      ? parsed.races.map(sanitizeRace).filter((r): r is RaceData => r !== null)
      : [];

    const activeRaceIdRaw = sanitizeString(parsed.activeRaceId);
    const activeRaceId = races.some((r) => r.id === activeRaceIdRaw)
      ? activeRaceIdRaw
      : (races[0]?.id ?? null);

    const prefsRaw = isRecord(parsed.preferences) ? parsed.preferences : {};
    const preferences: AppPreferences = {
      customRunningStyles: sanitizeStringArray(prefsRaw.customRunningStyles),
      customStartDashes: sanitizeStringArray(prefsRaw.customStartDashes),
      customHorseTypes: sanitizeStringArray(prefsRaw.customHorseTypes).filter((t) => renameType(t) === t),
    };

    return {
      data: {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        horses,
        races,
        activeRaceId,
        preferences,
      },
      error: null,
    };
  } catch {
    return {
      data: createEmptyAppData(),
      error: 'ローカルストレージの読み込みに失敗しました。',
    };
  }
}

export function saveAppData(data: PersistedAppData): { ok: boolean; error: string | null } {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ok: false, error: 'この環境ではローカルストレージを使用できません。' };
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return { ok: true, error: null };
  } catch {
    return {
      ok: false,
      error: 'データの保存に失敗しました。ブラウザの保存容量を確認してください。',
    };
  }
}
