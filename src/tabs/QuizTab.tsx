import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppCtx } from '../App';
import { currentView, pushNav } from '../nav';
import { dayNumber, reviewDays } from '../schedule';
import { meaningOf, type QuizMode, type Word } from '../types';
import { shuffle } from '../util';

interface Props {
  ctx: AppCtx;
  startDate: string;
}

interface Result {
  word: Word;
  correct: boolean;
  answer?: string;
  feedback?: string;
}

type Scope = 'today' | 'unknown' | 'all';

const MODES:{ id: QuizMode; label: string; desc: string }[] = [
  { id: 'written', label: '뜻 쓰기', desc: '뜻을 써 보고 정답과 비교해 직접 채점' },
  { id: 'choice', label: '객관식', desc: '4개 보기 중 고르기' },
];

export default function QuizTab({ ctx, startDate }: Props) {
  const words = ctx.words;
  const [mode, setMode] = useState<QuizMode>('choice');
  const [scope, setScope] = useState<Scope>('today');
  // 틀리면 시트 색 한 단계 올림, 맞히면 흰색
  const record = (id: string, correct: boolean) => {
    const w = ctx.byId.get(id);
    if (w) ctx.mark(w, correct);
  };
  const today = dayNumber(startDate);
  const todayWords = words.filter(
    (w) => w.day === today || (reviewDays(today).includes(w.day) && w.level > 0),
  );
  const unknownWords = words.filter((w) => w.level > 0);
  const [questions, setQuestions] = useState<Word[] | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);

  const { pool, skipped } = (() => {
    let base: Word[];
    if (scope === 'today') base = todayWords;
    else if (scope === 'unknown') base = unknownWords;
    else base = words;
    // 정답과 비교하려면 뜻이 있어야 함
    const usable = base.filter((w) => meaningOf(w));
    return { pool: usable, skipped: base.length - usable.length };
  })();

  const tooFewForChoice = mode === 'choice' && words.filter((w) => meaningOf(w)).length < 4;

  // 뒤로가기 → 퀴즈 설정 화면
  useEffect(() => {
    function onPop() {
      if (currentView() !== 'run') {
        setQuestions(null);
        setResults(null);
      }
    }
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function start() {
    // 항상 범위 안의 단어 전부 출제
    pushNav({ tab: 'quiz', view: 'run' });
    setResults(null);
    setQuestions(shuffle(pool));
  }

  /** 설정 화면으로 (방문 기록도 한 칸 뒤로) */
  function backToSetup() {
    setQuestions(null);
    setResults(null);
    if (currentView() === 'run') history.back();
  }

  function finish(rs: Result[]) {
    setQuestions(null);
    setResults(rs);
  }

  if (questions) {
    return (
      <Runner
        mode={mode}
        questions={questions}
        allWords={words}
        record={record}
        onFinish={finish}
        onQuit={backToSetup}
      />
    );
  }

  if (results) {
    const wrongOnes = results.filter((r) => !r.correct);
    const score = results.length - wrongOnes.length;
    return (
      <section className="card">
        <h2>
          결과: {score} / {results.length}
        </h2>
        <div className="progress">
          <div style={{ width: `${(score / Math.max(1, results.length)) * 100}%` }} />
        </div>
        {wrongOnes.length > 0 ? (
          <>
            <h3>틀린 단어</h3>
            <ul className="result-list">
              {wrongOnes.map((r) => (
                <li key={r.word.id}>
                  <b>{r.word.term}</b> — {meaningOf(r.word)}
                  {r.answer !== undefined && <div className="muted">내 답: {r.answer || '(빈칸)'}</div>}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>전부 맞았어요! 🎉</p>
        )}
        <div className="actions">
          {wrongOnes.length > 0 && (
            <button
              className="primary"
              onClick={() => {
                setResults(null);
                setQuestions(shuffle(wrongOnes.map((r) => r.word)));
              }}
            >
              틀린 것만 다시
            </button>
          )}
          <button onClick={backToSetup}>처음으로</button>
        </div>
      </section>
    );
  }

  return (
    <section className="card">
      <h2>퀴즈 설정</h2>
      {words.length === 0 ? (
        <p className="muted">먼저 시트 탭에서 Day 시트를 추가해 주세요.</p>
      ) : (
        <>
          <div className="field-group">
          <span className="field-label">방식</span>
          <div className="mode-grid">
            {MODES.map((m) => (
              <button
                key={m.id}
                className={mode === m.id ? 'mode active' : 'mode'}
                onClick={() => setMode(m.id)}
              >
                <b>{m.label}</b>
                <span>{m.desc}</span>
              </button>
            ))}
          </div>
          </div>

          <div className="field-group">
            <span className="field-label">범위</span>
            <div className="mode-grid scopes" role="radiogroup" aria-label="범위">
              {(
                [
                  { id: 'today', label: `오늘 DAY ${today}`, desc: '누적복습 대상', n: todayWords.length },
                  { id: 'unknown', label: '색칠된 단어', desc: '모르는 단어 전부', n: unknownWords.length },
                  { id: 'all', label: '전체 단어', desc: '모든 Day', n: words.length },
                ] as const
              ).map((o) => (
                <button
                  key={o.id}
                  role="radio"
                  aria-checked={scope === o.id}
                  className={scope === o.id ? 'mode active' : 'mode'}
                  onClick={() => setScope(o.id)}
                >
                  <b>
                    {o.label} <span className="mode-count">{o.n}</span>
                  </b>
                  <span>{o.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {tooFewForChoice && <p className="error">객관식은 뜻이 있는 단어가 4개 이상 필요해요.</p>}
          {skipped > 0 && (
            <p className="error">
              뜻이 없는 단어 {skipped}개가 빠져요. 시트에 뜻을 적으면 전부 풀 수 있어요.
            </p>
          )}

          <button
            className="primary big"
            disabled={pool.length === 0 || tooFewForChoice}
            onClick={start}
          >
            시작 (전부 {pool.length}문제)
          </button>
        </>
      )}
    </section>
  );
}

// ---------- 문제 풀기 ----------

interface RunnerProps {
  mode: QuizMode;
  questions: Word[];
  allWords: Word[];
  record: (id: string, correct: boolean) => void;
  onFinish: (rs: Result[]) => void;
  onQuit: () => void;
}

function Runner({ mode, questions, allWords, record, onFinish, onQuit }: RunnerProps) {
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const [pending, setPending] = useState<Result | null>(null); // 현재 문제 결과 (다음 누르기 전)
  const word = questions[index];

  function next(r: Result | null = pending) {
    if (!r) return;
    record(r.word.id, r.correct);
    const rs = [...results, r];
    setPending(null);
    if (index + 1 >= questions.length) onFinish(rs);
    else {
      setResults(rs);
      setIndex(index + 1);
    }
  }

  return (
    <section className="card quiz">
      <div className="quiz-top">
        <span className="muted">
          {index + 1} / {questions.length}
        </span>
        <button className="ghost small" onClick={onQuit}>
          그만하기
        </button>
      </div>
      <div className="progress">
        <div style={{ width: `${(index / questions.length) * 100}%` }} />
      </div>
      <div className="question">{word.term}</div>

      {mode === 'written' && (
        <Written key={word.id} word={word} next={next} />
      )}
      {mode === 'choice' && (
        <Choice key={word.id} word={word} allWords={allWords} pending={pending} setPending={setPending} next={next} />
      )}
    </section>
  );
}

interface StepProps {
  word: Word;
  pending: Result | null;
  setPending: (r: Result | null) => void;
  next: (r?: Result | null) => void;
}

function Written({ word, next }: { word: Word; next: (r: Result) => void }) {
  const [answer, setAnswer] = useState('');
  const [revealed, setRevealed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), []);

  const a = answer.trim();
  return (
    <>
      <form
        className="answer-form"
        onSubmit={(e) => {
          e.preventDefault();
          setRevealed(true);
        }}
      >
        <input
          ref={inputRef}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="뜻을 입력하세요"
          disabled={revealed}
          aria-label="뜻 입력"
        />
        {!revealed && (
          <>
            <button className="primary">정답 보기</button>
            <button type="button" className="ghost" onClick={() => next({ word, correct: false, answer: '' })}>
              모르겠음
            </button>
          </>
        )}
      </form>
      {revealed && (
        <div className="verdict compare">
          <p>
            <span className="muted">내 답</span> {a || '(빈칸)'}
          </p>
          <p>
            <span className="muted">정답</span> <b>{meaningOf(word)}</b>
          </p>
          <div className="actions">
            <button className="no-choice" onClick={() => next({ word, correct: false, answer: a })}>
              틀렸어요
            </button>
            <button className="ok-choice" autoFocus onClick={() => next({ word, correct: true, answer: a })}>
              맞았어요
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function Choice({ word, allWords, pending, setPending, next }: StepProps & { allWords: Word[] }) {
  const options = useMemo(() => {
    const correct = meaningOf(word);
    const others = shuffle(
      [...new Set(allWords.filter((w) => w.id !== word.id).map(meaningOf).filter((m) => m && m !== correct))],
    ).slice(0, 3);
    return shuffle([correct, ...others]);
  }, [word, allWords]);
  const [picked, setPicked] = useState<string | null>(null);
  const correct = meaningOf(word);

  function pick(o: string) {
    if (pending) return;
    setPicked(o);
    setPending({ word, correct: o === correct, answer: o });
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const n = Number(e.key);
      if (!pending && n >= 1 && n <= options.length) pick(options[n - 1]);
      else if (pending && e.key === 'Enter') next();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <>
      <div className="options">
        {options.map((o, i) => {
          let cls = 'option';
          if (pending && o === correct) cls += ' ok';
          else if (pending && o === picked) cls += ' no';
          return (
            <button key={o} className={cls} onClick={() => pick(o)} disabled={!!pending}>
              <span className="num">{i + 1}</span> {o}
            </button>
          );
        })}
      </div>
      {pending && (
        <div className="actions">
          <button className="primary" onClick={() => next()} autoFocus>
            다음
          </button>
        </div>
      )}
    </>
  );
}
