import React, { useState, useEffect, useCallback } from "react";
import { parseCSV, aggregateTimeframe, aggregateDaily, Candle } from "@/lib/csv-parser";
import { CandlestickChart, ChartHoverData, TIMEFRAME_COLORS } from "@/components/chart/WinfutCanvas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Upload, LineChart, Loader2, AlertCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
// Vite copies the original ISO-8859-1 file as an asset instead of parsing it as source.
// @ts-ignore
import sampleCsvUrl from "@assets/0_WINV26_F_0_1min_18-09-2026_19-09-2026_1789819237023.csv?url";

export default function WinfutChart() {
  const [data5m, setData5m] = useState<Candle[]>([]);
  const [data15m, setData15m] = useState<Candle[]>([]);
  const [data30m, setData30m] = useState<Candle[]>([]);
  const [data60m, setData60m] = useState<Candle[]>([]);
  const [dataDaily, setDataDaily] = useState<Candle[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [hoverData, setHoverData] = useState<ChartHoverData | null>(null);
  
  const [overlays, setOverlays] = useState({
    m15: false,
    m30: false,
    m60: false,
    daily: false
  });

  const processCsv = async (arrayBuffer: ArrayBuffer) => {
    try {
      setLoading(true);
      setError(null);
      setWarning(null);
      const decoder = new TextDecoder("iso-8859-1");
      const text = decoder.decode(arrayBuffer);
      
      const parsed = parseCSV(text);
      const data1m = parsed.candles;
      if (parsed.skippedRows > 0) {
        setWarning(`${parsed.skippedRows} ${parsed.skippedRows === 1 ? "linha foi ignorada" : "linhas foram ignoradas"} por conter dados inválidos ou outro ativo.`);
      }
      
      setData5m(aggregateTimeframe(data1m, 5));
      setData15m(aggregateTimeframe(data1m, 15));
      setData30m(aggregateTimeframe(data1m, 30));
      setData60m(aggregateTimeframe(data1m, 60));
      setDataDaily(aggregateDaily(data1m));
      
    } catch (err: any) {
      setError(err.message || "Erro ao processar arquivo");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch(sampleCsvUrl)
      .then(res => {
        if (!res.ok) throw new Error("File not found");
        return res.arrayBuffer();
      })
      .then(processCsv)
      .catch(() => {
        setError("Erro ao carregar arquivo de demonstração.");
        setLoading(false);
      });
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      if (evt.target?.result instanceof ArrayBuffer) {
        processCsv(evt.target.result);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const toggleOverlay = (key: keyof typeof overlays) => {
    setOverlays((previous) => ({
      m15: key === 'm15' ? !previous.m15 : false,
      m30: key === 'm30' ? !previous.m30 : false,
      m60: key === 'm60' ? !previous.m60 : false,
      daily: key === 'daily' ? !previous.daily : false,
    }));
  };

  const handleHoverDataChange = useCallback((data: ChartHoverData) => {
    setHoverData(data);
  }, []);

  const formatPrice = (value: number) =>
    value.toLocaleString("pt-BR", { maximumFractionDigits: 0 });

  const hoverDate = hoverData ? new Date(hoverData.time) : null;
  const hoverDateLabel = hoverDate
    ? `${String(hoverDate.getUTCDate()).padStart(2, "0")}/${String(hoverDate.getUTCMonth() + 1).padStart(2, "0")} ${String(hoverDate.getUTCHours()).padStart(2, "0")}:${String(hoverDate.getUTCMinutes()).padStart(2, "0")}`
    : "";

  return (
    <div className="flex flex-col h-full bg-background p-4 md:p-6 gap-4">
      <div className="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_auto] xl:grid-cols-[auto_auto_minmax(0,1fr)_auto]">
        <div className="md:col-start-1 md:row-start-1">
          <h1 className="text-2xl font-bold font-serif flex items-center gap-2">
            <LineChart className="w-6 h-6 text-primary" />
            Gráfico WINFUT
          </h1>
          <p className="text-muted-foreground text-sm">
            Candles de 5 minutos com leitura simultânea de períodos superiores
          </p>
        </div>

        <div className="hidden min-h-[88px] md:col-span-2 md:row-start-2 md:block xl:col-span-1 xl:col-start-2 xl:row-start-1">
          {hoverData && (
            <div className="font-mono text-[11px] leading-tight">
              <div className="mb-1 font-semibold text-primary">{hoverDateLabel}</div>
              <table className="border-separate border-spacing-x-2 whitespace-nowrap text-right">
                <thead className="text-[9px] uppercase text-muted-foreground">
                  <tr>
                    <th className="text-left">Período</th>
                    <th>A</th>
                    <th>Máx</th>
                    <th>Mín</th>
                    <th>F</th>
                  </tr>
                </thead>
                <tbody>
                  {hoverData.rows.map((row) => (
                    <tr key={row.label}>
                      <td className="text-left font-semibold" style={{ color: row.color }}>{row.label}</td>
                      <td>{formatPrice(row.candle.open)}</td>
                      <td>{formatPrice(row.candle.high)}</td>
                      <td>{formatPrice(row.candle.low)}</td>
                      <td>{formatPrice(row.candle.close)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        
        <div className="flex items-center gap-2 md:col-start-2 md:row-start-1 xl:col-start-4">
          <label className="relative cursor-pointer">
            <Button variant="outline" asChild>
              <span>
                <Upload className="w-4 h-4 mr-2" />
                Carregar CSV
              </span>
            </Button>
            <Input 
              type="file" 
              accept=".csv" 
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              onChange={handleFileUpload}
            />
          </label>
        </div>
      </div>

      {warning && (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Arquivo carregado com ressalvas</AlertTitle>
          <AlertDescription>{warning}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium mr-2">Sobreposições:</span>
        <Button 
          variant="outline"
          size="sm" 
          onClick={() => toggleOverlay('m15')}
          aria-pressed={overlays.m15}
          style={{ 
            borderColor: overlays.m15 ? 'transparent' : TIMEFRAME_COLORS.m15,
            backgroundColor: overlays.m15 ? TIMEFRAME_COLORS.m15 : 'transparent',
            color: overlays.m15 ? 'white' : TIMEFRAME_COLORS.m15
          }}
        >
          15 Min
        </Button>
        <Button 
          variant="outline"
          size="sm" 
          onClick={() => toggleOverlay('m30')}
          aria-pressed={overlays.m30}
          style={{ 
            borderColor: overlays.m30 ? 'transparent' : TIMEFRAME_COLORS.m30,
            backgroundColor: overlays.m30 ? TIMEFRAME_COLORS.m30 : 'transparent',
            color: overlays.m30 ? 'white' : TIMEFRAME_COLORS.m30
          }}
        >
          30 Min
        </Button>
        <Button 
          variant="outline"
          size="sm" 
          onClick={() => toggleOverlay('m60')}
          aria-pressed={overlays.m60}
          style={{ 
            borderColor: overlays.m60 ? 'transparent' : TIMEFRAME_COLORS.m60,
            backgroundColor: overlays.m60 ? TIMEFRAME_COLORS.m60 : 'transparent',
            color: overlays.m60 ? 'white' : TIMEFRAME_COLORS.m60
          }}
        >
          60 Min
        </Button>
        <Button 
          variant="outline"
          size="sm" 
          onClick={() => toggleOverlay('daily')}
          aria-pressed={overlays.daily}
          style={{ 
            borderColor: overlays.daily ? 'transparent' : TIMEFRAME_COLORS.daily,
            backgroundColor: overlays.daily ? TIMEFRAME_COLORS.daily : 'transparent',
            color: overlays.daily ? 'white' : TIMEFRAME_COLORS.daily
          }}
        >
          Diário
        </Button>
      </div>

      <div className="flex-1 min-h-[400px]">
        {loading ? (
          <div className="w-full h-full flex items-center justify-center border rounded-lg bg-card text-muted-foreground">
            <Loader2 className="w-8 h-8 animate-spin" />
            <span className="ml-2">Processando dados...</span>
          </div>
        ) : error ? (
          <Alert variant="destructive" className="max-w-2xl mx-auto mt-8">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Erro ao processar dados</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : data5m.length > 0 ? (
          <CandlestickChart 
            data5m={data5m}
            data15m={data15m}
            data30m={data30m}
            data60m={data60m}
            dataDaily={dataDaily}
            overlays={overlays}
            onHoverDataChange={handleHoverDataChange}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center border rounded-lg bg-card text-muted-foreground">
            Nenhum dado para exibir.
          </div>
        )}
      </div>
    </div>
  );
}