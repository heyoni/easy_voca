// 누적복습 일정: DAY n 에는 새 단어 day n + 1·3·6·13·29일 전 Day 복습
export const REVIEW_OFFSETS = [1, 3, 6, 13, 29];

export function todayStr(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toLocalDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** 시작일이 DAY1. 오늘이 DAY 몇인지 */
export function dayNumber(start: string, today = todayStr()): number {
  const ms = toLocalDate(today).getTime() - toLocalDate(start).getTime();
  return Math.round(ms / 86_400_000) + 1;
}

/** DAY n 의 날짜 */
export function dateOfDay(start: string, day: number): string {
  const d = toLocalDate(start);
  d.setDate(d.getDate() + day - 1);
  return todayStr(d);
}

export function reviewDays(day: number): number[] {
  return REVIEW_OFFSETS.map((o) => day - o).filter((d) => d >= 1);
}

export function formatDate(s: string): string {
  const d = toLocalDate(s);
  const w = '일월화수목금토'[d.getDay()];
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${w})`;
}
