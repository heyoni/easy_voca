import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LEVEL_COLORS, nextState, streakNote } from './colors';
import { IconBook, IconCards, IconGear, IconPencil } from './icons';
import { AuthError, getConfig, login, logout, pingScript, readSheet, SCRIPT_VERSION, setConfig, writeColors, type ColorWrite, type SheetApi } from './sheets';
import { parseSheet } from './parse/core';
import { storage, type Settings } from './storage';
import type { CardSession, DaySheet, Level, Progress, Stage, Word } from './types';
import { currentView, pushNav, type NavState, type Tab } from './nav';
import TodayTab from './tabs/TodayTab';
import SheetsTab from './tabs/SheetsTab';
import QuizTab from './tabs/QuizTab';
import SettingsTab from './tabs/SettingsTab';

const TABS: { id: Tab; label: string; Icon: (p: { size?: number }) => React.ReactNode }[] = [
  { id: 'today', label: '오늘', Icon: IconCards },
  { id: 'sheets', label: '시트', Icon: IconBook },
  { id: 'quiz', label: '퀴즈', Icon: IconPencil },
  { id: 'settings', label: '설정', Icon: IconGear },
];

export interface AppCtx {
  settings: Settings;
  api: SheetApi;
  sheets: DaySheet[];
  words: Word[];
  byId: Map<string, Word>;
  /** 시트를 다시 읽어 최신 색 반영 */
  loadSheet: (id: string, day?: number) => Promise<DaySheet>;
  /** 아는/모르는 단어 표시 → 시트 색·메모 변경. 바뀌기 전 상태를 돌려줌 */
  mark: (w: Word, known: boolean) => WordState;
  setWordState: (w: Word, st: WordState) => void;
  /** 시트 스크립트가 예전 코드인지 */
  scriptOutdated: boolean;
  progress: Progress;
  /** Day 하나를 끝까지 넘김 → 복습 횟수 기록 */
  completeStage: (stage: Stage) => void;
}

export type ShareStatus = { state: 'off' | 'ok' | 'error'; at?: number; error?: string };

export type ScriptStatus = { state: 'none' | 'checking' | 'ok' | 'outdated' | 'error'; version?: number; hasUsers?: boolean; error?: string };

export interface WordState {
  level: Level;
  streak: number;
}

/** 두 기기의 기록 합치기: 더 많이 한 쪽을 남김 */
function mergeProgress(a: Progress, b: Progress): Progress {
  const out = { ...a };
  for (const [id, r] of Object.entries(b)) {
    out[id] = { learned: r.learned || !!a[id]?.learned, reviews: Math.max(r.reviews, a[id]?.reviews ?? 0) };
  }
  return out;
}

export default function App() {
  const [tab, setTab] = useState<Tab>('today');
  const [settings, setSettingsState] = useState<Settings>(storage.getSettings);
  const [sheets, setSheets] = useState<DaySheet[]>(storage.getSheets);
  const [pending, setPending] = useState<ColorWrite[]>(storage.getPending);
  const [session, setSession] = useState<CardSession | null>(storage.getSession);
  const [planView, setPlanView] = useState(false); // 로고를 누르면 하던 카드는 두고 DAY 계획 화면
  const [syncError, setSyncError] = useState('');
  const [script, setScript] = useState<ScriptStatus>({ state: 'none' });
  const syncing = useRef(false);

  // 뒤로가기/앞으로가기 → 기록된 화면으로
  useEffect(() => {
    history.replaceState({ tab: 'today' } satisfies NavState, '', '#today');
    function onPop(e: PopStateEvent) {
      const nav = (e.state as NavState | null) ?? { tab: 'today' };
      setTab(nav.tab);
      setPlanView(nav.view !== 'cards');
    }
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  /** 탭 이동 (방문 기록에 남김) */
  function go(t: Tab, opts: { plan?: boolean } = {}) {
    if (t !== tab || opts.plan) pushNav({ tab: t });
    setTab(t);
    if (opts.plan) setPlanView(true);
  }

  useEffect(() => storage.setSettings(settings), [settings]);
  const [progress, setProgress] = useState<Progress>(storage.getProgress);
  useEffect(() => storage.setSheets(sheets), [sheets]);
  useEffect(() => storage.setProgress(progress), [progress]);
  useEffect(() => storage.setPending(pending), [pending]);
  useEffect(() => storage.setSession(session), [session]);

  const setSettings = (patch: Partial<Settings>) => setSettingsState((s) => ({ ...s, ...patch }));
  const api = useMemo(() => ({ url: settings.scriptUrl, session: settings.session }), [settings.scriptUrl, settings.session]);
  /** 세션이 풀리면 로그아웃 → 로그인 화면 */
  const onAuthError = useCallback((e: unknown) => {
    if (e instanceof AuthError) setSettingsState((s) => ({ ...s, session: '', user: '' }));
  }, []);

  const words = useMemo(() => sheets.flatMap((s) => s.words), [sheets]);
  const byId = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);

  const loadSheet = useCallback(
    async (id: string, day?: number) => {
      let data: Awaited<ReturnType<typeof readSheet>>;
      try {
        data = await readSheet(api, id);
      } catch (e) {
        onAuthError(e);
        throw e;
      }
      const prev = sheets.find((s) => s.id === id);
      const d = day ?? prev?.day ?? 0;
      if ((data.version ?? 0) < SCRIPT_VERSION) setScript({ state: 'outdated', version: data.version ?? 0 });
      // 아직 시트에 저장 안 된 변경은 유지
      const local = new Map(pending.filter((p) => p.sheetId === id).map((p) => [p.row, p]));
      const parsed = parseSheet(data.values, data.backgrounds, data.notes, id, d).map((w) => {
        const p = local.get(w.row);
        return p ? { ...w, level: p.level, streak: p.streak } : w;
      });
      const sheet: DaySheet = { id, day: d, name: data.name, words: parsed, loadedAt: Date.now() };
      setSheets((ss) => [...ss.filter((s) => s.id !== id), sheet].sort((a, b) => a.day - b.day));
      return sheet;
    },
    [api, sheets, pending, onAuthError],
  );

  const setWordState = useCallback((w: Word, { level, streak }: WordState) => {
    setSheets((ss) =>
      ss.map((s) =>
        s.id !== w.sheetId ? s : { ...s, words: s.words.map((x) => (x.id === w.id ? { ...x, level, streak } : x)) },
      ),
    );
    setPending((p) => [
      ...p.filter((x) => !(x.sheetId === w.sheetId && x.row === w.row)),
      { sheetId: w.sheetId, row: w.row, col: w.col, raw: w.raw, color: LEVEL_COLORS[level], level, streak },
    ]);
  }, []);

  const mark = useCallback(
    (w: Word, known: boolean) => {
      const cur = byId.get(w.id) ?? w;
      const prev = { level: cur.level, streak: cur.streak ?? 0 };
      const next = nextState(prev.level, prev.streak, known);
      if (next.level !== prev.level || next.streak !== prev.streak) setWordState(w, next);
      return prev;
    },
    [byId, setWordState],
  );

  // 색 변경을 모아서 시트에 저장 (0.8초 묶음)
  useEffect(() => {
    if (pending.length === 0 || syncing.current || !api.url || syncError) return; // 실패하면 '다시 시도'를 누를 때까지 멈춤
    const t = setTimeout(async () => {
      syncing.current = true;
      const batch = pending;
      const bySheet = new Map<string, ColorWrite[]>();
      for (const p of batch) bySheet.set(p.sheetId, [...(bySheet.get(p.sheetId) ?? []), p]);
      try {
        for (const [id, cells] of bySheet) {
          await writeColors(api, id, cells.map(({ row, col, raw, color, streak }) => ({ row, col, raw, color, note: streakNote(streak) })));
        }
        setPending((p) => p.filter((x) => !batch.includes(x)));
        setSyncError('');
      } catch (e) {
        onAuthError(e);
        setSyncError(e instanceof Error ? e.message : String(e));
      } finally {
        syncing.current = false;
      }
    }, 800);
    return () => clearTimeout(t);
  }, [pending, api, syncError, onAuthError]);

  // 연결·스크립트 버전 확인: '연결 확인' 버튼
  const checkScript = useCallback(async () => {
    if (!api.url) return;
    setScript({ state: 'checking' });
    try {
      const { version: v, hasUsers } = await pingScript(api);
      setScript({ state: v >= SCRIPT_VERSION ? 'ok' : 'outdated', version: v, hasUsers });
    } catch (e) {
      setScript({ state: 'error', error: e instanceof Error ? e.message : String(e) });
    }
  }, [api]);
  // 앱을 열 때 · URL/비밀번호를 바꿀 때 · 화면으로 돌아올 때: 연결 확인 + 공유 설정(시트 목록·시작일) 받아오기
  const [shareTick, setShareTick] = useState(0);
  const [share, setShare] = useState<ShareStatus>({ state: 'off' });
  const synced = useRef(false); // 받아오기 전에는 올리지 않음 (빈 휴대폰 상태로 덮어쓰기 방지)
  const loadSheetRef = useRef(loadSheet);
  useEffect(() => {
    loadSheetRef.current = loadSheet;
  });
  const pullRef = useRef<() => Promise<void>>(async () => undefined);
  useEffect(() => {
    if (!api.url) return;
    let cancelled = false;
    synced.current = false;
    async function pull() {
      let v = 0;
      try {
        const r = await pingScript(api);
        v = r.version;
        if (cancelled) return;
        setScript({ state: v >= SCRIPT_VERSION ? 'ok' : 'outdated', version: v, hasUsers: r.hasUsers });
      } catch (e) {
        if (!cancelled) setScript({ state: 'error', error: e instanceof Error ? e.message : String(e) });
        return;
      }
      if (v < SCRIPT_VERSION || !api.session) {
        setShare({ state: 'off' }); // 예전 스크립트이거나 로그인 전
        return;
      }
      try {
        const remote = await getConfig(api);
        if (cancelled) return;
        if (remote) {
          setProgress((p) => mergeProgress(p, remote.progress ?? {}));
          setSettingsState((s) => (s.startDate === remote.startDate ? s : { ...s, startDate: remote.startDate }));
          const ids = new Set(remote.sheets.map((x) => x.id));
          setSheets((ss) => ss.filter((s) => ids.has(s.id)));
          const have = new Set(storage.getSheets().map((s) => s.id));
          for (const x of remote.sheets) {
            if (cancelled) return;
            if (!have.has(x.id)) await loadSheetRef.current(x.id, x.day).catch(() => undefined);
          }
        }
        setShare({ state: 'ok', at: Date.now() });
        // 구글에 아직 공유 설정이 없으면: 시트가 있는 기기만 올림 (빈 휴대폰이 먼저 열려도 안전)
        if (!remote && storage.getSheets().length === 0) return;
        synced.current = true;
        if (!remote) setShareTick((n) => n + 1);
      } catch (e) {
        onAuthError(e);
        if (!cancelled) setShare({ state: 'error', error: e instanceof Error ? e.message : String(e) });
      }
    }
    pullRef.current = pull;
    pull();
    // 휴대폰에서 앱을 다시 볼 때마다 다른 기기의 변경을 받아옴 (15초에 한 번까지)
    let last = Date.now();
    function onVisible() {
      if (document.visibilityState !== 'visible' || Date.now() - last < 15_000) return;
      last = Date.now();
      pull();
    }
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [api, onAuthError]);

  // 시트 목록·시작일이 바뀌면 공유 설정에 올림
  const shareKey = JSON.stringify([settings.startDate, sheets.map((s) => [s.id, s.day]), progress]);
  useEffect(() => {
    if (!synced.current || script.state !== 'ok') return;
    const t = setTimeout(() => {
      const cfg = { startDate: settings.startDate, sheets: sheets.map((s) => ({ id: s.id, day: s.day })), progress, updatedAt: Date.now() };
      setConfig(api, cfg).then(
        () => setShare({ state: 'ok', at: Date.now() }),
        (e) => {
          onAuthError(e);
          setShare({ state: 'error', error: e instanceof Error ? e.message : String(e) });
        },
      );
    }, 1000);
    return () => clearTimeout(t);
    // shareKey가 실제 내용 변화를 나타냄
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareKey, shareTick, script.state, api]);
  const scriptStatus: ScriptStatus = api.url ? script : { state: 'none' };

  const scriptOutdated = scriptStatus.state === 'outdated';
  // 로그인 전이면 로그인 화면 (기기마다 처음 한 번, 이후 유지)
  const needsLogin = scriptStatus.state === 'ok' && !settings.session;
  const locked = needsLogin && tab !== 'settings';
  function completeStage(stage: Stage) {
    const id = sheets.find((s) => s.day === stage.day)?.id;
    if (!id) return;
    setProgress((p) => {
      const cur = p[id] ?? { learned: false, reviews: 0 };
      const isReview = stage.kind === 'review' || cur.learned;
      return { ...p, [id]: { learned: true, reviews: cur.reviews + (isReview ? 1 : 0) } };
    });
  }
  const ctx: AppCtx = { settings, api, sheets, words, byId, loadSheet, mark, setWordState, scriptOutdated, progress, completeStage };

  return (
    <div className={`app tab-${tab}${tab === 'today' && !planView && session && session.index < session.ids.length ? ' running' : ''}`}>
      <header className="header">
        <h1 className="logo">
          <button className="logo-btn" onClick={() => go('today', { plan: true })} aria-label="easy voca 메인으로">
            <span className="logo-mark">V</span>
            easy voca
          </button>
        </h1>
        <nav className="tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              className={tab === t.id ? 'tab active' : 'tab'}
              onClick={() => go(t.id)}
            >
              <span className="tab-icon">
                <t.Icon size={22} />
              </span>
              <span className="tab-label">{t.label}</span>
            </button>
          ))}
        </nav>
      </header>

      <main className="main">
        {/* 화면 위에 떠 있는 알림 — 다른 요소를 밀지 않음 */}
        {pending.length > 0 && (
          <div className={syncError ? 'toast error' : 'toast saving'} role="status">
            {syncError ? (
              <>
                색 저장 실패 ({pending.length})
                <button className="small" onClick={() => setSyncError('')}>
                  다시 시도
                </button>
              </>
            ) : (
              <>
                <span className="spinner" aria-hidden /> 시트에 저장 중
              </>
            )}
          </div>
        )}
        {scriptOutdated && settings.scriptUrl && tab !== 'settings' && (
          <div className="notice">
            Apps Script가 예전 코드라서 <b>기기 간 공유가 꺼져 있어요.</b>{' '}
            <button className="link" onClick={() => go('settings')}>
              설정
            </button>
            에서 방법을 확인해 주세요.
          </div>
        )}
        {!settings.scriptUrl && tab !== 'settings' && (
          <div className="notice">
            구글 시트를 쓰려면{' '}
            <button className="link" onClick={() => go('settings')}>
              설정
            </button>
            에서 시트 연결(Apps Script)을 먼저 해 주세요.
          </div>
        )}
        {locked ? (
          <Login
            api={api}
            create={!scriptStatus.hasUsers}
            onLoggedIn={(sessionId, user) => setSettings({ session: sessionId, user })}
          />
        ) : tab === 'today' && (
          <TodayTab
            ctx={ctx}
            startDate={settings.startDate}
            session={session}
            setSession={setSession}
            startSession={(s) => {
              // 카드 화면을 방문 기록에 남김 → 뒤로가기 시 DAY 계획 화면
              if (currentView() === 'cards') history.replaceState({ tab: 'today', view: 'cards' }, '', '#today/cards');
              else pushNav({ tab: 'today', view: 'cards' });
              setSession(s);
              setPlanView(false);
            }}
            endSession={() => {
              setSession(null);
              setPlanView(true);
              if (currentView() === 'cards') history.back();
            }}
            planView={planView}
            resume={() => {
              pushNav({ tab: 'today', view: 'cards' });
              setPlanView(false);
            }}
            goSheets={() => go('sheets')}
          />
        )}
        {!locked && tab === 'sheets' && (
<SheetsTab ctx={ctx} setSheets={setSheets} startDate={settings.startDate} />
        )}
        {!locked && tab === 'quiz' && <QuizTab ctx={ctx} startDate={settings.startDate} />}
        {tab === 'settings' && <SettingsTab settings={settings} setSettings={setSettings} script={scriptStatus} checkScript={checkScript} share={share} syncNow={() => pullRef.current()}
            onLogout={() => {
              logout(api);
              setSettings({ session: '', user: '' });
              go('today');
            }} />}
      </main>
    </div>
  );
}

/** 아이디·비밀번호 로그인 (계정이 없으면 처음 한 번 계정 만들기) — 로그인은 이 기기에 유지 */
function Login({ api, create, onLoggedIn }: { api: SheetApi; create: boolean; onLoggedIn: (session: string, user: string) => void }) {
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    setError('');
    if (create && pw !== pw2) return setError('비밀번호가 서로 달라요.');
    setBusy(true);
    try {
      const r = await login(api, id.trim(), pw, create);
      onLoggedIn(r.session, r.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="unlock">
      <div className="empty-mark">V</div>
      <h2>{create ? '계정 만들기' : '로그인'}</h2>
      <p className="muted">
        {create ? '처음 한 번만 만들면 돼요. 다른 기기에서는 이 아이디로 로그인해요.' : '한 번 로그인하면 이 기기에서는 계속 유지돼요.'}
      </p>
      <form
        className="login-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) submit();
        }}
      >
        <input value={id} onChange={(e) => setId(e.target.value)} placeholder="아이디" autoComplete="username" autoCapitalize="none" spellCheck={false} aria-label="아이디" />
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="비밀번호" autoComplete={create ? 'new-password' : 'current-password'} aria-label="비밀번호" />
        {create && (
          <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="비밀번호 확인" autoComplete="new-password" aria-label="비밀번호 확인" />
        )}
        <button className="primary big" disabled={busy || !id.trim() || !pw}>
          {busy ? '확인 중…' : create ? '계정 만들고 시작' : '로그인'}
        </button>
      </form>
      {error && <p className="error">{error}</p>}
    </section>
  );
}
