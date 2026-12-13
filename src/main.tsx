import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { storage } from './storage'

// 화면 그리기 전에 테마 적용 (기본: 라이트)
document.documentElement.dataset.theme = storage.getTheme()
storage.cleanupOld()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
