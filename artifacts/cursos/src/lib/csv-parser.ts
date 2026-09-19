export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  quantity: number;
}

export interface ParsedMarketData {
  candles: Candle[];
  symbol: string;
  skippedRows: number;
}

function parseBrazilianNumber(value: string): number {
  const normalized = value.trim();
  if (!normalized) return Number.NaN;
  return Number(normalized.replace(/\./g, '').replace(',', '.'));
}

function normalizeHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function detectDelimiter(headerLine: string): ";" | "," {
  if (headerLine.includes(";")) return ";";
  if (headerLine.includes(",")) return ",";
  throw new Error(
    "Separador não reconhecido. Exporte o arquivo CSV usando ponto e vírgula ou vírgula.",
  );
}

function parseDelimitedLine(line: string, delimiter: ";" | ","): string[] {
  const columns: string[] = [];
  let current = "";
  let quoted = false;

  for (let index = 0; index < line.length; index++) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index++;
      } else {
        quoted = !quoted;
      }
    } else if (character === delimiter && !quoted) {
      columns.push(current.trim());
      current = "";
    } else {
      current += character;
    }
  }
  columns.push(current.trim());
  return columns;
}

function parseDateTime(dateValue: string, timeValue?: string): number | null {
  const combinedValue = timeValue === undefined
    ? dateValue.trim()
    : `${dateValue.trim()} ${timeValue.trim()}`;
  const match = combinedValue.match(
    /^(\d{2})\/(\d{2})\/(\d{4})[ T]+(\d{2}):(\d{2})(?::(\d{2}))?$/,
  );
  if (!match) return null;

  const [, day, month, year, hour, minute, second = "00"] = match;
  const numericParts = [day, month, year, hour, minute, second].map(Number);
  const [numericDay, numericMonth, numericYear, numericHour, numericMinute, numericSecond] = numericParts;
  if (
    numericMonth < 1 || numericMonth > 12
    || numericDay < 1 || numericDay > 31
    || numericHour > 23
    || numericMinute > 59
    || numericSecond > 59
  ) {
    return null;
  }

  // Preserve Sao Paulo wall-clock fields in UTC so bucket boundaries remain
  // stable even when the browser itself is in a different timezone.
  const timestamp = Date.UTC(
    numericYear,
    numericMonth - 1,
    numericDay,
    numericHour,
    numericMinute,
    numericSecond,
  );
  const parsed = new Date(timestamp);
  if (
    parsed.getUTCFullYear() !== numericYear
    || parsed.getUTCMonth() !== numericMonth - 1
    || parsed.getUTCDate() !== numericDay
  ) {
    return null;
  }
  return timestamp;
}

export function parseCSV(csvText: string): ParsedMarketData {
  const lines = csvText.split(/\r?\n/).filter(line => line.trim() !== '');
  if (lines.length < 2) throw new Error("O arquivo está vazio ou não contém linhas de dados.");

  const delimiter = detectDelimiter(lines[0]);
  const header = parseDelimitedLine(lines[0], delimiter).map(normalizeHeader);
  const combinedDateTimeIndex = header.findIndex(
    (column) => column.includes("data") && column.includes("hora"),
  );
  const dateIndex = header.findIndex(
    (column) => column.includes("data") && !column.includes("hora"),
  );
  const timeIndex = header.findIndex((column) => column.includes("hora"));
  const openIndex = header.findIndex((column) => column.includes("abertura"));
  const highIndex = header.findIndex((column) => column.includes("maxim"));
  const lowIndex = header.findIndex((column) => column.includes("minim"));
  const closeIndex = header.findIndex((column) => column.includes("fechamento"));
  const hasCombinedLayout = (
    combinedDateTimeIndex >= 0
    && combinedDateTimeIndex < openIndex
    && openIndex < highIndex
    && highIndex < lowIndex
    && lowIndex < closeIndex
  );
  const hasSeparateLayout = (
    dateIndex >= 0
    && dateIndex < timeIndex
    && timeIndex < openIndex
    && openIndex < highIndex
    && highIndex < lowIndex
    && lowIndex < closeIndex
  );
  const hasImplicitCombinedLayout = (
    dateIndex >= 0
    && timeIndex < 0
    && dateIndex < openIndex
    && openIndex < highIndex
    && highIndex < lowIndex
    && lowIndex < closeIndex
  );

  if (!hasCombinedLayout && !hasSeparateLayout && !hasImplicitCombinedLayout) {
    throw new Error(
      "Cabeçalho inválido. Use uma destas ordens: Data/Hora; Abertura; Máxima; Mínima; Fechamento ou Data; Hora; Abertura; Máxima; Mínima; Fechamento. Colunas adicionais serão ignoradas.",
    );
  }

  const data1m: Candle[] = [];
  let skippedRows = 0;
  const requiredIndexes = hasCombinedLayout
    ? [combinedDateTimeIndex, openIndex, highIndex, lowIndex, closeIndex]
    : hasSeparateLayout
      ? [dateIndex, timeIndex, openIndex, highIndex, lowIndex, closeIndex]
      : [dateIndex, openIndex, highIndex, lowIndex, closeIndex];
  const greatestRequiredIndex = Math.max(...requiredIndexes);
  
  for (let i = 1; i < lines.length; i++) {
    const cols = parseDelimitedLine(lines[i], delimiter);
    if (cols.length <= greatestRequiredIndex) {
      skippedRows++;
      continue;
    }

    const time = hasCombinedLayout
      ? parseDateTime(cols[combinedDateTimeIndex])
      : hasSeparateLayout
        ? parseDateTime(cols[dateIndex], cols[timeIndex])
        : parseDateTime(cols[dateIndex]);
    if (time === null) {
      skippedRows++;
      continue;
    }

    const values = [
      cols[openIndex],
      cols[highIndex],
      cols[lowIndex],
      cols[closeIndex],
    ].map(parseBrazilianNumber);

    if (values.some((value) => !Number.isFinite(value))) {
      skippedRows++;
      continue;
    }

    const [open, high, low, close] = values;
    if (high < low || high < Math.max(open, close) || low > Math.min(open, close)) {
      skippedRows++;
      continue;
    }
    
    data1m.push({
      time,
      open,
      high,
      low,
      close,
      volume: 0,
      quantity: 0,
    });
  }

  data1m.sort((a, b) => a.time - b.time);

  if (data1m.length === 0) {
    throw new Error(
      "Nenhuma linha válida foi encontrada. Confira a data/hora e os valores de Abertura, Máxima, Mínima e Fechamento.",
    );
  }
  
  return { candles: data1m, symbol: "WINFUT", skippedRows };
}

export function aggregateTimeframe(data1m: Candle[], minutes: number): Candle[] {
  if (minutes === 1) return data1m;
  
  const aggregated: Candle[] = [];
  let currentCandle: Candle | null = null;
  const msPeriod = minutes * 60000;
  
  for (const c of data1m) {
    const anchorTime = Math.floor(c.time / msPeriod) * msPeriod;
    
    if (!currentCandle || currentCandle.time !== anchorTime) {
      if (currentCandle) aggregated.push(currentCandle);
      currentCandle = {
        time: anchorTime,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
        quantity: c.quantity
      };
    } else {
      currentCandle.high = Math.max(currentCandle.high, c.high);
      currentCandle.low = Math.min(currentCandle.low, c.low);
      currentCandle.close = c.close;
      currentCandle.volume += c.volume;
      currentCandle.quantity += c.quantity;
    }
  }
  
  if (currentCandle) aggregated.push(currentCandle);
  return aggregated;
}

export function aggregateDaily(data1m: Candle[]): Candle[] {
  const aggregated: Candle[] = [];
  let currentCandle: Candle | null = null;
  
  for (const c of data1m) {
    const date = new Date(c.time);
    const anchorTime = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    
    if (!currentCandle || currentCandle.time !== anchorTime) {
      if (currentCandle) aggregated.push(currentCandle);
      currentCandle = {
        time: anchorTime,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
        quantity: c.quantity
      };
    } else {
      currentCandle.high = Math.max(currentCandle.high, c.high);
      currentCandle.low = Math.min(currentCandle.low, c.low);
      currentCandle.close = c.close;
      currentCandle.volume += c.volume;
      currentCandle.quantity += c.quantity;
    }
  }
  
  if (currentCandle) aggregated.push(currentCandle);
  return aggregated;
}
