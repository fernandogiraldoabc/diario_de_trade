import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Candle } from '@/lib/csv-parser';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react';

interface ChartProps {
  data5m: Candle[];
  data15m: Candle[];
  data30m: Candle[];
  data60m: Candle[];
  dataDaily: Candle[];
  overlays: {
    m15: boolean;
    m30: boolean;
    m60: boolean;
    daily: boolean;
  };
}

export function CandlestickChart({ data5m, data15m, data30m, data60m, dataDaily, overlays }: ChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [height, setHeight] = useState(400);

  const totalCandles = data5m.length;
  const hasActiveOverlay = overlays.m15 || overlays.m30 || overlays.m60 || overlays.daily;
  const [visibleCount, setVisibleCount] = useState(Math.min(100, totalCandles));
  const [endIndex, setEndIndex] = useState(totalCandles - 1);
  
  const [crosshair, setCrosshair] = useState<{x: number, y: number, index: number} | null>(null);

  useEffect(() => {
    const observer = new ResizeObserver(entries => {
      for (let entry of entries) {
        setWidth(entry.contentRect.width);
        setHeight(entry.contentRect.height);
      }
    });
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);
  
  useEffect(() => {
    setVisibleCount(Math.min(100, data5m.length || 1));
    setEndIndex(data5m.length - 1);
  }, [data5m.length]);

  const safeVisibleCount = Math.max(5, Math.min(visibleCount, totalCandles));
  const safeEndIndex = Math.max(safeVisibleCount - 1, Math.min(totalCandles - 1, endIndex));
  const startIndex = safeEndIndex - safeVisibleCount + 1;
  const visibleCandles = data5m.slice(startIndex, safeEndIndex + 1);
  
  const { minPrice, maxPrice } = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < visibleCandles.length; i++) {
      if (visibleCandles[i].low < min) min = visibleCandles[i].low;
      if (visibleCandles[i].high > max) max = visibleCandles[i].high;
    }
    return { minPrice: min === Infinity ? 0 : min, maxPrice: max === -Infinity ? 1 : max };
  }, [visibleCandles]);
  
  const priceRange = maxPrice - minPrice || 1;
  const yPad = priceRange * 0.1;
  const chartMinY = minPrice - yPad;
  const chartMaxY = maxPrice + yPad;
  const chartRangeY = chartMaxY - chartMinY;

  const getX = (index: number) => {
    const relIndex = index - startIndex;
    return (relIndex + 0.5) * (width / safeVisibleCount);
  };
  const getY = (price: number) => {
    return height - ((price - chartMinY) / chartRangeY) * height;
  };
  
  const candleWidth = (width / safeVisibleCount) * 0.6;

  const zoom = (factor: number) => {
    setVisibleCount((previous) => Math.max(5, Math.min(totalCandles, Math.round(previous * factor))));
  };

  const pan = (direction: number) => {
    setEndIndex((previous) => previous + Math.max(1, Math.round(safeVisibleCount / 5)) * direction);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.deltaY !== 0) {
        const zoomFactor = e.deltaY > 0 ? 1.1 : 0.9;
        setVisibleCount(prev => Math.max(5, Math.min(totalCandles, Math.round(prev * zoomFactor))));
      }
      if (e.deltaX !== 0) {
        const panFactor = Math.round(e.deltaX / 5);
        setEndIndex(prev => prev + panFactor);
      }
    };
    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleNativeWheel);
  }, [totalCandles]);

  const isDragging = useRef(false);
  const lastX = useRef(0);

  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    if (isDragging.current) {
      const deltaX = e.clientX - lastX.current;
      const candlesToMove = -deltaX / (width / safeVisibleCount);
      if (Math.abs(candlesToMove) >= 1) {
        setEndIndex(prev => prev + Math.round(candlesToMove));
        lastX.current = e.clientX;
      }
      setCrosshair(null);
    } else {
      const relIndex = Math.floor(x / (width / safeVisibleCount));
      const index = startIndex + relIndex;
      if (index >= startIndex && index <= safeEndIndex && data5m[index]) {
        setCrosshair({ x: getX(index), y, index });
      } else {
        setCrosshair(null);
      }
    }
  };
  
  const handleMouseDown = (e: React.MouseEvent) => {
    isDragging.current = true;
    lastX.current = e.clientX;
  };

  useEffect(() => {
    const handleMouseUp = () => { isDragging.current = false; };
    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, []);

  const renderHTF = (htfData: Candle[], color: string, strokeWidth: number) => {
    if (!data5m[safeEndIndex] || !data5m[startIndex]) return null;
    const visibleHTF = htfData.filter(hc => 
      hc.time <= data5m[safeEndIndex].time && 
      (hc.time + 24*60*60*1000) >= data5m[startIndex].time
    );

    return visibleHTF.map((hc) => {
      const first5mIdx = data5m.findIndex(c => c.time >= hc.time);
      const nextHcTime = htfData[htfData.indexOf(hc) + 1]?.time || Infinity;
      let last5mIdx = data5m.findIndex(c => c.time >= nextHcTime) - 1;
      if (last5mIdx < 0) last5mIdx = totalCandles - 1;
      
      if (last5mIdx < startIndex || first5mIdx > safeEndIndex) return null;
      
      const xStart = getX(first5mIdx) - candleWidth/2;
      const xEnd = getX(last5mIdx) + candleWidth/2;
      const htfWidth = Math.max(2, xEnd - xStart);
      
      const yHigh = getY(hc.high);
      const yLow = getY(hc.low);
      const yOpen = getY(hc.open);
      const yClose = getY(hc.close);
      const rectY = Math.min(yOpen, yClose);
      const rectH = Math.max(1, Math.abs(yClose - yOpen));
      
      return (
        <g key={`htf-${hc.time}`} className="pointer-events-none" stroke={color}>
          <line
            x1={xStart + htfWidth / 2}
            y1={yHigh}
            x2={xStart + htfWidth / 2}
            y2={rectY}
            strokeWidth={strokeWidth}
          />
          <line
            x1={xStart + htfWidth / 2}
            y1={rectY + rectH}
            x2={xStart + htfWidth / 2}
            y2={yLow}
            strokeWidth={strokeWidth}
          />
          <rect
            x={xStart}
            y={rectY}
            width={htfWidth}
            height={rectH}
            fill="transparent"
            strokeWidth={strokeWidth}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      );
    });
  };

  const candleForTime = (candles: Candle[], time: number) => {
    for (let index = candles.length - 1; index >= 0; index--) {
      if (candles[index].time <= time) return candles[index];
    }
    return null;
  };

  const formatPrice = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  const tooltipRows = crosshair && data5m[crosshair.index]
    ? [
        { label: '5m', candle: data5m[crosshair.index], color: 'hsl(var(--primary))', visible: true },
        { label: '15m', candle: candleForTime(data15m, data5m[crosshair.index].time), color: 'hsl(var(--chart-2))', visible: overlays.m15 },
        { label: '30m', candle: candleForTime(data30m, data5m[crosshair.index].time), color: 'hsl(var(--chart-3))', visible: overlays.m30 },
        { label: '60m', candle: candleForTime(data60m, data5m[crosshair.index].time), color: 'hsl(var(--chart-4))', visible: overlays.m60 },
        { label: 'D', candle: candleForTime(dataDaily, data5m[crosshair.index].time), color: 'hsl(var(--chart-5))', visible: overlays.daily },
      ].filter((row) => row.visible && row.candle)
    : [];

  return (
    <div 
      ref={containerRef} 
      className="w-full h-full relative bg-card border rounded-lg overflow-hidden touch-none select-none"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setCrosshair(null)}
      onMouseDown={handleMouseDown}
      style={{ cursor: isDragging.current ? 'grabbing' : 'crosshair' }}
    >
      <div className="absolute right-2 top-2 z-20 flex gap-1" aria-label="Controles do gráfico">
        <Button type="button" variant="secondary" size="icon" className="h-8 w-8" onClick={() => pan(-1)} aria-label="Ver candles anteriores">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button type="button" variant="secondary" size="icon" className="h-8 w-8" onClick={() => zoom(1.25)} aria-label="Diminuir zoom">
          <Minus className="h-4 w-4" />
        </Button>
        <Button type="button" variant="secondary" size="icon" className="h-8 w-8" onClick={() => zoom(0.8)} aria-label="Aumentar zoom">
          <Plus className="h-4 w-4" />
        </Button>
        <Button type="button" variant="secondary" size="icon" className="h-8 w-8" onClick={() => pan(1)} aria-label="Ver candles posteriores">
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
      <svg width={width} height={height} className="block pointer-events-none">
        {[0, 0.25, 0.5, 0.75, 1].map(ratio => {
          const p = chartMinY + chartRangeY * ratio;
          const y = getY(p);
          return (
            <line key={ratio} x1={0} y1={y} x2={width} y2={y} stroke="var(--border)" strokeDasharray="4 4" opacity={0.5} />
          );
        })}
        {visibleCandles.map((c, i) => {
          const x = getX(startIndex + i);
          const isUp = c.close >= c.open;
          const candleColor = isUp ? "#10b981" : "hsl(var(--destructive))";
          
          return (
            <g
              key={c.time}
              opacity={hasActiveOverlay ? 0.5 : 1}
              className="transition-opacity duration-200"
            >
              <line x1={x} y1={getY(c.high)} x2={x} y2={getY(c.low)} stroke={candleColor} strokeWidth={1.5} />
              <rect 
                x={x - candleWidth/2} 
                y={Math.min(getY(c.open), getY(c.close))} 
                width={Math.max(1, candleWidth)} 
                height={Math.max(1, Math.abs(getY(c.close) - getY(c.open)))} 
                fill={candleColor} 
              />
            </g>
          );
        })}

        {overlays.m15 && renderHTF(data15m, "hsl(var(--chart-2))", 2)}
        {overlays.m30 && renderHTF(data30m, "hsl(var(--chart-3))", 2.5)}
        {overlays.m60 && renderHTF(data60m, "hsl(var(--chart-4))", 3)}
        {overlays.daily && renderHTF(dataDaily, "hsl(var(--chart-5))", 3.5)}

        {crosshair && (
          <g>
            <line x1={crosshair.x} y1={0} x2={crosshair.x} y2={height} stroke="hsl(var(--muted-foreground))" strokeDasharray="3 3" />
            <line x1={0} y1={crosshair.y} x2={width} y2={crosshair.y} stroke="hsl(var(--muted-foreground))" strokeDasharray="3 3" />
            <rect x={width - 60} y={crosshair.y - 10} width={60} height={20} fill="hsl(var(--card))" stroke="hsl(var(--border))" />
            <text x={width - 30} y={crosshair.y + 4} fontSize={12} fill="hsl(var(--foreground))" textAnchor="middle">
              {(chartMinY + chartRangeY * (1 - crosshair.y / height)).toFixed(0)}
            </text>
          </g>
        )}

        {visibleCandles.length > 0 && [0, Math.floor((visibleCandles.length - 1) / 2), visibleCandles.length - 1].map((visibleIndex) => {
          const candle = visibleCandles[visibleIndex];
          const date = new Date(candle.time);
          const label = `${String(date.getUTCDate()).padStart(2, '0')}/${String(date.getUTCMonth() + 1).padStart(2, '0')} ${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
          return (
            <text key={`${candle.time}-axis`} x={getX(startIndex + visibleIndex)} y={height - 8} fontSize={11} fill="hsl(var(--muted-foreground))" textAnchor={visibleIndex === 0 ? 'start' : visibleIndex === visibleCandles.length - 1 ? 'end' : 'middle'}>
              {label}
            </text>
          );
        })}
      </svg>
      
      {crosshair && data5m[crosshair.index] && (
        <div className="absolute bottom-8 left-2 z-10 max-w-[calc(100%-1rem)] rounded border bg-card/95 p-2 font-mono text-xs text-card-foreground shadow-sm backdrop-blur-sm">
          {(() => {
            const c = data5m[crosshair.index];
            const date = new Date(c.time);
            const dStr = `${String(date.getUTCDate()).padStart(2, '0')}/${String(date.getUTCMonth()+1).padStart(2, '0')}`;
            const tStr = `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
            return (
              <div className="space-y-1">
                <div className="font-semibold text-primary">{dStr} {tStr}</div>
                <div className="overflow-x-auto">
                  <table className="border-separate border-spacing-x-2 whitespace-nowrap text-right">
                    <thead className="text-[10px] uppercase text-muted-foreground">
                      <tr><th className="text-left">Período</th><th>A</th><th>Máx</th><th>Mín</th><th>F</th><th>Volume</th></tr>
                    </thead>
                    <tbody>
                      {tooltipRows.map((row) => row.candle && (
                        <tr key={row.label}>
                          <td className="text-left font-semibold" style={{ color: row.color }}>{row.label}</td>
                          <td>{formatPrice(row.candle.open)}</td>
                          <td>{formatPrice(row.candle.high)}</td>
                          <td>{formatPrice(row.candle.low)}</td>
                          <td>{formatPrice(row.candle.close)}</td>
                          <td>{(row.candle.volume / 1000000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}M</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}