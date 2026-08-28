/**
 * Design reminder — Terminal de confiance: externally acquired historical facts
 * remain labelled, traceable and separate from live market data and system rules.
 */
import type { Candle, Direction } from "./types";

export interface MonthlyBacktestRow {
  market: string; sourceSymbol: string; proxy: boolean; strategy: string; rr: number; month: string;
  generatedSignals: number; cancelled: number; missed?: number; be?: number; ambiguous?: number; totalTrades: number; wins: number; losses: number; winRate: number;
  profitFactor: number | null; pnlUsd: number; maxDrawdownPct: number; finalBalance: number; challenge: "OPEN" | "FAILED" | "PASSED";
}

export interface BacktestTrace {
  strategy: string; market: string; sourceSymbol: string; proxy: boolean; direction: Direction; orderType: string; entry: number;
  zone: { top: number; bottom: number; kind: string }; setupTime: number; expiryBars: number; atr: number; sl: number; tp: number;
  status: "TP" | "SL" | "MISSED" | "BE" | "AMBIGUOUS"; touchTime: number | null; closeTime: number | null; result: "TP" | "SL" | "MISSED" | "BE" | "AMBIGUOUS"; pnlR: number; sessionCloseTime?: number; executionCertainty?: "CONFIRMED" | "AMBIGUOUS"; ambiguity?: "ENTRY_AND_EXIT_SAME_CANDLE" | "SL_AND_TP_SAME_CANDLE"; touchCandle?: Candle | null; closeCandle?: Candle | null; candles?: Candle[];
}

export interface StrategyAggregate { strategy: string; totalTrades: number; winRate: number; pnlUsd: number; monthlyPasses: number; monthlyFailures: number; }
export interface OptimizationCandidate { rr: number; totalTrades: number; winRate: number; pnlUsd: number; profitFactor: number | null; monthlyPasses: number; }
export interface OptimizationRow { strategy: string; selected: OptimizationCandidate; candidates: OptimizationCandidate[]; caveat: string; }

export interface HistoricalBacktestReport {
  generatedAt: string;
  basis: { period: string; interval: string; timezone: string; initialCapitalUsd: number; riskUsdPerTrade: number; rrBase: number; maxSignalsPerStrategyPerDay: number; stopRule: string; sameBarRule: string; sessionTimezone?: string; lastSignalTime?: string; forcedCloseTime?: string; strategyPolicy?: string; stopPolicy?: string; monthlyTradePolicy?: string; };
  markets: Array<{ market: string; sourceSymbol: string; proxy: boolean }>;
  aggregate: StrategyAggregate[]; optimization: OptimizationRow[]; monthly: MonthlyBacktestRow[]; monthlyTradeDiagnostics?: Array<{ market: string; month: string; activatedTrades: number; discardedByCap: number; targetMin: number; targetMax: number; meetsTarget: boolean }>; portfolioMonthly?: Array<{ month: string; totalTrades: number; winRate: number; pnlUsd: number }>; traces: BacktestTrace[]; analysisTraces?: BacktestTrace[];
}

export interface HistoricalMarketCandles { market: string; candles: Candle[]; }

export async function fetchHistoricalBacktestReport(signal?: AbortSignal): Promise<HistoricalBacktestReport> {
  const response = await fetch("/manus-storage/specialized-backtest-report_13fab33e.json", { signal });
  if (!response.ok) throw new Error("Rapport historique indisponible");
  return response.json() as Promise<HistoricalBacktestReport>;
}

const candleResources: Record<string, string> = {
  XAUUSD: "/manus-storage/backtest-candles-XAUUSD-2026-reconstructed-v6_9ca64626.json",
  USDJPY: "/manus-storage/backtest-candles-USDJPY-2026-reconstructed-v6_3871f3e2.json",
  GBPUSD: "/manus-storage/backtest-candles-GBPUSD-2026-reconstructed-v6_0dca1505.json",
  BTCUSD: "/manus-storage/backtest-candles-BTCUSD-2026-reconstructed-v6_82ecd176.json",
};

export async function fetchHistoricalMarketCandles(market: string, signal?: AbortSignal): Promise<HistoricalMarketCandles> {
  const resource = candleResources[market];
  if (!resource) throw new Error(`Aucune ressource historique pour ${market}`);
  const response = await fetch(resource, { signal });
  if (!response.ok) throw new Error(`Bougies historiques indisponibles pour ${market}`);
  return response.json() as Promise<HistoricalMarketCandles>;
}
