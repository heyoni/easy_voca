import { useState } from 'react';
import scriptCode from '../../apps-script/Code.gs?raw';
import type { ScriptStatus, ShareStatus } from '../App';
import { SCRIPT_VERSION } from '../sheets';
import { formatDate, todayStr } from '../schedule';
import { storage, type Settings } from '../storage';

interface Props {
  settings: Settings;
  setSettings: (patch: Partial<Settings>) => void;
  script: ScriptStatus;
  checkScript: () => void;
  share: ShareStatus;
  syncNow: () => void;
  onLogout: () => void;
}

function StatusLine({ script }: { script: ScriptStatus }) {
  switch (script.state) {
    case 'checking':
      return <p className="conn">확인 중…</p>;
    case 'ok':
      return <p className="conn ok">● 연결됨 (스크립트 버전 {script.version})</p>;
    case 'outdated':
      return (
        <p className="conn warn">
          ● 연결은 됐지만 예전 코드예요 (버전 {script.version || 1} → {SCRIPT_VERSION} 필요). 아래 "코드 바꾸기"를 따라 해 주세요.
        </p>
      );
    case 'error':
      return <p className="conn no">● 연결 실패: {script.error}</p>;
    default:
      return <p className="conn">아직 연결 안 됨</p>;
  }
}

export default function SettingsTab({ settings, setSettings, script, checkScript, share, syncNow, onLogout }: Props) {
  const [url, setUrl] = useState(settings.scriptUrl);
  const [saved, setSaved] = useState('');
  const [copied, setCopied] = useState(false);
  const [theme, setTheme] = useState(storage.getTheme);

  function changeTheme(t: 'light' | 'dark') {
    setTheme(t);
    storage.setTheme(t);
    document.documentElement.dataset.theme = t;
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(scriptCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="stack">
      {settings.session && (
        <div className="card">
          <h2>계정</h2>
          <div className="row">
            <span>
              <b>{settings.user || '로그인됨'}</b> <span className="muted">으로 로그인되어 있어요</span>
            </span>
            <div className="spacer" />
            <button className="small secondary" onClick={() => confirm('이 기기에서 로그아웃할까요?') && onLogout()}>
              로그아웃
            </button>
          </div>
        </div>
      )}

      <div className="card">
        <h2>구글 시트 연결</h2>
        <div className="row">
          <StatusLine script={script} />
          <div className="spacer" />
          <button className="small secondary" onClick={checkScript} disabled={script.state === 'checking'}>
            연결 확인
          </button>
        </div>
        <div className="row">
          <p className={share.state === 'ok' ? 'conn ok' : share.state === 'error' ? 'conn no' : 'conn warn'}>
            {share.state === 'ok'
              ? `● 기기 간 공유 켜짐${share.at ? ` (${new Date(share.at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })} 맞춤)` : ''}`
              : share.state === 'error'
                ? `● 기기 간 공유 실패: ${share.error}`
                : script.state === 'outdated'
                  ? '● 기기 간 공유 꺼짐 — 아래 "코드 바꾸기"를 해 주세요'
                  : '● 기기 간 공유 꺼짐 — 로그인하면 켜져요'}
          </p>
          <div className="spacer" />
          <button className="small secondary" onClick={syncNow} disabled={share.state === 'off'}>
            지금 맞추기
          </button>
        </div>
        <h3>처음 연결할 때</h3>
        <ol className="steps">
          <li>
            <a href="https://script.google.com/home/projects/create" target="_blank" rel="noreferrer">
              script.google.com
            </a>
            에서 새 프로젝트를 만들어요.
          </li>
          <li>
            아래 코드를 복사해서 전부 붙여넣고 <b>저장(💾)</b>해요.
            <div className="actions">
              <button className="small secondary" onClick={copyCode}>
                {copied ? '복사했어요' : '코드 복사'}
              </button>
            </div>
          </li>
          <li>
            <b>배포 → 새 배포</b> → 유형 <b>웹 앱</b>, 실행: <b>나</b>, 액세스: <b>모든 사용자</b> → 배포 (처음엔 권한 허용 창이
            떠요)
          </li>
          <li>나온 웹 앱 URL을 아래에 넣고 저장해요. 그다음 앱에서 아이디·비밀번호로 계정을 만들어요.</li>
        </ol>
        <h3>코드 바꾸기 (예전 코드라고 나올 때)</h3>
        <ol className="steps">
          <li>
            위 <b>코드 복사</b> → Apps Script에 <b>전부 덮어쓰기</b>
          </li>
          <li>
            <b>저장(💾)</b> 꼭 누르기
          </li>
          <li>
            <b>배포 → 배포 관리</b> → 연필(✏️) 편집 → 버전에서 <b>새 버전</b> 선택 → 배포
          </li>
          <li>
            여기서 <b>연결 확인</b> 누르기 → "연결됨"이 나오면 끝
          </li>
        </ol>
        <p className="muted small-text">
          ※ "새 배포"를 누르면 URL이 바뀌어요. 그 경우엔 새 URL을 아래에 넣고 저장해야 해요.
        </p>
        <label className="field">
          <span>웹 앱 URL</span>
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://script.google.com/macros/s/…/exec" spellCheck={false} />
        </label>
        <div className="actions">
          <button
            className="primary"
            onClick={() => {
              setSettings({ scriptUrl: url.trim() });
              setSaved('sheet');
            }}
          >
            저장
          </button>
          {saved === 'sheet' && <span className="muted">저장했어요.</span>}
        </div>
        <p className="muted small-text">URL만으로는 아무것도 할 수 없고, 아이디·비밀번호로 로그인해야 시트에 접근할 수 있어요.</p>
      </div>

      <div className="card">
        <h2>누적복습 시작일</h2>
        <div className="row">
          <input
            className="date-input"
            type="date"
            value={settings.startDate}
            max={todayStr()}
            onChange={(e) => e.target.value && setSettings({ startDate: e.target.value })}
            aria-label="누적복습 시작일"
          />
          <span className="muted">{formatDate(settings.startDate)}이 DAY 1이에요</span>
        </div>
      </div>

      <div className="card">
        <h2>화면</h2>
        <div className="segmented" role="radiogroup" aria-label="화면 모드">
          <button role="radio" aria-checked={theme === 'light'} className={theme === 'light' ? 'active' : ''} onClick={() => changeTheme('light')}>
            라이트
          </button>
          <button role="radio" aria-checked={theme === 'dark'} className={theme === 'dark' ? 'active' : ''} onClick={() => changeTheme('dark')}>
            다크
          </button>
        </div>
      </div>
    </section>
  );
}
