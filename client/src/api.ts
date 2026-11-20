import type { FairnessMode, ImportSummary, PublicSessionInfo, TeacherView, TeamView } from '@quiz/shared';

// design D8：REST 呼叫（TECH_SPEC §8）。非 2xx 丟 ApiError；請求未到達伺服器時 code = 'NETWORK'（design D12）

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface SettingsInput { teamCount?: number; fairnessMode?: FairnessMode; windowSec?: number }
export type PlayState = TeamView & { me: { id: string; nickname: string } };

async function request<T>(method: string, path: string, opts: { body?: unknown; token?: string } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK', '無法連線到伺服器');
  }
  if (!res.ok) {
    let code = 'INTERNAL';
    let message = res.statusText;
    try {
      const data = (await res.json()) as { error?: { code?: string; message?: string } };
      code = data.error?.code ?? code;
      message = data.error?.message ?? message;
    } catch {
      /* 本文不是 JSON */
    }
    throw new ApiError(res.status, code, message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const enc = encodeURIComponent;

// ---------- 老師 ----------
export function login(password: string): Promise<{ token: string }> {
  return request('POST', '/api/teacher/login', { body: { password } });
}
export function getCurrentSession(token: string): Promise<TeacherView> {
  return request('GET', '/api/teacher/sessions/current', { token });
}
export function getSession(token: string, sessionId: string): Promise<TeacherView> {
  return request('GET', `/api/teacher/sessions/${enc(sessionId)}`, { token });
}
export function createSession(token: string, input: SettingsInput): Promise<TeacherView> {
  return request('POST', '/api/teacher/sessions', { token, body: input });
}
export function updateSettings(token: string, sessionId: string, input: SettingsInput): Promise<TeacherView> {
  return request('PATCH', `/api/teacher/sessions/${enc(sessionId)}/settings`, { token, body: input });
}
export function importSheet(
  token: string,
  sessionId: string,
  spreadsheet: string,
): Promise<{ view: TeacherView; summary: ImportSummary }> {
  return request('POST', `/api/teacher/sessions/${enc(sessionId)}/import`, { token, body: { spreadsheet } });
}
export function startSession(token: string, sessionId: string): Promise<TeacherView> {
  return request('POST', `/api/teacher/sessions/${enc(sessionId)}/start`, { token });
}
export function endSession(token: string, sessionId: string): Promise<TeacherView> {
  return request('POST', `/api/teacher/sessions/${enc(sessionId)}/end`, { token });
}
export function resetSession(token: string, sessionId: string): Promise<TeacherView> {
  return request('POST', `/api/teacher/sessions/${enc(sessionId)}/reset`, { token });
}
export function rejectWinner(token: string, sessionId: string, questionId: string): Promise<TeacherView> {
  return request('POST', `/api/teacher/sessions/${enc(sessionId)}/questions/${enc(questionId)}/reject-winner`, { token });
}
export function exportToSheet(token: string, sessionId: string): Promise<{ updatedCells: number }> {
  return request('POST', `/api/teacher/sessions/${enc(sessionId)}/export`, { token });
}
export function restoreSheet(token: string, sessionId: string): Promise<{ updatedCells: number }> {
  return request('POST', `/api/teacher/sessions/${enc(sessionId)}/restore`, { token });
}
export async function downloadCsv(token: string, sessionId: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`/api/teacher/sessions/${enc(sessionId)}/export.csv`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new ApiError(0, 'NETWORK', '無法連線到伺服器');
  }
  if (!res.ok) {
    let code = 'INTERNAL';
    let message = res.statusText;
    try {
      const data = (await res.json()) as { error?: { code?: string; message?: string } };
      code = data.error?.code ?? code;
      message = data.error?.message ?? message;
    } catch {
      /* 本文不是 JSON */
    }
    throw new ApiError(res.status, code, message);
  }
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const filename = /filename="([^"]+)"/i.exec(disposition)?.[1] ?? 'results.csv';
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

// ---------- 公開 ----------
export function getPublicInfo(roomCode: string): Promise<PublicSessionInfo> {
  return request('GET', `/api/public/sessions/${enc(roomCode.trim())}`);
}
export function joinSession(
  roomCode: string,
  input: { teamId: string; nickname: string },
): Promise<{ token: string; memberId: string; teamId: string; sessionId: string }> {
  return request('POST', `/api/public/sessions/${enc(roomCode.trim())}/join`, { body: input });
}

// ---------- 學生 ----------
export function getPlayState(token: string): Promise<PlayState> {
  return request('GET', '/api/play/state', { token });
}
export function updateDraft(token: string, questionId: string, answers: string[]): Promise<void> {
  return request('PUT', `/api/play/drafts/${enc(questionId)}`, { token, body: { answers } });
}
export function submitAnswers(token: string, questionId: string, answers: string[]): Promise<{ submissionId: string; serverTime: number; withdrawableUntil: number }> {
  return request('POST', '/api/play/submissions', { token, body: { questionId, answers } });
}
export function withdrawSubmission(token: string, submissionId: string): Promise<void> {
  return request('POST', `/api/play/submissions/${enc(submissionId)}/withdraw`, { token });
}
