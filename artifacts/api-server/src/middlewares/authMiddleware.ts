import type { AuthUser } from '@workspace/api-zod';
import { type NextFunction, type Request, type Response } from 'express';
import * as oidc from 'openid-client';
import { db, usersTable } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { publicAuthUser } from '../lib/temporary-password';

import {
  clearSession,
  getOidcConfig,
  getSession,
  getSessionId,
  updateSession,
  type SessionData,
} from '../lib/auth';

declare global {
  namespace Express {
    interface User extends AuthUser {}

    interface Request {
      isAuthenticated(): this is AuthedRequest;

      user?: User | undefined;
    }

    export interface AuthedRequest {
      user: User;
    }
  }
}

async function refreshIfExpired(
  sid: string,
  session: SessionData,
): Promise<SessionData | null> {
  const now = Math.floor(Date.now() / 1000);
  if (!session.expires_at || now <= session.expires_at) return session;

  if (!session.refresh_token) return null;

  try {
    const config = await getOidcConfig();
    const tokens = await oidc.refreshTokenGrant(config, session.refresh_token);
    session.access_token = tokens.access_token;
    session.refresh_token = tokens.refresh_token ?? session.refresh_token;
    session.expires_at = tokens.expiresIn()
      ? now + tokens.expiresIn()!
      : session.expires_at;
    await updateSession(sid, session);
    return session;
  } catch {
    return null;
  }
}

export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  req.isAuthenticated = function (this: Request) {
    return this.user != null;
  } as Request['isAuthenticated'];

  const sid = getSessionId(req);
  if (!sid) {
    next();
    return;
  }

  const session = await getSession(sid);
  if (!session?.user?.id) {
    await clearSession(res, sid);
    next();
    return;
  }

  const refreshed = await refreshIfExpired(sid, session);
  if (!refreshed) {
    await clearSession(res, sid);
    next();
    return;
  }

  const [account] = await db.select().from(usersTable).where(eq(usersTable.id, refreshed.user.id));
  if (!account || (account.mustChangePassword &&
      (!account.temporaryPasswordExpiresAt || account.temporaryPasswordExpiresAt <= new Date()))) {
    await clearSession(res, sid);
    next();
    return;
  }
  // Current DB state is authoritative, including forced changes and role changes.
  req.user = publicAuthUser(account);
  if (account.mustChangePassword) {
    res.set("Cache-Control", "no-store");
    const allowed = new Set([
      "GET /api/auth/user", "POST /api/auth/change-temporary-password",
      "POST /api/auth/logout-local", "GET /api/logout",
    ]);
    if (!allowed.has(`${req.method} ${req.path}`)) {
      res.status(403).json({ error: "Crie sua nova senha antes de continuar.", code: "PASSWORD_CHANGE_REQUIRED" });
      return;
    }
  }
  next();
}
