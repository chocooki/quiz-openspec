import type { AddressInfo } from 'node:net';
import { io as ioClient, type Socket } from 'socket.io-client';
import supertest from 'supertest';
import type { SheetSnapshot } from '@quiz/shared';
import { createApp } from '../../src/app.js';
import { openDb } from '../../src/db/db.js';
import { createRepo } from '../../src/db/repo.js';
import type { Clock } from '../../src/ports/clock.js';
import type { IdGen } from '../../src/ports/ids.js';
import { timerScheduler, type Scheduler } from '../../src/ports/scheduler.js';
import type { FakeSheetsDev } from '../../src/sheets/fakeGateway.js';
import type { SheetsGateway } from '../../src/ports/sheetsGateway.js';
import { FakeClock } from '../helpers/fakeClock.js';
import { loadSnapshot } from '../helpers/fixtures.js';
import { InMemorySheetsGateway } from '../helpers/inMemorySheets.js';
import { ManualScheduler } from '../helpers/manualScheduler.js';
import { SeqIdGen } from '../helpers/seqIdGen.js';

export const TEACHER_PASSWORD = 'it-pass';

// TEST_SPEC §6：以 createApp 啟動真實 HTTP + Socket.IO（隨機 port），DB :memory:、FakeClock、ManualScheduler、InMemorySheetsGateway
// 002 起 InMemorySheetsGateway 預設載入兩份 fixture；devSheets 有值時掛載 /api/dev（TECH_SPEC §8.4）
export async function startTestServer(opts?: {
  snapshots?: Record<string, SheetSnapshot>;
  devSheets?: FakeSheetsDev;
  dbPath?: string;
  clock?: Clock;
  scheduler?: Scheduler;
  ids?: IdGen;
  recover?: boolean;
  gateway?: SheetsGateway;
}) {
  const db = openDb(opts?.dbPath ?? ':memory:');
  const repo = createRepo(db);
  const clock = opts?.clock ?? new FakeClock();
  const scheduler = opts?.scheduler
    ?? (clock instanceof FakeClock ? new ManualScheduler(clock) : timerScheduler(clock));
  const ids = opts?.ids ?? new SeqIdGen();
  const gateway = opts?.gateway ?? new InMemorySheetsGateway(
    opts?.snapshots ?? {
      'fixture-template-a': loadSnapshot('template-a'),
      'fixture-template-b': loadSnapshot('template-b'),
    },
  );
  const { app, httpServer, io, service } = createApp({
    repo, clock, scheduler, ids, sheets: gateway, teacherPassword: TEACHER_PASSWORD,
    ...(opts?.devSheets ? { devSheets: opts.devSheets } : {}),
  });
  if (opts?.recover) service.recover();
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = httpServer.address() as AddressInfo;
  const url = `http://127.0.0.1:${port}`;
  const sockets: Socket[] = [];

  return {
    app, httpServer, io, service, repo, db, clock, scheduler, ids, gateway, url,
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
      db.close();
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
