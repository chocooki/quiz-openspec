import { Router } from 'express';
import { z } from 'zod';
import type { Member } from '@quiz/shared';
import type { SessionService } from '../services/sessionService.js';
import { requireMember } from './auth.js';

const draftBody = z.object({ answers: z.array(z.string()) });
const submissionBody = z.object({
  questionId: z.string(),
  answers: z.array(z.string()),
});

// TECH_SPEC §8.3
export function playRoutes(service: SessionService): Router {
  const router = Router();
  router.use(requireMember(service));

  router.get('/state', (_req, res) => {
    const member = res.locals.member as Member;
    const view = service.getTeamView(res.locals.token as string);
    res.json({ ...view, me: { id: member.id, nickname: member.nickname } });
  });

  router.put('/drafts/:questionId', (req, res) => {
    const { answers } = draftBody.parse(req.body ?? {});
    service.updateDraft(res.locals.token as string, req.params.questionId, answers);
    res.status(204).end();
  });

  router.post('/submissions', (req, res) => {
    const { questionId, answers } = submissionBody.parse(req.body ?? {});
    res.status(201).json(service.submit(res.locals.token as string, questionId, answers));
  });

  router.post('/submissions/:id/withdraw', (req, res) => {
    service.withdraw(res.locals.token as string, req.params.id);
    res.status(204).end();
  });

  return router;
}
