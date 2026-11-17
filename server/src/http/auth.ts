import type { Request, RequestHandler } from 'express';
import type { AuthService } from '../services/authService.js';
import type { SessionService } from '../services/sessionService.js';

/** 讀取 `Authorization: Bearer <token>` */
export function bearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return undefined;
  const token = header.slice('Bearer '.length).trim();
  return token === '' ? undefined : token;
}

/** 老師 API：teacher token 無效 → UNAUTHORIZED */
export function requireTeacher(auth: AuthService): RequestHandler {
  return (req, _res, next) => {
    try {
      auth.verifyTeacher(bearerToken(req));
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** 學生 API：member token 無效 → UNAUTHORIZED；成功時 res.locals.member、res.locals.token */
export function requireMember(service: SessionService): RequestHandler {
  return (req, res, next) => {
    try {
      const token = bearerToken(req) ?? '';
      res.locals.member = service.resolveMember(token);
      res.locals.token = token;
      next();
    } catch (err) {
      next(err);
    }
  };
}
