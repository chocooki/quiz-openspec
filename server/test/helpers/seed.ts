import type { FairnessMode, Member, Session, Team } from '@quiz/shared';
import { makeTestService, type ReturnTypeOfMakeTestService } from './makeTestService.js';

export interface SeedRunningOptions {
  template?: 'template-a' | 'template-b';
  teamCount?: number;
  membersPerTeam?: number;
  fairnessMode?: FairnessMode;
  windowSec?: number;
}

export interface SeedRunningResult extends ReturnTypeOfMakeTestService {
  sessionId: string;
  session: Session;
  teams: Team[];
  members: Member[];
}

/**
 * 建立可直接進行送出的 RUNNING 活動。所有依賴沿用 makeTestService 的 fake 實作。
 */
export async function seedRunning(
  test = makeTestService(),
  options: SeedRunningOptions = {},
): Promise<SeedRunningResult> {
  const teamCount = options.teamCount ?? 2;
  const membersPerTeam = options.membersPerTeam ?? 1;
  const view = test.service.createSession({
    teamCount,
    fairnessMode: options.fairnessMode ?? 'speed',
    windowSec: options.windowSec,
  });
  const sessionId = view.session.id;
  await test.service.importSheet(sessionId, `fixture-${options.template ?? 'template-a'}`);

  for (const team of test.repo.listTeams(sessionId)) {
    for (let i = 1; i <= membersPerTeam; i++) {
      test.service.join(view.session.roomCode, { teamId: team.id, nickname: `M${team.index}${i}` });
    }
  }
  test.repo.updateSession(sessionId, { phase: 'RUNNING' });

  const session = test.repo.getSession(sessionId);
  if (!session) throw new Error('seedRunning session disappeared');
  const teams = test.repo.listTeams(sessionId);
  const members = test.repo.listMembersBySession(sessionId);
  return { ...test, sessionId, session, teams, members };
}

