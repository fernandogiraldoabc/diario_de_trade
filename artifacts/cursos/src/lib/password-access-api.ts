import type { PasswordAccessUser, TemporaryPasswordResult } from "@workspace/api-client-react";
export type { PasswordAccessUser, TemporaryPasswordResult } from "@workspace/api-client-react";

export interface ApiFailure extends Error {
  status?: number;
  code?: string;
}

async function readError(response: Response): Promise<ApiFailure> {
  const body = await response.json().catch(() => null) as { error?: string; code?: string } | null;
  const error = new Error(body?.error || "Não foi possível concluir a solicitação.") as ApiFailure;
  error.status = response.status;
  error.code = body?.code;
  return error;
}

export async function listPasswordAccessUsers(): Promise<PasswordAccessUser[]> {
  const response = await fetch("/api/admin/password-access/users", {
    credentials: "include",
    cache: "no-store",
  });
  if (!response.ok) throw await readError(response);
  return response.json() as Promise<PasswordAccessUser[]>;
}

export async function resetPasswordAccess(userId: string): Promise<TemporaryPasswordResult> {
  const response = await fetch(`/api/admin/password-access/users/${encodeURIComponent(userId)}/reset`, {
    method: "POST",
    credentials: "include",
    headers: {
      "X-Password-Reset": "1",
      "Content-Type": "application/json",
    },
  });
  if (!response.ok) throw await readError(response);
  return response.json() as Promise<TemporaryPasswordResult>;
}

export async function changeTemporaryPassword(password: string, confirmPassword: string): Promise<string> {
  const response = await fetch("/api/auth/change-temporary-password", {
    method: "POST",
    credentials: "include",
    headers: {
      "X-Password-Reset": "1",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ password, confirmPassword }),
  });
  if (!response.ok) throw await readError(response);
  const result = await response.json() as { message: string };
  return result.message;
}

export async function logoutLocal(): Promise<void> {
  const response = await fetch("/api/auth/logout-local", {
    method: "POST",
    credentials: "include",
    headers: {
      "X-Password-Reset": "1",
      "Content-Type": "application/json",
    },
  });
  if (!response.ok) throw await readError(response);
}

export function utf8PasswordBytes(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function passwordCharacterCount(value: string): number {
  return [...value].length;
}

export function readableApiError(error: unknown, fallback: string): string {
  if (error instanceof Error) return error.message;
  return fallback;
}
