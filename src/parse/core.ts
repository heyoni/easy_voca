// 스프레드시트 값 → 단어 목록 (브라우저 API 없이 테스트 가능)
import { levelFromColor, streakFromNote } from '../colors';
import type { Word } from '../types';

const HANGUL = /[가-힣]/;
const LATIN = /[A-Za-z]/;
const HEADER = /^(word|words|english|vocab|voca|단어|영어|숙어)$/i;

function count(re: RegExp, s: string): number {
  return (s.match(new RegExp(re.source, 'g')) ?? []).length;
}

export function clean(s: unknown): string {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

/** 앞 번호 제거: "3. be required to" → "be required to", "(2) recruit" → "recruit" */
export function cleanTerm(s: string): string {
  return clean(s).replace(/^\(?\d+[.)]\s*/, '').trim();
}

export function termKey(term: string): string {
  return term.toLowerCase().replace(/\s+/g, ' ').trim();
}

function isTermLike(s: string): boolean {
  if (!LATIN.test(s)) return false;
  if (/^ex[_\s.:)]/i.test(s)) return false; // 예문
  return true;
}

/** 단어 열 = 영어가 가장 많은 열, 뜻 열 = (그 외) 한글이 가장 많은 열 */
export function detectColumns(rows: string[][]): { termCol: number; meaningCol: number } {
  const ncol = Math.max(0, ...rows.map((r) => r.length));
  const latin = new Array(ncol).fill(0);
  const hangul = new Array(ncol).fill(0);
  for (const r of rows) {
    r.forEach((c, i) => {
      if (count(LATIN, c) > count(HANGUL, c)) latin[i]++;
      if (HANGUL.test(c)) hangul[i]++;
    });
  }
  const termCol = latin.length && Math.max(...latin) > 0 ? latin.indexOf(Math.max(...latin)) : -1;
  let meaningCol = -1;
  hangul.forEach((n, i) => {
    if (i !== termCol && n > 0 && (meaningCol < 0 || n > hangul[meaningCol])) meaningCol = i;
  });
  return { termCol, meaningCol };
}

export function parseSheet(values: string[][], backgrounds: string[][], notes: string[][] | undefined, sheetId: string, day: number): Word[] {
  const rows = values.map((r) => r.map(clean));
  const { termCol, meaningCol } = detectColumns(rows);
  if (termCol < 0) return [];
  const words: Word[] = [];
  rows.forEach((r, i) => {
    const raw = values[i]?.[termCol] ?? '';
    const term = cleanTerm(raw);
    if (!isTermLike(term)) return;
    if (i === 0 && HEADER.test(term)) return;
    const meaning = meaningCol >= 0 ? r[meaningCol] : '';
    words.push({
      id: `${sheetId}:${i + 1}`,
      key: termKey(term),
      term,
      raw: String(raw),
      ...(meaning ? { fileMeaning: meaning } : {}),
      day,
      sheetId,
      row: i + 1,
      col: termCol + 1,
      level: levelFromColor(backgrounds[i]?.[termCol]),
      streak: streakFromNote(notes?.[i]?.[termCol]),
    });
  });
  return words;
}

/** 스프레드시트 링크 → ID */
export function sheetIdFromUrl(s: string): string | null {
  const m = /\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/.exec(s);
  if (m) return m[1];
  return /^[a-zA-Z0-9_-]{30,}$/.test(s.trim()) ? s.trim() : null;
}

/** 파일 이름 → Day 번호: "Day3", "day 12 토익", "3일차" */
export function dayFromName(name: string): number | null {
  const m = /day\s*0*(\d+)/i.exec(name) ?? /(\d+)/.exec(name);
  return m ? Number(m[1]) : null;
}
