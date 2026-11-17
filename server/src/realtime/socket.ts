import type { Server, Socket } from 'socket.io';
import type { AuthService } from '../services/authService.js';
import type { SessionService } from '../services/sessionService.js';

// TECH_SPEC §7.11、§9：連線驗證、room 分派、連線後立即推送目前狀態、多分頁上線計數

type SocketData =
  | { role: 'teacher'; sessionId: string }
  | { role: 'member'; memberId: string; teamId: string; sessionId: string; token: string };

function readAuth(socket: Socket): { token?: string; sessionId?: string } {
  const auth = (socket.handshake.auth ?? {}) as Record<string, unknown>;
  return {
    token: typeof auth.token === 'string' ? auth.token : undefined,
    sessionId: typeof auth.sessionId === 'string' ? auth.sessionId : undefined,
  };
}

export function registerSocket(io: Server, service: SessionService, auth: AuthService): void {
  /** memberId → 目前連線數（最後一個分頁斷線才算離線） */
  const connections = new Map<string, number>();

  io.use((socket, next) => {
    const { token, sessionId } = readAuth(socket);
    try {
      if (auth.isTeacher(token)) {
        if (!sessionId) throw new Error('missing sessionId');
        service.getTeacherView(sessionId); // 活動不存在時丟出
        socket.data = { role: 'teacher', sessionId } satisfies SocketData;
      } else {
        const member = service.resolveMember(token ?? '');
        socket.data = {
          role: 'member',
          memberId: member.id,
          teamId: member.teamId,
          sessionId: member.sessionId,
          token: token ?? '',
        } satisfies SocketData;
      }
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    const data = socket.data as SocketData;
    if (data.role === 'teacher') {
      try {
        void socket.join(`teacher:${data.sessionId}`);
        socket.emit('teacher:state', service.getTeacherView(data.sessionId));
      } catch (err) {
        console.error(err);
        socket.disconnect(true);
      }
      return;
    }

    connections.set(data.memberId, (connections.get(data.memberId) ?? 0) + 1);
    socket.on('disconnect', () => {
      const remaining = (connections.get(data.memberId) ?? 1) - 1;
      if (remaining > 0) {
        connections.set(data.memberId, remaining);
        return;
      }
      connections.delete(data.memberId);
      try {
        service.setOnline(data.memberId, false);
      } catch (err) {
        console.error(err);
      }
    });

    try {
      // 先更新上線狀態（推播給老師與本組其他連線），再加入 room 並單獨送一次最新快照（E7）
      if (connections.get(data.memberId) === 1) service.setOnline(data.memberId, true);
      void socket.join(`team:${data.teamId}`);
      socket.emit('team:state', service.getTeamView(data.token));
    } catch (err) {
      console.error(err);
      socket.disconnect(true);
    }
  });
}
