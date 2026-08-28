/**
 * Design reminder — Terminal de confiance: data contracts are explicit and restrained;
 * every value supports traceability, risk visibility and non-executing analysis.
 */
export type MarketId = "XAUUSD" | "USDJPY" | "GBPUSD" | "BTCUSD";
export type Timeframe = "M1" | "M5" | "M15" | "H1" | "H4" | "D1";
export type Direction = "bullish" | "bearish";
export type OrderType = "BUY_LIMIT" | "SELL_LIMIT" | "BUY_STOP" | "SELL_STOP";
export type SignalStatus = "PENDING" | "ACTIVE" | "TP" | "SL" | "CANCELLED";
export type Regime = "TRENDING_UP" | "TRENDING_DOWN" | "RANGING" | "VOLATILE" | "BREAKOUT";

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketConfig {
  id: MarketId;
  label: string;
  yahooSymbol: string;
  binanceSymbol?: string;
  slPts: number;
  digits: number;
  accent: string;
}

export interface StructurePoint {
  type: "HH" | "HL" | "LH" | "LL";
  level: number;
  time: number;
}

export interface BreakPoint {
  type: Direction;
  level: number;
  time: number;
}

export interface MarketStructure {
  trend: Direction | "ranging";
  lastBos: BreakPoint | null;
  lastChoch: BreakPoint | null;
  swingHighs: Array<[number, number]>;
  swingLows: Array<[number, number]>;
  structurePoints: StructurePoint[];
  bosList: BreakPoint[];
  chochList: BreakPoint[];
}

export interface ScoreBreakdown {
  structure: number;
  zones: number;
  liquidity: number;
  orderflow: number;
  priceAction: number;
  session: number;
}

export interface ConfluenceResult {
  totalScore: number;
  breakdown: ScoreBreakdown;
  valid: boolean;
  direction: Direction;
  currentPrice: number;
  grade: "A+" | "A" | "B+" | "B" | "C" | "F";
  details: {
    structure: { h1Trend: Direction | "ranging"; h4Trend: Direction | "ranging"; lastBos: BreakPoint | null; lastChoch: BreakPoint | null };
    zones: { obCount: number; fvgCount: number; breakerCount: number };
    liquidity: { sweeps: number; turtleSoups: number; eqhCount: number; eqlCount: number };
  };
}

export interface Signal {
  id: string;
  market: MarketId;
  direction: Direction;
  entry: number;
  sl: number;
  tp: number;
  slPts: number;
  tpPts: number;
  rr: number;
  orderType: OrderType;
  strategy: string;
  score: number;
  grade: ConfluenceResult["grade"];
  breakdown: ScoreBreakdown;
  zoneDescription: string;
  regime: Regime;
  timestamp: number;
  session: string;
  status: SignalStatus;
  activatedAt?: number;
  closedAt?: number;
  result?: "TP" | "SL";
  pnlPts?: number;
}

export interface RegimeResult {
  regime: Regime;
  strength: number;
  atr: number;
  atrPercentile: number;
  emaAlignment: boolean;
  emaSlope: number;
  priceRangePct: number;
  bullishBias: boolean;
  bearishBias: boolean;
  recommendedStrategies: string[];
  avoidStrategies: string[];
}

export interface StrategyRecommendation {
  strategy: string;
  relevanceScore: number;
  compatMultiplier: number;
  winRate: number;
  orderTypes: OrderType[];
  timeframes: Timeframe[];
  regimeFit: boolean;
  description: string;
}

export interface PropfirmDashboard {
  initialCapital: number;
  currentBalance: number;
  peakBalance: number;
  todayPnl: number;
  totalPnl: number;
  dailyLossPct: number;
  dailyLossLimit: number;
  dailyUsedPct: number;
  totalDdPct: number;
  totalDdLimit: number;
  totalDdUsedPct: number;
  profitPct: number;
  profitGoalPct: number;
  profitProgressPct: number;
  dailyLossRemaining: number;
  totalDdRemaining: number;
  challengeFailed: boolean;
  challengePassed: boolean;
  alerts: Array<{ type: string; message: string; detail?: string; level: "warning" | "critical" | "fatal" | "success" }>;
  tradesCount: number;
}

export interface BacktestSummary {
  totalTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  profitFactor: number;
  expectancyRr: number;
  maxConsecutiveWins: number;
  maxConsecutiveLosses: number;
  maxDrawdownPct: number;
  totalPnlPts: number;
  avgWinPts: number;
  avgLossPts: number;
  bestTradePts: number;
  worstTradePts: number;
}
