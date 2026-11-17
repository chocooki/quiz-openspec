import { Router } from 'express';
import { z } from 'zod';
import type { SessionService } from '../services/sessionService.js';

// TECH_SPEC §8.2
const joinBody = z.object({ teamId: z.string(), nickname: z.string() });

export function publicRoutes(service: SessionService): Router {
  const router = Router();

  router.get('/sessions/:roomCode', (req, res) => {
    res.json(service.getPublicInfo(req.params.roomCode));
  });

  router.post('/sessions/:roomCode/join', (req, res) => {
    res.status(201).json(service.join(req.params.roomCode, joinBody.parse(req.body ?? {})));
  });

  return router;
}
