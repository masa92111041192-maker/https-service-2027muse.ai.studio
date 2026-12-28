import { renameType, splitStyle } from './normalize';
import type { HorseProfileDraft } from '../types/racing';

const DRAFT_KEY_NEW = 'horseFormDraft:new';
const DRAFT_KEY_EDIT_PREFIX = 'horseFormDraft:edit:';
const DRAFT_SCHEMA_VERSION = 1;

export interface HorseFormDraftRecord {
  version: number;
  mode: 'create' | 'edit';
  horseId: string | null;
  draft: HorseProfileDraft;
  savedAt: string;
}

export function createEmptyHorseDraft(): HorseProfileDraft {
  return {
    name: '',
    runningStyle: '',
    moveType: '',
    paceRecord: '',
    paceControl: '',
    startDash: '',
    horseType: '',
    memo: '',
  };
}

export function getHorseFormDraftKey(
  mode: 'create' | 'edit',
  horseId: string | null
): string {
  if (mode === 'edit' && horseId) {
    return `${DRAFT_KEY_EDIT_PREFIX}${horseId}`;
  }
  return DRAFT_KEY_NEW;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function hasAnyHorseDraftValue(draft: HorseProfileDraft): boolean {
  return (
    draft.name.trim().length > 0 ||
    draft.runningStyle.trim().length > 0 ||
    draft.moveType.trim().length > 0 ||
    draft.paceRecord.trim().length > 0 ||
    draft.paceControl.trim().length > 0 ||
    draft.startDash.trim().length > 0 ||
    draft.horseType.trim().length > 0 ||
    draft.memo.trim().length > 0
  );
}

export function isHorseDraftDifferentFromBase(
  draft: HorseProfileDraft,
  base: HorseProfileDraft
): boolean {
  return (
    draft.name !== base.name ||
    draft.runningStyle !== base.runningStyle ||
    draft.moveType !== base.moveType ||
    draft.paceRecord !== base.paceRecord ||
    draft.paceControl !== base.paceControl ||
    draft.startDash !== base.startDash ||
    draft.horseType !== base.horseType ||
    draft.memo !== base.memo
  );
}

export function loadHorseFormDraft(
  mode: 'create' | 'edit',
  horseId: string | null
): HorseFormDraftRecord | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    if (mode === 'edit' && !horseId) return null;
    const key = getHorseFormDraftKey(mode, horseId);
    const rawText = window.localStorage.getItem(key);
    if (!rawText) return null;
    const parsed: unknown = JSON.parse(rawText);
    if (!isRecord(parsed) || !isRecord(parsed.draft)) return null;

    // Ensure key and payload metadata match so create/edit drafts can never mix.
    const storedMode = parsed.mode === 'edit' ? 'edit' : 'create';
    const storedHorseId = typeof parsed.horseId === 'string' ? parsed.horseId : null;
    if (storedMode !== mode) return null;
    if (mode === 'edit' && storedHorseId !== horseId) return null;
    if (mode === 'create' && storedHorseId !== null) return null;

    const draft: HorseProfileDraft = {
      name: sanitizeString(parsed.draft.name),
      runningStyle: splitStyle(sanitizeString(parsed.draft.runningStyle)).style,
      moveType: splitStyle(sanitizeString(parsed.draft.runningStyle), sanitizeString(parsed.draft.moveType)).move,
      paceRecord: sanitizeString(parsed.draft.paceRecord),
      paceControl: sanitizeString(parsed.draft.paceControl),
      startDash: sanitizeString(parsed.draft.startDash),
      horseType: renameType(sanitizeString(parsed.draft.horseType)),
      memo: sanitizeString(parsed.draft.memo),
    };

    return {
      version: DRAFT_SCHEMA_VERSION,
      mode: storedMode,
      horseId: storedHorseId,
      draft,
      savedAt: sanitizeString(parsed.savedAt) || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveHorseFormDraft(
  mode: 'create' | 'edit',
  horseId: string | null,
  draft: HorseProfileDraft
): { ok: boolean; savedAt: string; error: string | null } {
  const savedAt = new Date().toISOString();
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ok: false, savedAt, error: 'ローカルストレージを使用できません。' };
    }
    if (mode === 'edit' && !horseId) {
      return { ok: false, savedAt, error: '編集対象の馬IDを確認できません。' };
    }
    const key = getHorseFormDraftKey(mode, horseId);
    const payload: HorseFormDraftRecord = {
      version: DRAFT_SCHEMA_VERSION,
      mode,
      horseId: mode === 'edit' ? horseId : null,
      draft: {
        name: draft.name,
        runningStyle: draft.runningStyle,
        moveType: draft.moveType,
        paceRecord: draft.paceRecord,
        paceControl: draft.paceControl,
        startDash: draft.startDash,
        horseType: draft.horseType,
        memo: draft.memo,
      },
      savedAt,
    };
    window.localStorage.setItem(key, JSON.stringify(payload));
    return { ok: true, savedAt, error: null };
  } catch {
    return {
      ok: false,
      savedAt,
      error: '下書きの自動保存に失敗しました。端末の空き容量を確認してください。',
    };
  }
}

export function clearHorseFormDraft(
  mode: 'create' | 'edit',
  horseId: string | null
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (mode === 'edit' && !horseId) return;
    const key = getHorseFormDraftKey(mode, horseId);
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage removal errors
  }
}
