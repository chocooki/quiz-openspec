import type { AddressInfo } from 'node:net';
import { io as ioClient, type Socket } from 'socket.io-client';
import supertest from 'supertest';
import type { SheetSnapshot } from '@quiz/shared';
import { createApp } from '../../src/app.js';
import { openDb } from '../../src/db/db.js';
import { createRepo } from '../../src/db/repo.js';
import { FakeClock } from '../helpers/fakeClock.js';
import { InMemorySheetsGateway } from '../helpers/inMemorySheets.js';
import { ManualScheduler } from '../helpers/manualScheduler.js';
import { SeqIdGen } from '../helpers/seqIdGen.js';

export const TEACHER_PASSWORD = 'it-pass';

// TEST_SPEC §6：以 createApp 啟動真實 HTTP + Socket.IO（隨機 port），DB :memory:、FakeClock、ManualScheduler、InMemorySheetsGateway
export async function startTestServer(opts?: { snapshots?: Record<string, SheetSnapshot> }) {
  const repo = createRepo(openDb(':memory:'));
  const clock = new FakeClock();
  const scheduler = new ManualScheduler(clock);
  const ids = new SeqIdGen();
  const gateway = new InMemorySheetsGateway(opts?.snapshots ?? {});
  const { app, httpServer, io, service } = createApp({
    repo, clock, scheduler, ids, sheets: gateway, teacherPassword: TEACHER_PASSWORD,
  });
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = httpServer.address() as AddressInfo;
  const url = `http://127.0.0.1:${port}`;
  const sockets: Socket[] = [];

  return {
    app, httpServer, io, service, repo, clock, scheduler, ids, gateway, url,
    request: supertest(app),

    /** 建立 socket.io-client 連線（不自動重連；close() 時一併關閉） */
    connect(auth: Record<string, unknown>): Socket {
      const socket = ioClient(url, { auth, transports: ['websocket'], reconnection: false, forceNew: true });
      sockets.push(socket);
      return socket;
    },

    async loginTeacher(): Promise<string> {
      const res = await supertest(app).post('/api/teacher/login').send({ password: TEACHER_PASSWORD }).expect(200);
      return res.body.token as string;
    },

    async close(): Promise<void> {
      for (const s of sockets) s.disconnect();
      io.close();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    },
  };
}

export type TestServer = Awaited<ReturnType<typeof startTestServer>>;

/** 等待某個事件（含 connect_error），逾時則失敗 */
export function waitFor<T = unknown>(socket: Socket, event: string, timeoutMs = 3000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`等待事件逾時：${event}`)), timeoutMs);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

/** 等待條件成立（輪詢），逾時則失敗 */
export async function until(cond: () => boolean, timeoutMs = 3000): Promise<void> {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeoutMs) throw new Error('等待條件逾時');
    await new Promise((r) => setTimeout(r, 10));
  }
}
