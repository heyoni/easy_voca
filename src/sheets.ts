// Apps Script 웹 앱을 통해 구글 스프레드시트 읽기/색칠
import type { Level } from './types';
export interface SheetApi {
  url: string;
  token: string;
}

export interface ColorWrite {
  sheetId: string;
  row: number;
  col: number;
  raw: string;
  color: string | null;
  level: Level;
  streak: number;
}

async function call<T>(api: SheetApi, body: Record<string, unknown>): Promise<T> {
  if (!api.url || !api.token) throw new Error('설정에서 시트 연결(Apps Script URL·비밀번호)을 먼저 해 주세요.');
  let res: Response;
  try {
    // text/plain 이어야 브라우저가 사전 요청(CORS preflight) 없이 보냄
    res = await fetch(api.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...body, token: api.token }),
    });
  } catch {
    throw new Error('시트에 연결하지 못했어요. 인터넷과 Apps Script URL을 확인해 주세요.');
  }
  let data: { ok: boolean; error?: string } & T;
  try {
    data = await res.json();
  } catch {
    throw new Error('Apps Script 응답이 이상해요. 배포할 때 "모든 사용자" 접근으로 했는지 확인해 주세요.');
  }
  if (!data.ok) throw new Error(data.error || '시트 요청이 실패했어요.');
  return data;
}

export function readSheet(api: SheetApi, id: string) {
  return call<{ name: string; tab: string; values: string[][]; backgrounds: string[][]; notes?: string[][]; version?: number }>(api, {
    action: 'read',
    id,
  });
}

/** 연결·스크립트 버전 확인 (예전 스크립트는 실패 → 버전 0) */
export async function pingScript(api: SheetApi): Promise<number> {
  try {
    const r = await call<{ version?: number }>(api, { action: 'ping' });
    return r.version ?? 0;
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (msg.includes('ID가 없어요') || msg.includes('알 수 없는')) return 0; // 예전 코드
    throw e;
  }
}

export const SCRIPT_VERSION = 4;

/** 모든 기기가 같이 쓰는 설정 (Apps Script에 저장) */
export interface SharedConfig {
  startDate: string;
  sheets: { id: string; day: number }[];
  updatedAt: number;
}

export async function getConfig(api: SheetApi): Promise<SharedConfig | null> {
  const r = await call<{ config: SharedConfig | null }>(api, { action: 'getConfig' });
  return r.config;
}

export async function setConfig(api: SheetApi, config: SharedConfig): Promise<void> {
  await call(api, { action: 'setConfig', config });
}

export function writeColors(api: SheetApi, id: string, cells: { row: number; col: number; raw: string; color: string | null; note: string }[]) {
  return call<{ skipped: number }>(api, { action: 'color', id, cells });
}
