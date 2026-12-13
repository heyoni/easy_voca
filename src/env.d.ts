/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Apps Script 웹 앱 URL (.env.local) */
  readonly VITE_SCRIPT_URL?: string;
  /** Apps Script TOKEN (.env.local) */
  readonly VITE_SCRIPT_TOKEN?: string;
}
