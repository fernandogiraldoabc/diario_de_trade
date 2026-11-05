import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { db, passwordResetLimitsTable, passwordResetTokensTable, sessionsTable, usersTable } from "@workspace/db";
import { SESSION_TTL, type SessionData } from "./auth";

export const RECOVERY_MESSAGE = "Se houver uma conta com senha para este e-mail, você receberá um link de recuperação. Confira também o spam.";
export const UNAVAILABLE_MESSAGE = "A recuperação por e-mail está indisponível no momento. Nenhuma senha foi alterada. Tente novamente mais tarde.";
export const INVALID_LINK_MESSAGE = "Link inválido, vencido ou já utilizado. Solicite um novo link de recuperação.";
export const hashResetValue = (value: string) => crypto.createHash("sha256").update(value).digest("hex");
const TTL = 30 * 60 * 1000;

export class RecoveryError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function recoveryConfig() {
  const appUrl = process.env.PASSWORD_RESET_APP_URL;
  const from = process.env.PASSWORD_RESET_FROM;
  const apiKey = process.env.RESEND_API_KEY;
  if (!appUrl || !from || !apiKey) return null;
  try {
    const url = new URL(appUrl);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
    if (!/^[^\r\n]+@[^\r\n]+$/.test(from)) return null;
    return { appUrl: url.href.replace(/\/?$/, "/"), from, apiKey };
  } catch { return null; }
}

// The configured application URL is an operator-controlled value, never a Host header.
export function isRecoveryOriginAllowed(origin: string | undefined) {
  if (!origin) return false;
  const allowed = new Set<string>();
  try {
    if (process.env.PASSWORD_RESET_APP_URL) allowed.add(new URL(process.env.PASSWORD_RESET_APP_URL).origin);
    if (process.env.NODE_ENV !== "production" && process.env.REPLIT_DEV_DOMAIN) {
      allowed.add(`https://${process.env.REPLIT_DEV_DOMAIN}`);
    }
  } catch { return false; }
  return allowed.has(origin);
}

export async function consumeRecoveryLimit(scope: string, identity: string, maximum: number) {
  const key = hashResetValue(`${scope}:${identity}`);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000);
  const [row] = await db.insert(passwordResetLimitsTable).values({ key, count: 1, expiresAt })
    .onConflictDoUpdate({
      target: passwordResetLimitsTable.key,
      set: {
        count: sql`CASE WHEN ${passwordResetLimitsTable.expiresAt} <= ${now} THEN 1 ELSE ${passwordResetLimitsTable.count} + 1 END`,
        expiresAt: sql`CASE WHEN ${passwordResetLimitsTable.expiresAt} <= ${now} THEN ${expiresAt} ELSE ${passwordResetLimitsTable.expiresAt} END`,
      },
    }).returning();
  return row.count <= maximum;
}

export type RecoveryDelivery = (email: string, link: string, deliveryId: string) => Promise<void>;

export const deliverRecoveryEmail: RecoveryDelivery = async (email, link, deliveryId) => {
  const config = recoveryConfig();
  if (!config) throw new RecoveryError(503, UNAVAILABLE_MESSAGE);
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json", "Idempotency-Key": deliveryId },
      body: JSON.stringify({
        from: config.from,
        to: [email],
        subject: "Redefinir sua senha — Cursos",
        text: `Recebemos uma solicitação para redefinir sua senha na Plataforma de Cursos.\n\nAcesse o link abaixo em até 30 minutos. Ele só pode ser utilizado uma vez:\n${link}\n\nSe você não solicitou a alteração, ignore este e-mail. Sua senha permanece a mesma.`,
      }),
    });
    // Never propagate provider response bodies: they may contain addresses or links.
    if (!response.ok) throw new Error("delivery_failed");
  } catch {
    throw new RecoveryError(503, UNAVAILABLE_MESSAGE);
  }
};

/**
 * Delivery and trusted URL can be injected by isolated tests, never selected by an
 * HTTP request or an environment "mock" mode.
 */
export async function issueRecovery(
  identity: { email: string } | { userId: string },
  appUrl: string,
  deliver: RecoveryDelivery = deliverRecoveryEmail,
) {
  // Clean old recovery data without touching account or session data.
  await db.delete(passwordResetTokensTable).where(lt(passwordResetTokensTable.expiresAt, new Date()));
  await db.delete(passwordResetLimitsTable).where(lt(passwordResetLimitsTable.expiresAt, new Date()));
  const accountIdentity = "userId" in identity ? identity.userId : identity.email.trim().toLowerCase();
  if (!await consumeRecoveryLimit("account", accountIdentity, 3)) return;
  const [user] = await db.select().from(usersTable).where(
    "userId" in identity ? eq(usersTable.id, identity.userId) : sql`lower(${usersTable.email}) = ${accountIdentity}`,
  );
  // Federated-only accounts are deliberately excluded. Never add a local password.
  if (!user?.passwordHash || !user.email) return;
  // Both self and public requests share the same per-user limit.
  if (!await consumeRecoveryLimit("user", user.id, 3)) return;
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashResetValue(token);
  const link = new URL("redefinir-senha", appUrl.endsWith("/") ? appUrl : `${appUrl}/`);
  link.hash = `token=${token}`;
  await db.insert(passwordResetTokensTable).values({
    tokenHash, userId: user.id, expiresAt: new Date(Date.now() + TTL),
  });
  try {
    await deliver(user.email, link.href, crypto.randomUUID());
  } catch (error) {
    await db.delete(passwordResetTokensTable).where(eq(passwordResetTokensTable.tokenHash, tokenHash));
    throw error;
  }
}

export async function finishRecovery(token: string, password: string, confirmPassword: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw new RecoveryError(400, INVALID_LINK_MESSAGE);
  if (password !== confirmPassword || password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
    throw new RecoveryError(400, "As senhas devem ser iguais, com pelo menos 12 caracteres e no máximo 72 bytes.");
  }
  const tokenHash = hashResetValue(token);
  const [candidate] = await db.select().from(passwordResetTokensTable)
    .where(and(eq(passwordResetTokensTable.tokenHash, tokenHash), gt(passwordResetTokensTable.expiresAt, new Date())));
  if (!candidate) throw new RecoveryError(400, INVALID_LINK_MESSAGE);
  const passwordHash = await bcrypt.hash(password, 12);
  return db.transaction(async (tx) => {
    // Lock the account first to serialize different tokens and simultaneous logins.
    const [user] = await tx.select().from(usersTable).where(eq(usersTable.id, candidate.userId)).for("update");
    if (!user?.passwordHash) throw new RecoveryError(400, INVALID_LINK_MESSAGE);
    const [consumed] = await tx.delete(passwordResetTokensTable).where(and(
      eq(passwordResetTokensTable.tokenHash, tokenHash),
      gt(passwordResetTokensTable.expiresAt, new Date()),
    )).returning();
    if (!consumed) throw new RecoveryError(400, INVALID_LINK_MESSAGE);
    await tx.update(usersTable).set({ passwordHash, mustChangePassword: false, temporaryPasswordExpiresAt: null }).where(eq(usersTable.id, user.id));
    await tx.delete(passwordResetTokensTable).where(eq(passwordResetTokensTable.userId, user.id));
    await tx.delete(sessionsTable).where(sql`${sessionsTable.sess}->'user'->>'id' = ${user.id}`);
    const session: SessionData = {
      user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, profileImageUrl: user.profileImageUrl, role: user.role },
      access_token: "",
    };
    const sid = crypto.randomBytes(32).toString("hex");
    await tx.insert(sessionsTable).values({ sid, sess: session as unknown as Record<string, unknown>, expire: new Date(Date.now() + SESSION_TTL) });
    return sid;
  });
}
