import { Router } from 'express';
import type { Member } from '@quiz/shared';
import type { SessionService } from '../services/sessionService.js';
import { requireMember } from './auth.js';

// TECH_SPEC §8.3（001 範圍：GET /state）
export function playRoutes(service: SessionService): Router {
  const router = Router();
  router.use(requireMember(service));

  router.get('/state', (_req, res) => {
    const member = res.locals.member as Member;
    const view = service.getTeamView(res.locals.token as string);
    res.json({ ...view, me: { id: member.id, nickname: member.nickname } });
  });

  return router;
}
