import jwt from 'jsonwebtoken';
import type { RequestHandler } from 'express';
import type { UserRole } from '../services/auth.service';

export interface AuthenticatedUser {
  userId: string;
  role: UserRole;
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthenticatedUser;
  }
}

function unauthorized(res: Parameters<RequestHandler>[1]): void {
  res.status(401).json({
    error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' },
  });
}

export function authenticate(secret: string): RequestHandler {
  return (req, res, next) => {
    const [scheme, token, extra] = (req.get('authorization') ?? '').split(' ');
    if (scheme !== 'Bearer' || !token || extra) {
      unauthorized(res);
      return;
    }

    try {
      const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
      if (
        typeof payload === 'string' ||
        typeof payload.sub !== 'string' ||
        (payload.role !== 'USER' && payload.role !== 'ADMIN')
      ) {
        unauthorized(res);
        return;
      }

      req.auth = { userId: payload.sub, role: payload.role };
      next();
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        unauthorized(res);
        return;
      }
      next(error);
    }
  };
}

export function requireRole(role: UserRole): RequestHandler {
  return (req, res, next) => {
    if (!req.auth) {
      unauthorized(res);
      return;
    }
    if (req.auth.role !== role) {
      res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'You do not have permission to perform this action.' },
      });
      return;
    }
    next();
  };
}
