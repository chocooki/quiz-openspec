import type { Server } from 'socket.io';

export interface Emitted { room: string; event: string; payload: unknown }

/** 記錄 io.to(room).emit(event, payload) 的假 Socket.IO Server（UT-BC 使用） */
export class FakeIo {
  emitted: Emitted[] = [];

  to(room: string): { emit: (event: string, payload: unknown) => boolean } {
    return {
      emit: (event, payload) => {
        this.emitted.push({ room, event, payload });
        return true;
      },
    };
  }

  /** 以 Socket.IO Server 型別傳給 createSocketBroadcaster */
  asServer(): Server {
    return this as unknown as Server;
  }

  /** 某個 room 收到的全部事件 */
  inRoom(room: string): Emitted[] {
    return this.emitted.filter((e) => e.room === room);
  }
}
