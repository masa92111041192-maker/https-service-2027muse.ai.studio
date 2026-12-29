import type { RaceData, RaceEntry } from '../types/racing';

/**
 * 展開予想エンジン（基礎・本線1パターン）
 * 画面表示から分離した純粋関数群。入力は保存済みレースのスナップショットのみ。
 * 未登録・未確認の情報は推測で補完せず「未確認」として扱う。
 * ここで出す数値は順序付けのための内部スコアであり、実測値・確率ではない。
 */

export const ENGINE_VERSION = 'engine-v5';

export type FormationGroup = '逃げ候補' | '先行集団' | '中団' | '後方' | '未確認';

export interface EntryAssessment {
  entry: RaceEntry;
  /** スタートダッシュの相対評価。未設定・未知ラベルは null（未確認） */
  startDashScore: number | null;
  startDashLabel: string;
  /** 脚質の前付け傾向。未設定・未知ラベルは null（未確認） */
  styleScore: number | null;
  styleLabel: string;
  /** 序盤位置の内部スコア（大きいほど前）。材料不足は null */
  earlyScore: number | null;
  group: FormationGroup;
  isEscapeCandidate: boolean;
  moveType: '進出' | '捲り' | null;
  unknownFields: string[];
}

export interface PaceAssessment {
  /** S/M/H の基礎判定。材料不足は「未確認」 */
  label: 'S' | 'M' | 'H' | '未確認';
  reasons: string[];
  competitionRisk: '高' | '中' | '低' | '未確認';
}

export interface DeploymentPrediction {
  raceId: string;
  assessments: EntryAssessment[];
  escapeCandidates: EntryAssessment[];
  formation: Record<FormationGroup, EntryAssessment[]>;
  pace: PaceAssessment;
  moveCandidates: { advance: EntryAssessment[]; makuri: EntryAssessment[] };
  unknownCount: number;
  notes: string[];
}

const START_DASH_SCORES: Record<string, number> = {
  '速い': 5,
  '二の足ある': 4,
  'やや速い': 4,
  '普通': 3,
  'やや遅い': 2,
  '遅い': 1,
  '出遅れ': 0,
};

const STYLE_SCORES: Record<string, number> = {
  '逃げ': 5,
  '先行': 4,
  '差し': 2,
  '追込': 1,
};

function scoreOf(map: Record<string, number>, label: string): number | null {
  const key = label.trim();
  if (key in map) return map[key];
  // 複合ラベル（例: 先行差し、差し追込、普通二の足ある）は含まれる語の平均で評価する
  const found = Object.keys(map).filter((k) => key.includes(k));
  // 「二の足ある」が「ある」等と重ならないよう長い語を優先し、部分重複を除く
  const picked: string[] = [];
  for (const k of found.sort((a, b) => b.length - a.length)) {
    if (!picked.some((p) => p.includes(k))) picked.push(k);
  }
  if (picked.length === 0) return null;
  return picked.reduce((sum, k) => sum + map[k], 0) / picked.length;
}

function styleIncludes(label: string, style: string): boolean {
  // 「逃げ先行」のように区切りがなくても、逃げは逃げとして扱う
  if (style === '逃げ') return label.includes('逃げ');
  return label.split(/[・/／、,\s]+/).some((part) => part === style) || label.trim() === style;
}

export function assessEntry(entry: RaceEntry): EntryAssessment {
  const startDashScore = scoreOf(START_DASH_SCORES, entry.startDashSnapshot);
  const styleScore = scoreOf(STYLE_SCORES, entry.runningStyleSnapshot);
  const unknownFields: string[] = [];
  if (startDashScore === null) unknownFields.push('スタートダッシュ未確認');
  if (styleScore === null) unknownFields.push('脚質未確認');

  // 序盤位置は脚質を主、スタートダッシュを従として順序付けする。
  // どちらか欠ける場合は欠けた分を補完せず、ある材料だけで並べる。
  let earlyScore: number | null = null;
  if (styleScore !== null && startDashScore !== null) {
    earlyScore = styleScore * 2 + startDashScore;
  } else if (styleScore !== null) {
    earlyScore = styleScore * 2;
  } else if (startDashScore !== null) {
    earlyScore = startDashScore;
  }

  const style = entry.runningStyleSnapshot.trim();
  const move = (entry.moveTypeSnapshot ?? '').trim();
  const moveType = move === '進出' ? '進出' : move === '捲り' ? '捲り' : null;

  return {
    entry,
    startDashScore,
    startDashLabel: entry.startDashSnapshot.trim() || '未確認',
    styleScore,
    styleLabel: style || '未確認',
    earlyScore,
    group: '未確認',
    isEscapeCandidate: false,
    moveType,
    unknownFields,
  };
}

export function extractEscapeCandidates(assessments: EntryAssessment[]): EntryAssessment[] {
  // 脚質「逃げ」を最優先。いなければ先行かつスタート速い馬を候補に挙げるが、
  // 1頭に確定させず候補として複数返す。材料がなければ空（未確認）。
  const nige = assessments.filter((a) => styleIncludes(a.styleLabel, '逃げ'));
  if (nige.length > 0) return nige;
  return assessments.filter(
    (a) => styleIncludes(a.styleLabel, '先行') && (a.startDashScore ?? 0) >= 4,
  );
}

export function buildFormation(
  assessments: EntryAssessment[],
  escapeCandidates: EntryAssessment[],
): Record<FormationGroup, EntryAssessment[]> {
  const escapeIds = new Set(escapeCandidates.map((a) => a.entry.id));
  const formation: Record<FormationGroup, EntryAssessment[]> = {
    '逃げ候補': [],
    '先行集団': [],
    '中団': [],
    '後方': [],
    '未確認': [],
  };
  for (const a of assessments) {
    if (escapeIds.has(a.entry.id)) {
      a.group = '逃げ候補';
      a.isEscapeCandidate = true;
    } else if (a.styleScore === null) {
      // 脚質未確認・カスタム脚質はスタートだけで分類しない。
      a.group = '未確認';
    } else if (a.styleScore >= 3.5) {
      // 先行（複合ラベル含む）。スタート未確認でも先行集団。極端に遅い場合のみ中団。
      a.group = a.startDashScore !== null && a.startDashScore <= 1 ? '中団' : '先行集団';
    } else if (a.styleScore >= 2) {
      // 差し〜先行差し・差し追込などの中間
      a.group = a.startDashScore !== null && a.startDashScore <= 1 ? '後方' : '中団';
    } else if (a.styleScore >= 1) {
      a.group = '後方';
    } else if (a.earlyScore === null) {
      a.group = '未確認';
    } else if (a.earlyScore >= 10) {
      a.group = '先行集団';
    } else if (a.earlyScore >= 6) {
      a.group = '中団';
    } else {
      a.group = '後方';
    }
    formation[a.group].push(a);
  }
  for (const key of Object.keys(formation) as FormationGroup[]) {
    formation[key].sort((x, y) => (y.earlyScore ?? -1) - (x.earlyScore ?? -1));
  }
  return formation;
}

export function assessPace(
  assessments: EntryAssessment[],
  escapeCandidates: EntryAssessment[],
): PaceAssessment {
  const reasons: string[] = [];
  const known = assessments.filter((a) => a.styleScore !== null);
  const trueEscape = assessments.filter((a) => styleIncludes(a.styleLabel, '逃げ'));
  const front = assessments.filter((a) => (a.styleScore ?? 0) >= 3.5 && !styleIncludes(a.styleLabel, '逃げ'));
  const frontCount = front.length;
  const fastFront = front.filter((a) => (a.startDashScore ?? 0) >= 4);
  const unknownStartFront = front.filter((a) => a.startDashScore === null).length;
  const escapeSlow = trueEscape.length > 0 && trueEscape.every(
    (a) => a.startDashScore !== null && a.startDashScore <= 2,
  );

  reasons.push(`逃げ候補 ${escapeCandidates.length}頭（脚質「逃げ」${trueEscape.length}頭）`);
  reasons.push(`先行馬 ${frontCount}頭`);
  reasons.push(
    `先行馬からの圧力：スタート速い先行馬 ${fastFront.length}頭` +
    (unknownStartFront > 0 ? `、スタート未確認の先行馬 ${unknownStartFront}頭` : '') +
    (escapeSlow ? '、逃げ馬のスタートは遅め' : ''),
  );

  if (known.length === 0) {
    reasons.push('脚質データが未確認のため判定できません');
    return { label: '未確認', reasons, competitionRisk: '未確認' };
  }

  // 競り合いの可能性（暫定ロジック。実レース未検証）
  let points = 0;
  if (trueEscape.length >= 2) points += 2;
  if (frontCount >= 5) points += 2;
  else if (frontCount >= 3) points += 1;
  if (fastFront.length >= 3) points += 2;
  else if (fastFront.length === 2) points += 1;
  if (escapeSlow && fastFront.length >= 1) points += 1;
  const competitionRisk: PaceAssessment['competitionRisk'] =
    points >= 3 ? '高' : points >= 1 ? '中' : '低';
  reasons.push(`競り合いの可能性 ${competitionRisk}（暫定判定）`);

  // 逃げ候補ゼロ、または代替候補のみの場合はSと同一視せず未確認。
  if (trueEscape.length === 0) {
    reasons.push(
      escapeCandidates.length > 0
        ? '脚質「逃げ」の馬がおらず代替候補のみのため、ペースは未確認'
        : '逃げ候補がゼロのため、ペースは未確認',
    );
    return { label: '未確認', reasons, competitionRisk };
  }

  let label: PaceAssessment['label'] = 'M';
  // 先行頭数だけでHに確定しない。逃げ複数か、速い先行馬の圧力が要る。
  if (competitionRisk === '高' && (trueEscape.length >= 2 || fastFront.length >= 2)) {
    label = 'H';
  } else if (trueEscape.length === 1 && frontCount <= 2 && competitionRisk === '低') {
    label = 'S';
  }
  // 単騎逃げ・息入れ・中盤ペース（暫定ロジック。実レース未検証）
  const solo = trueEscape.length === 1;
  const soloChance = !solo ? '低' : fastFront.length === 0 ? '高' : '中';
  const leader = solo ? trueEscape[0].entry : null;
  const control = leader?.paceControlSnapshot?.trim() ?? '';
  // 捲る馬と、先行勢の進出だけを数える（後方からの進出は数えない）
  const pressedByMove = assessments.some(
    (a) =>
      !styleIncludes(a.styleLabel, '逃げ') &&
      (a.moveType === '捲り' || (a.moveType === '進出' && (a.styleScore ?? 0) >= 3.5)),
  );

  let breath: '高' | '中' | '低' | '未確認' = '未確認';
  if (competitionRisk === '高') breath = '低';
  else if (control === '落とせる') breath = competitionRisk === '低' ? '高' : '中';
  else if (control === '一定速度') breath = competitionRisk === '低' ? '中' : '低';
  // 捲る馬か、先行勢に進出する馬がいれば一段下げる
  if (pressedByMove && breath !== '未確認') breath = breath === '高' ? '中' : '低';

  const hasMakuri = assessments.some((a) => a.moveType === '捲り');
  const middle = hasMakuri ? '加速' : breath === '未確認' ? '未確認' : breath === '高' ? '緩む' : '維持';

  if (label === 'S' && control === '一定速度') {
    label = 'M';
    reasons.push('単騎でも逃げ馬が一定速度型のため、SではなくM');
  }

  reasons.push(`単騎逃げ可能性 ${soloChance}`, `息入れ ${breath}`, `中盤ペース ${middle}`);
  for (const a of trueEscape) {
    const record = a.entry.paceRecordSnapshot.trim() || '未確認';
    reasons.push(`${a.entry.horseName}：M以上を先行して好走した実績 ${record}`);
  }
  reasons.push(`最終判定 ${label}（暫定ロジック、実レース未検証）`);
  return { label, reasons, competitionRisk };
}

export function predictDeployment(race: RaceData): DeploymentPrediction {
  const assessments = race.entries.map(assessEntry);
  const escapeCandidates = extractEscapeCandidates(assessments);
  const formation = buildFormation(assessments, escapeCandidates);
  const pace = assessPace(assessments, escapeCandidates);
  const notes: string[] = [];
  if (escapeCandidates.length === 0) notes.push('逃げ候補は未確認（脚質データ不足）');
  if (escapeCandidates.length >= 2) notes.push('逃げ候補が複数いるため、逃げ馬は1頭に確定していません');
  const unknownCount = assessments.filter((a) => a.unknownFields.length > 0).length;
  if (unknownCount > 0) notes.push(`未確認項目のある馬 ${unknownCount}頭（推測で補完していません）`);
  notes.push('進出・捲りの開始タイミングは現段階では未確定（候補の抽出のみ）');
  return {
    raceId: race.id,
    assessments,
    escapeCandidates,
    formation,
    pace,
    moveCandidates: {
      advance: assessments.filter((a) => a.moveType === '進出'),
      makuri: assessments.filter((a) => a.moveType === '捲り'),
    },
    unknownCount,
    notes,
  };
}
