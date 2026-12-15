// Apps Script 웹 앱을 통해 구글 스프레드시트 읽기/색칠
import type { Level, Progress } from './types';
export interface SheetApi {
  url: string;
  session: string; // 로그인하면 받는 세션 (기기에 저장)
}

/** 로그인이 필요하거나 풀린 경우 */
export class AuthError extends Error {}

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
  if (!api.url) throw new Error('Apps Script URL이 없어요. README의 설정 방법을 확인해 주세요.');
  let res: Response;
  try {
    // text/plain 이어야 브라우저가 사전 요청(CORS preflight) 없이 보냄
    res = await fetch(api.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...body, session: api.session }),
    });
  } catch {
    throw new Error('시트에 연결하지 못했어요. 인터넷과 Apps Script URL을 확인해 주세요.');
  }
  let data: { ok: boolean; error?: string; code?: string } & T;
  try {
    data = await res.json();
  } catch {
    throw new Error('Apps Script 응답이 이상해요. 배포할 때 "모든 사용자" 접근으로 했는지 확인해 주세요.');
  }
  if (!data.ok && data.code === 'AUTH') throw new AuthError(data.error || '로그인이 필요해요');
  if (!data.ok) throw new Error(data.error || '시트 요청이 실패했어요.');
  return data;
}

export function readSheet(api: SheetApi, id: string) {
  return call<{ name: string; tab: string; values: string[][]; backgrounds: string[][]; notes?: string[][]; version?: number }>(api, {
    action: 'read',
    id,
  });
}

/** 연결·스크립트 버전 확인 (로그인 불필요). 예전 스크립트는 비밀번호(TOKEN) 오류 → 버전 0 */
export async function pingScript(api: SheetApi): Promise<{ version: number; hasUsers: boolean }> {
  try {
    const r = await call<{ version?: number; hasUsers?: boolean }>(api, { action: 'ping' });
    return { version: r.version ?? 0, hasUsers: !!r.hasUsers };
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (msg.includes('TOKEN') || msg.includes('ID가 없어요') || msg.includes('알 수 없는')) return { version: 0, hasUsers: false };
    throw e;
  }
}

export const SCRIPT_VERSION = 5;

/** 로그인·계정 만들기 → 세션 */
export function login(api: SheetApi, id: string, password: string, create = false) {
  return call<{ session: string; user: string }>(api, { action: create ? 'register' : 'login', id, password });
}

export function logout(api: SheetApi) {
  return call(api, { action: 'logout' }).catch(() => undefined);
}

/** 모든 기기가 같이 쓰는 설정 (Apps Script에 저장) */
export interface SharedConfig {
  startDate: string;
  sheets: { id: string; day: number }[];
  progress?: Progress; // Day별 복습 횟수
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
