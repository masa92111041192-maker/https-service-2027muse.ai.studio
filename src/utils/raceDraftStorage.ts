import { renameType, splitStyle } from './normalize';
import type { RaceData, RaceEntry, RaceEntryMatchStatus } from '../types/racing';

const RACE_DRAFT_STORAGE_KEY = 'jra_turf_race_draft_v1';
const DRAFT_SCHEMA_VERSION = 1;

export interface RaceDraftSnapshot {
  version: number;
  draft: RaceData;
  isExistingSaved: boolean;
  isDirty: boolean;
  pasteText: string;
  pasteNotice: string | null;
  dirtyNameEntryIds: Record<string, boolean>;
  savedAt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function sanitizeDraftEntry(raw: unknown): RaceEntry | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeString(raw.id).trim();
  if (!id) return null;

  const horseNumberRaw = typeof raw.horseNumber === 'number' && Number.isFinite(raw.horseNumber)
    ? Math.round(raw.horseNumber)
    : 1;
  const horseNumber = Math.max(1, Math.min(18, horseNumberRaw));

  const frameNumberRaw = typeof raw.frameNumber === 'number' && Number.isFinite(raw.frameNumber)
    ? Math.round(raw.frameNumber)
    : 1;
  const frameNumber = Math.max(1, Math.min(8, frameNumberRaw));

  const statusRaw = sanitizeString(raw.matchStatus);
  const matchStatus: RaceEntryMatchStatus | undefined =
    statusRaw === 'matched' || statusRaw === 'unregistered' || statusRaw === 'ambiguous'
      ? statusRaw
      : undefined;

  return {
    id,
    horseId: typeof raw.horseId === 'string' && raw.horseId.trim() ? raw.horseId : null,
    // Keep empty horseName allowed inside temporary drafts so in-progress rows are never dropped!
    horseName: sanitizeString(raw.horseName),
    frameNumber,
    horseNumber,
    runningStyleSnapshot: splitStyle(sanitizeString(raw.runningStyleSnapshot)).style,
    moveTypeSnapshot: splitStyle(sanitizeString(raw.runningStyleSnapshot), sanitizeString(raw.moveTypeSnapshot)).move,
    paceRecordSnapshot: sanitizeString(raw.paceRecordSnapshot),
    paceControlSnapshot: sanitizeString(raw.paceControlSnapshot),
    startDashSnapshot: sanitizeString(raw.startDashSnapshot),
    horseTypeSnapshot: renameType(sanitizeString(raw.horseTypeSnapshot)),
    memoSnapshot: typeof raw.memoSnapshot === 'string' ? raw.memoSnapshot : undefined,
    matchStatus,
    note: sanitizeString(raw.note),
  };
}

function sanitizeDraftRace(raw: unknown): RaceData | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeString(raw.id).trim();
  if (!id) return null;

  const now = new Date().toISOString();
  const entries = Array.isArray(raw.entries)
    ? raw.entries.map(sanitizeDraftEntry).filter((item): item is RaceEntry => item !== null)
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

export function hasSubstantialDraftContent(snapshot: {
  draft: RaceData;
  isDirty: boolean;
  pasteText: string;
}): boolean {
  if (snapshot.isDirty) return true;
  if (snapshot.pasteText.trim().length > 0) return true;
  if (snapshot.draft.title.trim().length > 0) return true;
  if (snapshot.draft.entries.length > 0) return true;
  return false;
}

export function loadRaceDraft(): RaceDraftSnapshot | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const rawText = window.localStorage.getItem(RACE_DRAFT_STORAGE_KEY);
    if (!rawText) return null;
    const parsed: unknown = JSON.parse(rawText);
    if (!isRecord(parsed)) return null;

    const draft = sanitizeDraftRace(parsed.draft);
    if (!draft) return null;

    const dirtyIdsRaw = isRecord(parsed.dirtyNameEntryIds) ? parsed.dirtyNameEntryIds : {};
    const dirtyNameEntryIds: Record<string, boolean> = {};
    for (const [key, val] of Object.entries(dirtyIdsRaw)) {
      if (val === true) dirtyNameEntryIds[key] = true;
    }

    return {
      version: DRAFT_SCHEMA_VERSION,
      draft,
      isExistingSaved: Boolean(parsed.isExistingSaved),
      isDirty: Boolean(parsed.isDirty),
      pasteText: sanitizeString(parsed.pasteText),
      pasteNotice: typeof parsed.pasteNotice === 'string' ? parsed.pasteNotice : null,
      dirtyNameEntryIds,
      savedAt: sanitizeString(parsed.savedAt, new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

export function saveRaceDraft(snapshot: Omit<RaceDraftSnapshot, 'version' | 'savedAt'>): {
  ok: boolean;
  savedAt: string;
  error: string | null;
} {
  const savedAt = new Date().toISOString();
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ok: false, savedAt, error: 'ローカルストレージを使用できません。' };
    }
    const payload: RaceDraftSnapshot = {
      version: DRAFT_SCHEMA_VERSION,
      ...snapshot,
      savedAt,
    };
    window.localStorage.setItem(RACE_DRAFT_STORAGE_KEY, JSON.stringify(payload));
    return { ok: true, savedAt, error: null };
  } catch {
    return {
      ok: false,
      savedAt,
      error: '入力途中の自動保存に失敗しました。端末の空き容量を確認してください。',
    };
  }
}

export function clearRaceDraft(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(RACE_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function hasPendingRaceDraft(): boolean {
  const saved = loadRaceDraft();
  if (!saved) return false;
  return saved.isDirty || saved.pasteText.trim().length > 0;
}
