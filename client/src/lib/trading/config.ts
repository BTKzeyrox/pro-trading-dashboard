/**
 * Design reminder — Terminal de confiance: rules are centralized so the UI cannot
 * visually imply a setup that violates the fixed risk policy.
 */
import type { MarketConfig, MarketId, OrderType, Timeframe } from "./types";

export const TRADING_RULES = {
  rr: 8,
  maxSignalsPerDay: 2,
  minScore: 75,
  allowedOrderTypes: ["BUY_LIMIT", "SELL_LIMIT", "BUY_STOP", "SELL_STOP"] as OrderType[],
};

export const PROPFIRM_RULES = {
  initialCapital: 5000,
  maxDailyLossPct: 0.05,
  maxTotalDdPct: 0.1,
  profitGoalPct: 0.1,
};

export const MARKETS: Record<MarketId, MarketConfig> = {
  XAUUSD: { id: "XAUUSD", label: "Gold", yahooSymbol: "GC=F", slPts: 5, digits: 2, accent: "#D9A441" },
  USDJPY: { id: "USDJPY", label: "USD / JPY", yahooSymbol: "USDJPY=X", slPts: 0.08, digits: 3, accent: "#A5B4FC" },
  GBPUSD: { id: "GBPUSD", label: "GBP / USD", yahooSymbol: "GBPUSD=X", slPts: 0.003, digits: 4, accent: "#C4B5FD" },
  BTCUSD: { id: "BTCUSD", label: "Bitcoin", yahooSymbol: "BTC-USD", binanceSymbol: "BTCUSDT", slPts: 100, digits: 0, accent: "#F5A524" },
};

export const MARKET_LIST = Object.values(MARKETS);

export const ACTIVE_BACKTEST_MARKETS = ["XAUUSD", "USDJPY", "BTCUSD"] as const satisfies readonly MarketId[];
export const ACTIVE_STRATEGY_IDS = ["SMC_BOS"] as const;

export const TIMEFRAMES: Timeframe[] = ["M1", "M5", "M15", "H1", "H4", "D1"];

export const STRATEGIES: Record<string, { description: string; orderTypes: OrderType[]; timeframes: Timeframe[]; bestRegime: string[] }> = {
  SMC_COMBO: { description: "Confluence SMC: BOS/CHoCH + FVG + Order Block + liquidité", orderTypes: ["BUY_LIMIT", "SELL_LIMIT"], timeframes: ["H1", "M15"], bestRegime: ["TRENDING_UP", "TRENDING_DOWN", "BREAKOUT"] },
  TRENDLINE: { description: "Retest d’une trendline support/résistance confirmée", orderTypes: ["BUY_LIMIT", "SELL_LIMIT"], timeframes: ["M15", "H1"], bestRegime: ["TRENDING_UP", "TRENDING_DOWN", "RANGING"] },
  SMC_OB: { description: "Order Block entry after BOS confirmation", orderTypes: ["BUY_LIMIT", "SELL_LIMIT"], timeframes: ["H1", "M15"], bestRegime: ["TRENDING_UP", "TRENDING_DOWN", "BREAKOUT"] },
  SMC_FVG: { description: "Fair Value Gap fill entry", orderTypes: ["BUY_LIMIT", "SELL_LIMIT"], timeframes: ["H1", "M15"], bestRegime: ["RANGING", "TRENDING_UP", "TRENDING_DOWN"] },
  SMC_BOS: { description: "Break of Structure retest", orderTypes: ["BUY_STOP", "SELL_STOP"], timeframes: ["H1", "H4"], bestRegime: ["TRENDING_UP", "TRENDING_DOWN", "BREAKOUT"] },
  AMD: { description: "Asian range sweep + distribution", orderTypes: ["BUY_LIMIT", "SELL_LIMIT"], timeframes: ["M15", "H1"], bestRegime: ["VOLATILE", "RANGING"] },
  CRT: { description: "H4 impulse candle range breakout", orderTypes: ["BUY_STOP", "SELL_STOP"], timeframes: ["H4"], bestRegime: ["TRENDING_UP", "TRENDING_DOWN"] },
  FIBO_OTE: { description: "Fibonacci OTE zone entry (61.8–78.6%)", orderTypes: ["BUY_LIMIT", "SELL_LIMIT"], timeframes: ["H1", "H4"], bestRegime: ["TRENDING_UP", "TRENDING_DOWN"] },
  TURTLE_SOUP: { description: "False breakout reversal at key level", orderTypes: ["BUY_LIMIT", "SELL_LIMIT"], timeframes: ["M15", "H1"], bestRegime: ["RANGING", "VOLATILE"] },
  BREAKER: { description: "Breaker Block retest after OB invalidation", orderTypes: ["BUY_LIMIT", "SELL_LIMIT"], timeframes: ["H1"], bestRegime: ["TRENDING_UP", "TRENDING_DOWN"] },
  IFVG: { description: "Inverse FVG (filled FVG acting as S/R)", orderTypes: ["BUY_LIMIT", "SELL_LIMIT"], timeframes: ["M15", "H1"], bestRegime: ["RANGING", "TRENDING_UP", "TRENDING_DOWN"] },
  PO3: { description: "Power of 3 accumulation-manipulation-distribution", orderTypes: ["BUY_LIMIT", "SELL_LIMIT", "BUY_STOP", "SELL_STOP"], timeframes: ["H1", "H4"], bestRegime: ["RANGING", "BREAKOUT"] },
};
