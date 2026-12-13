// 브라우저 localStorage 저장 (이 기기/브라우저에만 남음)
import type { ColorWrite } from './sheets';
import type { CardSession, DaySheet } from './types';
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
  token: string;
  startDate: string; // 누적복습 시작일 (DAY1)
}

export const storage = {
  getSettings: (): Settings => {
    const saved = read<Partial<Settings>>('settings', {});
    // URL은 빌드에 넣어 둔 값(VITE_SCRIPT_URL)을 기본값으로 → 기기마다 입력할 필요 없음
    // 비밀번호는 배포본에 절대 넣지 않음: .env.local 의 VITE_SCRIPT_TOKEN 은 개발 서버에서만 사용
    const devToken = import.meta.env.DEV ? (import.meta.env.VITE_SCRIPT_TOKEN ?? '') : '';
    return {
      scriptUrl: saved.scriptUrl || import.meta.env.VITE_SCRIPT_URL || '',
      token: saved.token || devToken,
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
  getSheets: () => read<DaySheet[]>('sheets', []),
  setSheets: (s: DaySheet[]) => write('sheets', s),
  getPending: () => read<ColorWrite[]>('pending', []),
  setPending: (p: ColorWrite[]) => write('pending', p),
  getSession: () => read<CardSession | null>('session2', null),
  setSession: (s: CardSession | null) => write('session2', s),
  getTheme: (): 'light' | 'dark' => (read<string>('theme', 'light') === 'dark' ? 'dark' : 'light'),
  setTheme: (t: 'light' | 'dark') => write('theme', t),
};
