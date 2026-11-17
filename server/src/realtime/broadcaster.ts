import type { Server } from 'socket.io';
import { projectTeacherView, projectTeamView, type SessionAggregate } from '../domain/projections.js';
import type { Clock } from '../ports/clock.js';

// TECH_SPEC §7.11、§9
export interface PublishScope { teacher?: boolean; teamIds?: string[] | 'all'; }  // 預設 { teacher: true, teamIds: 'all' }
export interface Broadcaster { publish(sessionId: string, scope?: PublishScope): void; }

export function createSocketBroadcaster(
  io: Server,
  load: (sessionId: string) => SessionAggregate,
  clock: Clock,
): Broadcaster {
  return {
    publish(sessionId, scope = {}) {
      const teacher = scope.teacher ?? true;
      const teamIds = scope.teamIds ?? 'all';
      const agg = load(sessionId); // 每次 publish 只載入一次
      const now = clock.now();
      if (teacher !== false) {
        io.to(`teacher:${sessionId}`).emit('teacher:state', projectTeacherView(agg, now));
      }
      const targets = teamIds === 'all' ? agg.teams.map((t) => t.id) : teamIds;
      for (const teamId of targets) {
        // 學生端只收到經過 projectTeamView 的本組視圖（FR-10）
        io.to(`team:${teamId}`).emit('team:state', projectTeamView(agg, teamId, now));
      }
    },
  };
}

export const nullBroadcaster: Broadcaster = {
  publish() {
    /* 單元測試用：不做事 */
  },
};
