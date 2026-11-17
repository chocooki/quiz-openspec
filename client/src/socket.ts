import { io, type Socket } from 'socket.io-client';
import type { TeacherView, TeamView } from '@quiz/shared';

// TECH_SPEC §9：狀態走 Socket（伺服器 → 客戶端），收到的快照直接取代本地狀態

function attach<T>(socket: Socket, event: string, onState: (v: T) => void, onUnauthorized: () => void): () => void {
  socket.on(event, onState);
  socket.on('connect_error', (err: Error) => {
    if (err.message === 'UNAUTHORIZED') {
      socket.disconnect();
      onUnauthorized();
    }
  });
  return () => {
    socket.removeAllListeners();
    socket.disconnect();
  };
}

export function connectTeacher(
  token: string,
  sessionId: string,
  onState: (view: TeacherView) => void,
  onUnauthorized: () => void,
): () => void {
  return attach(io('/', { auth: { token, sessionId } }), 'teacher:state', onState, onUnauthorized);
}

export function connectMember(
  token: string,
  onState: (view: TeamView) => void,
  onUnauthorized: () => void,
): () => void {
  return attach(io('/', { auth: { token } }), 'team:state', onState, onUnauthorized);
}
