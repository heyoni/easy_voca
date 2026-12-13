import type { Level } from './types';

/** 시트에 칠하는 색 (구글 시트 기본 팔레트) */
export const LEVEL_COLORS: Record<Level, string | null> = {
  0: null, // 흰색(색 없음) = 외운 단어
  1: '#ffff00', // 노랑: 1번째 못 외움
  2: '#ff9900', // 주황: 2번째
  3: '#00ff00', // 초록: 3번째
  4: '#ff0000', // 빨강: 4번째 이상
};

export const LEVEL_LABEL: Record<Level, string> = {
  0: '외움',
  1: '1번 모름',
  2: '2번 모름',
  3: '3번 모름',
  4: '4번+ 모름',
};

export function nextLevel(l: Level): Level {
  return Math.min(4, l + 1) as Level;
}

/** 색 있는 단어는 연속 3번 알아야 흰색 */
export const REQUIRED_STREAK = 3;

export function nextState(level: Level, streak: number, known: boolean): { level: Level; streak: number } {
  if (!known) return { level: nextLevel(level), streak: 0 }; // 모르면 다음 색, 횟수 초기화
  if (level === 0) return { level: 0, streak: 0 };
  const s = streak + 1;
  return s >= REQUIRED_STREAK ? { level: 0, streak: 0 } : { level, streak: s };
}

/** 칸 메모의 "[easy voca] 연속 1/3" → 1 */
export function streakFromNote(note: string | undefined): number {
  const m = /\[easy voca\] 연속 (\d+)/.exec(note ?? '');
  return m ? Number(m[1]) : 0;
}

/** 시트 메모에 남길 문구 (빈 문자열 = 메모 줄 지움) */
export function streakNote(streak: number): string {
  return streak > 0 ? `연속 ${streak}/${REQUIRED_STREAK} — ${REQUIRED_STREAK - streak}번 더 알면 흰색` : '';
}

/** 칸 배경색 → 단계. 내가 직접 칠한 비슷한 색(진한/연한 노랑 등)도 색상으로 판별 */
export function levelFromColor(hex: string | undefined): Level {
  if (!hex) return 0;
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d < 0.08) return 0; // 흰색·회색·검정 = 색 없음
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h < 18 || h >= 330) return 4; // 빨강·분홍
  if (h < 42) return 2; // 주황
  if (h < 70) return 1; // 노랑
  if (h < 170) return 3; // 초록
  return 1; // 파랑·보라 등 다른 색: 일단 '모름'으로 봄
}
