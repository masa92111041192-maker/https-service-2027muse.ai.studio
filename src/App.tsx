/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { CsvModal } from './components/CsvModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HorseFormSheet } from './components/HorseFormSheet';
import { Layout } from './components/Layout';
import { Toast, type ToastMessage, type ToastTone } from './components/Toast';
import {
  DEFAULT_HORSE_TYPES,
  DEFAULT_RUNNING_STYLES,
  DEFAULT_START_DASHES,
  type AppPreferences,
  type CsvDuplicatePolicy,
  type CsvImportRow,
  type HorseProfile,
  type HorseProfileDraft,
  type PersistedAppData,
  type RaceData,
  type ScreenId,
} from './types/racing';
import { planCsvImport } from './utils/csv';
import { generateId } from './utils/id';
import { clearRaceDraft, hasPendingRaceDraft, loadRaceDraft } from './utils/raceDraftStorage';
import { loadAppData, saveAppData } from './utils/storage';
import { AnalysisView } from './views/AnalysisView';
import { HomeView } from './views/HomeView';
import { HorsesView } from './views/HorsesView';
import { RaceInputView } from './views/RaceInputView';
import { SimulationView } from './views/SimulationView';

function appendCustomOption(existing: string[], defaults: readonly string[], candidate: string): string[] {
  const trimmed = candidate.trim();
  if (!trimmed) return existing;
  if ((defaults as readonly string[]).includes(trimmed)) return existing;
  if (existing.includes(trimmed)) return existing;
  return [...existing, trimmed];
}

function learnPreferencesFromDraft(prev: AppPreferences, draft: HorseProfileDraft): AppPreferences {
  return {
    customRunningStyles: appendCustomOption(prev.customRunningStyles, DEFAULT_RUNNING_STYLES, draft.runningStyle),
    customStartDashes: appendCustomOption(prev.customStartDashes, DEFAULT_START_DASHES, draft.startDash),
    customHorseTypes: appendCustomOption(prev.customHorseTypes, DEFAULT_HORSE_TYPES, draft.horseType),
  };
}

function buildDuplicateHorseName(baseName: string, existingNames: Set<string>): string {
  const firstCandidate = `${baseName}（コピー）`;
  if (!existingNames.has(firstCandidate)) return firstCandidate;
  let seq = 2;
  while (existingNames.has(`${baseName}（コピー${seq}）`)) {
    seq += 1;
  }
  return `${baseName}（コピー${seq}）`;
}

const SESSION_SCREEN_KEY = 'jra_turf_active_screen_v1';
const VALID_SCREENS: ReadonlySet<ScreenId> = new Set([
  'home',
  'horses',
  'race',
  'analysis',
  'simulation',
]);

function readInitialScreen(): ScreenId {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return 'home';
    const saved = window.sessionStorage.getItem(SESSION_SCREEN_KEY);
    if (saved && VALID_SCREENS.has(saved as ScreenId)) {
      return saved as ScreenId;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'home';
}

export default function App() {
  const initialLoad = useMemo(() => loadAppData(), []);
  const [appData, setAppData] = useState<PersistedAppData>(initialLoad.data);
  const [activeScreen, setActiveScreen] = useState<ScreenId>(() => readInitialScreen());

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(SESSION_SCREEN_KEY, activeScreen);
      }
    } catch {
      // Ignore storage access errors
    }
  }, [activeScreen]);

  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingHorse, setEditingHorse] = useState<HorseProfile | null>(null);

  const [csvOpen, setCsvOpen] = useState(false);
  const [horseToDelete, setHorseToDelete] = useState<HorseProfile | null>(null);
  const [raceToDelete, setRaceToDelete] = useState<RaceData | null>(null);
  const [hasRaceDraft, setHasRaceDraft] = useState<boolean>(() => hasPendingRaceDraft());

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const toastSeqRef = useRef(1);
  const didMountRef = useRef(false);

  const showToast = useCallback((text: string, tone: ToastTone = 'success') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = toastSeqRef.current++;
    setToast({ id, tone, text });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((current) => (current && current.id === id ? null : current));
    }, 3200);
  }, []);

  useEffect(() => {
    if (initialLoad.error) {
      showToast(initialLoad.error, 'error');
    }
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [initialLoad.error, showToast]);

  // Persist every change to localStorage automatically
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    const result = saveAppData(appData);
    if (!result.ok && result.error) {
      showToast(result.error, 'error');
    }
  }, [appData, showToast]);

  const activeRace = useMemo(() => {
    if (!appData.activeRaceId) return null;
    return appData.races.find((r) => r.id === appData.activeRaceId) ?? null;
  }, [appData.races, appData.activeRaceId]);

  const openCreateHorse = useCallback(() => {
    setFormMode('create');
    setEditingHorse(null);
    setFormOpen(true);
  }, []);

  const openEditHorse = useCallback((horse: HorseProfile) => {
    setFormMode('edit');
    setEditingHorse(horse);
    setFormOpen(true);
  }, []);

  const handleSaveHorse = useCallback(
    (draft: HorseProfileDraft, editingId: string | null) => {
      const now = new Date().toISOString();
      if (editingId) {
        setAppData((prev) => ({
          ...prev,
          horses: prev.horses.map((horse) =>
            horse.id === editingId
              ? {
                  ...horse,
                  ...draft,
                  updatedAt: now,
                }
              : horse
          ),
          preferences: learnPreferencesFromDraft(prev.preferences, draft),
        }));
        setFormOpen(false);
        setEditingHorse(null);
        showToast(`「${draft.name}」の変更を保存しました。`);
        return;
      }

      const newHorse: HorseProfile = {
        id: generateId('horse'),
        ...draft,
        createdAt: now,
        updatedAt: now,
      };
      setAppData((prev) => ({
        ...prev,
        horses: [newHorse, ...prev.horses],
        preferences: learnPreferencesFromDraft(prev.preferences, draft),
      }));
      setFormOpen(false);
      setActiveScreen('horses');
      showToast(`「${draft.name}」を登録しました。`);
    },
    [showToast]
  );

  const handleDuplicateHorse = useCallback(
    (horse: HorseProfile) => {
      const now = new Date().toISOString();
      let copiedName = '';
      setAppData((prev) => {
        const names = new Set(prev.horses.map((h) => h.name));
        copiedName = buildDuplicateHorseName(horse.name, names);
        const duplicated: HorseProfile = {
          id: generateId('horse'),
          name: copiedName,
          runningStyle: horse.runningStyle,
          moveType: horse.moveType,
          paceRecord: horse.paceRecord,
          paceControl: horse.paceControl,
          startDash: horse.startDash,
          horseType: horse.horseType,
          memo: horse.memo,
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...prev,
          horses: [duplicated, ...prev.horses],
        };
      });
      showToast(`「${horse.name}」を複製しました。`);
    },
    [showToast]
  );

  const handleConfirmDeleteHorse = useCallback(() => {
    if (!horseToDelete) return;
    const deletedName = horseToDelete.name;
    const deletedId = horseToDelete.id;
    setAppData((prev) => ({
      ...prev,
      horses: prev.horses.filter((h) => h.id !== deletedId),
      races: prev.races.map((race) => ({
        ...race,
        entries: race.entries.map((entry) =>
          entry.horseId === deletedId ? { ...entry, horseId: null } : entry
        ),
      })),
    }));
    setHorseToDelete(null);
    showToast(`「${deletedName}」を削除しました。`);
  }, [horseToDelete, showToast]);

  const handleImportCsv = useCallback(
    (rows: CsvImportRow[], policy: CsvDuplicatePolicy) => {
      const now = new Date().toISOString();
      const plan = planCsvImport(rows, appData.horses, policy);

      const overwriteMap = new Map(plan.overwriteItems.map((item) => [item.existingId, item.draft]));
      let nextPrefs = appData.preferences;

      const updatedExisting = appData.horses.map((horse) => {
        const draft = overwriteMap.get(horse.id);
        if (!draft) return horse;
        nextPrefs = learnPreferencesFromDraft(nextPrefs, draft);
        return {
          ...horse,
          name: draft.name,
          runningStyle: draft.runningStyle || (draft.moveType ? horse.runningStyle : ''),
          moveType: draft.moveType || horse.moveType,
          paceRecord: draft.paceRecord || horse.paceRecord,
          paceControl: draft.paceControl || horse.paceControl,
          startDash: draft.startDash,
          horseType: draft.horseType,
          memo: draft.memo,
          updatedAt: now,
        };
      });

      const createdHorses: HorseProfile[] = plan.newItems.map((draft) => {
        nextPrefs = learnPreferencesFromDraft(nextPrefs, draft);
        return {
          id: generateId('horse'),
          ...draft,
          createdAt: now,
          updatedAt: now,
        };
      });

      setAppData((prev) => ({
        ...prev,
        horses: [...createdHorses, ...updatedExisting],
        preferences: nextPrefs,
      }));

      setCsvOpen(false);
      setActiveScreen('horses');
      const parts: string[] = [];
      if (plan.newItems.length > 0) parts.push(`新規${plan.newItems.length}件`);
      if (plan.overwriteItems.length > 0) parts.push(`上書き${plan.overwriteItems.length}件`);
      if (plan.skippedCount > 0) parts.push(`スキップ${plan.skippedCount}件`);
      if (plan.errorCount > 0) parts.push(`エラー除外${plan.errorCount}件`);
      showToast(parts.length > 0 ? `CSV復元完了（${parts.join('・')}）` : '新規に取り込まれるデータはありませんでした。');
    },
    [appData.horses, appData.preferences, showToast]
  );

  const handleSaveRace = useCallback(
    (savedRace: RaceData) => {
      const isUpdate = appData.races.some((r) => r.id === savedRace.id);
      setAppData((prev) => {
        const exists = prev.races.some((r) => r.id === savedRace.id);
        const nextRaces = exists
          ? prev.races.map((r) => (r.id === savedRace.id ? savedRace : r))
          : [savedRace, ...prev.races];
        return {
          ...prev,
          races: nextRaces,
          activeRaceId: savedRace.id,
        };
      });
      showToast(
        isUpdate
          ? `「${savedRace.title}」の変更を保存しました。`
          : `「${savedRace.title}」を保存しました。`
      );
    },
    [appData.races, showToast]
  );

  const handleSelectRace = useCallback((raceId: string) => {
    setAppData((prev) => ({
      ...prev,
      activeRaceId: raceId,
    }));
  }, []);

  const handleConfirmDeleteRace = useCallback(() => {
    if (!raceToDelete) return;
    const deletedId = raceToDelete.id;
    const deletedTitle = raceToDelete.title || '無題レース';
    setAppData((prev) => {
      const nextRaces = prev.races.filter((r) => r.id !== deletedId);
      const nextActiveId = prev.activeRaceId === deletedId
        ? (nextRaces[0]?.id ?? null)
        : prev.activeRaceId;
      return {
        ...prev,
        races: nextRaces,
        activeRaceId: nextActiveId,
      };
    });
    const pendingDraft = loadRaceDraft();
    if (pendingDraft && pendingDraft.draft.id === deletedId) {
      clearRaceDraft();
      setHasRaceDraft(false);
    }
    setRaceToDelete(null);
    showToast(`「${deletedTitle}」を削除しました。`);
  }, [raceToDelete, showToast]);

  return (
    <Layout
      activeScreen={activeScreen}
      onNavigate={setActiveScreen}
      onQuickAddHorse={openCreateHorse}
    >
      {activeScreen === 'home' && (
        <ErrorBoundary key={'home'} title="ホーム画面でエラーが発生しました" description="一時的に画面を描画できませんでした。もう一度お試しください。">
        <HomeView
          horses={appData.horses}
          races={appData.races}
          activeRace={activeRace}
          hasRaceDraft={hasRaceDraft}
          onNavigate={setActiveScreen}
          onAddHorse={openCreateHorse}
          onEditHorse={openEditHorse}
        />
        </ErrorBoundary>
      )}

      {activeScreen === 'horses' && (
        <ErrorBoundary key={'horses'} title="馬管理画面でエラーが発生しました" description="一時的に画面を描画できませんでした。もう一度お試しください。">
        <HorsesView
          horses={appData.horses}
          onAddHorse={openCreateHorse}
          onEditHorse={openEditHorse}
          onDuplicateHorse={handleDuplicateHorse}
          onRequestDelete={setHorseToDelete}
          onOpenCsv={() => setCsvOpen(true)}
        />
        </ErrorBoundary>
      )}

      {activeScreen === 'race' && (
        <ErrorBoundary
          title="レースデータ入力画面でエラーが発生しました"
          description="一時的に画面を描画できませんでした。もう一度お試しください。"
        >
          <RaceInputView
            horses={appData.horses}
            races={appData.races}
            activeRace={activeRace}
            onSelectRace={handleSelectRace}
            onSaveRace={handleSaveRace}
            onRequestDeleteRace={setRaceToDelete}
            onNotify={(text) => showToast(text, 'info')}
            onDraftPresenceChange={setHasRaceDraft}
          />
        </ErrorBoundary>
      )}

      {activeScreen === 'analysis' && (
        <ErrorBoundary key={'analysis'} title="分析画面でエラーが発生しました" description="一時的に画面を描画できませんでした。もう一度お試しください。">
        <AnalysisView
          horses={appData.horses}
          activeRace={activeRace}
          onNavigate={setActiveScreen}
        />
        </ErrorBoundary>
      )}

      {activeScreen === 'simulation' && (
        <ErrorBoundary key={'simulation'} title="結果画面でエラーが発生しました" description="一時的に画面を描画できませんでした。もう一度お試しください。">
        <SimulationView activeRace={activeRace} onNavigate={setActiveScreen} />
        </ErrorBoundary>
      )}

      <HorseFormSheet
        open={formOpen}
        mode={formMode}
        initialHorse={editingHorse}
        preferences={appData.preferences}
        existingHorses={appData.horses}
        onSave={handleSaveHorse}
        onClose={() => {
          setFormOpen(false);
          setEditingHorse(null);
        }}
      />

      <CsvModal
        open={csvOpen}
        horses={appData.horses}
        onImport={handleImportCsv}
        onExportDone={(count, filename) =>
          showToast(`${filename} を保存しました（${count}頭）。`)
        }
        onClose={() => setCsvOpen(false)}
      />

      <ConfirmDialog
        open={horseToDelete !== null}
        title="馬プロフィールを削除しますか？"
        description={
          horseToDelete
            ? `「${horseToDelete.name}」のプロフィールを削除します。この操作は取り消せません。`
            : ''
        }
        confirmLabel="削除する"
        destructive
        onConfirm={handleConfirmDeleteHorse}
        onCancel={() => setHorseToDelete(null)}
      />

      <ConfirmDialog
        open={raceToDelete !== null}
        title="レースデータを削除しますか？"
        description={
          raceToDelete
            ? `「${raceToDelete.title || '無題レース'}」を削除します。登録済みの馬プロフィールは残ります。`
            : ''
        }
        confirmLabel="削除する"
        destructive
        onConfirm={handleConfirmDeleteRace}
        onCancel={() => setRaceToDelete(null)}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </Layout>
  );
}
