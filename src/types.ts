/** 색 단계: 0 흰색(외움) · 1 노랑 · 2 주황 · 3 초록 · 4 빨강 (몇 번째 못 외웠는지) */
export type Level = 0 | 1 | 2 | 3 | 4;

export interface Word {
  id: string; // `${sheetId}:${row}` — 시트 안 위치로 구분
  key: string; // 소문자 단어
  term: string;
  raw: string; // 시트 칸에 적힌 원래 내용 (색칠할 때 확인용)
  fileMeaning?: string; // 시트에 적힌 뜻
  day: number;
  sheetId: string;
  row: number; // 1부터
  col: number; // 1부터
  level: Level;
  streak: number; // 색이 있을 때 연속으로 '안다'고 한 횟수 (2번이면 흰색)
}

export interface DaySheet {
  id: string; // 스프레드시트 ID
  day: number;
  name: string;
  words: Word[];
  loadedAt: number;
}

export type QuizMode = 'written' | 'choice';

/** 한 번에 하는 단위: Day 하나의 새 단어 또는 복습 */
export interface Stage {
  day: number;
  kind: 'new' | 'review';
}

/** 카드 넘기기 진행 상황 (새로고침해도 이어서 하도록 저장) */
export interface CardSession {
  title: string;
  ids: string[];
  index: number;
  known: string[];
  unknown: string[];
  history: { id: string; known: boolean; prevLevel: Level; prevStreak: number }[];
  practice: boolean; // 연습 모드: 시트 색을 바꾸지 않음
  stage?: Stage; // 지금 하는 Day (끝까지 넘기면 복습 횟수에 셈)
  next?: Stage[]; // 이 Day가 끝나면 이어서 할 Day들
}

/** Day 시트별 진행 기록 (시트 ID → 기록). 새 단어를 처음 끝낸 건 '학습', 그다음부터 복습으로 셈 */
export type Progress = Record<string, { learned: boolean; reviews: number }>;

export function meaningOf(w: Word): string {
  return w.fileMeaning || '';
}
