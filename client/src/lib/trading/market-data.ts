/**
 * Design reminder — Terminal de confiance: public prices are normalized at the
 * boundary and source failures remain explicit instead of being hidden.
 */
import { MARKETS } from "./config";
import type { Candle, MarketId, Timeframe } from "./types";

const YAHOO_BASE = "https://query1.finance.yahoo.com/v8/finance/chart";
const BINANCE_BASE = "https://api.binance.com/api/v3/klines";

const intervalMap: Record<Exclude<Timeframe, "H4">, string> = {
  M1: "1m",
  M5: "5m",
  M15: "15m",
  H1: "1h",
  D1: "1d",
};

const ranges: Record<Timeframe, string> = { M1: "1d", M5: "5d", M15: "5d", H1: "1mo", H4: "1mo", D1: "1y" };

export function normalizeCandles(candles: Array<Partial<Candle>>): Candle[] {
  return candles
    .filter((c): c is Candle => Boolean(c.time && Number.isFinite(c.open) && Number.isFinite(c.high) && Number.isFinite(c.low) && Number.isFinite(c.close)))
    .map((c) => ({ ...c, volume: Number.isFinite(c.volume) ? c.volume : 0 } as Candle))
    .sort((a, b) => a.time - b.time);
}

export async function fetchYahoo(symbol: string, timeframe: Exclude<Timeframe, "H4">, signal?: AbortSignal): Promise<Candle[]> {
  const response = await fetch(`${YAHOO_BASE}/${encodeURIComponent(symbol)}?interval=${intervalMap[timeframe]}&range=${ranges[timeframe]}`, { signal });
  if (!response.ok) throw new Error(`Yahoo Finance indisponible (${response.status})`);
  const payload = await response.json();
  const result = payload?.chart?.result?.[0];
  if (!result?.timestamp || !result?.indicators?.quote?.[0]) throw new Error("Réponse Yahoo Finance incomplète");
  const quote = result.indicators.quote[0];
  return normalizeCandles(result.timestamp.map((time: number, index: number) => ({
    time,
    open: quote.open[index],
    high: quote.high[index],
    low: quote.low[index],
    close: quote.close[index],
    volume: quote.volume[index] ?? 0,
  })));
}

export async function fetchBinance(timeframe: Timeframe, signal?: AbortSignal): Promise<Candle[]> {
  const interval = timeframe === "H4" ? "4h" : intervalMap[timeframe as Exclude<Timeframe, "H4">];
  const response = await fetch(`${BINANCE_BASE}?symbol=BTCUSDT&interval=${interval}&limit=400`, { signal });
  if (!response.ok) throw new Error(`Binance indisponible (${response.status})`);
  const payload: unknown[] = await response.json();
  return normalizeCandles((payload as Array<[number, string, string, string, string, string]>).map((row) => ({
    time: Math.floor(row[0] / 1000), open: Number(row[1]), high: Number(row[2]), low: Number(row[3]), close: Number(row[4]), volume: Number(row[5]),
  })));
}

export function buildH4FromH1(candles: Candle[]): Candle[] {
  const result: Candle[] = [];
  for (let index = 0; index + 3 < candles.length; index += 4) {
    const group = candles.slice(index, index + 4);
    result.push({ time: group[0].time, open: group[0].open, high: Math.max(...group.map((c) => c.high)), low: Math.min(...group.map((c) => c.low)), close: group[3].close, volume: group.reduce((sum, c) => sum + c.volume, 0) });
  }
  return result;
}

export async function fetchMarketCandles(market: MarketId, timeframe: Timeframe, signal?: AbortSignal): Promise<Candle[]> {
  if (market === "BTCUSD") return fetchBinance(timeframe, signal);
  const config = MARKETS[market];
  const h1Data = timeframe === "H4" ? await fetchYahoo(config.yahooSymbol, "H1", signal) : await fetchYahoo(config.yahooSymbol, timeframe, signal);
  return timeframe === "H4" ? buildH4FromH1(h1Data) : h1Data;
}

export async function fetchHighImpactEvents(signal?: AbortSignal): Promise<Array<{ datetime: number; currency: string; event: string; impact: "HIGH"; forecast?: string; previous?: string }>> {
  const response = await fetch("https://nfs.faireconomy.media/ff_calendar_thisweek.json", { signal });
  if (!response.ok) throw new Error("Calendrier économique indisponible");
  const payload: Array<{ date: string; country: string; title: string; impact: string; forecast?: string; previous?: string }> = await response.json();
  return payload.filter((item) => item.impact === "High").map((item) => ({ datetime: new Date(item.date).getTime(), currency: item.country, event: item.title, impact: "HIGH", forecast: item.forecast, previous: item.previous }));
}
