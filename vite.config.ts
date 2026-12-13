import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // 상대 경로: GitHub Pages(https://<계정>.github.io/easy_voca/)와 로컬 모두에서 동작
  base: './',
})
