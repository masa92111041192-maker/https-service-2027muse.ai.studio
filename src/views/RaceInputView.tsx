import { useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardPaste, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { COMMON_TURF_DISTANCES, JRA_VENUES, calculateFrameNumber } from '../constants/jra';
import type { HorseProfile, RaceData, RaceEntry } from '../types/racing';
import { formatDateTimeJa, generateId, getTodayIsoDate } from '../utils/id';
import {
  clearRaceDraft,
  loadRaceDraft,
  saveRaceDraft,
} from '../utils/raceDraftStorage';
import {
  assignHorseNumbers,
  createRaceEntrySnapshot,
  getEntryMatchStatus,
  matchHorseProfileExact,
  normalizeHorseNameForMatch,
  parsePastedHorseEntries,
} from '../utils/racePaste';

interface RaceInputViewProps {
  horses: HorseProfile[];
  races: RaceData[];
  activeRace: RaceData | null;
  onSelectRace: (raceId: string) => void;
  onSaveRace: (race: RaceData) => void;
  onRequestDeleteRace: (race: RaceData) => void;
  onNotify: (text: string) => void;
  onDraftPresenceChange?: (hasPending: boolean) => void;
}

type PendingNavigationAction =
  | { type: 'new' }
  | { type: 'select'; raceId: string }
  | { type: 'discard' };

function createBlankRaceDraft(): RaceData {
  const now = new Date().toISOString();
  return {
    id: generateId('race'),
    title: '',
    date: getTodayIsoDate(),
    venue: '東京',
    distance: 2000,
    surface: '芝',
    direction: '左',
    courseLayout: '標準',
    condition: '良',
    weather: '晴',
    expectedFieldSize: undefined,
    memo: '',
    entries: [],
    createdAt: now,
    updatedAt: now,
  };
}

function cloneRaceForDraft(race: RaceData): RaceData {
  return {
    ...race,
    entries: race.entries.map((e) => ({ ...e })),
  };
}

function formatTimeShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

interface InitialEditorState {
  draft: RaceData;
  isExistingSaved: boolean;
  isDirty: boolean;
  pasteText: string;
  pasteNotice: string | null;
  dirtyNameEntryIds: Record<string, boolean>;
  restoredAt: string | null;
  autosavedAt: string | null;
}

function computeInitialState(races: RaceData[], activeRace: RaceData | null): InitialEditorState {
  const temp = loadRaceDraft();
  if (temp && (temp.isDirty || temp.pasteText.trim().length > 0)) {
    const stillExists = races.some((r) => r.id === temp.draft.id);
    return {
      draft: cloneRaceForDraft(temp.draft),
      isExistingSaved: temp.isExistingSaved && stillExists,
      isDirty: temp.isDirty,
      pasteText: temp.pasteText,
      pasteNotice: temp.pasteNotice,
      dirtyNameEntryIds: temp.dirtyNameEntryIds,
      restoredAt: temp.savedAt,
      autosavedAt: temp.savedAt,
    };
  }

  return {
    draft: activeRace ? cloneRaceForDraft(activeRace) : createBlankRaceDraft(),
    isExistingSaved: Boolean(activeRace),
    isDirty: false,
    pasteText: '',
    pasteNotice: null,
    dirtyNameEntryIds: {},
    restoredAt: null,
    autosavedAt: null,
  };
}

export function RaceInputView({
  horses,
  races,
  activeRace,
  onSelectRace,
  onSaveRace,
  onRequestDeleteRace,
  onNotify,
  onDraftPresenceChange,
}: RaceInputViewProps) {
  const initialRef = useRef<InitialEditorState | null>(null);
  if (initialRef.current === null) {
    initialRef.current = computeInitialState(races, activeRace);
  }
  const initial = initialRef.current;

  const [draft, setDraft] = useState<RaceData>(initial.draft);
  const [isExistingSaved, setIsExistingSaved] = useState<boolean>(initial.isExistingSaved);
  const [isDirty, setIsDirty] = useState<boolean>(initial.isDirty);
  const [pasteText, setPasteText] = useState<string>(initial.pasteText);
  const [pasteNotice, setPasteNotice] = useState<string | null>(initial.pasteNotice);
  const [dirtyNameEntryIds, setDirtyNameEntryIds] = useState<Record<string, boolean>>(
    initial.dirtyNameEntryIds
  );
  const [restoredAt, setRestoredAt] = useState<string | null>(initial.restoredAt);
  const [autosavedAt, setAutosavedAt] = useState<string | null>(initial.autosavedAt);
  const [autosaveError, setAutosaveError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingNavigationAction | null>(null);

  const hasUnsavedChanges = isDirty || pasteText.trim().length > 0;
  const loadedRaceIdRef = useRef<string>(initial.draft.id);
  const didInitAutosaveRef = useRef(false);

  // Immediately persist every in-progress edit into a dedicated temporary localStorage key.
  // Existing horses and saved races are never modified by this effect.
  useEffect(() => {
    if (!didInitAutosaveRef.current) {
      didInitAutosaveRef.current = true;
      onDraftPresenceChange?.(hasUnsavedChanges);
      return;
    }

    if (!hasUnsavedChanges) {
      onDraftPresenceChange?.(false);
      return;
    }

    const result = saveRaceDraft({
      draft,
      isExistingSaved,
      isDirty,
      pasteText,
      pasteNotice,
      dirtyNameEntryIds,
    });

    if (result.ok) {
      setAutosavedAt(result.savedAt);
      setAutosaveError(null);
    } else {
      setAutosaveError(result.error);
    }
    onDraftPresenceChange?.(true);
  }, [
    draft,
    isExistingSaved,
    isDirty,
    pasteText,
    pasteNotice,
    dirtyNameEntryIds,
    hasUnsavedChanges,
    onDraftPresenceChange,
  ]);

  // If the formal saved race currently being edited was deleted externally, keep the draft
  // content intact as an unsaved new race instead of wiping user input.
  useEffect(() => {
    if (!isExistingSaved) return;
    const stillExists = races.some((r) => r.id === draft.id);
    if (!stillExists) {
      if (hasUnsavedChanges) {
        setIsExistingSaved(false);
      } else {
        loadedRaceIdRef.current = activeRace?.id ?? '';
        if (activeRace) {
          setDraft(cloneRaceForDraft(activeRace));
          setIsExistingSaved(true);
        } else {
          const fresh = createBlankRaceDraft();
          loadedRaceIdRef.current = fresh.id;
          setDraft(fresh);
          setIsExistingSaved(false);
        }
        setPasteText('');
        setPasteNotice(null);
        setDirtyNameEntryIds({});
        setRestoredAt(null);
        setAutosavedAt(null);
      }
    }
  }, [races, draft.id, isExistingSaved, hasUnsavedChanges, activeRace]);

  const parsedPreview = useMemo(() => parsePastedHorseEntries(pasteText), [pasteText]);

  const matchSummary = useMemo(() => {
    let matched = 0;
    let unregistered = 0;
    let ambiguous = 0;
    const numberCounts = new Map<number, number>();
    const nameCounts = new Map<string, number>();

    for (const entry of draft.entries) {
      const status = getEntryMatchStatus(entry);
      if (status === 'matched') matched += 1;
      else if (status === 'ambiguous') ambiguous += 1;
      else unregistered += 1;

      numberCounts.set(entry.horseNumber, (numberCounts.get(entry.horseNumber) ?? 0) + 1);
      const normName = normalizeHorseNameForMatch(entry.horseName);
      if (normName) {
        nameCounts.set(normName, (nameCounts.get(normName) ?? 0) + 1);
      }
    }

    const duplicateNumbers = Array.from(numberCounts.entries())
      .filter(([, count]) => count > 1)
      .map(([num]) => num)
      .sort((a, b) => a - b);

    const duplicateNames = Array.from(nameCounts.entries())
      .filter(([, count]) => count > 1)
      .map(([name]) => name);

    return {
      total: draft.entries.length,
      matched,
      unregistered,
      ambiguous,
      duplicateNumbers,
      duplicateNames,
    };
  }, [draft.entries]);

  const updateDraft = (partial: Partial<RaceData>) => {
    setDraft((prev) => ({
      ...prev,
      ...partial,
    }));
    setIsDirty(true);
  };

  const resetToNewBlankDraft = () => {
    clearRaceDraft();
    const fresh = createBlankRaceDraft();
    loadedRaceIdRef.current = fresh.id;
    setDraft(fresh);
    setIsExistingSaved(false);
    setIsDirty(false);
    setPasteText('');
    setPasteNotice(null);
    setDirtyNameEntryIds({});
    setRestoredAt(null);
    setAutosavedAt(null);
    setAutosaveError(null);
    onDraftPresenceChange?.(false);
    onNotify('新規レースの入力を開始しました。下のフォームに入力してください。');
    document.getElementById('race-form-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const switchToSavedRace = (raceId: string) => {
    const target = races.find((r) => r.id === raceId);
    if (!target) return;
    clearRaceDraft();
    loadedRaceIdRef.current = target.id;
    setDraft(cloneRaceForDraft(target));
    setIsExistingSaved(true);
    setIsDirty(false);
    setPasteText('');
    setPasteNotice(null);
    setDirtyNameEntryIds({});
    setRestoredAt(null);
    setAutosavedAt(null);
    setAutosaveError(null);
    onDraftPresenceChange?.(false);
    onSelectRace(target.id);
  };

  const discardCurrentTempDraft = () => {
    clearRaceDraft();
    setPasteText('');
    setPasteNotice(null);
    setDirtyNameEntryIds({});
    setRestoredAt(null);
    setAutosavedAt(null);
    setAutosaveError(null);

    if (isExistingSaved) {
      const saved = races.find((r) => r.id === draft.id);
      if (saved) {
        setDraft(cloneRaceForDraft(saved));
        setIsDirty(false);
        onDraftPresenceChange?.(false);
        onNotify('一時保存を破棄し、保存済みの状態へ戻しました。');
        return;
      }
    }

    const fresh = createBlankRaceDraft();
    loadedRaceIdRef.current = fresh.id;
    setDraft(fresh);
    setIsExistingSaved(false);
    setIsDirty(false);
    onDraftPresenceChange?.(false);
    onNotify('入力途中の下書きを破棄しました。');
  };

  const requestStartNewRace = () => {
    if (hasUnsavedChanges) {
      setPendingAction({ type: 'new' });
      return;
    }
    resetToNewBlankDraft();
  };

  const requestSelectSavedRace = (raceId: string) => {
    if (raceId === draft.id && isExistingSaved) return;
    if (hasUnsavedChanges) {
      setPendingAction({ type: 'select', raceId });
      return;
    }
    switchToSavedRace(raceId);
  };

  const handleConfirmPendingAction = () => {
    const action = pendingAction;
    setPendingAction(null);
    if (!action) return;
    if (action.type === 'new') {
      resetToNewBlankDraft();
    } else if (action.type === 'select') {
      switchToSavedRace(action.raceId);
    } else if (action.type === 'discard') {
      discardCurrentTempDraft();
    }
  };

  const handleVenueChange = (venueName: string) => {
    const found = JRA_VENUES.find((v) => v.name === venueName);
    updateDraft({
      venue: venueName,
      direction: found ? found.defaultDirection : draft.direction,
    });
  };

  const applyPastedEntries = (mode: 'replace' | 'append') => {
    if (parsedPreview.length === 0) {
      setPasteNotice('貼り付け欄に有効な馬名が見つかりませんでした。1行に1頭ずつ入力してください。');
      return;
    }

    const baseEntries = mode === 'append' ? draft.entries : [];
    const remainingSlots = 18 - baseEntries.length;
    if (remainingSlots <= 0) {
      setPasteNotice('出走馬は最大18頭まで登録できます。');
      return;
    }

    const trimmedBatch = parsedPreview.slice(0, remainingSlots);
    const truncatedCount = parsedPreview.length - trimmedBatch.length;
    const numbered = assignHorseNumbers(trimmedBatch, baseEntries);
    const totalFieldSize = Math.max(baseEntries.length + numbered.length, draft.expectedFieldSize ?? 0);

    const newEntries = numbered.map(({ horseNumber, horseName }) => {
      const match = matchHorseProfileExact(horseName, horses);
      return createRaceEntrySnapshot(horseNumber, totalFieldSize, horseName, match);
    });

    const combined = [...baseEntries, ...newEntries].map((entry) => ({
      ...entry,
      frameNumber: calculateFrameNumber(entry.horseNumber, Math.max(1, totalFieldSize)),
    }));

    updateDraft({
      entries: combined,
      expectedFieldSize: combined.length,
    });
    setDirtyNameEntryIds({});
    setPasteText('');

    const matchedCount = newEntries.filter((e) => e.matchStatus === 'matched').length;
    const unregCount = newEntries.filter((e) => e.matchStatus === 'unregistered').length;
    const ambCount = newEntries.filter((e) => e.matchStatus === 'ambiguous').length;

    const noteParts = [`${newEntries.length}頭を反映（照合済み ${matchedCount}頭・未登録 ${unregCount}頭`];
    if (ambCount > 0) noteParts.push(`・同名複数 ${ambCount}頭`);
    let msg = `${noteParts.join('')}）`;
    if (truncatedCount > 0) {
      msg += ` ※上限18頭を超えた${truncatedCount}行は除外しました。`;
    }
    setPasteNotice(msg);
  };

  const handleEntryNumberChange = (entryId: string, nextNum: number) => {
    const safeNum = Math.max(1, Math.min(18, nextNum));
    const fieldSize = Math.max(draft.entries.length, draft.expectedFieldSize ?? 0, safeNum);
    setDraft((prev) => ({
      ...prev,
      entries: prev.entries.map((entry) =>
        entry.id === entryId
          ? {
              ...entry,
              horseNumber: safeNum,
              frameNumber: calculateFrameNumber(safeNum, fieldSize),
            }
          : entry
      ),
    }));
    setIsDirty(true);
  };

  const handleEntryNameTyping = (entryId: string, value: string) => {
    setDraft((prev) => ({
      ...prev,
      entries: prev.entries.map((entry) =>
        entry.id === entryId ? { ...entry, horseName: value } : entry
      ),
    }));
    setDirtyNameEntryIds((prev) => ({ ...prev, [entryId]: true }));
    setIsDirty(true);
  };

  // Only re-match when the horse name was actually edited.
  // Scrolling past or accidentally focusing/blurring an unchanged input must NEVER
  // re-render the list or overwrite a saved historical snapshot!
  const rematchEntryById = (entryId: string, onlyIfEdited = true) => {
    if (onlyIfEdited && !dirtyNameEntryIds[entryId]) {
      return;
    }
    setDraft((prev) => ({
      ...prev,
      entries: prev.entries.map((entry) => {
        if (entry.id !== entryId) return entry;
        const normalized = normalizeHorseNameForMatch(entry.horseName);
        if (!normalized) {
          return {
            ...entry,
            horseName: '',
            horseId: null,
            runningStyleSnapshot: '',
            moveTypeSnapshot: '',
            paceRecordSnapshot: '',
            paceControlSnapshot: '',
            startDashSnapshot: '',
            horseTypeSnapshot: '',
            memoSnapshot: '',
            matchStatus: 'unregistered',
          };
        }
        const match = matchHorseProfileExact(normalized, horses);
        if (match.status === 'matched' && match.horse) {
          return {
            ...entry,
            horseName: normalized,
            horseId: match.horse.id,
            runningStyleSnapshot: match.horse.runningStyle,
            moveTypeSnapshot: match.horse.moveType,
            paceRecordSnapshot: match.horse.paceRecord,
            paceControlSnapshot: match.horse.paceControl,
            startDashSnapshot: match.horse.startDash,
            horseTypeSnapshot: match.horse.horseType,
            memoSnapshot: match.horse.memo,
            matchStatus: 'matched',
          };
        }
        return {
          ...entry,
          horseName: normalized,
          horseId: null,
          runningStyleSnapshot: '',
          moveTypeSnapshot: '',
          paceRecordSnapshot: '',
          paceControlSnapshot: '',
          startDashSnapshot: '',
          horseTypeSnapshot: '',
          memoSnapshot: '',
          matchStatus: match.status,
        };
      }),
    }));
    setDirtyNameEntryIds((prev) => {
      if (!prev[entryId]) return prev;
      const next = { ...prev };
      delete next[entryId];
      return next;
    });
    setIsDirty(true);
  };

  const handleAddEmptyEntry = () => {
    if (draft.entries.length >= 18) {
      onNotify('出走馬は最大18頭まで登録できます。');
      return;
    }
    const used = new Set(draft.entries.map((e) => e.horseNumber));
    let nextNum = 1;
    while (nextNum <= 18 && used.has(nextNum)) {
      nextNum += 1;
    }
    const nextTotal = draft.entries.length + 1;
    const newEntry: RaceEntry = {
      id: generateId('entry'),
      horseId: null,
      horseName: '',
      horseNumber: Math.min(18, nextNum),
      frameNumber: calculateFrameNumber(Math.min(18, nextNum), Math.max(nextTotal, nextNum)),
      runningStyleSnapshot: '',
      moveTypeSnapshot: '',
      paceRecordSnapshot: '',
      paceControlSnapshot: '',
      startDashSnapshot: '',
      horseTypeSnapshot: '',
      memoSnapshot: '',
      matchStatus: 'unregistered',
      note: '',
    };
    updateDraft({
      entries: [...draft.entries, newEntry],
      expectedFieldSize: nextTotal,
    });
  };

  const handleDeleteEntry = (entryId: string) => {
    const nextEntries = draft.entries.filter((e) => e.id !== entryId);
    updateDraft({
      entries: nextEntries,
    });
    setDirtyNameEntryIds((prev) => {
      if (!prev[entryId]) return prev;
      const next = { ...prev };
      delete next[entryId];
      return next;
    });
  };

  const handleSave = () => {
    const now = new Date().toISOString();
    const cleanedEntries = draft.entries
      .map((entry) => {
        const normalized = normalizeHorseNameForMatch(entry.horseName);
        if (!normalized) return null;

        if (dirtyNameEntryIds[entry.id]) {
          const match = matchHorseProfileExact(normalized, horses);
          if (match.status === 'matched' && match.horse) {
            return {
              ...entry,
              horseName: normalized,
              horseId: match.horse.id,
              runningStyleSnapshot: match.horse.runningStyle,
              moveTypeSnapshot: match.horse.moveType,
              paceRecordSnapshot: match.horse.paceRecord,
              paceControlSnapshot: match.horse.paceControl,
              startDashSnapshot: match.horse.startDash,
              horseTypeSnapshot: match.horse.horseType,
              memoSnapshot: match.horse.memo,
              matchStatus: 'matched' as const,
            };
          }
          return {
            ...entry,
            horseName: normalized,
            horseId: null,
            runningStyleSnapshot: '',
            moveTypeSnapshot: '',
            paceRecordSnapshot: '',
            paceControlSnapshot: '',
            startDashSnapshot: '',
            horseTypeSnapshot: '',
            memoSnapshot: '',
            matchStatus: match.status,
          };
        }

        return {
          ...entry,
          horseName: normalized,
        };
      })
      .filter((item): item is RaceEntry => item !== null);

    const fieldSize =
      draft.expectedFieldSize && draft.expectedFieldSize >= 1
        ? draft.expectedFieldSize
        : cleanedEntries.length || undefined;

    const finalTitle =
      draft.title.trim() || `${draft.venue} 芝${draft.distance}m`;

    const savedRace: RaceData = {
      ...draft,
      title: finalTitle,
      surface: '芝',
      expectedFieldSize: fieldSize,
      entries: cleanedEntries,
      updatedAt: now,
    };

    // Clear temporary draft only upon formal save
    clearRaceDraft();
    loadedRaceIdRef.current = savedRace.id;
    setDraft(cloneRaceForDraft(savedRace));
    setIsExistingSaved(true);
    setIsDirty(false);
    setPasteText('');
    setDirtyNameEntryIds({});
    setRestoredAt(null);
    setAutosavedAt(null);
    setAutosaveError(null);
    onDraftPresenceChange?.(false);
    onSaveRace(savedRace);
  };

  const savedRaceObject = isExistingSaved
    ? races.find((r) => r.id === draft.id) ?? null
    : null;

  return (
    <div className="space-y-5 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h2 className="hidden md:block text-[26px] font-bold tracking-tight text-[#1A221E]">
            レースデータ入力
          </h2>
          <p className="text-[14px] md:text-[15px] text-[#4A5751] mt-0 md:mt-1 leading-relaxed">
            入力途中の内容は自動的に一時保存されます。正式に保存した時点の馬プロフィールが記録されるため、後からプロフィールを変更しても過去のレースは変わりません。
          </p>
        </div>

        <button
          type="button"
          onClick={requestStartNewRace}
          className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl border border-[#1B5E3C] bg-white text-[#1B5E3C] text-[14px] font-bold hover:bg-[#EAF2ED] active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          新規レース作成
        </button>
      </div>

      {/* Restored draft banner */}
      {restoredAt && hasUnsavedChanges && (
        <div
          role="status"
          className="bg-[#EAF2ED] border border-[#C6DFCF] rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-[14px] text-[#14482E] leading-relaxed">
            <RotateCcw className="w-4 h-4 shrink-0 mt-1" />
            <span>
              一時保存していた入力内容を復元しました（{formatDateTimeJa(restoredAt)} 保存）。
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPendingAction({ type: 'discard' })}
            className="min-h-[40px] px-3.5 rounded-lg border border-[#1B5E3C]/30 bg-white text-[13px] font-medium text-[#14482E] hover:bg-[#F5F6F4] whitespace-nowrap cursor-pointer self-start sm:self-center shrink-0"
          >
            下書きを破棄
          </button>
        </div>
      )}

      {autosaveError && (
        <p
          role="alert"
          className="text-[14px] font-medium text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-2xl px-4 py-3"
        >
          {autosaveError}
        </p>
      )}

      {/* Saved Race Selector */}
      <section className="bg-white rounded-2xl border border-[#DFE4DF] p-4 flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="flex-1 min-w-0">
          <label htmlFor="race-selector" className="block text-[13px] font-bold text-[#1A221E] mb-1.5">
            保存済みレース（{races.length}件）
          </label>
          {races.length === 0 ? (
            <p className="min-h-[46px] px-3.5 rounded-xl border border-[#E2E6E2] bg-[#F5F6F4] text-[14px] text-[#5C6963] flex items-center">
              まだ保存されたレースはありません（新規入力中）
            </p>
          ) : (
            <select
              id="race-selector"
              value={isExistingSaved ? draft.id : '__new__'}
              onChange={(e) => {
                if (e.target.value === '__new__') {
                  requestStartNewRace();
                } else {
                  requestSelectSavedRace(e.target.value);
                }
              }}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD2CC] bg-[#F9FAF9] text-[#1A221E] font-medium focus:outline-none focus:border-[#1B5E3C] cursor-pointer"
            >
              {!isExistingSaved && <option value="__new__">（新規レース・未保存）</option>}
              {races.map((race) => (
                <option key={race.id} value={race.id}>
                  {race.title || '無題レース'}（{race.venue} 芝{race.distance}m・{race.entries.length}頭）
                </option>
              ))}
            </select>
          )}
        </div>

        {savedRaceObject && (
          <button
            type="button"
            onClick={() => onRequestDeleteRace(savedRaceObject)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] text-[#B42318] text-[14px] font-medium hover:bg-[#FEE4E2] transition-colors whitespace-nowrap cursor-pointer shrink-0"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            このレースを削除
          </button>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* 1. Race Information */}
        <section id="race-form-top" className="lg:col-span-5 bg-white rounded-2xl border border-[#DFE4DF] p-5 space-y-4 scroll-mt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[17px] font-bold text-[#1A221E]">1. レース情報</h3>
            {hasUnsavedChanges && autosavedAt ? (
              <span className="text-[12px] font-mono tabular-nums text-[#1B5E3C]">
                一時保存 {formatTimeShort(autosavedAt)}
              </span>
            ) : isExistingSaved ? (
              <span className="text-[12px] font-mono tabular-nums text-[#68756F]">
                更新 {formatDateTimeJa(draft.updatedAt).slice(5, 16)}
              </span>
            ) : null}
          </div>

          <div>
            <label htmlFor="race-title" className="block text-[14px] font-bold text-[#1A221E]">
              レース名
            </label>
            <input
              id="race-title"
              type="text"
              value={draft.title}
              onChange={(e) => updateDraft({ title: e.target.value })}
              placeholder="例：東京11R 芝2000m"
              className="mt-1.5 w-full min-h-[48px] px-3.5 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] placeholder:text-[#8E9B95] focus:outline-none focus:border-[#1B5E3C] focus:ring-2 focus:ring-[#1B5E3C]/25"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="race-date" className="block text-[14px] font-bold text-[#1A221E]">
                開催日
              </label>
              <input
                id="race-date"
                type="date"
                value={draft.date}
                onChange={(e) => updateDraft({ date: e.target.value })}
                className="mt-1.5 w-full min-h-[48px] px-3 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] font-mono tabular-nums focus:outline-none focus:border-[#1B5E3C]"
              />
            </div>

            <div>
              <label htmlFor="race-venue" className="block text-[14px] font-bold text-[#1A221E]">
                競馬場
              </label>
              <select
                id="race-venue"
                value={draft.venue}
                onChange={(e) => handleVenueChange(e.target.value)}
                className="mt-1.5 w-full min-h-[48px] px-3 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] focus:outline-none focus:border-[#1B5E3C] cursor-pointer"
              >
                {JRA_VENUES.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <span className="block text-[14px] font-bold text-[#1A221E]">区分</span>
              <div className="mt-1.5 min-h-[48px] px-3 rounded-xl border border-[#DFE4DF] bg-[#F5F6F4] flex items-center text-[15px] font-bold text-[#1B5E3C]">
                芝のみ
              </div>
            </div>

            <div>
              <label htmlFor="race-distance" className="block text-[14px] font-bold text-[#1A221E]">
                距離
              </label>
              <select
                id="race-distance"
                value={draft.distance}
                onChange={(e) => updateDraft({ distance: Number(e.target.value) })}
                className="mt-1.5 w-full min-h-[48px] px-2.5 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] font-mono tabular-nums focus:outline-none focus:border-[#1B5E3C] cursor-pointer"
              >
                {COMMON_TURF_DISTANCES.map((d) => (
                  <option key={d} value={d}>
                    {d}m
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="race-field-size" className="block text-[14px] font-bold text-[#1A221E]">
                出走頭数
              </label>
              <select
                id="race-field-size"
                value={draft.expectedFieldSize ?? 0}
                onChange={(e) => {
                  const num = Number(e.target.value);
                  updateDraft({ expectedFieldSize: num > 0 ? num : undefined });
                }}
                className="mt-1.5 w-full min-h-[48px] px-2.5 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] font-mono tabular-nums focus:outline-none focus:border-[#1B5E3C] cursor-pointer"
              >
                <option value={0}>未指定</option>
                {Array.from({ length: 18 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}頭
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* 2. Copy & Paste Input */}
        <section className="lg:col-span-7 bg-white rounded-2xl border border-[#DFE4DF] p-5 space-y-4">
          <div>
            <h3 className="text-[17px] font-bold text-[#1A221E]">2. 出走馬の貼り付け入力</h3>
            <p className="mt-1 text-[14px] text-[#4A5751] leading-relaxed">
              馬名を1行に1頭ずつ貼り付けてください。「1 馬名」や「枠番 馬番 馬名」の形式も可能な範囲で認識します。
            </p>
          </div>

          <div>
            <label htmlFor="paste-entries-area" className="sr-only">
              出走馬リスト貼り付け欄
            </label>
            <textarea
              id="paste-entries-area"
              value={pasteText}
              onChange={(e) => {
                setPasteText(e.target.value);
                if (pasteNotice) setPasteNotice(null);
              }}
              rows={7}
              placeholder={'例：\nサンプルホース\nテストランナー\n\nまたは：\n1 サンプルホース\n2 テストランナー'}
              className="w-full px-4 py-3.5 rounded-xl border border-[#CBD2CC] bg-[#F9FAF9] text-[#1A221E] placeholder:text-[#8E9B95] leading-relaxed focus:outline-none focus:bg-white focus:border-[#1B5E3C] focus:ring-2 focus:ring-[#1B5E3C]/25 resize-none md:resize-y"
            />
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[13px] text-[#5C6963] tabular-nums">
              <span>
                {pasteText.trim() ? `${parsedPreview.length}行を認識中` : '改行区切りで最大18頭'}
              </span>
              {pasteText && (
                <button
                  type="button"
                  onClick={() => {
                    setPasteText('');
                    setPasteNotice(null);
                    if (!isDirty) {
                      clearRaceDraft();
                      setRestoredAt(null);
                      setAutosavedAt(null);
                      onDraftPresenceChange?.(false);
                    }
                  }}
                  className="text-[#4A5751] hover:text-[#1A221E] underline min-h-[36px] px-1 cursor-pointer"
                >
                  入力欄をクリア
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => applyPastedEntries('replace')}
              disabled={parsedPreview.length === 0}
              className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-[#1B5E3C] text-white text-[15px] font-bold hover:bg-[#14482E] active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              <ClipboardPaste className="w-4 h-4 shrink-0" />
              {draft.entries.length > 0 ? '一覧を置き換えて反映' : '出走馬一覧に反映'}
            </button>
            {draft.entries.length > 0 && (
              <button
                type="button"
                onClick={() => applyPastedEntries('append')}
                disabled={parsedPreview.length === 0 || draft.entries.length >= 18}
                className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-5 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] text-[14px] font-medium hover:bg-[#ECEFE9] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                末尾に追加
              </button>
            )}
          </div>

          {pasteNotice && (
            <p className="text-[14px] text-[#14482E] bg-[#EAF2ED] rounded-xl px-4 py-3 leading-relaxed">
              {pasteNotice}
            </p>
          )}
        </section>
      </div>

      {/* 3. Matching Summary + Editable Entries List */}
      <section className="bg-white rounded-2xl border border-[#DFE4DF] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-[17px] font-bold text-[#1A221E]">
              3. 出走馬一覧・プロフィール照合結果
            </h3>
            <p className="mt-1 text-[14px] text-[#4A5751] tabular-nums">
              全{matchSummary.total}頭
              <span aria-hidden="true"> · </span>
              <span className="font-bold text-[#1B5E3C]">照合済み {matchSummary.matched}頭</span>
              <span aria-hidden="true"> · </span>
              <span>プロフィール未登録 {matchSummary.unregistered}頭</span>
              {matchSummary.ambiguous > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="font-bold text-[#B42318]">同名複数 {matchSummary.ambiguous}頭</span>
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={handleAddEmptyEntry}
            disabled={draft.entries.length >= 18}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] text-[14px] font-medium hover:bg-[#ECEFE9] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            1頭追加
          </button>
        </div>

        {(matchSummary.duplicateNumbers.length > 0 || matchSummary.duplicateNames.length > 0) && (
          <div className="rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-4 py-3 text-[13px] text-[#911C13] space-y-1">
            {matchSummary.duplicateNumbers.length > 0 && (
              <p>馬番に重複があります：{matchSummary.duplicateNumbers.join('番, ')}番</p>
            )}
            {matchSummary.duplicateNames.length > 0 && (
              <p>同じ馬名が複数行あります：{matchSummary.duplicateNames.join('、')}</p>
            )}
          </div>
        )}

        {draft.entries.length === 0 ? (
          <div className="py-10 px-4 text-center rounded-xl bg-[#F5F6F4] border border-dashed border-[#CBD2CC]">
            <p className="text-[15px] font-bold text-[#1A221E]">出走馬がまだありません</p>
            <p className="mt-1.5 text-[14px] text-[#5C6963] leading-relaxed">
              上の貼り付け欄から出走馬を取り込むか、「1頭追加」から入力してください。未登録の馬がいても保存できます。
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#ECEFE9] border-t border-[#ECEFE9]">
            {draft.entries.map((entry) => {
              const status = getEntryMatchStatus(entry);
              const isNamePending = Boolean(dirtyNameEntryIds[entry.id]);
              const snapshotParts = [
                entry.runningStyleSnapshot || '脚質未設定',
                entry.moveTypeSnapshot,
                entry.startDashSnapshot || 'スタート未設定',
                entry.horseTypeSnapshot || 'タイプ未設定',
              ];

              return (
                <li key={entry.id} className="py-4 space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-[74px] shrink-0">
                      <label htmlFor={`num-${entry.id}`} className="sr-only">
                        馬番
                      </label>
                      <select
                        id={`num-${entry.id}`}
                        value={entry.horseNumber}
                        onChange={(e) => handleEntryNumberChange(entry.id, Number(e.target.value))}
                        className="w-full min-h-[46px] px-2 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] font-mono tabular-nums font-bold text-center focus:outline-none focus:border-[#1B5E3C] cursor-pointer"
                      >
                        {Array.from({ length: 18 }, (_, i) => i + 1).map((n) => (
                          <option key={n} value={n}>
                            {n}番
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex-1 min-w-0">
                      <label htmlFor={`name-${entry.id}`} className="sr-only">
                        馬名
                      </label>
                      <input
                        id={`name-${entry.id}`}
                        type="text"
                        value={entry.horseName}
                        onChange={(e) => handleEntryNameTyping(entry.id, e.target.value)}
                        onBlur={() => rematchEntryById(entry.id, true)}
                        placeholder="馬名を入力"
                        className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] font-bold placeholder:font-normal placeholder:text-[#8E9B95] focus:outline-none focus:border-[#1B5E3C] focus:ring-2 focus:ring-[#1B5E3C]/20"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteEntry(entry.id)}
                      aria-label={`${entry.horseName || '行'}を削除`}
                      className="min-w-[44px] min-h-[46px] flex items-center justify-center rounded-xl text-[#B42318] hover:bg-[#FEF3F2] transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Clean unboxed match status & snapshot readout */}
                  <div className="pl-[84px] flex flex-wrap items-center justify-between gap-2 text-[13px] leading-relaxed">
                    {isNamePending ? (
                      <button
                        type="button"
                        onClick={() => rematchEntryById(entry.id, false)}
                        className="text-[#1B5E3C] font-bold underline cursor-pointer"
                      >
                        変更した馬名で再照合する
                      </button>
                    ) : status === 'matched' ? (
                      <p className="text-[#1B5E3C] font-medium">
                        照合済み · {snapshotParts.filter(Boolean).join(' · ')}
                      </p>
                    ) : status === 'ambiguous' ? (
                      <p className="text-[#B42318] font-medium">
                        同名プロフィールが複数あるため未確定
                      </p>
                    ) : (
                      <p className="text-[#68756F]">プロフィール未登録</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 4. Save Race Panel */}
      <section className="bg-white rounded-2xl border border-[#DFE4DF] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-[15px] font-bold text-[#1A221E]">
            {hasUnsavedChanges
              ? autosavedAt
                ? `未保存の変更があります（一時保存 ${formatTimeShort(autosavedAt)}）`
                : '未保存の変更があります'
              : isExistingSaved
                ? '正式保存済みです'
                : 'まだ保存されていません'}
          </p>
          <p className="mt-0.5 text-[13px] text-[#5C6963] leading-relaxed">
            入力途中でも端末内に一時保存され、別画面へ移動したり再読み込みしても維持されます。
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
          {hasUnsavedChanges && (
            <button
              type="button"
              onClick={() => setPendingAction({ type: 'discard' })}
              className="min-h-[50px] px-4 rounded-xl border border-[#CBD2CC] bg-white text-[14px] font-medium text-[#4A5751] hover:bg-[#ECEFE9] whitespace-nowrap cursor-pointer"
            >
              下書きを破棄
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[50px] px-7 rounded-xl bg-[#1B5E3C] text-white text-[15px] font-bold hover:bg-[#14482E] active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer shrink-0"
          >
            <Save className="w-4 h-4 shrink-0" />
            このレースを保存
          </button>
        </div>
      </section>

      {/* Explicit Confirmation before discarding temporary draft */}
      <ConfirmDialog
        open={pendingAction !== null}
        title={
          pendingAction?.type === 'discard'
            ? '入力途中の下書きを破棄しますか？'
            : '未保存の入力内容を破棄して切り替えますか？'
        }
        description={
          pendingAction?.type === 'discard'
            ? '一時保存している入力内容が消去されます。登録済みの馬プロフィールや保存済みレースは削除されません。'
            : '現在入力中の内容はまだ正式保存されていません。破棄して別レースへ切り替えてよろしいですか？'
        }
        confirmLabel={pendingAction?.type === 'discard' ? '下書きを破棄' : '破棄して切り替え'}
        cancelLabel="入力を続ける"
        destructive
        onConfirm={handleConfirmPendingAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
