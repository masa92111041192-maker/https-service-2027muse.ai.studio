import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Download, Upload, X } from 'lucide-react';
import type { CsvDuplicatePolicy, CsvImportRow, HorseProfile } from '../types/racing';
import { decodeCsvBytes, downloadHorsesCsv, parseHorsesCsv, planCsvImport } from '../utils/csv';

interface CsvModalProps {
  open: boolean;
  horses: HorseProfile[];
  onImport: (rows: CsvImportRow[], policy: CsvDuplicatePolicy) => void;
  onExportDone: (count: number, filename: string) => void;
  onClose: () => void;
}

export function CsvModal({ open, horses, onImport, onExportDone, onClose }: CsvModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRegionRef = useRef<HTMLDivElement | null>(null);

  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [detectedEncoding, setDetectedEncoding] = useState<'utf-8' | 'shift_jis' | null>(null);
  const [parsedRows, setParsedRows] = useState<CsvImportRow[]>([]);
  const [headerError, setHeaderError] = useState<string | null>(null);
  const [policy, setPolicy] = useState<CsvDuplicatePolicy>('skip');

  useEffect(() => {
    if (!open) return;
    setSelectedFileName(null);
    setDetectedEncoding(null);
    setParsedRows([]);
    setHeaderError(null);
    setPolicy('skip');
    if (scrollRegionRef.current) {
      scrollRegionRef.current.scrollTop = 0;
    }
  }, [open]);

  // Lock background page scroll & sync visualViewport height (Android Chrome safe)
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

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const plan = useMemo(
    () => planCsvImport(parsedRows, horses, policy),
    [parsedRows, horses, policy]
  );

  const errorRows = useMemo(
    () => parsedRows.filter((row) => Boolean(row.error)),
    [parsedRows]
  );

  const totalDuplicates = plan.existingDuplicateCount + plan.inFileDuplicateCount;
  const totalActionable = plan.newItems.length + plan.overwriteItems.length;

  const confirmButtonLabel = useMemo(() => {
    if (plan.newItems.length > 0 && plan.overwriteItems.length > 0) {
      return `新規${plan.newItems.length}件・上書き${plan.overwriteItems.length}件を実行`;
    }
    if (plan.newItems.length > 0) {
      return `新規${plan.newItems.length}件を登録`;
    }
    if (plan.overwriteItems.length > 0) {
      return `${plan.overwriteItems.length}件を上書き更新`;
    }
    return '取り込み対象なし';
  }, [plan.newItems.length, plan.overwriteItems.length]);

  if (!open) return null;

  const handleExport = () => {
    if (horses.length === 0) return;
    const { filename } = downloadHorsesCsv(horses);
    onExportDone(horses.length, filename);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFileName(file.name);
    setDetectedEncoding(null);
    setHeaderError(null);
    setParsedRows([]);

    const looksCsv =
      file.name.toLowerCase().endsWith('.csv') ||
      file.type.includes('csv') ||
      file.type === 'text/plain' ||
      file.type === '';

    if (!looksCsv) {
      setHeaderError('CSVファイル（.csv）を選択してください。');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (!(reader.result instanceof ArrayBuffer)) {
        setHeaderError('ファイルの読み込みに失敗しました。もう一度お試しください。');
        return;
      }

      const decoded = decodeCsvBytes(reader.result);
      if (decoded.error) {
        setHeaderError(decoded.error);
        return;
      }

      setDetectedEncoding(decoded.encoding);
      const result = parseHorsesCsv(decoded.text, horses);
      setParsedRows(result.rows);
      setHeaderError(result.headerError);
    };
    reader.onerror = () => {
      setParsedRows([]);
      setHeaderError('ファイルの読み込みに失敗しました。ファイル形式と文字コード（UTF-8）を確認してください。');
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handleConfirmImport = () => {
    if (totalActionable === 0) return;
    onImport(parsedRows, policy);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start md:items-center justify-center p-0 md:p-4 bg-[#101714]/55 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-modal-title"
    >
      <div className="w-full h-[var(--sheet-vvh,100dvh)] md:h-auto md:max-h-[88dvh] md:max-w-xl bg-white rounded-none md:rounded-2xl md:border md:border-[#DFE4DF] md:shadow-2xl flex flex-col overflow-hidden">
        {/* Fixed Header — explicit close button only */}
        <div className="pt-safe border-b border-[#DFE4DF] bg-white shrink-0 overscroll-none">
          <div className="px-4 md:px-6 h-[56px] flex items-center justify-between gap-3">
            <h2 id="csv-modal-title" className="text-[18px] font-bold text-[#1A221E] truncate">
              CSVバックアップ・復元
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#4A5751] hover:bg-[#ECEFE9] active:bg-[#DFE4DF] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Independent Scroll Region */}
        <div
          ref={scrollRegionRef}
          className="flex-1 min-h-0 overflow-y-auto sheet-scroll-region px-5 md:px-6 py-5 space-y-6"
        >
          {/* Export / Backup Section */}
          <section className="space-y-3">
            <div>
              <h3 className="text-[16px] font-bold text-[#1A221E]">CSV書き出し（バックアップ）</h3>
              <p className="mt-1 text-[14px] text-[#4A5751] leading-relaxed">
                登録済みの全馬プロフィール（<span className="font-mono tabular-nums font-bold text-[#1A221E]">{horses.length}頭</span>）を、馬名・脚質・スタートダッシュ・タイプ・メモの5項目で出力します。UTF-8 BOM付きのためExcelでも文字化けしません。
              </p>
            </div>
            <button
              type="button"
              onClick={handleExport}
              disabled={horses.length === 0}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl border border-[#1B5E3C] bg-[#EAF2ED] text-[#14482E] text-[15px] font-bold hover:bg-[#DCEBE2] active:scale-[0.99] disabled:opacity-45 disabled:border-[#CBD2CC] disabled:bg-[#F5F6F4] disabled:text-[#68756F] disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              {horses.length > 0 ? `CSVをダウンロード（${horses.length}頭）` : '登録済みが0頭のため出力できません'}
            </button>
          </section>

          <hr className="border-[#ECEFE9]" />

          {/* Import / Restore Section */}
          <section className="space-y-4">
            <div>
              <h3 className="text-[16px] font-bold text-[#1A221E]">CSV読み込み（復元・追加）</h3>
              <p className="mt-1 text-[14px] text-[#4A5751] leading-relaxed">
                列構成：<span className="font-medium text-[#1A221E]">馬名, 脚質, スタートダッシュ, タイプ, メモ</span>
                <br />
                現在の馬プロフィールは削除されません。同名の馬がある場合のみ、スキップまたは上書きを選べます。
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[56px] px-4 rounded-xl border border-dashed border-[#96A79E] bg-[#F5F6F4] hover:bg-[#EAF2ED] hover:border-[#1B5E3C] text-[15px] font-medium text-[#1A221E] flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Upload className="w-5 h-5 text-[#1B5E3C] shrink-0" />
              <span className="truncate">
                {selectedFileName ? `選択中：${selectedFileName}` : 'CSVファイルを選択'}
              </span>
            </button>

            {detectedEncoding === 'shift_jis' && !headerError && (
              <p className="text-[13px] text-[#4A5751] bg-[#F5F6F4] rounded-xl px-4 py-2.5">
                Shift_JIS形式として読み込みました。次回バックアップ時はUTF-8 BOM形式で保存されます。
              </p>
            )}

            {headerError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 text-[14px] font-medium text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-xl px-4 py-3 leading-relaxed"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{headerError}</span>
              </div>
            )}

            {parsedRows.length > 0 && (
              <div className="space-y-4">
                {/* Duplicate policy selector */}
                {totalDuplicates > 0 && (
                  <fieldset className="space-y-2">
                    <legend className="text-[14px] font-bold text-[#1A221E]">
                      同名の馬がある場合（重複 {totalDuplicates}件）
                    </legend>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setPolicy('skip')}
                        className={`min-h-[48px] px-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          policy === 'skip'
                            ? 'bg-[#1B5E3C] text-white border-[#1B5E3C]'
                            : 'bg-white text-[#1A221E] border-[#CBD2CC] hover:bg-[#F5F6F4]'
                        }`}
                      >
                        <span className="block text-[14px] font-bold">スキップ</span>
                        <span className={`block text-[12px] mt-0.5 ${policy === 'skip' ? 'text-white/85' : 'text-[#5C6963]'}`}>
                          既存の馬を残す
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPolicy('overwrite')}
                        className={`min-h-[48px] px-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          policy === 'overwrite'
                            ? 'bg-[#1B5E3C] text-white border-[#1B5E3C]'
                            : 'bg-white text-[#1A221E] border-[#CBD2CC] hover:bg-[#F5F6F4]'
                        }`}
                      >
                        <span className="block text-[14px] font-bold">上書き</span>
                        <span className={`block text-[12px] mt-0.5 ${policy === 'overwrite' ? 'text-white/85' : 'text-[#5C6963]'}`}>
                          CSVの内容で更新
                        </span>
                      </button>
                    </div>
                  </fieldset>
                )}

                {/* Planned Import Counts Summary */}
                <div className="rounded-xl bg-[#F5F6F4] border border-[#DFE4DF] p-4 space-y-2">
                  <p className="text-[13px] font-bold text-[#1A221E]">読み込み予定の件数</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                    <div>
                      <p className="text-[12px] text-[#5C6963]">新規登録</p>
                      <p className="text-[19px] font-mono font-bold text-[#1B5E3C]">
                        {plan.newItems.length}
                        <span className="text-[12px] font-sans font-normal text-[#5C6963] ml-0.5">件</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] text-[#5C6963]">上書き更新</p>
                      <p className="text-[19px] font-mono font-bold text-[#1A221E]">
                        {plan.overwriteItems.length}
                        <span className="text-[12px] font-sans font-normal text-[#5C6963] ml-0.5">件</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] text-[#5C6963]">スキップ</p>
                      <p className="text-[19px] font-mono font-bold text-[#4A5751]">
                        {plan.skippedCount}
                        <span className="text-[12px] font-sans font-normal text-[#5C6963] ml-0.5">件</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] text-[#5C6963]">エラー除外</p>
                      <p className={`text-[19px] font-mono font-bold ${plan.errorCount > 0 ? 'text-[#B42318]' : 'text-[#4A5751]'}`}>
                        {plan.errorCount}
                        <span className="text-[12px] font-sans font-normal text-[#5C6963] ml-0.5">件</span>
                      </p>
                    </div>
                  </div>
                </div>

                {/* Error rows alert summary */}
                {errorRows.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#FECDCA] bg-[#FEF3F2] p-4 space-y-1.5"
                  >
                    <p className="text-[14px] font-bold text-[#B42318]">
                      不正なデータが見つかりました（{errorRows.length}件・登録から除外されます）
                    </p>
                    <ul className="text-[13px] text-[#911C13] space-y-1 max-h-28 overflow-y-auto">
                      {errorRows.slice(0, 15).map((row) => (
                        <li key={`err-${row.lineNumber}`}>
                          {row.lineNumber}行目：{row.error}
                        </li>
                      ))}
                    </ul>
                    {errorRows.length > 15 && (
                      <p className="text-[12px] text-[#911C13]">
                        ほか {errorRows.length - 15} 件のエラーがあります
                      </p>
                    )}
                  </div>
                )}

                {/* Preview List */}
                <div className="space-y-1.5">
                  <p className="text-[13px] font-bold text-[#1A221E]">
                    読み込みプレビュー（全 {parsedRows.length}行）
                  </p>
                  <div className="border border-[#DFE4DF] rounded-xl overflow-hidden">
                    <ul className="divide-y divide-[#ECEFE9] max-h-56 overflow-y-auto overscroll-contain">
                      {parsedRows.slice(0, 40).map((row) => (
                        <li key={row.lineNumber} className="px-4 py-2.5 text-[14px] flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            {row.error ? (
                              <p className="text-[#B42318] font-medium">
                                {row.lineNumber}行目：{row.error}
                              </p>
                            ) : (
                              <>
                                <p className="font-bold text-[#1A221E] truncate">
                                  {row.draft.name}
                                </p>
                                <p className="text-[12px] text-[#5C6963] truncate">
                                  {[row.draft.runningStyle || '—', row.draft.moveType || '—', row.draft.startDash || '—', row.draft.horseType || '—'].join(' · ')}
                                </p>
                              </>
                            )}
                          </div>
                          {!row.error && row.duplicateSource === 'existing' && (
                            <span className="text-[12px] font-medium text-[#5C6963] whitespace-nowrap shrink-0">
                              {policy === 'overwrite' ? '上書き予定' : 'スキップ'}
                            </span>
                          )}
                          {!row.error && row.duplicateSource === 'inFile' && (
                            <span className="text-[12px] font-medium text-[#5C6963] whitespace-nowrap shrink-0">
                              {policy === 'overwrite' ? '後行で更新' : 'CSV内重複'}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                    {parsedRows.length > 40 && (
                      <p className="px-4 py-2 text-[12px] text-[#5C6963] bg-[#F5F6F4] border-t border-[#ECEFE9]">
                        ほか {parsedRows.length - 40} 行を表示省略しています
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Fixed Compact Bottom Action Bar */}
        <div className="px-4 md:px-6 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] bg-white border-t border-[#DFE4DF] shrink-0 grid grid-cols-2 sm:flex sm:justify-end gap-2.5 overscroll-none">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 rounded-xl border border-[#CBD2CC] bg-white text-[15px] font-medium text-[#1A221E] hover:bg-[#ECEFE9] active:bg-[#DFE4DF] transition-colors cursor-pointer"
          >
            閉じる
          </button>
          <button
            type="button"
            onClick={handleConfirmImport}
            disabled={parsedRows.length === 0 || totalActionable === 0}
            className="min-h-[48px] px-5 rounded-xl bg-[#1B5E3C] text-white text-[14px] sm:text-[15px] font-bold hover:bg-[#14482E] active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed transition-all whitespace-nowrap cursor-pointer"
          >
            {parsedRows.length === 0 ? '読み込む' : confirmButtonLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
