import { calculateFrameNumber } from '../constants/jra';
import type { HorseProfile, RaceEntry, RaceEntryMatchStatus } from '../types/racing';
import { generateId } from './id';

export interface ParsedHorseLine {
  lineNumber: number;
  horseNumber: number | null;
  horseName: string;
}

export interface ProfileMatchResult {
  status: RaceEntryMatchStatus;
  horse: HorseProfile | null;
}

const CIRCLED_NUMERALS: Record<string, number> = {
  '①': 1, '②': 2, '③': 3, '④': 4, '⑤': 5, '⑥': 6,
  '⑦': 7, '⑧': 8, '⑨': 9, '⑩': 10, '⑪': 11, '⑫': 12,
  '⑬': 13, '⑭': 14, '⑮': 15, '⑯': 16, '⑰': 17, '⑱': 18,
};

function toHalfWidthDigits(input: string): string {
  return input.replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}

/**
 * Normalizes whitespace only so horse name matching remains strictly exact
 * and never performs risky fuzzy/partial matching.
 */
export function normalizeHorseNameForMatch(name: string): string {
  return name.replace(/\u3000/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseSingleLine(rawLine: string, lineNumber: number): ParsedHorseLine | null {
  const trimmed = rawLine.trim();
  if (!trimmed) return null;

  // Handle leading circled numerals (e.g. "① サンプルホース")
  const firstChar = trimmed[0];
  if (firstChar && CIRCLED_NUMERALS[firstChar] !== undefined) {
    const rest = trimmed.slice(1).replace(/^[\s\t.:)）・]+/, '').trim();
    if (!rest) return null;
    return {
      lineNumber,
      horseNumber: CIRCLED_NUMERALS[firstChar],
      horseName: normalizeHorseNameForMatch(rest),
    };
  }

  const normalizedLeading = toHalfWidthDigits(trimmed);

  // Pattern 1: "枠番 馬番 馬名" (e.g. "1 2 サンプルホース" or tab-separated)
  const frameAndHorseMatch = normalizedLeading.match(
    /^([1-8])[\s\t]+([1-9]|1[0-8])[\s\t]+(.+)$/
  );
  if (frameAndHorseMatch) {
    const num = Number(frameAndHorseMatch[2]);
    const name = normalizeHorseNameForMatch(frameAndHorseMatch[3]);
    if (name) {
      return { lineNumber, horseNumber: num, horseName: name };
    }
  }

  // Pattern 2: "馬番 馬名" (e.g. "1 サンプルホース", "01\tサンプル", "1. サンプル", "1番 サンプル")
  const numberAndNameMatch = normalizedLeading.match(
    /^(0?[1-9]|1[0-8])(?:番|[\.\)\]:：・])?[\s\t]+(.+)$/
  );
  if (numberAndNameMatch) {
    const num = Number(numberAndNameMatch[1]);
    const name = normalizeHorseNameForMatch(numberAndNameMatch[2]);
    if (name && num >= 1 && num <= 18) {
      return { lineNumber, horseNumber: num, horseName: name };
    }
  }

  // Pattern 3: Plain horse name (1 horse per line)
  return {
    lineNumber,
    horseNumber: null,
    horseName: normalizeHorseNameForMatch(trimmed),
  };
}

/**
 * Parses multi-line pasted horse entry text.
 * Supports one horse name per line as well as leading horse number + name.
 */
export function parsePastedHorseEntries(rawText: string): ParsedHorseLine[] {
  const lines = rawText.split(/\r\n|\n|\r/);
  const result: ParsedHorseLine[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const parsed = parseSingleLine(lines[i], i + 1);
    if (parsed && parsed.horseName) {
      result.push(parsed);
    }
  }
  return result;
}

/**
 * Strictly matches a horse name against saved profiles.
 * - Exactly 1 match -> 'matched'
 * - 2+ identical-name profiles -> 'ambiguous' (never guesses!)
 * - 0 matches -> 'unregistered'
 */
export function matchHorseProfileExact(
  horseName: string,
  horses: HorseProfile[]
): ProfileMatchResult {
  const key = normalizeHorseNameForMatch(horseName);
  if (!key) {
    return { status: 'unregistered', horse: null };
  }

  const hits = horses.filter((horse) => normalizeHorseNameForMatch(horse.name) === key);
  if (hits.length === 1) {
    return { status: 'matched', horse: hits[0] };
  }
  if (hits.length > 1) {
    return { status: 'ambiguous', horse: null };
  }
  return { status: 'unregistered', horse: null };
}

/**
 * Resolves the effective match status for an existing stored entry,
 * staying compatible with entries saved before matchStatus was introduced.
 */
export function getEntryMatchStatus(entry: RaceEntry): RaceEntryMatchStatus {
  if (entry.matchStatus) return entry.matchStatus;
  if (entry.horseId) return 'matched';
  return 'unregistered';
}

/**
 * Creates a RaceEntry capturing a snapshot of the matched profile at registration time.
 * Later edits to HorseProfile will NOT mutate this snapshot.
 */
export function createRaceEntrySnapshot(
  horseNumber: number,
  fieldSize: number,
  horseName: string,
  match: ProfileMatchResult
): RaceEntry {
  const safeNum = Math.max(1, Math.min(18, Math.round(horseNumber)));
  const safeTotal = Math.max(safeNum, Math.min(18, Math.round(fieldSize)));

  if (match.status === 'matched' && match.horse) {
    return {
      id: generateId('entry'),
      horseId: match.horse.id,
      horseName: normalizeHorseNameForMatch(horseName),
      horseNumber: safeNum,
      frameNumber: calculateFrameNumber(safeNum, safeTotal),
      runningStyleSnapshot: match.horse.runningStyle,
      moveTypeSnapshot: match.horse.moveType,
      paceRecordSnapshot: match.horse.paceRecord,
      paceControlSnapshot: match.horse.paceControl,
      startDashSnapshot: match.horse.startDash,
      horseTypeSnapshot: match.horse.horseType,
      memoSnapshot: match.horse.memo,
      matchStatus: 'matched',
      note: '',
    };
  }

  return {
    id: generateId('entry'),
    horseId: null,
    horseName: normalizeHorseNameForMatch(horseName),
    horseNumber: safeNum,
    frameNumber: calculateFrameNumber(safeNum, safeTotal),
    runningStyleSnapshot: '',
    moveTypeSnapshot: '',
    paceRecordSnapshot: '',
    paceControlSnapshot: '',
    startDashSnapshot: '',
    horseTypeSnapshot: '',
    memoSnapshot: '',
    matchStatus: match.status,
    note: '',
  };
}

/**
 * Assigns sensible sequential horse numbers to entries missing an explicit number,
 * avoiding numbers already explicitly specified in the same batch.
 */
export function assignHorseNumbers(
  parsedLines: ParsedHorseLine[],
  existingEntries: RaceEntry[] = []
): Array<{ horseNumber: number; horseName: string }> {
  const used = new Set<number>();
  for (const e of existingEntries) {
    used.add(e.horseNumber);
  }
  for (const p of parsedLines) {
    if (p.horseNumber !== null && p.horseNumber >= 1 && p.horseNumber <= 18) {
      used.add(p.horseNumber);
    }
  }

  let nextCursor = 1;
  const pickNextFree = (): number => {
    while (nextCursor <= 18 && used.has(nextCursor)) {
      nextCursor += 1;
    }
    const assigned = Math.min(18, nextCursor);
    used.add(assigned);
    nextCursor += 1;
    return assigned;
  };

  return parsedLines.map((line) => ({
    horseNumber: line.horseNumber !== null ? line.horseNumber : pickNextFree(),
    horseName: line.horseName,
  }));
}
