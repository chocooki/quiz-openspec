import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '@quiz/shared';
import type { AuthService } from '../services/authService.js';
import type { SessionService } from '../services/sessionService.js';
import { requireTeacher } from './auth.js';

// TECH_SPEC §8.1（001 範圍：login、sessions、sessions/current、sessions/:id、settings）
const loginBody = z.object({ password: z.string() });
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

  return router;
}
