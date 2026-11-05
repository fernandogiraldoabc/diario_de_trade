import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { db, passwordResetAuditTable, passwordResetTokensTable, sessionsTable, usersTable } from "@workspace/db";
import { createSession, getSession, type SessionData } from "./auth";
import { RecoveryError } from "./password-reset";

export const TEMPORARY_PASSWORD_TTL = 24 * 60 * 60 * 1000;

export function publicAuthUser(user: typeof usersTable.$inferSelect) {
  return {
    id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName,
    profileImageUrl: user.profileImageUrl, role: user.role, mustChangePassword: user.mustChangePassword,
  };
}

export async function resetTemporaryPassword(actorId: string, targetId: string) {
  const temporaryPassword = crypto.randomBytes(18).toString("base64url");
  const passwordHash = await bcrypt.hash(temporaryPassword, 12);
  const expiresAt = new Date(Date.now() + TEMPORARY_PASSWORD_TTL);
  await db.transaction(async (tx) => {
    // Check current authority, never the role cached in a browser or session.
    const [actor] = await tx.select().from(usersTable).where(eq(usersTable.id, actorId)).for("update");
    if (actor?.role !== "admin" || actor.mustChangePassword) throw new RecoveryError(403, "Acesso restrito ao administrador.");
    if (actorId === targetId) throw new RecoveryError(409, "Este recurso não redefine a senha do administrador.");
    const [target] = await tx.select().from(usersTable).where(eq(usersTable.id, targetId)).for("update");
    if (!target) throw new RecoveryError(404, "Usuário não encontrado.");
    if (target.role === "admin" || !target.passwordHash) {
      throw new RecoveryError(409, "Disponível somente para alunos e tutores com conta de e-mail e senha.");
    }
    await tx.update(usersTable).set({ passwordHash, mustChangePassword: true, temporaryPasswordExpiresAt: expiresAt })
      .where(eq(usersTable.id, targetId));
    await tx.delete(sessionsTable).where(sql`${sessionsTable.sess}->'user'->>'id' = ${targetId}`);
    await tx.delete(passwordResetTokensTable).where(eq(passwordResetTokensTable.userId, targetId));
    await tx.insert(passwordResetAuditTable).values({
      id: crypto.randomUUID(), actorId, targetId, event: "admin_temporary_password_reset",
    });
  });
  return { temporaryPassword, expiresAt: expiresAt.toISOString() };
}

export async function changeTemporaryPassword(userId: string, sid: string, password: string, confirmPassword: string) {
  if (password !== confirmPassword || [...password].length < 12 || Buffer.byteLength(password, "utf8") > 72) {
    throw new RecoveryError(400, "As senhas devem ser iguais, com pelo menos 12 caracteres e no máximo 72 bytes.");
  }
  const passwordHash = await bcrypt.hash(password, 12);
  return db.transaction(async (tx) => {
    const [user] = await tx.select().from(usersTable).where(eq(usersTable.id, userId)).for("update");
    // Read session again after locking: a concurrent reset must invalidate this request.
    const session = await getSession(sid);
    if (!user || session?.user.id !== userId) throw new RecoveryError(401, "Sessão encerrada. Entre novamente.");
    if (!user.mustChangePassword) throw new RecoveryError(409, "Não há troca de senha pendente.");
    if (!user.temporaryPasswordExpiresAt || user.temporaryPasswordExpiresAt <= new Date()) {
      throw new RecoveryError(401, "A senha temporária venceu. Solicite outra ao administrador.");
    }
    if (await bcrypt.compare(password, user.passwordHash!)) {
      throw new RecoveryError(400, "Escolha uma senha diferente da senha temporária.");
    }
    await tx.update(usersTable).set({ passwordHash, mustChangePassword: false, temporaryPasswordExpiresAt: null })
      .where(eq(usersTable.id, userId));
    await tx.delete(sessionsTable).where(sql`${sessionsTable.sess}->'user'->>'id' = ${userId}`);
    await tx.delete(passwordResetTokensTable).where(eq(passwordResetTokensTable.userId, userId));
    await tx.insert(passwordResetAuditTable).values({
      id: crypto.randomUUID(), actorId: userId, targetId: userId, event: "temporary_password_changed",
    });
    const sessionData: SessionData = { user: { ...publicAuthUser(user), mustChangePassword: false }, access_token: "" };
    return createSession(sessionData, tx);
  });
}
