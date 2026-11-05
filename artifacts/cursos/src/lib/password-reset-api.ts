// Enable only after configuring and verifying real Resend delivery.
// This controls presentation only; administrative temporary passwords are independent.
export const EMAIL_PASSWORD_RECOVERY_VISIBLE = false;

export type ResetResult =
  | { ok: true; message: string }
  | { ok: false; status: number; error: string };

const FALLBACK: Record<number, string> = {
  400: "Dados inválidos. Revise as informações e tente novamente.",
  401: "Sua sessão expirou. Entre novamente para continuar.",
  403: "Este link é inválido ou já foi utilizado.",
  429: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
  503: "A recuperação de senha está indisponível no momento.",
};

async function post(path: string, body?: unknown): Promise<ResetResult> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json", "X-Password-Reset": "1" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    return { ok: false, status: 0, error: "Não foi possível conectar ao servidor. Verifique sua conexão." };
  }
  let data: { message?: unknown; error?: unknown } = {};
  try { data = await res.json(); } catch { /* empty body */ }
  if (res.ok && typeof data.message === "string") return { ok: true, message: data.message };
  const error = typeof data.error === "string" && data.error ? data.error : FALLBACK[res.status] ?? "Ocorreu um erro inesperado. Tente novamente.";
  return { ok: false, status: res.status, error };
}

export async function fetchResetStatus(): Promise<{ available: boolean } | null> {
  try {
    const res = await fetch("/api/auth/password-reset/status", { credentials: "include", cache: "no-store" });
    if (!res.ok) return null;
    const d = await res.json();
    return { available: d?.available === true };
  } catch {
    return null;
  }
}

export const requestReset = (email: string) => post("/api/auth/password-reset/request", { email });
export const requestOwnReset = () => post("/api/auth/password-reset/request-self");
export const completeReset = (token: string, password: string, confirmPassword: string) =>
  post("/api/auth/password-reset/complete", { token, password, confirmPassword });

export function utf8Length(s: string) {
  return new TextEncoder().encode(s).length;
}

export const TOKEN_RE = /^[a-f0-9]{64}$/;
