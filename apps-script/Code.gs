/**
 * easy voca ↔ 구글 스프레드시트 연결용 Apps Script
 *
 * 설치: script.google.com → 새 프로젝트 → 이 코드 전체 붙여넣기
 *   1) 아래 TOKEN 을 나만 아는 비밀번호로 바꾸기
 *   2) 배포 → 새 배포 → 유형: 웹 앱
 *      - 다음 사용자 인증 정보로 실행: 나
 *      - 액세스 권한이 있는 사용자: 모든 사용자
 *   3) 나오는 웹 앱 URL 과 TOKEN 을 easy voca 설정에 입력
 *
 * 하는 일 (내 구글 계정 권한으로 실행됨)
 *   - read : 스프레드시트 첫 번째 탭의 값·배경색·메모 읽기
 *   - color: 단어 칸 배경색 + easy voca 메모 줄 바꾸기 (칸 내용이 예상과 다르면 건너뜀)
 *   - ping : 연결·버전 확인
 *   - getConfig / setConfig : 시트 목록·시작일을 저장해서 모든 기기가 같이 씀 (스크립트 속성에 저장)
 *
 * 코드를 고친 뒤에는: 저장(💾) → 배포 → 배포 관리 → ✏️ 편집 → 버전 "새 버전" → 배포 (URL 그대로)
 *   ※ '새 배포'를 누르면 URL이 바뀌어요. 그때는 새 URL을 앱 설정에 넣어야 해요.
 */
const TOKEN = '여기에-나만-아는-비밀번호';
const VERSION = 4;
const MARK = '[easy voca]';

function doPost(e) {
  let body = {};
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return out({ ok: false, error: '요청 형식이 올바르지 않아요' });
  }
  return handle(body);
}

function doGet() {
  return out({ ok: true, message: 'easy voca 연결 스크립트가 동작 중이에요' });
}

function handle(p) {
  try {
    if (!p.token || p.token !== TOKEN) return out({ ok: false, error: '비밀번호(TOKEN)가 맞지 않아요' });
    if (p.action === 'ping') return out({ ok: true, version: VERSION });
    if (p.action === 'getConfig') {
      const saved = PropertiesService.getScriptProperties().getProperty('config');
      return out({ ok: true, config: saved ? JSON.parse(saved) : null });
    }
    if (p.action === 'setConfig') {
      PropertiesService.getScriptProperties().setProperty('config', JSON.stringify(p.config || {}));
      return out({ ok: true });
    }
    if (!p.id) return out({ ok: false, error: '스프레드시트 ID가 없어요' });
    const ss = SpreadsheetApp.openById(p.id);
    const sheet = ss.getSheets()[0];

    if (p.action === 'read') {
      const range = sheet.getDataRange();
      return out({
        ok: true,
        name: ss.getName(),
        tab: sheet.getName(),
        values: range.getDisplayValues(),
        backgrounds: range.getBackgrounds(),
        notes: range.getNotes(),
        version: VERSION,
      });
    }

    if (p.action === 'color') {
      let skipped = 0;
      (p.cells || []).forEach(function (c) {
        const cell = sheet.getRange(c.row, c.col);
        if (String(cell.getDisplayValue()).trim() !== String(c.raw).trim()) {
          skipped++; // 시트가 바뀌어 다른 단어가 있으면 칠하지 않음
          return;
        }
        cell.setBackground(c.color || null);
        if (typeof c.note === 'string') cell.setNote(mergeNote(cell.getNote(), c.note));
      });
      return out({ ok: true, skipped: skipped });
    }

    return out({ ok: false, error: '알 수 없는 요청이에요' });
  } catch (err) {
    return out({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/** 내가 쓴 메모는 두고 easy voca 줄만 바꿈 (문구는 앱이 정해서 보냄, 빈 문자열이면 지움) */
function mergeNote(old, line) {
  const lines = String(old || '')
    .split('\n')
    .filter(function (l) {
      return l.indexOf(MARK) !== 0;
    });
  if (line) lines.push(MARK + ' ' + line);
  return lines.join('\n').trim();
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
