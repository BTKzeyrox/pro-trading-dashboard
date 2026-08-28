import {
  analyzeConfluence,
  detectAmdPattern,
  detectBreakerBlocks,
  detectCrtPattern,
  detectEqualLevels,
  detectFvg,
  detectLiquiditySweeps,
  detectMarketStructure,
  detectOteEntries,
  detectOrderBlocks,
  detectPo3Pattern,
  detectTurtleSoup,
  findSwingPoints,
} from "./engine";
import { ACTIVE_STRATEGY_IDS } from "./config";
import type { Candle, Direction, MarketId, OrderType } from "./types";

export type TrendlineType = "support" | "resistance";

export interface TrendlineOverlay {
  id: string;
  type: TrendlineType;
  startTime: number;
  startPrice: number;
  endTime: number;
  endPrice: number;
  touches: number;
  broken: boolean;
  color: string;
  points: Array<{ time: number; price: number }>;
}

export interface StrategySetup {
  strategy: string;
  direction: Direction;
  orderType: OrderType;
  entry: number | null;
  score: number;
  eligible: boolean;
  factors: string[];
  reason: string;
}

export interface StrategyAnalysis {
  direction: Direction;
  score: number;
  grade: ReturnType<typeof analyzeConfluence>["grade"];
  smcFactors: string[];
  trendlineScore: number;
  trendlines: TrendlineOverlay[];
  setups: Record<string, StrategySetup>;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const round = (value: number, decimals = 5) => Number(value.toFixed(decimals));

function linePrice(startTime: number, startPrice: number, endTime: number, endPrice: number, time: number) {
  if (endTime === startTime) return endPrice;
  return startPrice + ((endPrice - startPrice) * (time - startTime)) / (endTime - startTime);
}

export function detectTrendlines(candles: Candle[], swingLookback = 3): TrendlineOverlay[] {
  if (candles.length < swingLookback * 2 + 8) return [];
  const marked = findSwingPoints(candles, swingLookback);
  const build = (type: TrendlineType, points: Array<[number, number]>) => {
    const selected = points.slice(-2);
    if (selected.length < 2) return null;
    const [[startTime, startPrice], [anchorTime, anchorPrice]] = selected;
    const tolerance = Math.max(Math.abs(anchorPrice) * 0.0012, (Math.max(...candles.map((item) => item.high)) - Math.min(...candles.map((item) => item.low))) * 0.01);
    const touches = candles.filter((candle) => {
      const expected = linePrice(startTime, startPrice, anchorTime, anchorPrice, candle.time);
      const probe = type === "support" ? candle.low : candle.high;
      return Math.abs(probe - expected) <= tolerance;
    }).length;
    const broken = candles.some((candle) => candle.time > anchorTime && (type === "support" ? candle.close < linePrice(startTime, startPrice, anchorTime, anchorPrice, candle.time) - tolerance : candle.close > linePrice(startTime, startPrice, anchorTime, anchorPrice, candle.time) + tolerance));
    const endTime = candles.at(-1)!.time;
    const endPrice = linePrice(startTime, startPrice, anchorTime, anchorPrice, endTime);
    return { id: `${type}-${startTime}-${anchorTime}`, type, startTime, startPrice, endTime, endPrice, touches, broken, color: broken ? "rgba(140,148,156,0.42)" : type === "support" ? "rgba(133,199,145,0.9)" : "rgba(214,113,101,0.9)", points: [{ time: startTime, price: round(startPrice) }, { time: endTime, price: round(endPrice) }] } satisfies TrendlineOverlay;
  };
  const highs = marked.filter((item) => item.swingHigh).map((item) => [item.time, item.high] as [number, number]);
  const lows = marked.filter((item) => item.swingLow).map((item) => [item.time, item.low] as [number, number]);
  return [build("support", lows), build("resistance", highs)].filter((line): line is TrendlineOverlay => Boolean(line));
}

function trendlineContext(trendlines: TrendlineOverlay[], candles: Candle[], direction: Direction) {
  const current = candles.at(-1);
  if (!current) return { score: 0, aligned: false, distance: null as number | null };
  const relevant = trendlines.filter((line) => !line.broken && (direction === "bullish" ? line.type === "support" : line.type === "resistance"));
  const nearest = relevant.sort((left, right) => Math.abs(left.endPrice - current.close) - Math.abs(right.endPrice - current.close))[0];
  if (!nearest) return { score: 0, aligned: false, distance: null as number | null };
  const distance = Math.abs(nearest.endPrice - current.close) / Math.max(Math.abs(current.close), 1);
  return { score: distance <= 0.0015 ? 10 : distance <= 0.004 ? 6 : 0, aligned: distance <= 0.004, distance };
}

function setup(strategy: string, direction: Direction, orderType: OrderType, entry: number | null, score: number, factors: string[], reason: string, threshold = 75): StrategySetup {
  return { strategy, direction, orderType, entry, score: Math.round(score), eligible: Boolean(entry !== null && factors.length >= 1 && score >= threshold), factors, reason };
}

export function analyzeStrategySetups(m15: Candle[], h1: Candle[], h4: Candle[], currentPrice: number, direction: Direction, timestamp = Date.now(), market?: MarketId): StrategyAnalysis {
  const base = analyzeConfluence(m15, h1, h4, currentPrice, direction, timestamp);
  const structure = detectMarketStructure(h1);
  const blocks = detectOrderBlocks(h1, structure.bosList).filter((item) => item.type === direction && item.valid);
  const fvgs = detectFvg(h1).filter((item) => item.type === direction && (!item.filled || currentPrice >= item.bottom && currentPrice <= item.top));
  const breakers = detectBreakerBlocks(detectOrderBlocks(h1, structure.bosList), h1).filter((item) => item.type === (direction === "bullish" ? "bullish_breaker" : "bearish_breaker"));
  const equal = detectEqualLevels(h1);
  const sweeps = detectLiquiditySweeps(h1, equal.eqh, equal.eql);
  const turtles = detectTurtleSoup(m15).filter((item) => item.type === (direction === "bullish" ? "turtle_soup_bullish" : "turtle_soup_bearish"));
  const trendlines = detectTrendlines(m15);
  const trend = trendlineContext(trendlines, m15, direction);
  const smcFactors = [
    structure.lastBos?.type === direction ? "BOS" : "",
    structure.lastChoch?.type === direction ? "CHoCH" : "",
    blocks.length ? "OB" : "",
    fvgs.length ? "FVG" : "",
    breakers.length ? "BREAKER" : "",
    sweeps.some((item) => item.type === (direction === "bullish" ? "ssl_sweep" : "bsl_sweep")) ? "LIQUIDITY" : "",
    turtles.length ? "TURTLE" : "",
  ].filter(Boolean);
  const comboScore = clamp(base.totalScore + (smcFactors.length >= 2 ? 8 : 0) + (smcFactors.length >= 3 ? 6 : 0) + trend.score, 0, 100);
  const zoneScore = clamp(base.totalScore + (blocks.length ? 8 : 0) + (fvgs.length ? 7 : 0) + (breakers.length ? 5 : 0), 0, 100);
  const hasZone = Boolean(blocks.length || fvgs.length || breakers.length);
  const hasStructure = Boolean(structure.lastBos?.type === direction || structure.lastChoch?.type === direction);
  const smcComboFactors = [...smcFactors, ...(trend.aligned ? ["TRENDLINE"] : [])];
  const limitEntry = blocks.at(-1)?.high ?? fvgs.at(-1)?.mid ?? breakers.at(-1)?.high ?? null;
  const shortEntry = blocks.at(-1)?.low ?? fvgs.at(-1)?.mid ?? breakers.at(-1)?.low ?? null;
  const baseEntry = direction === "bullish" ? limitEntry : shortEntry;
  const bosEntry = structure.lastBos?.type === direction ? structure.lastBos.level : null;
  const setups: Record<string, StrategySetup> = {
    SMC_COMBO: setup("SMC_COMBO", direction, direction === "bullish" ? "BUY_LIMIT" : "SELL_LIMIT", baseEntry, comboScore, smcComboFactors, "BOS/CHoCH + zone + liquidité, avec trendline lorsqu’elle est confirmée", 72),
    TRENDLINE: setup("TRENDLINE", direction, direction === "bullish" ? "BUY_LIMIT" : "SELL_LIMIT", trend.aligned ? trendlines.find((line) => !line.broken && line.type === (direction === "bullish" ? "support" : "resistance"))?.endPrice ?? null : null, base.totalScore * 0.8 + trend.score, trend.aligned ? ["TRENDLINE", ...(hasStructure ? ["STRUCTURE"] : [])] : [], "Retest d’une trendline non cassée, confirmé par la structure", 68),
    SMC_OB: setup("SMC_OB", direction, direction === "bullish" ? "BUY_LIMIT" : "SELL_LIMIT", blocks.at(-1) ? direction === "bullish" ? blocks.at(-1)!.high : blocks.at(-1)!.low : null, zoneScore, blocks.length ? ["OB", ...(blocks.at(-1)!.mitigated ? ["RETEST"] : []), ...(hasStructure ? ["BOS/CHoCH"] : [])] : [], "Order Block confirmé ou retesté après confirmation de structure"),
    SMC_FVG: setup("SMC_FVG", direction, direction === "bullish" ? "BUY_LIMIT" : "SELL_LIMIT", fvgs.at(-1)?.mid ?? null, zoneScore, fvgs.length ? ["FVG", ...(fvgs.at(-1)!.filled ? ["RETEST"] : []), ...(hasStructure ? ["BOS/CHoCH"] : [])] : [], "FVG confirmé ou retesté avec confirmation de structure"),
    SMC_BOS: setup("SMC_BOS", direction, direction === "bullish" ? "BUY_STOP" : "SELL_STOP", bosEntry, base.totalScore, bosEntry !== null ? ["BOS/CHoCH"] : [], "Cassure de structure confirmée"),
    BREAKER: setup("BREAKER", direction, direction === "bullish" ? "BUY_LIMIT" : "SELL_LIMIT", breakers.at(-1) ? (breakers.at(-1)!.high + breakers.at(-1)!.low) / 2 : null, base.totalScore, breakers.length ? ["BREAKER", ...(hasStructure ? ["STRUCTURE"] : [])] : [], "Breaker Block après invalidation d’un OB"),
    IFVG: setup("IFVG", direction, direction === "bullish" ? "BUY_LIMIT" : "SELL_LIMIT", fvgs.at(-1)?.mid ?? null, zoneScore, fvgs.some((item) => item.ifvg) ? ["IFVG", ...(hasStructure ? ["STRUCTURE"] : [])] : [], "FVG inversé utilisé comme support/résistance"),
    TURTLE_SOUP: setup("TURTLE_SOUP", direction, direction === "bullish" ? "BUY_LIMIT" : "SELL_LIMIT", turtles.at(-1)?.level ?? null, base.totalScore, turtles.length ? ["TURTLE", "LIQUIDITY"] : [], "Faux franchissement et rejet d’un extrême"),
    AMD: setup("AMD", direction, direction === "bullish" ? "BUY_LIMIT" : "SELL_LIMIT", null, base.totalScore, detectAmdPattern(m15).some((item) => item.direction === direction) ? ["AMD"] : [], "Sweep de la plage asiatique puis distribution"),
    CRT: setup("CRT", direction, direction === "bullish" ? "BUY_STOP" : "SELL_STOP", null, base.totalScore, detectCrtPattern(m15).some((item) => item.direction === direction) ? ["CRT"] : [], "Cassure d’une bougie d’impulsion et de sa consolidation"),
    FIBO_OTE: setup("FIBO_OTE", direction, direction === "bullish" ? "BUY_LIMIT" : "SELL_LIMIT", null, base.totalScore, [], "Retracement OTE à confirmer par les swings"),
    PO3: setup("PO3", direction, direction === "bullish" ? "BUY_LIMIT" : "SELL_LIMIT", null, base.totalScore, detectPo3Pattern(m15).some((item) => item.direction === direction) ? ["PO3"] : [], "Accumulation, manipulation puis distribution"),
  };
  if (market) void market;
  return { direction, score: comboScore, grade: base.grade, smcFactors: smcComboFactors, trendlineScore: trend.score, trendlines, setups };
}

export function rankStrategySetups(analysis: StrategyAnalysis) {
  return Object.values(analysis.setups).filter((item) => (ACTIVE_STRATEGY_IDS as readonly string[]).includes(item.strategy) && item.factors.length > 0).sort((left, right) => Number(right.eligible) - Number(left.eligible) || right.score - left.score || right.factors.length - left.factors.length);
}

export function strategyEvidenceLabel(setup: StrategySetup | undefined) {
  if (!setup || !setup.factors.length) return "AUCUN SETUP";
  if (setup.eligible) return `PRÊT · ${setup.score}/100`;
  return `CONDITIONNEL · ${setup.factors.length} PREUVES`;
}
