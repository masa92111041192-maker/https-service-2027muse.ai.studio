import type {
  CsvDuplicatePolicy,
  CsvDuplicateSource,
  CsvImportPlan,
  CsvImportRow,
  HorseProfile,
  HorseProfileDraft,
} from '../types/racing';
import { renameType, splitStyle } from './normalize';

const CSV_HEADERS = ['馬名', '脚質', 'スタートダッシュ', 'タイプ', 'メモ', '進出・捲り', 'M以上先行好走', 'ペース調整'] as const;

function escapeCsvCell(value: string): string {
  const needsQuote = /[",\r\n]/.test(value);
  const escaped = value.replace(/"/g, '""');
  return needsQuote ? `"${escaped}"` : escaped;
}

/**
 * Generates RFC 4180 CSV with UTF-8 BOM so Japanese Excel opens characters cleanly.
 */
export function buildHorsesCsv(horses: HorseProfile[]): string {
  const rows: string[] = [];
  rows.push(CSV_HEADERS.map(escapeCsvCell).join(','));
  for (const horse of horses) {
    rows.push(
      [horse.name, horse.runningStyle, horse.startDash, horse.horseType, horse.memo, horse.moveType, horse.paceRecord, horse.paceControl]
        .map((cell) => escapeCsvCell(cell ?? ''))
        .join(',')
    );
  }
  return `\uFEFF${rows.join('\r\n')}\r\n`;
}

export function buildCsvFilename(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `馬プロフィール_${y}${m}${d}_${hh}${mm}.csv`;
}

/**
 * Downloads the CSV file with UTF-8 BOM.
 * Defers revoking the object URL so mobile browsers (Android Chrome / iOS Safari)
 * reliably complete saving the blob before cleanup.
 */
export function downloadHorsesCsv(horses: HorseProfile[]): { filename: string } {
  const csvContent = buildHorsesCsv(horses);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const filename = buildCsvFilename();

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);

  return { filename };
}

/**
 * Decodes uploaded file bytes as UTF-8 (strict) first, falling back to Shift_JIS
 * so Japanese Excel-saved CSV files also import cleanly.
 */
export function decodeCsvBytes(buffer: ArrayBuffer): {
  text: string;
  encoding: 'utf-8' | 'shift_jis';
  error: string | null;
} {
  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    return { text: utf8, encoding: 'utf-8', error: null };
  } catch {
    try {
      const sjis = new TextDecoder('shift_jis', { fatal: false }).decode(buffer);
      return { text: sjis, encoding: 'shift_jis', error: null };
    } catch {
      return {
        text: '',
        encoding: 'utf-8',
        error: 'ファイルの文字コードを判別できませんでした。UTF-8形式のCSVファイルを選択してください。',
      };
    }
  }
}

interface RawCsvRow {
  lineNumber: number;
  cells: string[];
}

/**
 * RFC 4180 state-machine CSV parser tracking real source line numbers
 * and detecting unclosed quotes.
 */
function parseCsvMatrix(text: string): { rows: RawCsvRow[]; syntaxError: string | null } {
  const cleaned = text.replace(/^\uFEFF/, '');
  const rows: RawCsvRow[] = [];
  let cells: string[] = [];
  let cell = '';
  let inQuotes = false;
  let lineNumber = 1;
  let rowStartLine = 1;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else if (ch === '\r' && next === '\n') {
        cell += '\n';
        lineNumber += 1;
        i += 1;
      } else if (ch === '\n' || ch === '\r') {
        cell += '\n';
        lineNumber += 1;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (cell.trim().length > 0) {
        return {
          rows: [],
          syntaxError: `${lineNumber}行目：ダブルクォーテーションの位置が不正です。`,
        };
      }
      cell = '';
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      cells.push(cell);
      rows.push({ lineNumber: rowStartLine, cells });
      cells = [];
      cell = '';
      lineNumber += 1;
      rowStartLine = lineNumber;
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      cells.push(cell);
      rows.push({ lineNumber: rowStartLine, cells });
      cells = [];
      cell = '';
      lineNumber += 1;
      rowStartLine = lineNumber;
    } else {
      cell += ch;
    }
  }

  if (inQuotes) {
    return {
      rows: [],
      syntaxError: `${rowStartLine}行目付近：ダブルクォーテーション（"）が閉じられていません。`,
    };
  }

  if (cell.length > 0 || cells.length > 0) {
    cells.push(cell);
    rows.push({ lineNumber: rowStartLine, cells });
  }

  const nonEmptyRows = rows.filter((r) => r.cells.some((value) => value.trim().length > 0));
  return { rows: nonEmptyRows, syntaxError: null };
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, '');
}

const HEADER_ALIASES: Record<keyof HorseProfileDraft, string[]> = {
  name: ['馬名', 'name', 'horsename', 'horse_name', '競走馬名'],
  runningStyle: ['脚質', 'runningstyle', 'running_style', 'style'],
  moveType: ['進出・捲り', '進出捲り', 'movetype', 'move_type'],
  paceRecord: ['m以上先行好走', 'M以上先行好走'],
  paceControl: ['ペース調整'],
  startDash: ['スタートダッシュ', 'スタート', 'startdash', 'start_dash', 'dash'],
  horseType: ['タイプ', '型', 'horsetype', 'horse_type', 'type'],
  memo: ['メモ', '備考', 'memo', 'note', 'notes'],
};

function findColumnIndex(headers: string[], field: keyof HorseProfileDraft): number {
  const aliases = HEADER_ALIASES[field];
  return headers.findIndex((header) => aliases.includes(header));
}

function looksLikeHeaderRow(normalizedCells: string[]): boolean {
  const allKnown = new Set<string>([
    ...HEADER_ALIASES.name,
    ...HEADER_ALIASES.runningStyle,
    ...HEADER_ALIASES.startDash,
    ...HEADER_ALIASES.moveType,
    ...HEADER_ALIASES.paceRecord,
    ...HEADER_ALIASES.paceControl,
    ...HEADER_ALIASES.horseType,
    ...HEADER_ALIASES.memo,
  ]);
  const hitCount = normalizedCells.filter((c) => allKnown.has(c)).length;
  return hitCount >= 2;
}

export interface CsvParseResult {
  rows: CsvImportRow[];
  hasHeader: boolean;
  headerError: string | null;
}

const MAX_NAME_LENGTH = 80;
const MAX_FIELD_LENGTH = 80;
const MAX_MEMO_LENGTH = 2000;

export function parseHorsesCsv(csvText: string, existingHorses: HorseProfile[]): CsvParseResult {
  if (!csvText.trim()) {
    return {
      rows: [],
      hasHeader: false,
      headerError: 'CSVファイルが空です。データが含まれているファイルを選択してください。',
    };
  }

  const { rows: matrix, syntaxError } = parseCsvMatrix(csvText);
  if (syntaxError) {
    return {
      rows: [],
      hasHeader: false,
      headerError: syntaxError,
    };
  }

  if (matrix.length === 0) {
    return {
      rows: [],
      hasHeader: false,
      headerError: 'CSVファイルに読み込める行がありませんでした。',
    };
  }

  const firstRowNormalized = matrix[0].cells.map(normalizeHeader);
  const nameIdx = findColumnIndex(firstRowNormalized, 'name');
  const styleIdx = findColumnIndex(firstRowNormalized, 'runningStyle');
  const dashIdx = findColumnIndex(firstRowNormalized, 'startDash');
  const typeIdx = findColumnIndex(firstRowNormalized, 'horseType');
  const memoIdx = findColumnIndex(firstRowNormalized, 'memo');
  const moveIdx = findColumnIndex(firstRowNormalized, 'moveType');
  const paceIdx = findColumnIndex(firstRowNormalized, 'paceRecord');
  const ctrlIdx = findColumnIndex(firstRowNormalized, 'paceControl');

  const hasHeader = nameIdx !== -1;

  if (!hasHeader && looksLikeHeaderRow(firstRowNormalized)) {
    return {
      rows: [],
      hasHeader: true,
      headerError: 'ヘッダー行に「馬名」列が見つかりません。列名を確認してください。',
    };
  }

  if (!hasHeader && matrix[0].cells.length < 2) {
    return {
      rows: [],
      hasHeader: false,
      headerError: '列数が不足しています。「馬名,脚質,スタートダッシュ,タイプ,メモ」の形式のCSVファイルを選択してください。',
    };
  }

  const colMap = hasHeader
    ? { name: nameIdx, runningStyle: styleIdx, startDash: dashIdx, horseType: typeIdx, memo: memoIdx, moveType: moveIdx, paceRecord: paceIdx, paceControl: ctrlIdx }
    : { name: 0, runningStyle: 1, startDash: 2, horseType: 3, memo: 4, moveType: 5, paceRecord: 6, paceControl: 7 };

  const startIndex = hasHeader ? 1 : 0;
  if (startIndex >= matrix.length) {
    return {
      rows: [],
      hasHeader,
      headerError: 'ヘッダー行のみで、登録するデータ行がありませんでした。',
    };
  }

  const existingNames = new Set(existingHorses.map((h) => h.name.trim()));
  const seenInFile = new Set<string>();
  const parsedRows: CsvImportRow[] = [];

  for (let i = startIndex; i < matrix.length; i += 1) {
    const rawRow = matrix[i];
    const getVal = (idx: number) => (idx >= 0 && idx < rawRow.cells.length ? rawRow.cells[idx].trim() : '');
    const name = getVal(colMap.name);
    const split = splitStyle(getVal(colMap.runningStyle), getVal(colMap.moveType));
    const draft: HorseProfileDraft = {
      name,
      runningStyle: split.style,
      moveType: split.move,
      paceRecord: getVal(colMap.paceRecord),
      paceControl: getVal(colMap.paceControl),
      startDash: getVal(colMap.startDash),
      horseType: renameType(getVal(colMap.horseType)),
      memo: getVal(colMap.memo),
    };

    if (!name) {
      parsedRows.push({
        lineNumber: rawRow.lineNumber,
        draft,
        isDuplicate: false,
        duplicateSource: null,
        error: '馬名が空です',
      });
      continue;
    }

    if (name.length > MAX_NAME_LENGTH) {
      parsedRows.push({
        lineNumber: rawRow.lineNumber,
        draft,
        isDuplicate: false,
        duplicateSource: null,
        error: `馬名が長すぎます（${MAX_NAME_LENGTH}文字以内）`,
      });
      continue;
    }

    if (
      draft.runningStyle.length > MAX_FIELD_LENGTH ||
      draft.startDash.length > MAX_FIELD_LENGTH ||
      draft.horseType.length > MAX_FIELD_LENGTH
    ) {
      parsedRows.push({
        lineNumber: rawRow.lineNumber,
        draft,
        isDuplicate: false,
        duplicateSource: null,
        error: `脚質・スタートダッシュ・タイプは${MAX_FIELD_LENGTH}文字以内で入力してください`,
      });
      continue;
    }

    if (draft.memo.length > MAX_MEMO_LENGTH) {
      parsedRows.push({
        lineNumber: rawRow.lineNumber,
        draft,
        isDuplicate: false,
        duplicateSource: null,
        error: `メモが長すぎます（${MAX_MEMO_LENGTH}文字以内）`,
      });
      continue;
    }

    let duplicateSource: CsvDuplicateSource = null;
    if (existingNames.has(name)) {
      duplicateSource = 'existing';
    } else if (seenInFile.has(name)) {
      duplicateSource = 'inFile';
    }
    seenInFile.add(name);

    parsedRows.push({
      lineNumber: rawRow.lineNumber,
      draft,
      isDuplicate: duplicateSource !== null,
      duplicateSource,
    });
  }

  return {
    rows: parsedRows,
    hasHeader,
    headerError: null,
  };
}

/**
 * Single source of truth for preview counts AND actual CSV import execution.
 * Strictly avoids creating duplicate horse names.
 */
export function planCsvImport(
  rows: CsvImportRow[],
  existingHorses: HorseProfile[],
  policy: CsvDuplicatePolicy
): CsvImportPlan {
  const existingByName = new Map<string, HorseProfile>();
  for (const horse of existingHorses) {
    existingByName.set(horse.name.trim(), horse);
  }

  const newByName = new Map<string, HorseProfileDraft>();
  const overwriteByExistingId = new Map<string, HorseProfileDraft>();
  let skippedCount = 0;
  let errorCount = 0;
  let existingDuplicateCount = 0;
  let inFileDuplicateCount = 0;

  for (const row of rows) {
    if (row.error) {
      errorCount += 1;
      continue;
    }

    const name = row.draft.name.trim();
    if (!name) {
      errorCount += 1;
      continue;
    }

    const existing = existingByName.get(name);
    if (existing) {
      existingDuplicateCount += 1;
      if (policy === 'overwrite') {
        overwriteByExistingId.set(existing.id, { ...row.draft, name });
      } else {
        skippedCount += 1;
      }
      continue;
    }

    if (newByName.has(name)) {
      inFileDuplicateCount += 1;
      if (policy === 'overwrite') {
        newByName.set(name, { ...row.draft, name });
      } else {
        skippedCount += 1;
      }
      continue;
    }

    newByName.set(name, { ...row.draft, name });
  }

  return {
    newItems: Array.from(newByName.values()),
    overwriteItems: Array.from(overwriteByExistingId.entries()).map(([existingId, draft]) => ({
      existingId,
      draft,
    })),
    skippedCount,
    errorCount,
    inFileDuplicateCount,
    existingDuplicateCount,
  };
}
