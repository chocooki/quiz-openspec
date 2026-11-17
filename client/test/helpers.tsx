import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { Session, TeacherView, TeamView } from '@quiz/shared';
import { ApiError } from '../src/api';

/** 顯示目前路徑（pathname + search），讓測試確認導頁結果 */
export function LocationProbe({ label }: { label: string }) {
  const loc = useLocation();
  return <div data-testid="location">{`${label}:${loc.pathname}${loc.search}`}</div>;
}

/** 以 MemoryRouter 包住頁面；其他路由以 LocationProbe 代表 */
export function renderRoutes(path: string, routes: Record<string, ReactElement>): ReactElement {
  return (
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        {Object.entries(routes).map(([p, el]) => (
          <Route key={p} path={p} element={el} />
        ))}
      </Routes>
    </MemoryRouter>
  );
}

export const apiError = (status: number, code: string) => new ApiError(status, code, code);

export function makeSession(over: Partial<Session> = {}): Session {
  return {
    id: 'ses_1', roomCode: 'K7Q2MX', phase: 'SETUP', spreadsheetId: null, sheetTitle: null,
    fairnessMode: 'fair', windowSec: 3, teamCount: 3, round: 1,
    createdAt: 1_700_000_000_000, startedAt: null, endedAt: null,
    ...over,
  };
}

export function makeTeacherView(over: Partial<Session> = {}): TeacherView {
  const session = makeSession(over);
  return {
    session,
    questions: [],
    teams: [
      { id: 'team_1', sessionId: session.id, index: 1, name: '第 1 組', score: 0,
        members: [{ id: 'mem_1', nickname: '小明', online: true }, { id: 'mem_2', nickname: '小華', online: false }] },
      { id: 'team_2', sessionId: session.id, index: 2, name: '第 2 組', score: 0,
        members: [{ id: 'mem_3', nickname: '阿傑', online: true }] },
      { id: 'team_3', sessionId: session.id, index: 3, name: '第 3 組', score: 0, members: [] },
    ],
    cells: [],
    importSummary: null,
    serverNow: 1_700_000_000_000,
  };
}

export function makeTeamView(): TeamView {
  return {
    session: { roomCode: 'K7Q2MX', phase: 'SETUP', round: 1 },
    team: { id: 'team_1', name: '第 1 組', members: [{ id: 'mem_1', nickname: '小明', online: true }] },
    questions: [],
    drafts: {},
    mySubmissions: {},
    results: null,
    serverNow: 1_700_000_000_000,
  };
}
