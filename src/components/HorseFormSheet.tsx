import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import {
  DEFAULT_HORSE_TYPES,
  DEFAULT_MOVE_TYPES,
  DEFAULT_RUNNING_STYLES,
  DEFAULT_START_DASHES,
  type AppPreferences,
  type HorseProfile,
  type HorseProfileDraft,
} from '../types/racing';
import { formatDateTimeJa } from '../utils/id';
import {
  clearHorseFormDraft,
  createEmptyHorseDraft,
  hasAnyHorseDraftValue,
  isHorseDraftDifferentFromBase,
  loadHorseFormDraft,
  saveHorseFormDraft,
} from '../utils/horseDraftStorage';

const AUTOSAVE_DEBOUNCE_MS = 350;

interface HorseFormSheetProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialHorse: HorseProfile | null;
  preferences: AppPreferences;
  existingHorses: HorseProfile[];
  onSave: (draft: HorseProfileDraft, editingId: string | null) => void;
  onClose: () => void;
}

function mergeUniqueOptions(defaults: readonly string[], custom: string[], used: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of [defaults, custom, used]) {
    for (const item of list) {
      const trimmed = item.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
      }
    }
  }
  return out;
}

function buildBaseDraft(mode: 'create' | 'edit', initialHorse: HorseProfile | null): HorseProfileDraft {
  if (mode === 'edit' && initialHorse) {
    return {
      name: initialHorse.name,
      runningStyle: initialHorse.runningStyle,
      moveType: initialHorse.moveType,
      paceRecord: initialHorse.paceRecord,
      paceControl: initialHorse.paceControl,
      startDash: initialHorse.startDash,
      horseType: initialHorse.horseType,
      memo: initialHorse.memo,
    };
  }
  return createEmptyHorseDraft();
}

function formatTimeShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function HorseFormSheet({
  open,
  mode,
  initialHorse,
  preferences,
  existingHorses,
  onSave,
  onClose,
}: HorseFormSheetProps) {
  const [name, setName] = useState('');
  const [runningStyle, setRunningStyle] = useState('');
  const [moveType, setMoveType] = useState('');
  const [paceRecord, setPaceRecord] = useState('');
  const [paceControl, setPaceControl] = useState('');
  const [startDash, setStartDash] = useState('');
  const [horseType, setHorseType] = useState('');
  const [memo, setMemo] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [restoredFromDraft, setRestoredFromDraft] = useState(false);
  const [restoredAt, setRestoredAt] = useState<string | null>(null);
  const [autosavedAt, setAutosavedAt] = useState<string | null>(null);
  const [autosaveError, setAutosaveError] = useState<string | null>(null);
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  const scrollRegionRef = useRef<HTMLDivElement | null>(null);
  const loadedSessionKeyRef = useRef<string | null>(null);
  const baseDraftRef = useRef<HorseProfileDraft>(createEmptyHorseDraft());
  const hasUserEditedRef = useRef(false);
  const suppressFlushRef = useRef(false);
  const autosaveTimerRef = useRef<number | null>(null);

  const editingHorseId = mode === 'edit' && initialHorse ? initialHorse.id : null;

  const currentDraft = useMemo<HorseProfileDraft>(
    () => ({
      name,
      runningStyle,
      moveType,
      paceRecord,
      paceControl,
      startDash,
      horseType,
      memo,
    }),
    [name, runningStyle, moveType, paceRecord, paceControl, startDash, horseType, memo]
  );

  const isDirty = open && isHorseDraftDifferentFromBase(currentDraft, baseDraftRef.current);

  const latestRef = useRef({
    open,
    mode,
    horseId: editingHorseId,
    draft: currentDraft,
    dirty: isDirty,
  });

  useEffect(() => {
    latestRef.current = {
      open,
      mode,
      horseId: editingHorseId,
      draft: currentDraft,
      dirty: isDirty,
    };
  }, [open, mode, editingHorseId, currentDraft, isDirty]);

  const cancelPendingAutosave = useCallback(() => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  }, []);

  const flushDraftNow = useCallback(() => {
    cancelPendingAutosave();
    const latest = latestRef.current;
    if (!latest.open || suppressFlushRef.current || !hasUserEditedRef.current || !latest.dirty) {
      return;
    }
    const result = saveHorseFormDraft(latest.mode, latest.horseId, latest.draft);
    if (result.ok) {
      setAutosavedAt(result.savedAt);
      setAutosaveError(null);
    } else {
      setAutosaveError(result.error);
    }
  }, [cancelPendingAutosave]);

  // Initialize fields only when opening a new editing session so parent re-renders
  // never wipe unsaved edits in progress.
  useEffect(() => {
    if (!open) {
      cancelPendingAutosave();
      loadedSessionKeyRef.current = null;
      hasUserEditedRef.current = false;
      suppressFlushRef.current = false;
      setCloseConfirmOpen(false);
      setDiscardConfirmOpen(false);
      return;
    }

    const sessionKey = `${mode}:${editingHorseId ?? 'new'}`;
    if (loadedSessionKeyRef.current === sessionKey) {
      return;
    }
    loadedSessionKeyRef.current = sessionKey;
    suppressFlushRef.current = false;
    hasUserEditedRef.current = false;

    const baseDraft = buildBaseDraft(mode, initialHorse);
    baseDraftRef.current = baseDraft;

    const saved = loadHorseFormDraft(mode, editingHorseId);
    const shouldRestore =
      saved !== null &&
      isHorseDraftDifferentFromBase(saved.draft, baseDraft) &&
      (mode === 'edit' || hasAnyHorseDraftValue(saved.draft));

    if (shouldRestore && saved) {
      setName(saved.draft.name);
      setRunningStyle(saved.draft.runningStyle);
      setMoveType(saved.draft.moveType);
      setPaceRecord(saved.draft.paceRecord);
      setPaceControl(saved.draft.paceControl);
      setStartDash(saved.draft.startDash);
      setHorseType(saved.draft.horseType);
      setMemo(saved.draft.memo);
      setRestoredFromDraft(true);
      setRestoredAt(saved.savedAt);
      setAutosavedAt(saved.savedAt);
    } else {
      setName(baseDraft.name);
      setRunningStyle(baseDraft.runningStyle);
      setMoveType(baseDraft.moveType);
      setPaceRecord(baseDraft.paceRecord);
      setPaceControl(baseDraft.paceControl);
      setStartDash(baseDraft.startDash);
      setHorseType(baseDraft.horseType);
      setMemo(baseDraft.memo);
      setRestoredFromDraft(false);
      setRestoredAt(null);
      setAutosavedAt(null);
    }

    setAutosaveError(null);
    setError(null);
    setCloseConfirmOpen(false);
    setDiscardConfirmOpen(false);

    if (scrollRegionRef.current) {
      scrollRegionRef.current.scrollTop = 0;
    }
  }, [open, mode, editingHorseId, initialHorse, cancelPendingAutosave]);

  // Debounced auto-save to an isolated localStorage key without resetting form state or focus.
  useEffect(() => {
    if (!open || suppressFlushRef.current || !hasUserEditedRef.current || !isDirty) {
      return;
    }

    cancelPendingAutosave();
    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      const latest = latestRef.current;
      if (!latest.open || suppressFlushRef.current || !latest.dirty) return;
      const result = saveHorseFormDraft(latest.mode, latest.horseId, latest.draft);
      if (result.ok) {
        setAutosavedAt(result.savedAt);
        setAutosaveError(null);
      } else {
        setAutosaveError(result.error);
      }
    }, AUTOSAVE_DEBOUNCE_MS);

    return cancelPendingAutosave;
  }, [open, currentDraft, isDirty, cancelPendingAutosave]);

  // Flush pending debounced edits immediately on reload / tab hide / app switch (Android Chrome safe).
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushDraftNow();
      }
    };
    const handlePageHide = () => {
      flushDraftNow();
    };
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [open, flushDraftNow]);

  // Lock background page scroll & sync visualViewport height (Android Chrome keyboard safe)
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;

    const scrollY = window.scrollY;
    const body = document.body;
    const docEl = document.documentElement;
    const previousTop = body.style.top;

    body.classList.add('sheet-scroll-locked');
    body.style.top = `-${scrollY}px`;

    const updateViewportHeight = () => {
      const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      docEl.style.setProperty('--sheet-vvh', `${Math.round(vh)}px`);
    };
    updateViewportHeight();

    const vv = window.visualViewport;
    window.addEventListener('resize', updateViewportHeight);
    vv?.addEventListener('resize', updateViewportHeight);
    vv?.addEventListener('scroll', updateViewportHeight);

    return () => {
      body.classList.remove('sheet-scroll-locked');
      body.style.top = previousTop;
      docEl.style.removeProperty('--sheet-vvh');
      window.removeEventListener('resize', updateViewportHeight);
      vv?.removeEventListener('resize', updateViewportHeight);
      vv?.removeEventListener('scroll', updateViewportHeight);
      window.scrollTo(0, scrollY);
    };
  }, [open]);

  const requestClose = useCallback(() => {
    if (latestRef.current.dirty) {
      flushDraftNow();
      setCloseConfirmOpen(true);
      return;
    }
    onClose();
  }, [flushDraftNow, onClose]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (closeConfirmOpen || discardConfirmOpen) return;
        requestClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, closeConfirmOpen, discardConfirmOpen, requestClose]);

  const styleOptions = useMemo(
    () =>
      mergeUniqueOptions(
        DEFAULT_RUNNING_STYLES,
        preferences.customRunningStyles,
        existingHorses.map((h) => h.runningStyle)
      ),
    [preferences.customRunningStyles, existingHorses]
  );

  const dashOptions = useMemo(
    () =>
      mergeUniqueOptions(
        DEFAULT_START_DASHES,
        preferences.customStartDashes,
        existingHorses.map((h) => h.startDash)
      ),
    [preferences.customStartDashes, existingHorses]
  );

  const typeOptions = useMemo(
    () =>
      mergeUniqueOptions(
        DEFAULT_HORSE_TYPES,
        preferences.customHorseTypes,
        existingHorses.map((h) => h.horseType)
      ),
    [preferences.customHorseTypes, existingHorses]
  );

  if (!open) return null;

  const markEdited = () => {
    hasUserEditedRef.current = true;
  };

  const handleConfirmCloseKeepDraft = () => {
    flushDraftNow();
    setCloseConfirmOpen(false);
    suppressFlushRef.current = true;
    onClose();
  };

  const handleConfirmDiscardDraft = () => {
    suppressFlushRef.current = true;
    cancelPendingAutosave();
    clearHorseFormDraft(mode, editingHorseId);

    const base = baseDraftRef.current;
    setName(base.name);
    setRunningStyle(base.runningStyle);
    setMoveType(base.moveType);
    setPaceRecord(base.paceRecord);
    setPaceControl(base.paceControl);
    setStartDash(base.startDash);
    setHorseType(base.horseType);
    setMemo(base.memo);
    setError(null);
    setRestoredFromDraft(false);
    setRestoredAt(null);
    setAutosavedAt(null);
    setAutosaveError(null);
    hasUserEditedRef.current = false;
    setDiscardConfirmOpen(false);
    suppressFlushRef.current = false;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('馬名を入力してください。');
      if (scrollRegionRef.current) {
        scrollRegionRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    // Clear ONLY this form session's draft key upon valid formal save.
    suppressFlushRef.current = true;
    cancelPendingAutosave();
    clearHorseFormDraft(mode, editingHorseId);
    hasUserEditedRef.current = false;

    onSave(
      {
        name: trimmedName,
        runningStyle: runningStyle.trim(),
        moveType,
        paceRecord,
        paceControl,
        startDash: startDash.trim(),
        horseType: horseType.trim(),
        memo: memo.trim(),
      },
      editingHorseId
    );
  };

  const formId = 'horse-profile-editor-form';
  const showDiscardButton = restoredFromDraft || (isDirty && autosavedAt !== null);

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-start md:items-center justify-center p-0 md:p-4 bg-[#101714]/55 overscroll-none"
        role="dialog"
        aria-modal="true"
        aria-labelledby="horse-form-title"
      >
        <div
          className="w-full h-[var(--sheet-vvh,100dvh)] md:h-auto md:max-h-[88dvh] md:max-w-xl bg-white rounded-none md:rounded-2xl md:border md:border-[#DFE4DF] md:shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Fixed Header — explicit close button only (no swipe/backdrop dismiss) */}
          <div className="pt-safe border-b border-[#DFE4DF] bg-white shrink-0 overscroll-none">
            <div className="px-4 md:px-6 h-[56px] flex items-center justify-between gap-3">
              <h2 id="horse-form-title" className="text-[18px] font-bold text-[#1A221E] truncate">
                {mode === 'edit' ? '馬プロフィールを編集' : '新しい馬を登録'}
              </h2>
              <button
                type="button"
                onClick={requestClose}
                aria-label="編集画面を閉じる"
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#4A5751] hover:bg-[#ECEFE9] active:bg-[#DFE4DF] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Dedicated Independent Scroll Region */}
          <div
            ref={scrollRegionRef}
            className="flex-1 min-h-0 overflow-y-auto sheet-scroll-region px-5 md:px-6 pt-5 pb-8"
          >
            {restoredFromDraft && (
              <div
                role="status"
                className="mb-5 bg-[#EAF2ED] border border-[#C6DFCF] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
              >
                <div className="flex items-start gap-2 text-[13px] text-[#14482E] leading-relaxed">
                  <RotateCcw className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    入力途中の内容を復元しました
                    {restoredAt ? `（${formatDateTimeJa(restoredAt)} 保存）` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDiscardConfirmOpen(true)}
                  className="min-h-[38px] px-3 rounded-lg border border-[#1B5E3C]/30 bg-white text-[13px] font-medium text-[#14482E] hover:bg-[#F5F6F4] whitespace-nowrap cursor-pointer self-start sm:self-center shrink-0"
                >
                  下書きを破棄
                </button>
              </div>
            )}

            <form id={formId} onSubmit={handleSubmit} className="space-y-6">
              {/* 馬名 */}
              <div>
                <label htmlFor="horse-name-input" className="block text-[14px] font-bold text-[#1A221E]">
                  馬名 <span className="text-[#B42318] font-medium text-[13px]">必須</span>
                </label>
                <input
                  id="horse-name-input"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    markEdited();
                    setName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="例：サンプルホース"
                  className={`mt-2 w-full min-h-[48px] px-4 rounded-xl border bg-white text-[#1A221E] placeholder:text-[#8E9B95] focus:outline-none focus:ring-2 focus:ring-[#1B5E3C]/30 ${
                    error ? 'border-[#B42318]' : 'border-[#CBD2CC] focus:border-[#1B5E3C]'
                  }`}
                />
                {error && (
                  <p className="mt-1.5 text-[13px] font-medium text-[#B42318]" role="alert">
                    {error}
                  </p>
                )}
              </div>

              {/* 脚質 */}
              <div>
                <label htmlFor="horse-style-input" className="block text-[14px] font-bold text-[#1A221E]">
                  脚質
                </label>
                <p className="mt-0.5 text-[13px] text-[#5C6963]">
                  候補から選ぶか、自由に入力できます。
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {styleOptions.map((option) => {
                    const selected = runningStyle.trim() === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => {
                          markEdited();
                          setRunningStyle(selected ? '' : option);
                        }}
                        className={`min-h-[44px] px-4 rounded-xl border text-[14px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          selected
                            ? 'bg-[#1B5E3C] text-white border-[#1B5E3C]'
                            : 'bg-[#F5F6F4] text-[#1A221E] border-[#DFE4DF] hover:bg-[#EAF2ED] hover:border-[#1B5E3C]/40'
                        }`}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
                <input
                  id="horse-style-input"
                  type="text"
                  value={runningStyle}
                  onChange={(e) => {
                    markEdited();
                    setRunningStyle(e.target.value);
                  }}
                  placeholder="自由入力（例：好位差し など）"
                  className="mt-2.5 w-full min-h-[48px] px-4 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] placeholder:text-[#8E9B95] focus:outline-none focus:border-[#1B5E3C] focus:ring-2 focus:ring-[#1B5E3C]/30"
                />
              </div>

              {/* 進出・捲り */}
              <div>
                <p className="block text-[14px] font-bold text-[#1A221E]">進出・捲り</p>
                <p className="mt-0.5 text-[13px] text-[#5C6963]">脚質とは別に選びます。該当しなければ未選択のままにします。</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {DEFAULT_MOVE_TYPES.map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={moveType === option}
                      onClick={() => {
                        markEdited();
                        setMoveType(moveType === option ? '' : option);
                      }}
                      className={`min-h-[44px] px-4 rounded-xl border text-[14px] font-medium cursor-pointer ${
                        moveType === option
                          ? 'bg-[#1B5E3C] text-white border-[#1B5E3C]'
                          : 'bg-[#F5F6F4] text-[#1A221E] border-[#DFE4DF]'
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              {/* M以上のペースで先行して好走 */}
              <div>
                <p className="block text-[14px] font-bold text-[#1A221E]">M以上のペースで先行して好走</p>
                <p className="mt-0.5 text-[13px] text-[#5C6963]">逃げ・先行馬の実績です。未確認なら未選択のままにします。</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {['あり', 'なし'].map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={paceRecord === option}
                      onClick={() => {
                        markEdited();
                        setPaceRecord(paceRecord === option ? '' : option);
                      }}
                      className={`min-h-[44px] px-4 rounded-xl border text-[14px] font-medium cursor-pointer ${
                        paceRecord === option
                          ? 'bg-[#1B5E3C] text-white border-[#1B5E3C]'
                          : 'bg-[#F5F6F4] text-[#1A221E] border-[#DFE4DF]'
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              {/* 逃げたときのペース */}
              <div>
                <p className="block text-[14px] font-bold text-[#1A221E]">逃げたときのペース</p>
                <p className="mt-0.5 text-[13px] text-[#5C6963]">自分でペースを落とせるか、一定の速度で走るタイプかを選びます。</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {['落とせる', '一定速度'].map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={paceControl === option}
                      onClick={() => {
                        markEdited();
                        setPaceControl(paceControl === option ? '' : option);
                      }}
                      className={`min-h-[44px] px-4 rounded-xl border text-[14px] font-medium cursor-pointer ${
                        paceControl === option
                          ? 'bg-[#1B5E3C] text-white border-[#1B5E3C]'
                          : 'bg-[#F5F6F4] text-[#1A221E] border-[#DFE4DF]'
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              {/* スタートダッシュ */}
              <div>
                <label htmlFor="horse-dash-input" className="block text-[14px] font-bold text-[#1A221E]">
                  スタートダッシュ
                </label>
                <p className="mt-0.5 text-[13px] text-[#5C6963]">
                  ゲート出や二の足の傾向を登録します。
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {dashOptions.map((option) => {
                    const selected = startDash.trim() === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => {
                          markEdited();
                          setStartDash(selected ? '' : option);
                        }}
                        className={`min-h-[44px] px-4 rounded-xl border text-[14px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          selected
                            ? 'bg-[#1B5E3C] text-white border-[#1B5E3C]'
                            : 'bg-[#F5F6F4] text-[#1A221E] border-[#DFE4DF] hover:bg-[#EAF2ED] hover:border-[#1B5E3C]/40'
                        }`}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
                <input
                  id="horse-dash-input"
                  type="text"
                  value={startDash}
                  onChange={(e) => {
                    markEdited();
                    setStartDash(e.target.value);
                  }}
                  placeholder="自由入力（例：二の足ある、出遅れ癖あり など）"
                  className="mt-2.5 w-full min-h-[48px] px-4 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] placeholder:text-[#8E9B95] focus:outline-none focus:border-[#1B5E3C] focus:ring-2 focus:ring-[#1B5E3C]/30"
                />
              </div>

              {/* タイプ */}
              <div>
                <label htmlFor="horse-type-input" className="block text-[14px] font-bold text-[#1A221E]">
                  タイプ
                </label>
                <p className="mt-0.5 text-[13px] text-[#5C6963]">
                  新しい表現を入力して保存すると、次回から候補に表示されます。
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {typeOptions.map((option) => {
                    const selected = horseType.trim() === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => {
                          markEdited();
                          setHorseType(selected ? '' : option);
                        }}
                        className={`min-h-[44px] px-4 rounded-xl border text-[14px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          selected
                            ? 'bg-[#1B5E3C] text-white border-[#1B5E3C]'
                            : 'bg-[#F5F6F4] text-[#1A221E] border-[#DFE4DF] hover:bg-[#EAF2ED] hover:border-[#1B5E3C]/40'
                        }`}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
                <input
                  id="horse-type-input"
                  type="text"
                  value={horseType}
                  onChange={(e) => {
                    markEdited();
                    setHorseType(e.target.value);
                  }}
                  placeholder="自由入力（例：瞬発力寄り、ハマり待ち型 など）"
                  className="mt-2.5 w-full min-h-[48px] px-4 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] placeholder:text-[#8E9B95] focus:outline-none focus:border-[#1B5E3C] focus:ring-2 focus:ring-[#1B5E3C]/30"
                />
              </div>

              {/* メモ */}
              <div>
                <label htmlFor="horse-memo-input" className="block text-[14px] font-bold text-[#1A221E]">
                  メモ
                </label>
                <textarea
                  id="horse-memo-input"
                  value={memo}
                  onChange={(e) => {
                    markEdited();
                    setMemo(e.target.value);
                  }}
                  rows={4}
                  placeholder="コース適性、外枠・内枠の傾向、気性や折り合いのメモなど"
                  className="mt-2 w-full px-4 py-3 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] placeholder:text-[#8E9B95] leading-relaxed focus:outline-none focus:border-[#1B5E3C] focus:ring-2 focus:ring-[#1B5E3C]/30 resize-none md:resize-y"
                />
              </div>
            </form>
          </div>

          {/* Fixed Compact Action Bar outside scroll region */}
          <div className="px-4 md:px-6 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))] bg-white border-t border-[#DFE4DF] shrink-0 space-y-2 overscroll-none">
            <div className="flex items-center justify-between gap-2 text-[12px] leading-tight min-h-[20px]">
              {autosaveError ? (
                <span className="text-[#B42318] font-medium truncate">{autosaveError}</span>
              ) : isDirty && autosavedAt ? (
                <span className="text-[#1B5E3C] font-mono tabular-nums truncate">
                  下書き自動保存 {formatTimeShort(autosavedAt)}
                </span>
              ) : restoredFromDraft ? (
                <span className="text-[#5C6963] truncate">入力途中の下書きを保持中</span>
              ) : (
                <span className="text-[#68756F] truncate">入力途中の内容は自動保存されます</span>
              )}
              {showDiscardButton && !restoredFromDraft && (
                <button
                  type="button"
                  onClick={() => setDiscardConfirmOpen(true)}
                  className="text-[#5C6963] hover:text-[#B42318] underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  下書きを破棄
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5">
              <button
                type="button"
                onClick={requestClose}
                className="min-h-[48px] px-5 rounded-xl border border-[#CBD2CC] bg-white text-[15px] font-medium text-[#1A221E] hover:bg-[#ECEFE9] active:bg-[#DFE4DF] transition-colors cursor-pointer"
              >
                キャンセル
              </button>
              <button
                type="submit"
                form={formId}
                className="min-h-[48px] px-6 rounded-xl bg-[#1B5E3C] text-white text-[15px] font-bold hover:bg-[#14482E] active:scale-[0.98] transition-all cursor-pointer"
              >
                {mode === 'edit' ? '変更を保存' : '登録する'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={closeConfirmOpen}
        title="入力途中の内容は自動保存されています"
        description="このまま閉じても下書きは保持され、次回同じフォームを開いたときに復元されます。閉じますか？"
        confirmLabel="このまま閉じる"
        cancelLabel="入力を続ける"
        zIndexClassName="z-[60]"
        onConfirm={handleConfirmCloseKeepDraft}
        onCancel={() => setCloseConfirmOpen(false)}
      />

      <ConfirmDialog
        open={discardConfirmOpen}
        title="入力途中の下書きを破棄しますか？"
        description={
          mode === 'edit'
            ? 'この馬の編集下書きのみ消去し、保存済みのプロフィールへ戻します。他の馬の下書きやレースデータには影響しません。'
            : 'この新規登録フォームの下書きのみ消去します。登録済みの馬プロフィールやレースデータには影響しません。'
        }
        confirmLabel="下書きを破棄"
        cancelLabel="入力を続ける"
        destructive
        zIndexClassName="z-[60]"
        onConfirm={handleConfirmDiscardDraft}
        onCancel={() => setDiscardConfirmOpen(false)}
      />
    </>
  );
}
