// JRAの通過順位の表記（8=7,3-1,(4,5)…）を並びと位置にする。
// ,=少し差  -=差がある  ==大きく離れる  ()=横並び（先が内）
export function parsePassing(line: string, rightInside: boolean) {
  const text = line.replace(/[（]/g, '(').replace(/[）]/g, ')').replace(/[、，]/g, ',').replace(/\*/g, '');
  const groups: { nums: number[]; gap: number }[] = [];
  let gap = 0;
  for (const t of text.match(/\([^)]*\)|\d+|[=\-,]/g) ?? []) {
    if (t === ',') gap = Math.max(gap, 1);
    else if (t === '-') gap = 2;
    else if (t === '=') gap = 3.5;
    else {
      groups.push({ nums: (t.match(/\d+/g) ?? []).map(Number), gap: groups.length ? gap || 1 : 0 });
      gap = 0;
    }
  }
  const total = groups.reduce((s, g) => s + g.gap, 0);
  const unit = Math.min(9, 88 / Math.max(total, 1));
  let y = 6;
  return groups.flatMap((g, gi) => {
    y += g.gap * unit;
    const step = Math.min(22, 70 / Math.max(g.nums.length - 1, 1));
    return g.nums.map((num, i) => {
      const x = g.nums.length === 1 ? (gi % 2 ? 62 : 74) : 82 - i * step;
      return { num, x: rightInside ? x : 100 - x, y };
    });
  });
}
