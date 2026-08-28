import { ENV } from "./_core/env";

export const marketIds = ["XAUUSD", "USDJPY", "GBPUSD", "BTCUSD"] as const;
export const timeframes = ["M1", "M5", "M15", "H1", "H4", "D1"] as const;

export type LiveMarketId = (typeof marketIds)[number];
export type LiveTimeframe = (typeof timeframes)[number];
export type LiveCandle = { time: number; open: number; high: number; low: number; close: number; volume: number };

const symbols: Record<LiveMarketId, string> = {
  XAUUSD: "XAU/USD",
  USDJPY: "USD/JPY",
  GBPUSD: "GBP/USD",
  BTCUSD: "BTC/USD",
};

const intervals: Record<LiveTimeframe, string> = { M1: "1min", M5: "5min", M15: "15min", H1: "1h", H4: "4h", D1: "1day" };
const cache = new Map<string, { expiresAt: number; candles: LiveCandle[] }>();
const inFlight = new Map<string, Promise<LiveCandle[]>>();

type TwelveValue = { datetime?: string; open?: string; high?: string; low?: string; close?: string; volume?: string };
type TwelvePayload = { status?: string; code?: number; message?: string; values?: TwelveValue[] };

function toUnixSeconds(datetime: string) {
  const time = Date.parse(`${datetime.replace(" ", "T")}Z`);
  return Number.isFinite(time) ? Math.floor(time / 1000) : Number.NaN;
}

export async function getLiveMarketCandles(market: LiveMarketId, timeframe: LiveTimeframe): Promise<LiveCandle[]> {
  const key = `${market}:${timeframe}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.candles;
  if (!ENV.twelveDataApiKey) throw new Error("Accès Twelve Data indisponible côté serveur");

  const running = inFlight.get(key);
  if (running) return running;

  const request = (async () => {
    try {
      const url = new URL("https://api.twelvedata.com/time_series");
      url.searchParams.set("symbol", symbols[market]);
      url.searchParams.set("interval", intervals[timeframe]);
      // 100 bougies suffisent à l’analyse locale et restent dans le quota API gratuit par minute.
      url.searchParams.set("outputsize", timeframe === "D1" ? "120" : "100");
      url.searchParams.set("timezone", "UTC");
      url.searchParams.set("order", "ASC");
      url.searchParams.set("apikey", ENV.twelveDataApiKey);

      const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      const payload = await response.json() as TwelvePayload;
      if (!response.ok || payload.status === "error" || !payload.values) {
        throw new Error(payload.message ?? `Twelve Data indisponible (${response.status})`);
      }

      const candles = payload.values.map((value) => ({
        time: value.datetime ? toUnixSeconds(value.datetime) : Number.NaN,
        open: Number(value.open), high: Number(value.high), low: Number(value.low), close: Number(value.close), volume: Number(value.volume ?? 0),
      })).filter((candle) => Number.isFinite(candle.time) && Number.isFinite(candle.open) && Number.isFinite(candle.high) && Number.isFinite(candle.low) && Number.isFinite(candle.close));
      if (!candles.length) throw new Error(`Twelve Data n’a renvoyé aucune bougie valide pour ${market}`);
      cache.set(key, { candles, expiresAt: Date.now() + 65_000 });
      return candles;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, request);
  return request;
}
