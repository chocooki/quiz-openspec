import { Router } from 'express';
import type { FakeSheetsDev } from '../sheets/fakeGateway.js';

// TECH_SPEC §8.4：只在 SHEETS_MODE=fake 時掛載於 /api/dev。不需要 token（只在本機 fake 模式存在）。
// 錯誤交給 errorHandler（SHEETS_NOT_FOUND → 404）。

export function devRoutes(devSheets: FakeSheetsDev): Router {
  const router = Router();

  router.get('/fake-sheets/:spreadsheetId', async (req, res, next) => {
    try {
      res.json(await devSheets.getSnapshot(req.params.spreadsheetId));
    } catch (err) {
      next(err);
    }
  });

  router.post('/fake-sheets/:spreadsheetId/reset', async (req, res, next) => {
    try {
      await devSheets.reset(req.params.spreadsheetId);
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
