import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { createWorker, PSM } from "tesseract.js";

export class ComparisonError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function calendarDate(value: unknown, monday = false): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new ComparisonError(400, "Data inválida.");
  const d = new Date(`${value}T12:00:00Z`);
  if (!Number.isFinite(d.valueOf()) || d.toISOString().slice(0, 10) !== value || value < "2000-01-01" || value > "2100-12-31") throw new ComparisonError(400, "Data inválida.");
  if ((monday && d.getUTCDay() !== 1) || (!monday && [0, 6].includes(d.getUTCDay()))) throw new ComparisonError(400, monday ? "Selecione a segunda-feira da semana." : "Selecione um dia de segunda a sexta.");
  return value;
}

export function plusDays(date: string, count: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + count);
  return d.toISOString().slice(0, 10);
}

export function moneyCents(value: number | null) {
  if (value === null) return null;
  if (!Number.isFinite(value) || Math.abs(value) > 1e9 || Math.abs(value * 100 - Math.round(value * 100)) > 0.0001) throw new ComparisonError(400, "Informe um valor monetário com até duas casas decimais.");
  return Math.round(value * 100);
}

export function parsePerformanceText(text: string, expectedDate: string) {
  const normalized = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const dates = [...normalized.matchAll(/\b(\d{2})\s*\/\s*(\d{2})\s*\/\s*(\d{4})\b/g)]
    .map(m => `${m[3]}-${m[2]}-${m[1]}`);
  if (!dates.length) throw new ComparisonError(422, "Não foi possível identificar o período do relatório. Confira o print ou informe o resultado manualmente.");
  if (dates.some(d => d !== expectedDate)) throw new ComparisonError(422, "O relatório abrange outro dia ou vários dias. Envie no Meu Caminho um relatório apenas deste dia; o total não pode ser distribuído automaticamente.");
  const matches = [...normalized.matchAll(/resultado\s+total\s*[:|]?\s*(?:R\s*)?\$?\s*(\(?\s*-?\s*\d[\d.]*,\d{2}\s*\)?)/gi)];
  const values = matches.map(m => {
    const raw = m[1].replace(/\s/g, "");
    const negative = raw.startsWith("(") || raw.startsWith("-");
    const numeric = Number(raw.replace(/[().-]/g, "").replace(",", "."));
    return moneyCents(negative ? -numeric : numeric)!;
  });
  if (!values.length || new Set(values).size !== 1) throw new ComparisonError(422, "Não foi possível ler um único campo “Resultado Total”. Use um print mais nítido ou informe o resultado manualmente.");
  return { cents: values[0], date: expectedDate, label: "Resultado Total" };
}

let busy = false;
export async function recognizePerformance(bytes: Buffer, date: string) {
  if (busy) throw new ComparisonError(429, "Há uma leitura em andamento. Aguarde alguns segundos e tente novamente.");
  busy = true;
  let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const job = async () => {
      const image = sharp(bytes, { limitInputPixels: 40_000_000, failOn: "warning" });
      const meta = await image.metadata();
      if (!meta.width || !meta.height || !["jpeg", "png", "webp"].includes(meta.format ?? "")) throw new ComparisonError(422, "O relatório precisa ser uma imagem JPEG, PNG ou WebP legível.");
      // This report places its period and totals in the header; limit OCR work,
      // but never persist cropped images or recognized account identifiers.
      const height = Math.min(meta.height, Math.max(90, Math.round(meta.height * .32)));
      const crop = image.extract({ left: 0, top: 0, width: meta.width, height });
      // Keep the original color/alpha contrast: forced inversion loses the
      // green total on dark trading-platform screenshots.
      const prepared = await crop.resize({ width: Math.min(3260, Math.max(2400, meta.width * 4)), withoutEnlargement: false }).png().toBuffer();
      const require = createRequire(import.meta.url);
      const langPath = join(dirname(require.resolve("@tesseract.js-data/eng/package.json")), "4.0.0");
      worker = await createWorker("eng", 1, { langPath, gzip: true, cacheMethod: "none", errorHandler: () => {} });
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      const { data } = await worker.recognize(prepared);
      return parsePerformanceText(data.text, date);
    };
    return await Promise.race([
      job(),
      new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new ComparisonError(504, "A leitura demorou demais. Tente um print menor ou informe o resultado manualmente.")), 45_000); }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
    await worker?.terminate();
    busy = false;
  }
}
