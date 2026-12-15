// 브라우저 localStorage 저장 (이 기기/브라우저에만 남음)
import type { ColorWrite } from './sheets';
import type { CardSession, DaySheet, Progress } from './types';
import { clean } from './parse/core';
import { todayStr } from './schedule';

const P = 'easy_voca.';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(P + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(P + key, JSON.stringify(value));
  } catch {
    // 시크릿 모드 등에서 저장이 막혀도 앱은 계속 동작
  }
}

export interface Settings {
  scriptUrl: string;
  session: string; // 로그인 세션 (이 기기에 저장)
  user: string; // 로그인한 아이디
  startDate: string; // 누적복습 시작일 (DAY1)
}

export const storage = {
  getSettings: (): Settings => {
    const saved = read<Partial<Settings>>('settings', {});
    // URL은 빌드에 넣어 둔 값(VITE_SCRIPT_URL)을 기본값으로 → 기기마다 입력할 필요 없음
    return {
      scriptUrl: saved.scriptUrl || import.meta.env.VITE_SCRIPT_URL || '',
      session: saved.session || '',
      user: saved.user || '',
      startDate: saved.startDate || todayStr(),
    };
  },
  /** 예전 버전이 저장한 Claude API 키·AI 결과 등 지우기 */
  cleanupOld: () => {
    for (const k of ['apiKey', 'ai', 'words', 'stats', 'wrong', 'session']) {
      try {
        localStorage.removeItem(P + k);
      } catch {
        // 무시
      }
    }
  },
  setSettings: (s: Settings) => write('settings', s),
  // 예전 버전이 앞 번호를 빼고 저장한 단어도 시트에 적힌 그대로 되돌림
  getSheets: () =>
    read<DaySheet[]>('sheets', []).map((s) => ({ ...s, words: s.words.map((w) => ({ ...w, term: clean(w.raw) })) })),
  setSheets: (s: DaySheet[]) => write('sheets', s),
  getProgress: () => read<Progress>('progress', {}),
  setProgress: (p: Progress) => write('progress', p),
  getPending: () => read<ColorWrite[]>('pending', []),
  setPending: (p: ColorWrite[]) => write('pending', p),
  getSession: () => {
    const s = read<CardSession | null>('session2', null);
    // 예전 버전에서 여러 Day를 섞어 만든 카드는 버림 (지금은 Day 하나씩만 함)
    const mixed = !!s && !s.practice && new Set(s.ids.map((id) => id.split(':')[0])).size > 1;
    return mixed ? null : s;
  },
  setSession: (s: CardSession | null) => write('session2', s),
  getTheme: (): 'light' | 'dark' => (read<string>('theme', 'light') === 'dark' ? 'dark' : 'light'),
  setTheme: (t: 'light' | 'dark') => write('theme', t),
};
