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
  return Number(value.trim().replace(/\./g, '').replace(',', '.'));
}

export function parseCSV(csvText: string): ParsedMarketData {
  const lines = csvText.split(/\r?\n/).filter(line => line.trim() !== '');
  if (lines.length < 2) throw new Error("O arquivo está vazio ou não contém linhas de dados.");

  const header = lines[0].toLowerCase().split(';').map((column) => column.trim());
  const requiredColumns = ["ativo", "data", "hora", "abertura", "fechamento", "volume", "quantidade"];
  const hasRequiredColumns = requiredColumns.every((column) => header.some((value) => value.includes(column)));
  if (!hasRequiredColumns || !header.some((value) => value.includes("ximo")) || !header.some((value) => value.includes("nimo"))) {
    throw new Error("Cabeçalho inválido. O arquivo deve conter: Ativo, Data, Hora, Abertura, Máximo, Mínimo, Fechamento, Volume, Quantidade");
  }

  const data1m: Candle[] = [];
  const symbols = new Set<string>();
  let skippedRows = 0;
  
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(';').map((column) => column.trim());
    if (cols.length < 9) {
      skippedRows++;
      continue;
    }
    
    const [ativo, dataStr, horaStr, ab, mx, mn, fe, volStr, qtdStr] = cols;
    
    if (!ativo.toUpperCase().startsWith("WIN")) {
      skippedRows++;
      continue;
    }
    
    const dateMatch = dataStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    const timeMatch = horaStr.match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
    if (!dateMatch || !timeMatch) {
      skippedRows++;
      continue;
    }
    
    const [, day, month, year] = dateMatch;
    const [, hour, minute, second = "00"] = timeMatch;
    // Preserve Sao Paulo wall-clock fields in UTC so bucket boundaries are
    // stable even when the browser itself is in a different timezone.
    const time = Date.UTC(+year, +month - 1, +day, +hour, +minute, +second);
    const values = [ab, mx, mn, fe, volStr, qtdStr].map(parseBrazilianNumber);

    if (values.some((value) => !Number.isFinite(value))) {
      skippedRows++;
      continue;
    }

    const [open, high, low, close, volume, quantity] = values;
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
      volume,
      quantity
    });
    symbols.add(ativo.toUpperCase());
  }

  data1m.sort((a, b) => a.time - b.time);

  if (data1m.length === 0) {
    throw new Error("Nenhuma linha válida de WINFUT foi encontrada. Confira o ativo, as datas e os valores numéricos.");
  }

  if (symbols.size > 1) {
    throw new Error("O arquivo contém mais de um contrato WIN. Importe um contrato por vez.");
  }
  
  return { candles: data1m, symbol: [...symbols][0], skippedRows };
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
