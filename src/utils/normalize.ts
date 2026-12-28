/** 旧データの変換。脚質と進出・捲りを分け、旧タイプ名を現在の名前にする。 */
export function splitStyle(style: string, move = ''): { style: string; move: string } {
  const s = style.trim();
  if (s === '進出' || s === '捲り') return { style: '', move: move.trim() || s };
  return { style: s, move: move.trim() };
}

const TYPE_RENAMES: Record<string, string> = {
  '瞬発力型': '瞬発力',
  '瞬発力の運': 'ハマり待ち型',
};

export function renameType(type: string): string {
  const t = type.trim();
  return TYPE_RENAMES[t] ?? t;
}
