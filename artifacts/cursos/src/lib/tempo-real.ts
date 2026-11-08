import { useEffect, useRef } from "react";
import type { RtEvent } from "@workspace/api-client-react";

export const KIND_LABEL: Record<string, string> = {
  boolean: "Sim/Não",
  integer: "Número inteiro",
  decimal: "Número decimal",
  text: "Texto curto",
  choice: "Seleção única",
};

const spFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
export function saoPauloToday() {
  return spFmt.format(new Date());
}
export const MIN_DATE = "2000-01-01";
export const MAX_DATE = "2100-12-31";
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return false;
  return value >= MIN_DATE && value <= MAX_DATE;
}

/** A bare dot is decimal, matching the API; grouping is supported with comma decimals. */
export function parseBrNumber(raw: string): number | null {
  const v = raw.trim();
  let norm: string;
  if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(v)) norm = v.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d+([.,]\d+)?$/.test(v)) norm = v.replace(",", ".");
  else return null;
  const n = Number(norm);
  if (!Number.isFinite(n) || Math.abs(n) > 1e12) return null;
  return n;
}
export function shiftDay(date: string, amount: number) {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + amount));
  return dt.toISOString().slice(0, 10);
}
const longFmt = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export function formatLongDate(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return longFmt.format(new Date(Date.UTC(y, m - 1, d)));
}
const timeFmt = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "America/Sao_Paulo" });
const stampFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
export function formatTime(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "--:--" : timeFmt.format(d);
}
export function formatStamp(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : stampFmt.format(d);
}

export function newUuid() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Validates a raw input for an event snapshot. Returns normalized value or an error. */
export function validateValue(event: RtEvent, raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const v = raw.trim();
  if (!v) return { ok: false, error: event.kind === "boolean" ? "Escolha Sim ou Não." : "Informe uma resposta." };
  switch (event.kind) {
    case "boolean":
      return v === "true" || v === "false" ? { ok: true, value: v } : { ok: false, error: "Escolha Sim ou Não." };
    case "integer":
    case "decimal": {
      const n = parseBrNumber(v);
      if (n === null || (event.kind === "integer" && !Number.isInteger(n))) return { ok: false, error: event.kind === "integer" ? "Use um número inteiro (ex.: -35, 0, 1200), até 1 trilhão em módulo." : "Use um número (ex.: 1,5 ou -1.234,56), até 1 trilhão em módulo." };
      const normalized = String(n);
      if (event.minimum !== null && n < event.minimum) return { ok: false, error: `Mínimo permitido: ${formatNumber(event.minimum)}.` };
      if (event.maximum !== null && n > event.maximum) return { ok: false, error: `Máximo permitido: ${formatNumber(event.maximum)}.` };
      return { ok: true, value: normalized };
    }
    case "text":
      return v.length > 2000 ? { ok: false, error: "Máximo de 2000 caracteres." } : { ok: true, value: v };
    case "choice":
      return event.options.includes(v) ? { ok: true, value: v } : { ok: false, error: "Escolha uma das opções." };
    default:
      return { ok: true, value: v };
  }
}

export function formatNumber(n: number) {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 20 }).format(n);
}

export function displayValue(event: RtEvent, value: string) {
  if (event.kind === "boolean") return value === "true" ? "Sim" : value === "false" ? "Não" : value;
  if (event.kind === "integer" || event.kind === "decimal") {
    const n = parseBrNumber(value) ?? NaN;
    const base = Number.isFinite(n) ? formatNumber(n) : value;
    return event.unit ? `${base} ${event.unit}` : base;
  }
  return value;
}

/** Converts a stored value to the editable input format. */
export function editableValue(event: RtEvent, value: string) {
  if (event.kind === "decimal") { const n = parseBrNumber(value); return n === null ? value : String(n).replace(".", ","); }
  return value;
}

export function errorMessage(err: unknown, fallback = "Não foi possível concluir. Tente novamente.") {
  const e = err as { status?: number; data?: unknown; message?: string } | null;
  const data = e?.data as { error?: string; message?: string } | null | undefined;
  const serverMsg = data?.error ?? data?.message;
  if (e?.status === 409) return serverMsg ? `Conflito: ${serverMsg}` : "Este item mudou em outro lugar. Recarregue e tente de novo.";
  if (e?.status === 403) return "Você não tem permissão para esta ação.";
  if (e?.status === 404) return serverMsg ?? "Item não encontrado. Ele pode ter sido removido.";
  if (serverMsg) return serverMsg;
  if (e?.message) return e.message.replace(/^HTTP \d+ [^:]*:\s*/, "");
  return fallback;
}
export function isConflict(err: unknown) {
  return (err as { status?: number } | null)?.status === 409;
}

/**
 * Guards unsaved work: beforeunload, in-app links (capture), the "Sair" button,
 * and browser back via a sentinel history entry.
 */
type UnsavedState = { dirty: boolean; busy: boolean; message: string };
const unsavedStates = new Set<{ current: UnsavedState }>();
let stopNavigationGuard: (() => void) | null = null;
function startNavigationGuard() {
    if (stopNavigationGuard) return;
    let leaving = false;
    const protectedUrl = window.location.href;
    const active = () => [...unsavedStates].map(s => s.current).filter(s => s.dirty || s.busy);
    const mayLeave = () => {
      if (active().some(s => s.busy)) { window.alert("Aguarde: um salvamento está em andamento."); return false; }
      const state = active()[0];
      return !state || window.confirm(state.message);
    };
    const beforeUnload = (e: BeforeUnloadEvent) => { if (active().length) { e.preventDefault(); e.returnValue = ""; } };
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      const logout = target?.closest("button")?.textContent?.trim() === "Sair";
      if (!anchor && !logout) return;
      if (anchor) {
        if (anchor.target === "_blank" || anchor.dataset.guardSkip === "true") return;
        try {
          const url = new URL(anchor.href, window.location.href);
          if (url.origin !== window.location.origin) return;
          if (url.pathname === window.location.pathname && url.search === window.location.search) return;
        } catch { return; }
      }
      if (!mayLeave()) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    window.history.pushState({ ...window.history.state, rtGuard: true }, "", protectedUrl);
    const onPop = (event: PopStateEvent) => {
      if (leaving || !active().length) return;
      if (mayLeave()) {
        leaving = true;
        if (window.location.href === protectedUrl) { event.stopImmediatePropagation(); window.history.back(); }
      } else {
        // Capture before the router sees the event and unmounts the draft.
        event.stopImmediatePropagation();
        window.history.pushState({ rtGuard: true }, "", protectedUrl);
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop, true);
    stopNavigationGuard = () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop, true);
      stopNavigationGuard = null;
    };
}
export function useUnsavedGuard(dirtyInput: boolean, message = "Há alterações não salvas. Sair mesmo assim?", busy = false) {
  const state = useRef({ dirty: dirtyInput, busy, message });
  state.current = { dirty: dirtyInput, busy, message };
  const active = dirtyInput || busy;
  useEffect(() => {
    if (!active) return;
    unsavedStates.add(state);
    startNavigationGuard();
    return () => {
      unsavedStates.delete(state);
      if (!unsavedStates.size) stopNavigationGuard?.();
    };
  }, [active]);
}
