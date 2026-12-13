import { useState } from 'react';
import type { AppCtx } from '../App';
import { LEVEL_COLORS, LEVEL_LABEL } from '../colors';
import { IconChevron, IconTrash } from '../icons';
import { dayFromName, sheetIdFromUrl } from '../parse/core';
import { dayNumber } from '../schedule';
import { readSheet } from '../sheets';
import { meaningOf, type DaySheet, type Level } from '../types';

interface Props {
  ctx: AppCtx;
  setSheets: React.Dispatch<React.SetStateAction<DaySheet[]>>;
  startDate: string;
}

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function SheetsTab({ ctx, setSheets, startDate }: Props) {
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const today = dayNumber(startDate);

  async function add() {
    setError('');
    const id = sheetIdFromUrl(link);
    if (!id) {
      setError('구글 스프레드시트 링크를 붙여넣어 주세요. (docs.google.com/spreadsheets/d/…)');
      return;
    }
    setBusy('시트 읽는 중…');
    try {
      const data = await readSheet(ctx.api, id);
      let day = dayFromName(data.name);
      if (day === null) {
        const input = prompt(`"${data.name}" 은(는) 몇 DAY인가요? 숫자만 입력해 주세요.`);
        day = input ? Number(input) : NaN;
        if (!Number.isInteger(day) || day < 1) throw new Error('DAY 번호를 알 수 없어서 추가하지 않았어요.');
      }
      const other = ctx.sheets.find((s) => s.day === day && s.id !== id);
      if (other && !confirm(`DAY ${day}에는 이미 "${other.name}"이(가) 있어요. 바꿀까요?`)) return;
      if (other) setSheets((ss) => ss.filter((s) => s.id !== other.id));
      const sheet = await ctx.loadSheet(id, day);
      setLink('');
      if (sheet.words.length === 0) setError(`"${sheet.name}"에서 영어 단어를 찾지 못했어요. 첫 번째 탭에 단어가 있는지 확인해 주세요.`);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy('');
    }
  }

  async function refresh(s: DaySheet) {
    setError('');
    setBusy(`day${s.day} 새로 읽는 중…`);
    try {
      await ctx.loadSheet(s.id, s.day);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="stack">
      <div className="card">
        <h2>Day 시트 추가</h2>
        <p className="muted small-text">
          스프레드시트 링크를 붙여넣으면 파일 이름에서 DAY 번호를 찾아요 (예: "Day3"). 첫 번째 탭의 단어를 읽고, 단어 칸에
          칠한 색으로 모르는 단어를 구분해요.
        </p>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) add();
          }}
        >
          <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" aria-label="스프레드시트 링크" />
          <button className="primary" disabled={!!busy || !link.trim()}>
            추가
          </button>
        </form>
      </div>

      {busy && <p className="status">{busy}</p>}
      {error && <p className="error">{error}</p>}

      {ctx.sheets.length > 0 && (
        <ul className="sheet-list">
          {ctx.sheets.map((s) => {
            const words = s.words.map((w) => ctx.byId.get(w.id) ?? w);
            const counts = ([1, 2, 3, 4] as Level[]).map((l) => [l, words.filter((w) => w.level === l).length] as const);
            const noMeaning = words.filter((w) => !meaningOf(w)).length;
            const isOpen = open === s.id;
            return (
              <li key={s.id} className="sheet-item">
                <div className="sheet-head">
                  <span className={s.day === today ? 'day-num today' : 'day-num'}>{s.day}</span>
                  <button className="sheet-title" onClick={() => setOpen(isOpen ? null : s.id)} aria-expanded={isOpen}>
                    <b>{s.name}</b>
                    <span className="sheet-meta">
                      <span className="muted small-text">
                        단어 {words.length}개{noMeaning > 0 && ` · 뜻 없음 ${noMeaning}`}
                      </span>
                      <span className="level-dots">
                        {counts
                          .filter(([, n]) => n > 0)
                          .map(([l, n]) => (
                            <span key={l} className="level-dot" style={{ background: LEVEL_COLORS[l]! }} title={`${LEVEL_LABEL[l]} ${n}개`}>
                              {n}
                            </span>
                          ))}
                      </span>
                    </span>
                  </button>
                  <span className={isOpen ? 'chev open' : 'chev'}>
                    <IconChevron size={18} />
                  </span>
                </div>
                {isOpen && (
                  <div className="sheet-body">
                    <div className="actions">
                      <a className="btn secondary small" href={`https://docs.google.com/spreadsheets/d/${s.id}/edit`} target="_blank" rel="noreferrer">
                        시트 열기
                      </a>
                      <button className="small secondary" disabled={!!busy} onClick={() => refresh(s)}>
                        새로 읽기
                      </button>
                      <div className="spacer" />
                      <button
                        className="icon danger"
                        aria-label={`${s.name} 빼기`}
                        title="앱에서 빼기 (시트는 그대로)"
                        onClick={() => confirm(`"${s.name}"을(를) 앱에서 뺄까요? 구글 시트는 지워지지 않아요.`) && setSheets((ss) => ss.filter((x) => x.id !== s.id))}
                      >
                        <IconTrash size={16} />
                      </button>
                    </div>
                    <ul className="word-list flat">
                      {words.map((w) => (
                        <li key={w.id} className="word-row">
                          <i className="swatch big" style={{ background: LEVEL_COLORS[w.level] ?? 'transparent' }} title={LEVEL_LABEL[w.level]} />
                          <div className="word-main">
                            <div className="term">{w.term}</div>
                            <div className="meaning">
                              {w.fileMeaning || <span className="muted">뜻 없음</span>}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
