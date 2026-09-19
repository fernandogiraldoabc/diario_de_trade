import React, { useState, useEffect } from "react";
import { parseCSV, aggregateTimeframe, aggregateDaily, Candle } from "@/lib/csv-parser";
import { CandlestickChart } from "@/components/chart/WinfutCanvas";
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
  const [symbol, setSymbol] = useState("WINFUT");
  const [fileName, setFileName] = useState("Arquivo de demonstração");
  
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
      setSymbol(parsed.symbol);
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
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (evt) => {
      if (evt.target?.result instanceof ArrayBuffer) {
        processCsv(evt.target.result);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const toggleOverlay = (key: keyof typeof overlays) => {
    setOverlays(prev => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="flex flex-col h-full bg-background p-4 md:p-6 gap-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-serif flex items-center gap-2">
            <LineChart className="w-6 h-6 text-primary" />
            Gráfico WINFUT
          </h1>
          <p className="text-muted-foreground text-sm">
            Candles de 5 minutos com leitura simultânea de períodos superiores
          </p>
        </div>
        
        <div className="flex items-center gap-2">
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

      {!loading && !error && data5m.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg border bg-card px-3 py-2">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Contrato</div>
            <div className="font-mono text-sm font-semibold">{symbol}</div>
          </div>
          <div className="rounded-lg border bg-card px-3 py-2">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Fonte</div>
            <div className="truncate text-sm font-medium" title={fileName}>{fileName}</div>
          </div>
          <div className="rounded-lg border bg-card px-3 py-2">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Negócios</div>
            <div className="font-mono text-sm font-semibold">
              {data5m.reduce((total, candle) => total + candle.quantity, 0).toLocaleString("pt-BR")} negócios
            </div>
          </div>
          <div className="rounded-lg border bg-card px-3 py-2">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Candles 5 min</div>
            <div className="font-mono text-sm font-semibold">{data5m.length}</div>
          </div>
        </div>
      )}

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
          style={{ 
            borderColor: overlays.m15 ? 'transparent' : 'hsl(var(--chart-2))',
            backgroundColor: overlays.m15 ? 'hsl(var(--chart-2))' : 'transparent',
            color: overlays.m15 ? 'white' : 'hsl(var(--foreground))'
          }}
        >
          15 Min
        </Button>
        <Button 
          variant="outline"
          size="sm" 
          onClick={() => toggleOverlay('m30')}
          style={{ 
            borderColor: overlays.m30 ? 'transparent' : 'hsl(var(--chart-3))',
            backgroundColor: overlays.m30 ? 'hsl(var(--chart-3))' : 'transparent',
            color: overlays.m30 ? 'white' : 'hsl(var(--foreground))'
          }}
        >
          30 Min
        </Button>
        <Button 
          variant="outline"
          size="sm" 
          onClick={() => toggleOverlay('m60')}
          style={{ 
            borderColor: overlays.m60 ? 'transparent' : 'hsl(var(--chart-4))',
            backgroundColor: overlays.m60 ? 'hsl(var(--chart-4))' : 'transparent',
            color: overlays.m60 ? 'white' : 'hsl(var(--foreground))'
          }}
        >
          60 Min
        </Button>
        <Button 
          variant="outline"
          size="sm" 
          onClick={() => toggleOverlay('daily')}
          style={{ 
            borderColor: overlays.daily ? 'transparent' : 'hsl(var(--chart-5))',
            backgroundColor: overlays.daily ? 'hsl(var(--chart-5))' : 'transparent',
            color: overlays.daily ? 'white' : 'hsl(var(--foreground))'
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