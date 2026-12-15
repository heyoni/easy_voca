import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppCtx } from '../App';
import { LEVEL_COLORS, LEVEL_LABEL, REQUIRED_STREAK } from '../colors';
import { IconCheck, IconChevron, IconUndo, IconX } from '../icons';
import { dateOfDay, dayNumber, formatDate, reviewDays } from '../schedule';
import { meaningOf, type CardSession, type Level, type Stage, type Word } from '../types';
import { shuffle } from '../util';

interface Props {
  ctx: AppCtx;
  startDate: string;
  session: CardSession | null;
  setSession: (s: CardSession | null) => void;
  goSheets: () => void;
  startSession: (s: CardSession) => void;
  endSession: () => void;
  planView: boolean; // 로고를 눌러 계획 화면을 보는 중
  resume: () => void;
}

export default function TodayTab({ ctx, startDate, session, setSession, startSession, endSession, goSheets, planView, resume }: Props) {
  const running = !!session && session.index < session.ids.length;
  if (session && !planView) {
    if (running) return <CardRunner ctx={ctx} session={session} setSession={setSession} endSession={endSession} />;
    return <Result ctx={ctx} session={session} startSession={startSession} endSession={endSession} />;
  }
  return (
    <Plan
      ctx={ctx}
      startDate={startDate}
      startSession={startSession}
      goSheets={goSheets}
      paused={running && session.index > 0 ? session : null} // 한 장도 안 넘겼으면 진행 중으로 안 봄
      resume={resume}
    />
  );
}

// ---------- Day 하나씩 진행 ----------

const stageTitle = (s: Stage) => `day${s.day} ${s.kind === 'new' ? '새 단어' : '복습'}`;

/** 새 단어는 전부, 복습은 색칠된(모르는) 단어만 */
const pickWords = (words: Word[], kind: Stage['kind']) => (kind === 'new' ? words : words.filter((w) => w.level > 0));

const stageWords = (ctx: AppCtx, s: Stage) => pickWords(ctx.sheets.find((x) => x.day === s.day)?.words ?? [], s.kind);

/** 첫 Day의 카드를 만들고 나머지는 next에 남김. 넘길 단어가 없는 Day는 건너뜀 */
async function makeSession(ctx: AppCtx, stages: Stage[]): Promise<CardSession | null> {
  for (let i = 0; i < stages.length; i++) {
    const stage = stages[i];
    const sheet = ctx.sheets.find((x) => x.day === stage.day);
    if (!sheet) continue;
    // 시트에서 직접 칠한 색까지 반영하려고 다시 읽음. 실패하면 저장된 내용으로
    const words = await ctx.loadSheet(sheet.id, stage.day).then(
      (fresh) => fresh.words,
      () => sheet.words,
    );
    const ids = shuffle(pickWords(words, stage.kind).map((w) => w.id));
    if (ids.length === 0) continue;
    return { title: stageTitle(stage), ids, index: 0, known: [], unknown: [], history: [], practice: false, stage, next: stages.slice(i + 1) };
  }
  return null;
}

// ---------- 오늘의 누적복습 계획 ----------

function Plan({
  ctx,
  startDate,
  startSession,
  goSheets,
  paused,
  resume,
}: Pick<Props, 'ctx' | 'startDate' | 'startSession' | 'goSheets' | 'resume'> & { paused: CardSession | null }) {
  const today = dayNumber(startDate);
  const [picked, setPicked] = useState<number | null>(null); // ‹ ›로 고른 DAY. 안 골랐으면 항상 오늘
  const viewDay = picked ?? Math.max(1, today);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // 하는 순서대로: 오래된 Day 복습부터, 오늘 새 단어는 마지막
  const stages: Stage[] = [
    ...reviewDays(viewDay).map((day) => ({ day, kind: 'review' as const })),
    { day: viewDay, kind: 'new' as const },
  ].sort((a, b) => a.day - b.day);
  const rows = stages.map((r) => ({ ...r, sheet: ctx.sheets.find((x) => x.day === r.day), words: stageWords(ctx, r) }));
  const total = rows.reduce((n, r) => n + r.words.length, 0);

  async function start(targets: Stage[]) {
    if (paused && !confirm(`하던 "${paused.title}" (${paused.index}/${paused.ids.length})을 그만두고 새로 시작할까요?`)) return;
    setLoading(true);
    setError('');
    const next = await makeSession(ctx, targets);
    setLoading(false);
    if (next) startSession(next);
    else setError('넘길 단어가 없어요.');
  }

  return (
    <section className="home">
      {paused && (
        <button className="resume" onClick={resume}>
          <span className="resume-text">
            <b>{paused.title} 진행 중</b>
            <span>
              {paused.index} / {paused.ids.length}
            </span>
          </span>
          <span className="resume-go">
            이어서 하기 <IconChevron size={16} />
          </span>
        </button>
      )}
      <div className="day-head">
        <button className="round-btn prev" aria-label="이전 DAY" onClick={() => setPicked(Math.max(1, viewDay - 1))} disabled={viewDay <= 1}>
          <IconChevron size={18} />
        </button>
        <div className="day-title">
          <span className="day-badge">{viewDay === today ? '오늘' : viewDay < today ? '지난 날' : '다가올 날'}</span>
          <h2>DAY {viewDay}</h2>
          <span className="muted">{formatDate(dateOfDay(startDate, viewDay))}</span>
        </div>
        <button className="round-btn" aria-label="다음 DAY" onClick={() => setPicked(viewDay + 1)}>
          <IconChevron size={18} />
        </button>
      </div>
      {viewDay !== today && today >= 1 && (
        <button className="link center-link" onClick={() => setPicked(null)}>
          오늘(DAY {today})로 돌아가기
        </button>
      )}

      <div className="plan">
        {rows.map((r) => (
          <button
            key={`${r.kind}-${r.day}`}
            className="plan-row"
            disabled={loading || r.words.length === 0}
            onClick={() => start([{ day: r.day, kind: r.kind }])}
          >
            <span className={r.kind === 'new' ? 'plan-kind new' : 'plan-kind'}>{r.kind === 'new' ? '새 단어' : '복습'}</span>
            <span className="plan-text">
              <b>day{r.day}</b>
              <span>
                {!r.sheet
                  ? '시트 없음'
                  : r.kind === 'new'
                    ? `전부 ${r.words.length}개`
                    : r.words.length
                      ? `모르는 단어 ${r.words.length}개`
                      : '모르는 단어 없음 🎉'}
                {r.sheet && ` · 복습 ${ctx.progress[r.sheet.id]?.reviews ?? 0}회`}
              </span>
            </span>
            {r.sheet && r.kind === 'review' && <LevelDots words={r.words} />}
            <span className="plan-count">{r.words.length}</span>
          </button>
        ))}
      </div>

      {rows.some((r) => !r.sheet) && (
        <p className="muted small-text center">
          빠진 Day 시트는{' '}
          <button className="link" onClick={goSheets}>
            시트 탭
          </button>
          에서 추가해 주세요.
        </p>
      )}
      {error && <p className="error">{error}</p>}

      {/* 하던 카드가 있으면 '이어서 하기'만. 처음부터 하려면 위의 Day 줄을 누름 */}
      {paused ? (
        loading && <p className="status">시트 불러오는 중…</p>
      ) : (
        <button className="primary big" disabled={loading || total === 0} onClick={() => start(stages)}>
          {loading ? '시트 불러오는 중…' : `DAY ${viewDay} 시작 · ${total}개`}
        </button>
      )}

    </section>
  );
}

function LevelDots({ words }: { words: Word[] }) {
  const counts = ([1, 2, 3, 4] as Level[]).map((l) => [l, words.filter((w) => w.level === l).length] as const);
  return (
    <span className="level-dots" aria-label={counts.map(([l, n]) => `${LEVEL_LABEL[l]} ${n}개`).join(', ')}>
      {counts
        .filter(([, n]) => n > 0)
        .map(([l, n]) => (
          <span key={l} className="level-dot" style={{ background: LEVEL_COLORS[l]! }}>
            {n}
          </span>
        ))}
    </span>
  );
}

// ---------- 결과 ----------

function Result({ ctx, session, startSession, endSession }: { ctx: AppCtx; session: CardSession; startSession: (s: CardSession) => void; endSession: () => void }) {
  const unknownWords = session.unknown.map((id) => ctx.byId.get(id)).filter((w): w is Word => !!w);
  const total = session.known.length + session.unknown.length;
  const pct = total ? Math.round((session.known.length / total) * 100) : 0;
  const [loading, setLoading] = useState(false);
  const upcoming = session.next?.find((st) => stageWords(ctx, st).length > 0);

  async function goNext() {
    setLoading(true);
    const next = await makeSession(ctx, session.next ?? []);
    setLoading(false);
    if (next) startSession(next);
    else endSession();
  }

  return (
    <section className="home">
      <div className="result-hero">
        <div className="ring" style={{ ['--pct' as string]: `${pct}%` }}>
          <span>{pct}%</span>
        </div>
        <h2 className="page-title center">{session.title} 끝!</h2>
        <p className="muted center">
          {total}개 중 {session.known.length}개를 알고 있어요
          {session.practice ? ' (연습이라 시트 색은 그대로예요)' : ''}
        </p>
      </div>
      <div className="score-row">
        <div className="score ok">
          <span>아는 단어</span>
          <b>{session.known.length}</b>
        </div>
        <div className="score no">
          <span>모르는 단어</span>
          <b>{session.unknown.length}</b>
        </div>
      </div>
      {unknownWords.length > 0 && (
        <div className="panel">
          <h3>모르는 단어</h3>
          <ul className="mini-list">
            {unknownWords.map((w) => (
              <li key={w.id}>
                <b>
                  <i className="swatch" style={{ background: LEVEL_COLORS[w.level] ?? 'transparent' }} />
                  {w.term} <span className="muted small-text">day{w.day}</span>
                </b>
                <span>{meaningOf(w) || '뜻 없음'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="bottom-actions">
        {upcoming && (
          <button className="primary big" disabled={loading} onClick={goNext}>
            {loading ? '시트 불러오는 중…' : `다음: ${stageTitle(upcoming)} 시작 · ${stageWords(ctx, upcoming).length}개`}
          </button>
        )}
        {unknownWords.length > 0 && (
          <button
            className={upcoming ? 'secondary big' : 'primary big'}
            onClick={() =>
              startSession({
                title: '모르는 단어 연습',
                ids: shuffle(unknownWords.map((w) => w.id)),
                index: 0,
                known: [],
                unknown: [],
                history: [],
                practice: true,
                next: session.next,
              })
            }
          >
            모르는 단어만 한 번 더 (연습 · 색 안 바뀜)
          </button>
        )}
        <button className="secondary big" onClick={endSession}>
          처음으로
        </button>
      </div>
    </section>
  );
}

// ---------- 카드 넘기기 ----------

function CardRunner({
  ctx,
  session,
  setSession,
  endSession,
}: {
  ctx: AppCtx;
  session: CardSession;
  setSession: (s: CardSession | null) => void;
  endSession: () => void;
}) {
  const id = session.ids[session.index];
  const word = ctx.byId.get(id);
  const nextWord = ctx.byId.get(session.ids[session.index + 1]);
  const flingRef = useRef<((dir: 'left' | 'right') => void) | null>(null);

  // 시트에서 지워진 단어는 건너뜀
  useEffect(() => {
    if (!word) setSession({ ...session, index: session.index + 1 });
  }, [word, session, setSession]);

  const answer = useCallback(
    (known: boolean) => {
      if (!word) return;
      const prev = session.practice ? { level: word.level, streak: word.streak ?? 0 } : ctx.mark(word, known);
      if (session.stage && !session.practice && session.index + 1 === session.ids.length) ctx.completeStage(session.stage);
      setSession({
        ...session,
        index: session.index + 1,
        known: known ? [...session.known, id] : session.known,
        unknown: known ? session.unknown : [...session.unknown, id],
        history: [...session.history, { id, known, prevLevel: prev.level, prevStreak: prev.streak }],
      });
    },
    [id, word, ctx, session, setSession],
  );

  const undo = useCallback(() => {
    const last = session.history[session.history.length - 1];
    if (!last) return;
    const w = ctx.byId.get(last.id);
    if (w && !session.practice && (w.level !== last.prevLevel || (w.streak ?? 0) !== (last.prevStreak ?? 0))) {
      ctx.setWordState(w, { level: last.prevLevel, streak: last.prevStreak ?? 0 });
    }
    setSession({
      ...session,
      index: session.index - 1,
      known: session.known.filter((x) => x !== last.id),
      unknown: session.unknown.filter((x) => x !== last.id),
      history: session.history.slice(0, -1),
    });
  }, [ctx, session, setSession]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Backspace' && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        undo();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo]);

  if (!word) return null;
  const total = session.ids.length;

  return (
    <section className="cards-screen">
      <div className="cards-top">
        <span className="top-left">
          <button className="round-btn" aria-label="그만하기" title="그만하기" onClick={() => confirm('그만할까요? 지금까지 표시한 색은 남아요.') && endSession()}>
            <IconX size={18} />
          </button>
          <button
            className="round-btn"
            onPointerDown={noFocus}
            onClick={undo}
            disabled={session.history.length === 0}
            aria-label="되돌리기"
            title="되돌리기 (Backspace)"
          >
            <IconUndo size={18} />
          </button>
        </span>
        <span className="counter">
          <b>{session.index + 1}</b> / {total}
        </span>
        <span className="tally">
          <span className="pill ok">
            <IconCheck size={14} />
            {session.known.length}
          </span>
          <span className="pill no">
            <IconX size={14} />
            {session.unknown.length}
          </span>
        </span>
      </div>
      <div className="progress">
        <div style={{ width: `${(session.index / total) * 100}%` }} />
      </div>

      <div className="stage">
        {nextWord && (
          <div className="swipe-card behind" aria-hidden>
            <div className="face front" />
          </div>
        )}
        <SwipeCard key={`${id}-${session.index}`} word={word} onAnswer={answer} flingRef={flingRef} />
      </div>

      <div className="card-buttons">
        <button className="answer-btn ok" onPointerDown={noFocus} onClick={() => flingRef.current?.('left')}>
          <IconCheck size={22} />
          아는 단어
        </button>
        <button className="answer-btn no" onPointerDown={noFocus} onClick={() => flingRef.current?.('right')}>
          <IconX size={22} />
          모르는 단어
        </button>
      </div>
      <p className="keys-help desktop-only">
        <kbd>Space</kbd> 뜻 보기 <kbd>←</kbd> 아는 단어 <kbd>→</kbd> 모르는 단어 <kbd>⌫</kbd> 되돌리기
        {session.practice && ' · 연습 모드 (시트 색 안 바뀜)'}
      </p>
    </section>
  );
}

const EXIT_MS = 220;

// 버튼을 눌러도 포커스가 남지 않게 (스페이스가 버튼을 다시 누르지 않도록)
const noFocus = (e: React.PointerEvent) => e.preventDefault();

interface SwipeProps {
  word: Word;
  onAnswer: (known: boolean) => void;
  flingRef: React.RefObject<((dir: 'left' | 'right') => void) | null>;
}

function SwipeCard({ word, onAnswer, flingRef }: SwipeProps) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [exit, setExit] = useState<'left' | 'right' | null>(null);
  const start = useRef<number | null>(null);
  const moved = useRef(false);

  const fling = useCallback(
    (dir: 'left' | 'right') => {
      if (exit) return;
      setExit(dir);
      setTimeout(() => onAnswer(dir === 'left'), EXIT_MS); // 왼쪽 = 아는 단어
    },
    [exit, onAnswer],
  );
  useEffect(() => {
    flingRef.current = fling;
  }, [fling, flingRef]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement) return;
      if (e.key === ' ') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        fling('left');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        fling('right');
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fling]);

  function end(e: React.PointerEvent<HTMLDivElement>) {
    if (start.current === null) return;
    start.current = null;
    setDragging(false);
    const threshold = Math.min(110, e.currentTarget.offsetWidth * 0.28);
    if (Math.abs(dx) > threshold) fling(dx < 0 ? 'left' : 'right');
    else {
      if (!moved.current) setFlipped((f) => !f); // 그냥 탭 = 뒤집기
      setDx(0);
    }
  }

  const offset = exit ? (exit === 'left' ? -1 : 1) * window.innerWidth * 1.2 : dx;
  const hint = exit ? (exit === 'left' ? -1 : 1) : Math.max(-1, Math.min(1, dx / 100));
  const meaning = meaningOf(word);
  const color = LEVEL_COLORS[word.level];

  return (
    <div
      className="swipe-card"
      role="button"
      tabIndex={-1}
      aria-label={flipped ? `${word.term}: ${meaning || '뜻 없음'}` : `${word.term}. 탭하면 뜻이 보여요`}
      style={{
        transform: `translateX(${offset}px) rotate(${offset / 18}deg)`,
        transition: dragging ? 'none' : `transform ${EXIT_MS}ms ease-out`,
      }}
      onPointerDown={(e) => {
        if (exit) return;
        start.current = e.clientX;
        moved.current = false;
        setDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (start.current === null) return;
        const d = e.clientX - start.current;
        if (Math.abs(d) > 8) moved.current = true;
        setDx(d);
      }}
      onPointerUp={end}
      onPointerCancel={() => {
        start.current = null;
        setDragging(false);
        setDx(0);
      }}
    >
      <div className={flipped ? 'card-inner flipped' : 'card-inner'}>
        <div className="face front">
          <span className="face-chip">
            {color && <i className="swatch" style={{ background: color }} />}
            day{word.day}
            {word.level > 0 && ` · ${LEVEL_LABEL[word.level]}`}
            {word.level > 0 && (word.streak ?? 0) > 0 && ` · 연속 ${word.streak}/${REQUIRED_STREAK}`}
          </span>
          <div className="card-term">{word.term}</div>
          <div className="face-hint">탭해서 뜻 보기</div>
        </div>
        <div className="face back">
          <div className="card-term small">{word.term}</div>
          <div className="divider" />
          <div className="card-meaning">{meaning || <span className="muted">뜻 없음 · 시트에 뜻을 적어 주세요</span>}</div>
        </div>
      </div>
      <div className="swipe-tint ok" style={{ opacity: Math.max(0, -hint) }}>
        <span className="swipe-badge">
          <IconCheck size={22} /> 아는 단어
        </span>
      </div>
      <div className="swipe-tint no" style={{ opacity: Math.max(0, hint) }}>
        <span className="swipe-badge">
          <IconX size={22} /> 모르는 단어
        </span>
      </div>
    </div>
  );
}
