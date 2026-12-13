import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { storage } from './storage'

// 화면 그리기 전에 테마 적용 (기본: 라이트)
// 주소 끝에 ?reset 을 붙여 열면 이 기기에 저장된 easy voca 기록을 모두 지우고 새로 시작
if (new URLSearchParams(location.search).has('reset')) {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('easy_voca.'))
      .forEach((k) => localStorage.removeItem(k))
  } catch {
    // 무시
  }
  location.replace(location.pathname)
}

document.documentElement.dataset.theme = storage.getTheme()
storage.cleanupOld()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
