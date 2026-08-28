/**
 * Design reminder — the chart remains an execution proof, not a zone-drawing surface.
 */
import { useEffect, useRef } from "react";
import { CandlestickSeries, ColorType, LineSeries, createChart, createSeriesMarkers, type IChartApi, type UTCTimestamp } from "lightweight-charts";
import type { Candle, MarketId } from "@/lib/trading/types";
import { MARKETS } from "@/lib/trading/config";
import type { BacktestTrace } from "@/lib/trading/backtest-report";
import { getClosedTraceCandles, getTraceCloseTime } from "@/lib/trading/trade-trace";
import type { TrendlineOverlay } from "@/lib/trading/strategy-analysis";

export type AnalysisOverlay = { levels: Array<{ price: number; title: string; color: string; lineStyle?: 0 | 1 | 2 | 3 | 4 }>; trendlines?: TrendlineOverlay[]; label?: string };

const exactTime = (time: number | null) => time ? new Date(time * 1000).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" }) + " EAT" : "—";
const exactPrice = (price: number) => price.toString();

export default function MarketChart({ candles, market, entry, trace, analysis }: { candles?: Candle[]; market: MarketId; entry?: { entry: number; sl: number; tp: number }; trace?: BacktestTrace; positions?: BacktestTrace[]; analysis?: AnalysisOverlay }) {
  const container = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const displayCandles = trace ? (candles ?? getClosedTraceCandles(trace)).filter((candle) => candle.time <= getTraceCloseTime(trace)) : candles;

  useEffect(() => {
    if (!container.current || !displayCandles?.length) return;
    const instance = createChart(container.current, { width: container.current.clientWidth, height: 414, layout: { background: { type: ColorType.Solid, color: "#101315" }, textColor: "#8B939B", fontFamily: "IBM Plex Mono, monospace", fontSize: 11 }, grid: { vertLines: { color: "rgba(255,255,255,0.035)" }, horzLines: { color: "rgba(255,255,255,0.035)" } }, rightPriceScale: { borderColor: "rgba(255,255,255,0.08)" }, timeScale: { borderColor: "rgba(255,255,255,0.08)", timeVisible: true, secondsVisible: false }, crosshair: { vertLine: { color: "rgba(217,164,65,0.28)", labelBackgroundColor: "#272015" }, horzLine: { color: "rgba(217,164,65,0.28)", labelBackgroundColor: "#272015" } } });
    chart.current = instance;
    const series = instance.addSeries(CandlestickSeries, { upColor: "#85C791", downColor: "#D67165", borderVisible: false, wickUpColor: "#85C791", wickDownColor: "#D67165", priceLineVisible: false, lastValueVisible: true });
    series.setData(displayCandles.map((candle) => ({ time: candle.time as UTCTimestamp, open: candle.open, high: candle.high, low: candle.low, close: candle.close })));

    const levels = trace ? { entry: trace.entry, sl: trace.sl, tp: trace.tp } : entry;
    if (levels) {
      series.createPriceLine({ price: levels.entry, color: "#D9A441", lineWidth: 2, lineStyle: 2, axisLabelVisible: true, title: "ENTRY" });
      series.createPriceLine({ price: levels.sl, color: "#D67165", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "SL" });
      series.createPriceLine({ price: levels.tp, color: "#85C791", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "TP" });
    }

    if (trace) {
      const closeMarkerTime = (trace.closeCandle?.time ?? trace.closeTime ?? trace.setupTime) as UTCTimestamp;
      const markers = [] as Array<{ time: UTCTimestamp; position: "aboveBar" | "belowBar"; color: string; shape: "arrowUp" | "arrowDown" | "square"; text: string }>;
      markers.push({ time: trace.setupTime as UTCTimestamp, position: trace.direction === "bullish" ? "belowBar" : "aboveBar", color: "#D9A441", shape: "square", text: "SIGNAL" });
      if (trace.touchTime) markers.push({ time: trace.touchTime as UTCTimestamp, position: trace.direction === "bullish" ? "belowBar" : "aboveBar", color: "#F0D18B", shape: trace.direction === "bullish" ? "arrowUp" : "arrowDown", text: "ENTRY" });
      markers.push({ time: closeMarkerTime, position: trace.result === "TP" ? "aboveBar" : "belowBar", color: trace.result === "TP" ? "#85C791" : trace.result === "SL" ? "#D67165" : trace.result === "AMBIGUOUS" ? "#A78BFA" : "#A7AFB7", shape: trace.result === "TP" ? "arrowDown" : trace.result === "SL" ? "arrowUp" : "square", text: trace.result === "AMBIGUOUS" ? "AMBIGU" : trace.result });
      createSeriesMarkers(series, markers);
    }

    analysis?.levels.forEach((level) => series.createPriceLine({ price: level.price, color: level.color, lineWidth: 1, lineStyle: level.lineStyle ?? 1, axisLabelVisible: true, title: level.title }));
    analysis?.trendlines?.forEach((line) => {
      const trendlineSeries = instance.addSeries(LineSeries, { color: line.color, lineWidth: 2, lineStyle: line.broken ? 2 : 0, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
      trendlineSeries.setData(line.points.map((point) => ({ time: point.time as UTCTimestamp, value: point.price })));
    });
    instance.timeScale().fitContent();
    const drawTradeMarkers = () => {
      const parent = container.current;
      if (!parent || !trace) return;
      parent.querySelector("[data-trade-markers]")?.remove();
      const resultLevel = trace.result === "TP" ? trace.tp : trace.result === "SL" ? trace.sl : trace.entry;
      const resultTone = trace.result === "TP"
        ? { color: "#85C791", label: "FIN TP" }
        : trace.result === "SL"
          ? { color: "#D67165", label: "FIN SL" }
          : trace.result === "MISSED"
            ? { color: "#D9A441", label: "FIN MISSED" }
            : { color: "#A7AFB7", label: `FIN ${trace.result}` };
      const group = document.createElement("div");
      group.dataset.tradeMarkers = trace.result;
      Object.assign(group.style, { position: "absolute", inset: "0", pointerEvents: "none", zIndex: "3" });
      const appendMarker = (kind: string, time: number, price: number, color: string, alignEnd = false) => {
        const x = instance.timeScale().timeToCoordinate(time as UTCTimestamp);
        const y = series.priceToCoordinate(price);
        if (x === null || y === null) return;
        const line = document.createElement("span");
        Object.assign(line.style, { position: "absolute", left: `${x}px`, top: "8px", bottom: "25px", borderLeft: `1px dashed ${color}`, opacity: "0.9" });
        const dot = document.createElement("span");
        Object.assign(dot.style, { position: "absolute", left: `${x - 4}px`, top: `${y - 4}px`, width: "8px", height: "8px", borderRadius: "999px", background: color, boxShadow: "0 0 0 2px #101315" });
        const label = document.createElement("span");
        label.textContent = `${kind} · ${exactTime(time)} · ${exactPrice(price)}`;
        Object.assign(label.style, { position: "absolute", left: `${alignEnd ? x - 5 : x + 5}px`, top: `${Math.max(5, y - 25)}px`, transform: alignEnd ? "translateX(-100%)" : "none", whiteSpace: "nowrap", padding: "2px 4px", background: "#101315", border: `1px solid ${color}`, fontFamily: "IBM Plex Mono, monospace", fontSize: "9px", color, lineHeight: "1.2" });
        group.append(line, dot, label);
      };
      appendMarker("SIGNAL", trace.setupTime, trace.entry, "#D9A441");
      if (trace.touchTime) appendMarker("ENTRY / TOUCH", trace.touchTime, trace.entry, "#F0D18B");
      else appendMarker("ENTRY NON TOUCHÉE", trace.sessionCloseTime ?? trace.setupTime, trace.entry, "#A7AFB7");
      appendMarker(resultTone.label, trace.closeTime ?? trace.sessionCloseTime ?? trace.setupTime, resultLevel, resultTone.color, true);
      parent.appendChild(group);
    };
    requestAnimationFrame(drawTradeMarkers);
    instance.timeScale().subscribeVisibleTimeRangeChange(drawTradeMarkers);
    const observer = new ResizeObserver(([event]) => { instance.applyOptions({ width: event.contentRect.width }); requestAnimationFrame(drawTradeMarkers); });
    observer.observe(container.current);
    return () => { observer.disconnect(); instance.timeScale().unsubscribeVisibleTimeRangeChange(drawTradeMarkers); container.current?.querySelector("[data-trade-markers]")?.remove(); instance.remove(); };
  }, [displayCandles, entry, trace, analysis]);

  if (!displayCandles?.length) return <div className="relative flex h-[414px] items-center justify-center overflow-hidden bg-[#101315]"><div className="absolute inset-0 bg-[url('/manus-storage/pro-trading-market-atlas_470be70d.jpg')] bg-cover bg-center opacity-25" /><div className="relative max-w-sm border border-white/[0.09] bg-[#101315]/90 px-6 py-5 text-center backdrop-blur-md"><p className="font-mono text-[10px] tracking-[0.16em] text-[#D9A441]">FLUX PUBLIC</p><p className="mt-2 font-display text-sm font-medium text-[#E7EAEE]">Données indisponibles</p><p className="mt-2 text-xs leading-5 text-[#7D858E]">La source n’a pas fourni de bougies exploitables pour {MARKETS[market].label}. Aucun signal n’est calculé.</p></div></div>;

  const resultPrice = trace?.result === "TP" ? trace.tp : trace?.result === "SL" ? trace.sl : trace?.result === "BE" ? trace.entry : null;
  return <div className="relative h-[414px] w-full" aria-label={`Graphique chandeliers ${market}`}><div ref={container} className="h-full w-full" />{trace && <div className="absolute left-3 top-3 max-w-[calc(100%-1.5rem)] border border-white/[0.12] bg-[#101315]/95 p-2.5 font-mono text-[9px] shadow-xl"><div className="flex flex-wrap gap-x-3 gap-y-1"><span className="text-[#F0D18B]">{trace.orderType.replace("_", " ")}</span><span className="text-[#C5CDD3]">SIGNAL {exactTime(trace.setupTime)}</span></div><div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 border-t border-white/[0.08] pt-1.5"><span className="text-[#F0D18B]">ENTRY {exactPrice(trace.entry)}</span><span className={trace.touchTime ? "text-[#F0D18B]" : "text-[#A7AFB7]"}>{trace.touchTime ? `TOUCH ${exactTime(trace.touchTime)}` : "MISSED"}</span><span className={trace.result === "TP" ? "text-[#A7DAB1]" : trace.result === "SL" ? "text-[#E89F96]" : "text-[#C5CDD3]"}>{trace.result}{resultPrice !== null ? ` ${exactPrice(resultPrice)}` : ""}</span></div></div>}</div>;
}
