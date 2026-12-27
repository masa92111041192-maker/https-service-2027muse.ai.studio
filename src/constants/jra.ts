import type { CourseLayout, TrackDirection, TurfCondition } from '../types/racing';

export interface JraVenueInfo {
  name: string;
  defaultDirection: TrackDirection;
  note: string;
}

export const JRA_VENUES: JraVenueInfo[] = [
  { name: '札幌', defaultDirection: '右', note: '平坦・洋芝・大回り気味' },
  { name: '函館', defaultDirection: '右', note: '洋芝・小回り・直線短' },
  { name: '福島', defaultDirection: '右', note: '小回り・起伏あり' },
  { name: '新潟', defaultDirection: '左', note: '直線長・外回り/内回り/千直' },
  { name: '東京', defaultDirection: '左', note: '直線長・大回り・高低差' },
  { name: '中山', defaultDirection: '右', note: '小回り・急坂・内回り/外回り' },
  { name: '中京', defaultDirection: '左', note: '直線急坂・スパイラルカーブ' },
  { name: '京都', defaultDirection: '右', note: '3〜4コーナー坂・平坦直線' },
  { name: '阪神', defaultDirection: '右', note: '外回り直線長・急坂' },
  { name: '小倉', defaultDirection: '右', note: '小回り・平坦直線' },
];

export const COMMON_TURF_DISTANCES = [
  1000, 1200, 1400, 1500, 1600, 1800, 2000, 2200, 2400, 2500, 2600, 3000, 3200, 3400, 3600,
] as const;

export const TURF_CONDITIONS: TurfCondition[] = ['良', '稍重', '重', '不良'];

export const TRACK_DIRECTIONS: TrackDirection[] = ['右', '左', '直線'];

export const COURSE_LAYOUTS: CourseLayout[] = ['標準', '内', '外', 'A', 'B', 'C', 'D'];

export const WEATHER_OPTIONS = ['晴', '曇', '小雨', '雨', '雪'] as const;

/** Standard JRA 8-frame bracket colors (text color paired explicitly). */
export const FRAME_STYLES: Record<number, { bg: string; text: string; border: string; label: string }> = {
  1: { bg: '#FFFFFF', text: '#1A221E', border: '#CBD2CC', label: '1枠 白' },
  2: { bg: '#222724', text: '#FFFFFF', border: '#222724', label: '2枠 黒' },
  3: { bg: '#C6362C', text: '#FFFFFF', border: '#C6362C', label: '3枠 赤' },
  4: { bg: '#245FA6', text: '#FFFFFF', border: '#245FA6', label: '4枠 青' },
  5: { bg: '#E3B829', text: '#1A221E', border: '#C99F14', label: '5枠 黄' },
  6: { bg: '#2A7A49', text: '#FFFFFF', border: '#2A7A49', label: '6枠 緑' },
  7: { bg: '#D66B22', text: '#FFFFFF', border: '#D66B22', label: '7枠 橙' },
  8: { bg: '#D97296', text: '#FFFFFF', border: '#D97296', label: '8枠 桃' },
};

/** Compute default JRA frame number (1-8) from horse number and field size. */
export function calculateFrameNumber(horseNumber: number, fieldSize: number): number {
  const safeTotal = Math.max(1, Math.min(18, fieldSize));
  const safeNum = Math.max(1, Math.min(safeTotal, horseNumber));
  if (safeTotal <= 8) return safeNum;
  const doubleFrames = safeTotal - 8;
  const singleFrames = 8 - doubleFrames;
  if (safeNum <= singleFrames) return safeNum;
  return singleFrames + Math.ceil((safeNum - singleFrames) / 2);
}
