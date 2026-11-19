import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type Express } from 'express';
import { Server } from 'socket.io';
import type { Repo } from './db/repo.js';
import { devRoutes } from './http/devRoutes.js';
import { errorHandler } from './http/errorHandler.js';
import { playRoutes } from './http/playRoutes.js';
import { publicRoutes } from './http/publicRoutes.js';
import { teacherRoutes } from './http/teacherRoutes.js';
import type { Clock } from './ports/clock.js';
import type { IdGen } from './ports/ids.js';
import type { Scheduler } from './ports/scheduler.js';
import type { SheetsGateway } from './ports/sheetsGateway.js';
import { createSocketBroadcaster } from './realtime/broadcaster.js';
import { registerSocket } from './realtime/socket.js';
import { AuthService } from './services/authService.js';
import type { FakeSheetsDev } from './sheets/fakeGateway.js';
import { SessionService } from './services/sessionService.js';

/** createApp(deps) 的參數（design D12 補上的型別定義） */
export interface AppDeps {
  repo: Repo; clock: Clock; scheduler: Scheduler; ids: IdGen; sheets: SheetsGateway;
  teacherPassword: string;
  /** 只有 fake 模式提供；有值時才掛載 /api/dev（TECH_SPEC §8.4） */
  devSheets?: FakeSheetsDev;
  clientDir?: string;                    // 有 client/dist 時提供靜態檔與 SPA fallback
}

/** TECH_SPEC §2：createApp(deps) → { app, httpServer, io }（另回傳 service，design D12） */
export function createApp(deps: AppDeps): {
  app: Express; httpServer: http.Server; io: Server; service: SessionService;
} {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  const httpServer = http.createServer(app);
  const io = new Server(httpServer);
  const auth = new AuthService(deps.teacherPassword, deps.ids);

  // broadcaster 需要 service.loadAggregate，service 需要 broadcaster：以延遲綁定解決循環相依（design D7）
  const holder: { service?: SessionService } = {};
  const broadcaster = createSocketBroadcaster(
    io,
    (sessionId) => {
      if (!holder.service) throw new Error('SessionService 尚未建立');
      return holder.service.loadAggregate(sessionId);
    },
    deps.clock,
  );
  const service = new SessionService({
    repo: deps.repo, clock: deps.clock, scheduler: deps.scheduler, ids: deps.ids,
    sheets: deps.sheets, broadcaster,
  });
  holder.service = service;

  app.use('/api/teacher', teacherRoutes(auth, service));
  app.use('/api/public', publicRoutes(service));
  app.use('/api/play', playRoutes(service));
  if (deps.devSheets) app.use('/api/dev', devRoutes(deps.devSheets));

  const clientDir = deps.clientDir;
  if (clientDir && fs.existsSync(path.join(clientDir, 'index.html'))) {
    app.use(express.static(clientDir));
    // SPA fallback：非 /api、/socket.io 的 GET 一律回 index.html
    app.get(/^(?!\/api(\/|$)|\/socket\.io(\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(clientDir, 'index.html'));
    });
  }

  app.use(errorHandler);
  registerSocket(io, service, auth);

  return { app, httpServer, io, service };
}
