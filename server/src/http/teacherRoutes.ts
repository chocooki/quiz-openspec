import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '@quiz/shared';
import type { AuthService } from '../services/authService.js';
import type { SessionService } from '../services/sessionService.js';
import { requireTeacher } from './auth.js';

// TECH_SPEC §8.1
const loginBody = z.object({ password: z.string() });
const importBody = z.object({ spreadsheet: z.string() });
const settingsBody = z.object({
  teamCount: z.number().int().optional(),
  fairnessMode: z.enum(['speed', 'fair']).optional(),
  windowSec: z.number().int().optional(),
});

export function teacherRoutes(auth: AuthService, service: SessionService): Router {
  const router = Router();

  router.post('/login', (req, res) => {
    const { password } = loginBody.parse(req.body ?? {});
    res.json({ token: auth.login(password) });
  });

  // /login 之後的所有路由（含不存在的路由）都必須先通過 teacher token 驗證
  router.use(requireTeacher(auth));

  router.post('/sessions', (req, res) => {
    res.status(201).json(service.createSession(settingsBody.parse(req.body ?? {})));
  });

  router.get('/sessions/current', (_req, res) => {
    const view = service.getCurrentSession();
    if (!view) throw new AppError('SESSION_NOT_FOUND');
    res.json(view);
  });

  router.get('/sessions/:id', (req, res) => {
    res.json(service.getTeacherView(req.params.id));
  });

  router.patch('/sessions/:id/settings', (req, res) => {
    res.json(service.updateSettings(req.params.id, settingsBody.parse(req.body ?? {})));
  });

  // 002：匯入 Guided Notes。Express 4 不會接住 Promise 錯誤，因此以 next(err) 交給 errorHandler
  router.post('/sessions/:id/import', async (req, res, next) => {
    try {
      const { spreadsheet } = importBody.parse(req.body ?? {});
      res.json(await service.importSheet(req.params.id, spreadsheet));
    } catch (err) {
      next(err);
    }
  });

  router.post('/sessions/:id/start', (req, res) => {
    res.json(service.start(req.params.id));
  });

  router.post('/sessions/:id/end', (req, res) => {
    res.json(service.end(req.params.id));
  });

  router.post('/sessions/:id/reset', (req, res) => {
    res.json(service.reset(req.params.id));
  });

  router.post('/sessions/:id/questions/:qid/reject-winner', (req, res) => {
    res.json(service.rejectWinner(req.params.id, req.params.qid));
  });

  router.post('/sessions/:id/export', async (req, res, next) => {
    try {
      res.json(await service.exportToSheet(req.params.id));
    } catch (err) {
      next(err);
    }
  });

  router.post('/sessions/:id/restore', async (req, res, next) => {
    try {
      res.json(await service.restoreSheet(req.params.id));
    } catch (err) {
      next(err);
    }
  });

  router.get('/sessions/:id/export.csv', (req, res) => {
    const csv = service.exportCsv(req.params.id);
    const session = service.getTeacherView(req.params.id).session;
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.attachment(`results-${session.roomCode}-r${session.round}.csv`);
    res.send(csv);
  });

  return router;
}
