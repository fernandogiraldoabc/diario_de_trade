import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { db, usersTable } from "@workspace/db";
import { asc, inArray } from "drizzle-orm";
import {
  ChangeTemporaryPasswordBody, ListPasswordAccessUsersResponse,
  ResetUserTemporaryPasswordParams, ResetUserTemporaryPasswordResponse,
} from "@workspace/api-zod";
import { changeTemporaryPassword, resetTemporaryPassword } from "../lib/temporary-password";
import { consumeRecoveryLimit, RecoveryError } from "../lib/password-reset";
import { clearSession, getSessionId, SESSION_COOKIE, SESSION_TTL } from "../lib/auth";
import { isSystemTestAccount } from "../lib/system-test-account";

const router: IRouter = Router();

function protectMutation(req: Request, res: Response, next: NextFunction) {
  res.set("Cache-Control", "no-store");
  const origin = req.get("origin");
  let sameOrigin = false;
  try {
    // Browser-controlled Origin and Host must agree. Do not trust forwarded-host.
    sameOrigin = !!origin && new URL(origin).host === req.get("host");
    if (process.env.NODE_ENV !== "production" && process.env.REPLIT_DEV_DOMAIN) {
      sameOrigin ||= origin === `https://${process.env.REPLIT_DEV_DOMAIN}`;
    }
  } catch { /* invalid Origin */ }
  if (!sameOrigin || req.get("sec-fetch-site") === "cross-site" ||
      req.get("X-Password-Reset") !== "1" || !req.get("content-type")?.startsWith("application/json")) {
    res.status(403).json({ error: "Origem da solicitação não autorizada." }); return;
  }
  next();
}

function handleError(error: unknown, req: Request, res: Response) {
  if (error instanceof RecoveryError) { res.status(error.status).json({ error: error.message }); return; }
  // Do not log bodies, generated passwords or database query parameters.
  req.log.error("Falha na operação de senha temporária");
  res.status(500).json({ error: "Não foi possível concluir. Tente novamente." });
}

router.get("/admin/password-access/users", async (req, res): Promise<void> => {
  res.set("Cache-Control", "no-store");
  if (!req.isAuthenticated() || req.user.role !== "admin") {
    res.status(403).json({ error: "Acesso restrito ao administrador." }); return;
  }
  const users = await db.select({
    id: usersTable.id, email: usersTable.email, firstName: usersTable.firstName, lastName: usersTable.lastName,
    role: usersTable.role, localAccount: usersTable.passwordHash,
    mustChangePassword: usersTable.mustChangePassword, temporaryPasswordExpiresAt: usersTable.temporaryPasswordExpiresAt,
  }).from(usersTable).where(inArray(usersTable.role, ["student", "tutor"])).orderBy(asc(usersTable.firstName));
  res.json(ListPasswordAccessUsersResponse.parse(users.filter(u => !isSystemTestAccount(u)).map((u) => ({
    id: u.id, email: u.email, name: [u.firstName, u.lastName].filter(Boolean).join(" ") || u.email || "Sem nome",
    role: u.role, localAccount: !!u.localAccount, mustChangePassword: u.mustChangePassword,
    temporaryPasswordExpiresAt: u.temporaryPasswordExpiresAt?.toISOString() ?? null,
  }))));
});

router.post("/admin/password-access/users/:userId/reset", protectMutation, async (req, res): Promise<void> => {
  if (!req.isAuthenticated() || req.user.role !== "admin") {
    res.status(403).json({ error: "Acesso restrito ao administrador." }); return;
  }
  const params = ResetUserTemporaryPasswordParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Usuário inválido." }); return; }
  if (!await consumeRecoveryLimit("admin-reset", req.user.id, 30)) {
    res.status(429).json({ error: "Muitas redefinições. Aguarde 15 minutos." }); return;
  }
  try {
    res.json(ResetUserTemporaryPasswordResponse.parse(await resetTemporaryPassword(req.user.id, params.data.userId)));
  } catch (error) { handleError(error, req, res); }
});

router.post("/auth/change-temporary-password", protectMutation, async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Entre novamente com a senha temporária." }); return; }
  const input = ChangeTemporaryPasswordBody.safeParse(req.body);
  if (!input.success) { res.status(400).json({ error: "Confirme uma senha com pelo menos 12 caracteres." }); return; }
  if (!await consumeRecoveryLimit("temporary-change", req.user.id, 15)) {
    res.status(429).json({ error: "Muitas tentativas. Aguarde 15 minutos." }); return;
  }
  try {
    const sid = await changeTemporaryPassword(req.user.id, getSessionId(req)!, input.data.password, input.data.confirmPassword);
    res.cookie(SESSION_COOKIE, sid, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: SESSION_TTL });
    res.json({ message: "Senha alterada com sucesso." });
  } catch (error) { handleError(error, req, res); }
});

router.post("/auth/logout-local", protectMutation, async (req, res): Promise<void> => {
  await clearSession(res, getSessionId(req));
  res.sendStatus(204);
});

export default router;
