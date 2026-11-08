import type { RtEvent, RtEventInput } from "@workspace/api-zod";

export class RtError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function rtDate(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      value < "2000-01-01" || value > "2100-12-31" ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new RtError(400, "Selecione uma data válida para o pregão.");
  }
  return value;
}
export function rtNumber(value: string): number {
  const trimmed = value.trim();
  // Accept plain decimals or Brazilian decimal comma with optional thousands.
  const normalized = trimmed.includes(",") ? trimmed.replace(/\./g, "").replace(",", ".") : trimmed;
  if (!(trimmed.includes(",") ? /^-?(?:\d+|\d{1,3}(?:\.\d{3})+),\d+$/.test(trimmed) : /^-?\d+(?:\.\d+)?$/.test(trimmed))) {
    throw new RtError(400, "Informe um número válido, usando vírgula ou ponto para decimais.");
  }
  const number = Number(normalized);
  if (!Number.isFinite(number) || Math.abs(number) > 1_000_000_000_000) throw new RtError(400, "Número fora do limite permitido.");
  return number;
}
export function rtValue(event: Pick<RtEvent, "kind" | "minimum" | "maximum" | "options">, input: string): string {
  const value = input.trim();
  if (!value || value.length > 2000) throw new RtError(400, "Preencha a resposta (até 2000 caracteres).");
  if (event.kind === "boolean") {
    if (!["true", "false"].includes(value)) throw new RtError(400, "Selecione Sim ou Não.");
  } else if (event.kind === "integer" || event.kind === "decimal") {
    const number = rtNumber(value);
    if (event.kind === "integer" && !Number.isSafeInteger(number)) throw new RtError(400, "Informe um número inteiro.");
    if ((event.minimum !== null && number < event.minimum) || (event.maximum !== null && number > event.maximum)) {
      throw new RtError(400, `A resposta deve estar entre ${event.minimum ?? "sem mínimo"} e ${event.maximum ?? "sem máximo"}.`);
    }
    return String(number);
  } else if (event.kind === "choice" && !event.options.includes(value)) {
    throw new RtError(400, "Escolha uma das opções cadastradas.");
  }
  return value;
}
export function rtEventInput(input: RtEventInput): RtEventInput {
  if (!Number.isSafeInteger(input.categoryId) || input.categoryId > 2147483647 ||
      !Number.isSafeInteger(input.position) ||
      (input.version !== undefined && !Number.isSafeInteger(input.version))) {
    throw new RtError(400, "Identificadores e ordem devem ser inteiros.");
  }
  const name = input.name.trim(), unit = input.unit.trim();
  const numeric = ["integer", "decimal"].includes(input.kind);
  const options = input.options.map(v => v.trim());
  if (!name || (input.minimum !== null && !Number.isFinite(input.minimum)) || (input.maximum !== null && !Number.isFinite(input.maximum))) throw new RtError(400, "Informe nome e limites válidos.");
  if (input.minimum !== null && input.maximum !== null && input.minimum > input.maximum) throw new RtError(400, "O mínimo não pode ser maior que o máximo.");
  if (!numeric && (input.minimum !== null || input.maximum !== null)) throw new RtError(400, "Limites só se aplicam a respostas numéricas.");
  if (input.kind === "integer" && [input.minimum, input.maximum].some(v => v !== null && !Number.isSafeInteger(v))) throw new RtError(400, "Os limites devem ser inteiros.");
  if (input.kind === "choice" && (!options.length || options.some(v => !v) || new Set(options).size !== options.length)) throw new RtError(400, "Cadastre opções distintas e não vazias.");
  if (input.kind !== "choice" && options.length) throw new RtError(400, "Opções só se aplicam à seleção única.");
  return { ...input, name, unit, options, reminder: input.reminder.trim() };
}
