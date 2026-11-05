import { Router, type Request, type Response } from "express";
import {
  CompletePasswordResetBody, CompletePasswordResetResponse,
  GetPasswordResetStatusResponse, RequestPasswordResetBody, RequestPasswordResetResponse,
} from "@workspace/api-zod";
import { SESSION_COOKIE, SESSION_TTL } from "../lib/auth";
import {
  consumeRecoveryLimit, finishRecovery, isRecoveryOriginAllowed, issueRecovery,
  RECOVERY_MESSAGE, recoveryConfig, RecoveryError, UNAVAILABLE_MESSAGE,
} from "../lib/password-reset";

const router = Router();
router.use("/auth/password-reset", (_req, res, next) => {
  res.set("Cache-Control", "no-store").set("Referrer-Policy", "no-referrer");
  next();
});
router.get("/auth/password-reset/status", (_req, res) => {
  res.json(GetPasswordResetStatusResponse.parse({ available: recoveryConfig() !== null }));
});

router.use("/auth/password-reset", async (req, res, next): Promise<void> => {
  if (req.method !== "POST") { next(); return; }
  if (req.get("X-Password-Reset") !== "1" || req.get("Content-Type")?.split(";")[0].trim() !== "application/json" || !isRecoveryOriginAllowed(req.get("Origin"))) {
    res.status(403).json({ error: "Origem da solicitação não permitida. Abra a plataforma e tente novamente." });
    return;
  }
  // Do not trust arbitrary forwarded headers. The socket IP is conservative behind
  // a proxy, but cannot be forged by a caller to bypass this limit.
  if (!await consumeRecoveryLimit("ip", req.ip ?? req.socket.remoteAddress ?? "unknown", 30)) {
    res.set("Retry-After", "900").status(429).json({ error: "Muitas tentativas. Aguarde 15 minutos antes de tentar novamente." });
    return;
  }
  next();
});

async function requestRecovery(req: Request, res: Response, self: boolean): Promise<void> {
  if (self && !req.isAuthenticated()) { res.status(401).json({ error: "Entre na sua conta para continuar." }); return; }
  const config = recoveryConfig();
  if (!config) { res.status(503).json({ error: UNAVAILABLE_MESSAGE }); return; }
  const parsed = self ? null : RequestPasswordResetBody.safeParse(req.body);
  if (parsed && !parsed.success) { res.status(400).json({ error: "Informe um e-mail válido." }); return; }
  try {
    // Body-supplied identity is never accepted on request-self.
    await issueRecovery(self ? { userId: req.user!.id } : { email: parsed!.data!.email }, config.appUrl);
    res.status(202).json(RequestPasswordResetResponse.parse({ message: RECOVERY_MESSAGE }));
  } catch (error) {
    req.log.warn({ category: "password_reset_delivery" }, "Password recovery unavailable");
    res.status(error instanceof RecoveryError ? error.status : 503).json({ error: UNAVAILABLE_MESSAGE });
  }
}
router.post("/auth/password-reset/request", (req, res) => requestRecovery(req, res, false));
router.post("/auth/password-reset/request-self", (req, res) => requestRecovery(req, res, true));
router.post("/auth/password-reset/complete", async (req, res): Promise<void> => {
  const parsed = CompletePasswordResetBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Confira o link e informe senhas iguais de 12 a 72 caracteres." }); return; }
  try {
    const sid = await finishRecovery(parsed.data.token, parsed.data.password, parsed.data.confirmPassword);
    res.cookie(SESSION_COOKIE, sid, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: SESSION_TTL });
    res.json(CompletePasswordResetResponse.parse({ message: "Senha redefinida com sucesso. Suas sessões anteriores foram encerradas." }));
  } catch (error) {
    if (error instanceof RecoveryError) { res.status(error.status).json({ error: error.message }); return; }
    req.log.error({ category: "password_reset_complete" }, "Password recovery transaction failed");
    res.status(503).json({ error: "Não foi possível redefinir a senha. Tente novamente." });
  }
});
export default router;
