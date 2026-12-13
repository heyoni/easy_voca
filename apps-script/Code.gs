/**
 * easy voca ↔ 구글 스프레드시트 연결용 Apps Script
 *
 * 설치: script.google.com → 새 프로젝트 → 이 코드 전체 붙여넣기 → 저장(💾)
 *   → 배포 → 새 배포 → 유형: 웹 앱
 *      - 다음 사용자 인증 정보로 실행: 나
 *      - 액세스 권한이 있는 사용자: 모든 사용자
 *   → 나오는 웹 앱 URL 을 easy voca 에 등록 (README 참고)
 *
 * 코드를 고친 뒤에는: 저장(💾) → 배포 → 배포 관리 → ✏️ 편집 → 버전 "새 버전" → 배포 (URL 그대로)
 *   ※ '새 배포'를 누르면 URL이 바뀌어요.
 *
 * 로그인
 *   - 처음 한 번 앱에서 아이디·비밀번호로 계정을 만들어요 (계정은 하나만, 그 뒤로는 만들 수 없음)
 *   - 비밀번호는 그대로 저장하지 않고 해시로 바꿔서 저장해요
 *   - 비밀번호를 5번 틀리면 10분 동안 로그인할 수 없어요
 *
 * 하는 일 (내 구글 계정 권한으로 실행됨)
 *   - ping     : 연결·버전 확인 (로그인 불필요)
 *   - register / login / logout
 *   - read     : 스프레드시트 첫 번째 탭의 값·배경색·메모 읽기
 *   - color    : 단어 칸 배경색 + easy voca 메모 줄 바꾸기 (칸 내용이 예상과 다르면 건너뜀)
 *   - getConfig / setConfig : 시트 목록·시작일 저장 (모든 기기가 같이 씀)
 */
const VERSION = 5;
const MARK = '[easy voca]';
const MAX_FAILS = 5;
const LOCK_SECONDS = 600;
const MAX_SESSIONS = 20;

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

function props() {
  return PropertiesService.getScriptProperties();
}

function readJson(key, fallback) {
  const v = props().getProperty(key);
  return v ? JSON.parse(v) : fallback;
}

function writeJson(key, value) {
  props().setProperty(key, JSON.stringify(value));
}

function hashPassword(password, salt) {
  let h = salt + ':' + password;
  for (let i = 0; i < 300; i++) {
    h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h, Utilities.Charset.UTF_8));
  }
  return h;
}

function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function newSession(id) {
  const token = Utilities.getUuid() + Utilities.getUuid();
  const sessions = readJson('sessions', {});
  sessions[token] = { user: id, at: Date.now() };
  // 오래된 세션 정리
  const keys = Object.keys(sessions).sort(function (a, b) {
    return sessions[b].at - sessions[a].at;
  });
  keys.slice(MAX_SESSIONS).forEach(function (k) {
    delete sessions[k];
  });
  writeJson('sessions', sessions);
  return token;
}

function sessionUser(token) {
  if (!token) return null;
  const s = readJson('sessions', {})[token];
  return s ? s.user : null;
}

function register(p) {
  return withLock(function () {
    const users = readJson('users', {});
    if (Object.keys(users).length > 0) return out({ ok: false, error: '이미 계정이 있어요. 로그인해 주세요.' });
    const id = String(p.id || '').trim();
    const pw = String(p.password || '');
    if (!/^[A-Za-z0-9_.-]{3,20}$/.test(id)) return out({ ok: false, error: '아이디는 영문·숫자 3~20자로 정해 주세요.' });
    if (pw.length < 6) return out({ ok: false, error: '비밀번호는 6자 이상으로 정해 주세요.' });
    const salt = Utilities.getUuid();
    users[id] = { salt: salt, hash: hashPassword(pw, salt) };
    writeJson('users', users);
    return out({ ok: true, session: newSession(id), user: id });
  });
}

function login(p) {
  const id = String(p.id || '').trim();
  const cache = CacheService.getScriptCache();
  const failKey = 'fail:' + id;
  const fails = Number(cache.get(failKey) || 0);
  if (fails >= MAX_FAILS) return out({ ok: false, error: '비밀번호를 여러 번 틀려서 10분 동안 로그인할 수 없어요.' });
  const user = readJson('users', {})[id];
  if (!user || hashPassword(String(p.password || ''), user.salt) !== user.hash) {
    cache.put(failKey, String(fails + 1), LOCK_SECONDS);
    return out({ ok: false, error: '아이디 또는 비밀번호가 맞지 않아요.' });
  }
  cache.remove(failKey);
  return withLock(function () {
    return out({ ok: true, session: newSession(id), user: id });
  });
}

function handle(p) {
  try {
    if (p.action === 'ping') {
      return out({ ok: true, version: VERSION, hasUsers: Object.keys(readJson('users', {})).length > 0 });
    }
    if (p.action === 'register') return register(p);
    if (p.action === 'login') return login(p);

    const user = sessionUser(p.session);
    if (!user) return out({ ok: false, code: 'AUTH', error: '로그인이 필요해요' });

    if (p.action === 'logout') {
      return withLock(function () {
        const sessions = readJson('sessions', {});
        delete sessions[p.session];
        writeJson('sessions', sessions);
        return out({ ok: true });
      });
    }
    if (p.action === 'getConfig') return out({ ok: true, config: readJson('config:' + user, null) });
    if (p.action === 'setConfig') {
      writeJson('config:' + user, p.config || {});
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
