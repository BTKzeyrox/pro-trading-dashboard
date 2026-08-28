/**
 * Design reminder — Terminal de confiance: the engine exposes reasons, gates and
 * calculations instead of pretending to be an execution system or investment adviser.
 */
import { ACTIVE_STRATEGY_IDS, MARKETS, PROPFIRM_RULES, STRATEGIES, TRADING_RULES } from "./config";
import type { BacktestSummary, BreakPoint, Candle, ConfluenceResult, Direction, MarketId, MarketStructure, OrderType, PropfirmDashboard, Regime, RegimeResult, ScoreBreakdown, Signal, StrategyRecommendation, Timeframe } from "./types";

const average = (values: number[]) => values.length ? values.reduce((total, value) => total + value, 0) / values.length : 0;
const round = (value: number, decimals = 2) => Number(value.toFixed(decimals));
const limit = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const uid = () => `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
const dateKey = (time: number) => new Date(time).toISOString().slice(0, 10);

type IndexedCandle = Candle & { swingHigh: boolean; swingLow: boolean };
type OrderBlock = { type: Direction; high: number; low: number; open: number; close: number; time: number; bosLevel: number; valid: boolean; mitigated: boolean };
type Fvg = { type: Direction; top: number; bottom: number; mid: number; time: number; size: number; filled: boolean; ifvg: boolean };
type Breaker = { type: "bullish_breaker" | "bearish_breaker"; high: number; low: number; time: number; valid: boolean };
type EqualLevel = { level: number; times: number[]; touches: number; swept: boolean };
type Sweep = { type: "bsl_sweep" | "ssl_sweep"; level: number; time: number; rejection: number; strength: "strong" | "weak" };
type TurtleSoup = { type: "turtle_soup_bullish" | "turtle_soup_bearish"; level: number; time: number; spike: number; close: number; rejectionStrength: number };

export function findSwingPoints(candles: Candle[], lookback = 5): IndexedCandle[] {
  return candles.map((candle, index) => {
    const window = candles.slice(Math.max(0, index - lookback), Math.min(candles.length, index + lookback + 1));
    const confirmed = index >= lookback && index < candles.length - lookback;
    return { ...candle, swingHigh: confirmed && candle.high === Math.max(...window.map((item) => item.high)), swingLow: confirmed && candle.low === Math.min(...window.map((item) => item.low)) };
  });
}

export function detectMarketStructure(candles: Candle[]): MarketStructure {
  const marked = findSwingPoints(candles);
  const highPoints = marked.filter((candle) => candle.swingHigh);
  const lowPoints = marked.filter((candle) => candle.swingLow);
  const structurePoints: MarketStructure["structurePoints"] = [];
  highPoints.slice(1).forEach((candle, index) => structurePoints.push({ type: candle.high > highPoints[index].high ? "HH" : "LH", level: candle.high, time: candle.time }));
  lowPoints.slice(1).forEach((candle, index) => structurePoints.push({ type: candle.low > lowPoints[index].low ? "HL" : "LL", level: candle.low, time: candle.time }));
  const bosList: BreakPoint[] = [];
  let lastHigh: number | undefined;
  let lastLow: number | undefined;
  marked.forEach((candle) => {
    if (candle.swingHigh) lastHigh = candle.high;
    if (candle.swingLow) lastLow = candle.low;
    if (lastHigh !== undefined && candle.close > lastHigh) { bosList.push({ type: "bullish", level: lastHigh, time: candle.time }); lastHigh = undefined; }
    if (lastLow !== undefined && candle.close < lastLow) { bosList.push({ type: "bearish", level: lastLow, time: candle.time }); lastLow = undefined; }
  });
  const chochList = bosList.slice(1).filter((point, index) => point.type !== bosList[index].type);
  const positive = structurePoints.filter((point) => point.type === "HH" || point.type === "HL").length;
  const negative = structurePoints.filter((point) => point.type === "LH" || point.type === "LL").length;
  const trend = positive > negative * 1.5 ? "bullish" : negative > positive * 1.5 ? "bearish" : "ranging";
  return { trend, lastBos: bosList.at(-1) ?? null, lastChoch: chochList.at(-1) ?? null, swingHighs: highPoints.map((item) => [item.time, item.high]), swingLows: lowPoints.map((item) => [item.time, item.low]), structurePoints, bosList, chochList };
}

export function scoreStructure(structure: MarketStructure): number {
  return Math.min((structure.trend !== "ranging" ? 8 : 0) + (structure.lastBos ? 7 : 0) + (structure.lastChoch ? 5 : 0), 20);
}

export function detectOrderBlocks(candles: Candle[], bosList: BreakPoint[]): OrderBlock[] {
  const blocks: OrderBlock[] = [];
  bosList.forEach((bos) => {
    const bosIndex = candles.findIndex((candle) => candle.time === bos.time);
    if (bosIndex < 3) return;
    for (let index = bosIndex - 1; index >= Math.max(0, bosIndex - 20); index -= 1) {
      const candle = candles[index];
      const isCandidate = bos.type === "bullish" ? candle.close < candle.open : candle.close > candle.open;
      if (isCandidate) { blocks.push({ type: bos.type, high: candle.high, low: candle.low, open: candle.open, close: candle.close, time: candle.time, bosLevel: bos.level, valid: true, mitigated: false }); break; }
    }
  });
  blocks.forEach((block) => {
    const start = candles.findIndex((candle) => candle.time === block.time) + 1;
    candles.slice(start).some((candle) => {
      const touched = candle.low <= block.high && candle.high >= block.low;
      if (touched) block.mitigated = true;
      return touched;
    });
  });
  return blocks;
}

export function detectFvg(candles: Candle[], minGapPct = 0.001): Fvg[] {
  const fvgs: Fvg[] = [];
  for (let index = 0; index < candles.length - 2; index += 1) {
    const first = candles[index]; const third = candles[index + 2];
    if (third.low > first.high && (third.low - first.high) / first.high >= minGapPct) fvgs.push({ type: "bullish", top: third.low, bottom: first.high, mid: (third.low + first.high) / 2, time: candles[index + 1].time, size: third.low - first.high, filled: false, ifvg: false });
    if (third.high < first.low && (first.low - third.high) / first.low >= minGapPct) fvgs.push({ type: "bearish", top: first.low, bottom: third.high, mid: (first.low + third.high) / 2, time: candles[index + 1].time, size: first.low - third.high, filled: false, ifvg: false });
  }
  fvgs.forEach((fvg) => {
    const start = candles.findIndex((candle) => candle.time === fvg.time) + 1;
    candles.slice(start).some((candle) => {
      const filled = fvg.type === "bullish" ? candle.low <= fvg.bottom : candle.high >= fvg.top;
      if (filled) { fvg.filled = true; fvg.ifvg = true; }
      return filled;
    });
  });
  return fvgs;
}

export function detectBreakerBlocks(blocks: OrderBlock[], candles: Candle[]): Breaker[] {
  const breakers: Breaker[] = [];
  blocks.forEach((block) => {
    const start = candles.findIndex((candle) => candle.time === block.time) + 1;
    const invalidation = candles.slice(start).find((candle) => block.type === "bullish" ? candle.close < block.low : candle.close > block.high);
    if (invalidation) breakers.push({ type: block.type === "bullish" ? "bearish_breaker" : "bullish_breaker", high: block.high, low: block.low, time: block.time, valid: true });
  });
  return breakers;
}

export function detectVoidZones(candles: Candle[], threshold = 0.003) {
  return candles.slice(1).flatMap((candle) => {
    const bodyPct = Math.abs(candle.close - candle.open) / candle.open;
    return bodyPct >= threshold ? [{ type: candle.close > candle.open ? "bullish" as Direction : "bearish" as Direction, top: Math.max(candle.open, candle.close), bottom: Math.min(candle.open, candle.close), time: candle.time, strength: bodyPct }] : [];
  });
}

export function scoreBlocks(blocks: OrderBlock[], fvgs: Fvg[], breakers: Breaker[], direction: Direction): number {
  const hasOb = blocks.some((block) => block.type === direction && block.valid && !block.mitigated);
  const hasFvg = fvgs.some((fvg) => fvg.type === direction && !fvg.filled);
  const breakerType = direction === "bullish" ? "bullish_breaker" : "bearish_breaker";
  return Math.min((hasOb ? 8 : 0) + (hasFvg ? 7 : 0) + (breakers.some((item) => item.type === breakerType && item.valid) ? 5 : 0), 20);
}

export function detectEqualLevels(candles: Candle[], tolerance = 0.001): { eqh: EqualLevel[]; eql: EqualLevel[] } {
  const groupLevels = (selector: (candle: Candle) => number) => {
    const used = Array(candles.length).fill(false);
    return candles.flatMap((candle, index) => {
      if (used[index]) return [];
      const anchor = selector(candle); const positions = [index];
      for (let candidate = index + 1; candidate < candles.length; candidate += 1) if (!used[candidate] && Math.abs(selector(candles[candidate]) - anchor) / anchor <= tolerance) { positions.push(candidate); used[candidate] = true; }
      return positions.length >= 2 ? [{ level: average(positions.map((position) => selector(candles[position]))), times: positions.map((position) => candles[position].time), touches: positions.length, swept: false }] : [];
    });
  };
  return { eqh: groupLevels((candle) => candle.high), eql: groupLevels((candle) => candle.low) };
}

export function detectLiquiditySweeps(candles: Candle[], eqh: EqualLevel[], eql: EqualLevel[]): Sweep[] {
  const sweeps: Sweep[] = [];
  const sweep = (level: EqualLevel, side: "bsl" | "ssl") => {
    const start = candles.findIndex((candle) => candle.time === level.times.at(-1)) + 1;
    const candle = candles.slice(start).find((item) => side === "bsl" ? item.high > level.level : item.low < level.level);
    if (!candle) return;
    const rejected = side === "bsl" ? candle.close < level.level : candle.close > level.level;
    if (!rejected) return;
    const rejection = side === "bsl" ? level.level - candle.close : candle.close - level.level;
    sweeps.push({ type: `${side}_sweep` as Sweep["type"], level: level.level, time: candle.time, rejection, strength: rejection > (candle.high - candle.low) * 0.5 ? "strong" : "weak" }); level.swept = true;
  };
  eqh.forEach((level) => sweep(level, "bsl")); eql.forEach((level) => sweep(level, "ssl"));
  return sweeps;
}

export function detectTurtleSoup(candles: Candle[], lookback = 20): TurtleSoup[] {
  const setups: TurtleSoup[] = [];
  for (let index = lookback; index < candles.length; index += 1) {
    const window = candles.slice(index - lookback, index); const current = candles[index];
    const high = Math.max(...window.map((candle) => candle.high)); const low = Math.min(...window.map((candle) => candle.low));
    if (current.high > high && current.close < high) setups.push({ type: "turtle_soup_bearish", level: high, time: current.time, spike: current.high, close: current.close, rejectionStrength: (high - current.close) / (current.high - high) });
    if (current.low < low && current.close > low) setups.push({ type: "turtle_soup_bullish", level: low, time: current.time, spike: current.low, close: current.close, rejectionStrength: (current.close - low) / (low - current.low) });
  }
  return setups;
}

export function detectInducement(candles: Candle[], bosList: BreakPoint[]) {
  return bosList.slice(1).flatMap((current, index) => {
    const previous = bosList[index]; const prevPosition = candles.findIndex((candle) => candle.time === previous.time); const position = candles.findIndex((candle) => candle.time === current.time);
    return previous.type !== current.type && prevPosition >= 0 && position - prevPosition <= 10 ? [{ type: "inducement", fakeBos: previous, realBos: current, time: current.time }] : [];
  });
}

export function scoreLiquidity(sweeps: Sweep[], turtleSoups: TurtleSoup[], direction: Direction): number {
  const targetSweep = direction === "bullish" ? "ssl_sweep" : "bsl_sweep";
  const targetSoup = direction === "bullish" ? "turtle_soup_bullish" : "turtle_soup_bearish";
  const matching = sweeps.filter((sweep) => sweep.type === targetSweep);
  return Math.min((matching.some((sweep) => sweep.strength === "strong") ? 12 : matching.length ? 7 : 0) + (turtleSoups.some((setup) => setup.type === targetSoup) ? 8 : 0), 20);
}

type DeltaCandle = Candle & { delta: number; cumulativeDelta: number; deltaClass: "strong_buy" | "buy" | "neutral" | "sell" | "strong_sell" };
export function calculateCandleDelta(candles: Candle[]): DeltaCandle[] {
  let cumulative = 0;
  return candles.map((candle) => {
    const delta = candle.high === candle.low ? 0 : (candle.close - candle.open) / (candle.high - candle.low); cumulative += delta;
    const deltaClass = delta > 0.6 ? "strong_buy" : delta > 0.2 ? "buy" : delta < -0.6 ? "strong_sell" : delta < -0.2 ? "sell" : "neutral";
    return { ...candle, delta, cumulativeDelta: cumulative, deltaClass };
  });
}

export function detectImbalances(candles: Candle[]) {
  return candles.slice(1).flatMap((current, index) => {
    const previous = candles[index];
    if (current.low > previous.high) return [{ type: "bullish" as Direction, top: current.low, bottom: previous.high, time: current.time, size: current.low - previous.high }];
    if (current.high < previous.low) return [{ type: "bearish" as Direction, top: previous.low, bottom: current.high, time: current.time, size: previous.low - current.high }];
    return [];
  });
}

export function detectAbsorption(candles: Candle[], window = 5) {
  const deltaCandles = calculateCandleDelta(candles); const results: Array<{ type: string; level: number; time: number; strength: number }> = [];
  for (let index = window; index < deltaCandles.length; index += 1) {
    const segment = deltaCandles.slice(index - window, index); const lowsRising = segment.every((candle, item) => item === 0 || candle.low >= segment[item - 1].low); const highsFalling = segment.every((candle, item) => item === 0 || candle.high <= segment[item - 1].high);
    if (lowsRising && segment.at(-1)!.delta < segment[0].delta && segment.at(-1)!.delta < -0.2) results.push({ type: "bullish_absorption", level: segment.at(-1)!.low, time: deltaCandles[index].time, strength: Math.abs(segment[0].delta - segment.at(-1)!.delta) });
    if (highsFalling && segment.at(-1)!.delta > segment[0].delta && segment.at(-1)!.delta > 0.2) results.push({ type: "bearish_absorption", level: segment.at(-1)!.high, time: deltaCandles[index].time, strength: Math.abs(segment[0].delta - segment.at(-1)!.delta) });
  }
  return results;
}

export function detectMomentumShift(candles: Candle[], fast = 5, slow = 20) {
  const deltaCandles = calculateCandleDelta(candles); const shifts: Array<{ type: string; time: number; deltaFast: number; deltaSlow: number }> = []; let previous: Direction | undefined;
  for (let index = slow - 1; index < deltaCandles.length; index += 1) {
    const deltaFast = average(deltaCandles.slice(index - fast + 1, index + 1).map((candle) => candle.cumulativeDelta)); const deltaSlow = average(deltaCandles.slice(index - slow + 1, index + 1).map((candle) => candle.cumulativeDelta)); const state: Direction = deltaFast > deltaSlow ? "bullish" : "bearish";
    if (previous && state !== previous) shifts.push({ type: `${state}_momentum_shift`, time: deltaCandles[index].time, deltaFast, deltaSlow }); previous = state;
  }
  return shifts;
}

export function scoreOrderflow(candles: Candle[], direction: Direction, lookback = 10): number {
  const averageDelta = average(calculateCandleDelta(candles).slice(-lookback).map((candle) => candle.delta)); const hasAlignedDelta = direction === "bullish" ? averageDelta > 0.2 : averageDelta < -0.2;
  return Math.min((hasAlignedDelta ? 7 : 0) + (detectMomentumShift(candles).some((shift) => shift.type === `${direction}_momentum_shift`) ? 5 : 0) + (detectAbsorption(candles).some((item) => item.type === `${direction}_absorption`) ? 3 : 0), 15);
}

export function detectEngulfing(candles: Candle[]) {
  return candles.slice(1).flatMap((current, index) => { const previous = candles[index];
    if (previous.close < previous.open && current.close > current.open && current.open <= previous.close && current.close >= previous.open) return [{ type: "bullish_engulfing", time: current.time, strength: (current.close - current.open) / (previous.open - previous.close) }];
    if (previous.close > previous.open && current.close < current.open && current.open >= previous.close && current.close <= previous.open) return [{ type: "bearish_engulfing", time: current.time, strength: (current.open - current.close) / (previous.close - previous.open) }];
    return [];
  });
}

export function detectPinBars(candles: Candle[], wickRatio = 2) {
  return candles.flatMap((candle) => { const body = Math.abs(candle.close - candle.open); const range = candle.high - candle.low; if (!range) return []; const upper = candle.high - Math.max(candle.open, candle.close); const lower = Math.min(candle.open, candle.close) - candle.low;
    if (lower >= body * wickRatio && lower >= upper * 2) return [{ type: "bullish_pin_bar", time: candle.time, wickRatio: body ? lower / body : 0, high: candle.high, low: candle.low }];
    if (upper >= body * wickRatio && upper >= lower * 2) return [{ type: "bearish_pin_bar", time: candle.time, wickRatio: body ? upper / body : 0, high: candle.high, low: candle.low }]; return [];
  });
}

export function detectRejectionWicks(candles: Candle[], wickPct = 0.6) {
  return candles.flatMap((candle) => { const range = candle.high - candle.low; if (!range) return []; const upper = candle.high - Math.max(candle.open, candle.close); const lower = Math.min(candle.open, candle.close) - candle.low;
    if (lower / range >= wickPct) return [{ type: "bullish_rejection", time: candle.time, wickPct: lower / range, level: candle.low }]; if (upper / range >= wickPct) return [{ type: "bearish_rejection", time: candle.time, wickPct: upper / range, level: candle.high }]; return [];
  });
}

export function detectInsideBars(candles: Candle[]) {
  return candles.slice(1).flatMap((current, index) => { const mother = candles[index]; if (current.high > mother.high || current.low < mother.low) return []; const next = candles[index + 2]; return [{ type: "inside_bar", time: current.time, motherHigh: mother.high, motherLow: mother.low, breakoutDirection: next ? next.close > mother.high ? "bullish" : next.close < mother.low ? "bearish" : null : null }]; });
}

export function scorePriceAction(candles: Candle[], direction: Direction, lookback = 5): number {
  const recent = candles.slice(-lookback); return Math.min((detectEngulfing(recent).some((item) => item.type === `${direction}_engulfing`) ? 7 : 0) + (detectPinBars(recent).some((item) => item.type === `${direction}_pin_bar`) ? 5 : 0) + (detectRejectionWicks(recent).some((item) => item.type === `${direction}_rejection`) ? 3 : 0), 15);
}

export const FIB_LEVELS = { retracement: [0.236, 0.382, 0.5, 0.618, 0.705, 0.786], extension: [1, 1.272, 1.414, 1.618, 2, 2.618], ote: [0.618, 0.705, 0.786] };
export function calculateFibonacci(swingHigh: number, swingLow: number, direction: Direction) {
  const rangeSize = swingHigh - swingLow; const retracements: Record<number, number> = {}; const extensions: Record<number, number> = {};
  FIB_LEVELS.retracement.forEach((level) => { retracements[level] = direction === "bullish" ? swingHigh - rangeSize * level : swingLow + rangeSize * level; }); FIB_LEVELS.extension.forEach((level) => { extensions[level] = direction === "bullish" ? swingLow + rangeSize * level : swingHigh - rangeSize * level; });
  const oteZone = direction === "bullish" ? { top: swingHigh - rangeSize * 0.618, bottom: swingHigh - rangeSize * 0.786 } : { top: swingLow + rangeSize * 0.786, bottom: swingLow + rangeSize * 0.618 };
  return { swingHigh, swingLow, rangeSize, direction, retracements, extensions, oteZone, keyLevel618: retracements[0.618], keyLevel705: retracements[0.705], keyLevel786: retracements[0.786] };
}

export function detectOteEntries(candles: Candle[], swingPoints: Array<[number, number]>) {
  const entries: Array<{ direction: Direction; type: string; entry: number; entryExact: number; oteZone: { top: number; bottom: number }; fib: ReturnType<typeof calculateFibonacci>; time: number; orderType: OrderType; fibLevel: number; swingHigh: number; swingLow: number }> = [];
  swingPoints.slice().sort((a, b) => a[0] - b[0]).slice(1).forEach(([time, price], position) => {
    const [previousTime, previousPrice] = swingPoints.slice().sort((a, b) => a[0] - b[0])[position]; const direction: Direction = price > previousPrice ? "bullish" : "bearish"; const fib = direction === "bullish" ? calculateFibonacci(price, previousPrice, direction) : calculateFibonacci(previousPrice, price, direction); const start = candles.findIndex((candle) => candle.time === time) + 1;
    const matching = candles.slice(start).find((candle) => direction === "bullish" ? candle.low >= fib.oteZone.bottom && candle.low <= fib.oteZone.top : candle.high >= fib.oteZone.bottom && candle.high <= fib.oteZone.top);
    if (matching) entries.push({ direction, type: `ote_${direction}`, entry: (fib.oteZone.top + fib.oteZone.bottom) / 2, entryExact: direction === "bullish" ? fib.oteZone.top : fib.oteZone.bottom, oteZone: fib.oteZone, fib, time: matching.time, orderType: direction === "bullish" ? "BUY_LIMIT" : "SELL_LIMIT", fibLevel: 0.618, swingHigh: Math.max(price, previousPrice), swingLow: Math.min(price, previousPrice) });
  });
  return entries;
}

export function scoreFibonacci(currentPrice: number, fib: ReturnType<typeof calculateFibonacci> | null): number {
  if (!fib) return 0; const inOte = currentPrice >= fib.oteZone.bottom && currentPrice <= fib.oteZone.top; const nearOte = Math.abs(currentPrice - fib.oteZone.top) / fib.oteZone.top < 0.002; const near618 = Math.abs(currentPrice - fib.keyLevel618) / fib.keyLevel618 < 0.001; return Math.min((inOte ? 8 : nearOte ? 5 : 0) + (near618 ? 2 : 0), 10);
}

export function getSession(time: number): "asian" | "london" | "ny" | "overlap" | "closed" {
  const hour = new Date(time).getUTCHours(); if (hour < 7) return "asian"; if (hour < 12) return "london"; if (hour < 16) return "overlap"; if (hour < 20) return "ny"; return "closed";
}

export function detectAmdPattern(candles: Candle[]) {
  const byDay = new Map<string, Candle[]>(); candles.forEach((candle) => byDay.set(dateKey(candle.time * 1000), [...(byDay.get(dateKey(candle.time * 1000)) ?? []), candle])); const results: Array<Record<string, unknown>> = [];
  byDay.forEach((day) => { const asian = day.filter((candle) => getSession(candle.time * 1000) === "asian"); const london = day.filter((candle) => getSession(candle.time * 1000) === "london"); if (!asian.length || !london.length) return; const high = Math.max(...asian.map((candle) => candle.high)); const low = Math.min(...asian.map((candle) => candle.low)); const range = high - low; const sweep = london.find((candle) => candle.high > high && candle.close < high) ?? london.find((candle) => candle.low < low && candle.close > low); if (!sweep) return; const bearish = sweep.high > high && sweep.close < high; results.push({ type: bearish ? "amd_bearish" : "amd_bullish", asianHigh: high, asianLow: low, sweepTime: sweep.time, entry: bearish ? high : low, direction: bearish ? "bearish" : "bullish", orderType: bearish ? "SELL_LIMIT" : "BUY_LIMIT", target: bearish ? low - range * 0.5 : high + range * 0.5 }); }); return results;
}

export function detectCrtPattern(candles: Candle[]) {
  return candles.slice(1, -1).flatMap((consolidation, index) => { const impulse = candles[index]; const range = impulse.high - impulse.low; const body = Math.abs(impulse.close - impulse.open); if (!range || body / range < 0.6 || consolidation.high > impulse.high || consolidation.low < impulse.low) return []; const direction: Direction = impulse.close > impulse.open ? "bullish" : "bearish"; return [{ type: `crt_${direction}`, impulseTime: impulse.time, consolidationTime: consolidation.time, rangeHigh: impulse.high, rangeLow: impulse.low, entry: direction === "bullish" ? impulse.high : impulse.low, orderType: direction === "bullish" ? "BUY_STOP" : "SELL_STOP", direction, impulseStrength: body / range }]; });
}

export function detectPo3Pattern(candles: Candle[], window = 20) {
  const results: Array<Record<string, unknown>> = [];
  for (let index = window * 2; index < candles.length; index += 1) { const accumulation = candles.slice(index - window * 2, index - window); const manipulation = candles.slice(index - window, index); const high = Math.max(...accumulation.map((candle) => candle.high)); const low = Math.min(...accumulation.map((candle) => candle.low)); if ((high - low) / average(accumulation.map((candle) => candle.close)) > 0.01) continue; const current = candles[index]; if (Math.max(...manipulation.map((candle) => candle.high)) > high * 1.002 && current.close < low) results.push({ type: "po3_bearish", time: current.time, accumHigh: high, accumLow: low, manipHigh: Math.max(...manipulation.map((candle) => candle.high)), direction: "bearish", orderType: "SELL_LIMIT" }); else if (Math.min(...manipulation.map((candle) => candle.low)) < low * 0.998 && current.close > high) results.push({ type: "po3_bullish", time: current.time, accumHigh: high, accumLow: low, manipLow: Math.min(...manipulation.map((candle) => candle.low)), direction: "bullish", orderType: "BUY_LIMIT" }); }
  return results;
}

export function scorePatterns(amd: Array<Record<string, unknown>>, crt: Array<Record<string, unknown>>, direction: Direction): number { return Math.min((amd.some((item) => item.direction === direction) ? 6 : 0) + (crt.some((item) => item.direction === direction) ? 4 : 0), 10); }

function ema(values: number[], period: number): number[] { const multiplier = 2 / (period + 1); return values.reduce<number[]>((series, value, index) => [...series, index ? value * multiplier + series[index - 1] * (1 - multiplier) : value], []); }
export class MarketRegimeDetector {
  constructor(private atrPeriod = 14, private emaFast = 20, private emaSlow = 50, private emaTrend = 200) {}
  calculateAtr(candles: Candle[]): number[] { return candles.map((candle, index) => { const previous = candles[index - 1]?.close ?? candle.close; const start = Math.max(0, index - this.atrPeriod + 1); return average(candles.slice(start, index + 1).map((item, offset) => { const prev = candles[Math.max(0, start + offset - 1)]?.close ?? item.close; return Math.max(item.high - item.low, Math.abs(item.high - prev), Math.abs(item.low - prev)); })); }); }
  detect(candles: Candle[]): RegimeResult {
    if (candles.length < 10) return { regime: "RANGING", strength: 0, atr: 0, atrPercentile: 0, emaAlignment: false, emaSlope: 0, priceRangePct: 0, bullishBias: false, bearishBias: false, recommendedStrategies: ["OB", "FVG"], avoidStrategies: [] };
    const closes = candles.map((candle) => candle.close); const fast = ema(closes, this.emaFast); const slow = ema(closes, this.emaSlow); const trend = ema(closes, this.emaTrend); const atrs = this.calculateAtr(candles); const currentAtr = atrs.at(-1) ?? 0; const atrPercentile = atrs.filter((value) => value <= currentAtr).length / atrs.length; const price = closes.at(-1)!; const bullish = fast.at(-1)! > slow.at(-1)! && slow.at(-1)! > trend.at(-1)! && price > fast.at(-1)!; const bearish = fast.at(-1)! < slow.at(-1)! && slow.at(-1)! < trend.at(-1)! && price < fast.at(-1)!; const recent = candles.slice(-50); const priceRangePct = (Math.max(...recent.map((candle) => candle.high)) - Math.min(...recent.map((candle) => candle.low))) / price; const startSlow = slow.at(-10) ?? slow[0]; const slope = (slow.at(-1)! - startSlow) / startSlow;
    if (atrPercentile > 0.85) return { regime: "VOLATILE", strength: atrPercentile, atr: currentAtr, atrPercentile, emaAlignment: bullish || bearish, emaSlope: slope, priceRangePct, bullishBias: bullish, bearishBias: bearish, recommendedStrategies: ["AMD", "TURTLE_SOUP"], avoidStrategies: ["OB", "FVG", "FIBO"] };
    if (bullish && Math.abs(slope) > 0.001) return { regime: "TRENDING_UP", strength: Math.min(Math.abs(slope) * 100, 1), atr: currentAtr, atrPercentile, emaAlignment: true, emaSlope: slope, priceRangePct, bullishBias: true, bearishBias: false, recommendedStrategies: ["SMC_BOS", "CRT", "AMD", "FIBO_OTE"], avoidStrategies: ["TURTLE_SOUP"] };
    if (bearish && Math.abs(slope) > 0.001) return { regime: "TRENDING_DOWN", strength: Math.min(Math.abs(slope) * 100, 1), atr: currentAtr, atrPercentile, emaAlignment: true, emaSlope: slope, priceRangePct, bullishBias: false, bearishBias: true, recommendedStrategies: ["SMC_BOS", "CRT", "AMD", "FIBO_OTE"], avoidStrategies: ["TURTLE_SOUP"] };
    if (priceRangePct < 0.008) return { regime: "RANGING", strength: 1 - priceRangePct / 0.008, atr: currentAtr, atrPercentile, emaAlignment: false, emaSlope: slope, priceRangePct, bullishBias: false, bearishBias: false, recommendedStrategies: ["OB", "FVG", "TURTLE_SOUP", "PO3"], avoidStrategies: ["CRT", "SMC_BOS"] };
    return { regime: "BREAKOUT", strength: 0.6, atr: currentAtr, atrPercentile, emaAlignment: bullish || bearish, emaSlope: slope, priceRangePct, bullishBias: bullish, bearishBias: bearish, recommendedStrategies: ["SMC_BOS", "CRT", "AMD"], avoidStrategies: ["OB"] };
  }
}

export function scoreRegimeCompatibility(regime: RegimeResult, strategy: string): number { return regime.recommendedStrategies.includes(strategy) ? 1.2 : regime.avoidStrategies.includes(strategy) ? 0.7 : 1; }

export class StrategySelector {
  private regimeDetector = new MarketRegimeDetector(); private performance: Record<string, { wins: number; losses: number }> = {};
  selectStrategies(candles: Candle[]): [StrategyRecommendation[], RegimeResult] { const regime = this.regimeDetector.detect(candles); const strategies = Object.entries(STRATEGIES).filter(([strategy]) => (ACTIVE_STRATEGY_IDS as readonly string[]).includes(strategy)).map(([strategy, config]) => { const history = this.performance[strategy] ?? { wins: 0, losses: 0 }; const total = history.wins + history.losses; const winRate = total >= 10 ? history.wins / total : 0.5; const compatMultiplier = scoreRegimeCompatibility(regime, strategy); return { strategy, relevanceScore: compatMultiplier * winRate * 100, compatMultiplier, winRate, orderTypes: config.orderTypes, timeframes: config.timeframes, regimeFit: regime.recommendedStrategies.includes(strategy), description: config.description }; }).filter((item) => item.compatMultiplier > 0).sort((a, b) => b.relevanceScore - a.relevanceScore); return [strategies, regime]; }
  updatePerformance(strategy: string, result: "TP" | "SL") { const record = this.performance[strategy] ?? { wins: 0, losses: 0 }; if (result === "TP") record.wins += 1; else record.losses += 1; this.performance[strategy] = record; }
}

export function scoreSession(time: number): number { const hour = new Date(time).getUTCHours(); return (hour >= 7 && hour < 9) || (hour >= 12 && hour < 14) ? 10 : hour >= 12 && hour < 16 ? 8 : hour >= 7 && hour < 20 ? 5 : 2; }
export function gradeScore(score: number): ConfluenceResult["grade"] { return score >= 90 ? "A+" : score >= 85 ? "A" : score >= 80 ? "B+" : score >= 75 ? "B" : score >= 65 ? "C" : "F"; }

export function analyzeConfluence(m15: Candle[], h1: Candle[], h4: Candle[], currentPrice: number, direction: Direction, timestamp = Date.now()): ConfluenceResult {
  const h1Structure = detectMarketStructure(h1); const h4Structure = detectMarketStructure(h4); const blocks = detectOrderBlocks(h1, h1Structure.bosList); const fvgs = detectFvg(h1); const breakers = detectBreakerBlocks(blocks, h1); const equalLevels = detectEqualLevels(h1); const sweeps = detectLiquiditySweeps(h1, equalLevels.eqh, equalLevels.eql); const turtles = detectTurtleSoup(m15);
  const breakdown: ScoreBreakdown = { structure: Math.min(scoreStructure(h1Structure) + (h4Structure.trend === direction ? 5 : 0), 20), zones: scoreBlocks(blocks, fvgs, breakers, direction), liquidity: scoreLiquidity(sweeps, turtles, direction), orderflow: scoreOrderflow(m15, direction), priceAction: scorePriceAction(m15, direction), session: scoreSession(timestamp) };
  const totalScore = Object.values(breakdown).reduce((total, value) => total + value, 0);
  return { totalScore, breakdown, valid: totalScore >= TRADING_RULES.minScore, direction, currentPrice, grade: gradeScore(totalScore), details: { structure: { h1Trend: h1Structure.trend, h4Trend: h4Structure.trend, lastBos: h1Structure.lastBos, lastChoch: h1Structure.lastChoch }, zones: { obCount: blocks.filter((block) => block.type === direction && !block.mitigated).length, fvgCount: fvgs.filter((fvg) => fvg.type === direction && !fvg.filled).length, breakerCount: breakers.length }, liquidity: { sweeps: sweeps.length, turtleSoups: turtles.length, eqhCount: equalLevels.eqh.length, eqlCount: equalLevels.eql.length } } };
}

export function calculateSlTp(entry: number, direction: Direction, market: MarketId): [number, number] { const config = MARKETS[market]; const sl = direction === "bullish" ? entry - config.slPts : entry + config.slPts; const tp = direction === "bullish" ? entry + config.slPts * TRADING_RULES.rr : entry - config.slPts * TRADING_RULES.rr; return [round(sl, config.digits), round(tp, config.digits)]; }
export function getSessionLabel(timestamp: number) { const hour = new Date(timestamp).getUTCHours(); return (hour >= 7 && hour < 9) || (hour >= 12 && hour < 14) ? "Peak Session" : hour >= 7 && hour < 12 ? "London Session" : hour >= 12 && hour < 20 ? "NY Session" : "Asian Session"; }
export function buildSignal(input: { market: MarketId; direction: Direction; entry: number; orderType: OrderType; strategy: string; score: number; grade: ConfluenceResult["grade"]; breakdown: ScoreBreakdown; zoneDescription: string; regime: Regime; timestamp?: number }): Signal {
  if (!TRADING_RULES.allowedOrderTypes.includes(input.orderType)) throw new Error("Ordre MARKET interdit"); const timestamp = input.timestamp ?? Date.now(); const [sl, tp] = calculateSlTp(input.entry, input.direction, input.market); const config = MARKETS[input.market]; return { id: `${input.market}_${input.orderType}_${uid()}`, market: input.market, direction: input.direction, entry: input.entry, sl, tp, slPts: round(Math.abs(input.entry - sl), config.digits), tpPts: round(Math.abs(tp - input.entry), config.digits), rr: TRADING_RULES.rr, orderType: input.orderType, strategy: input.strategy, score: input.score, grade: input.grade, breakdown: input.breakdown, zoneDescription: input.zoneDescription, regime: input.regime, timestamp, session: getSessionLabel(timestamp), status: "PENDING" };
}

export class SignalSelector {
  private signals: Signal[] = []; private currentDay = "";
  constructor(private propfirm?: PropfirmRules) {}
  private resetIfNewDay() { const today = dateKey(Date.now()); if (today !== this.currentDay) { this.currentDay = today; this.signals = []; } }
  canAddSignal() { this.resetIfNewDay(); return this.signals.length < TRADING_RULES.maxSignalsPerDay; }
  evaluateSetup(signal: Signal, confluence: ConfluenceResult): Signal | null { this.resetIfNewDay(); if (!confluence.valid || (this.propfirm && !this.propfirm.canTrade()[0]) || !TRADING_RULES.allowedOrderTypes.includes(signal.orderType)) return null; const rr = signal.direction === "bullish" ? Math.abs(signal.tp - signal.entry) / Math.abs(signal.entry - signal.sl) : Math.abs(signal.entry - signal.tp) / Math.abs(signal.sl - signal.entry); return rr >= 3.9 ? { ...signal, rr: round(rr, 1) } : null; }
  addSignal(signal: Signal) { this.resetIfNewDay(); if (this.signals.length < TRADING_RULES.maxSignalsPerDay) { this.signals = [...this.signals, signal].sort((a, b) => b.score - a.score); return true; } const worst = this.signals.at(-1); if (worst && signal.score > worst.score) { this.signals = [...this.signals.filter((item) => item.id !== worst.id), signal].sort((a, b) => b.score - a.score); return true; } return false; }
  getTodaySignals() { this.resetIfNewDay(); return this.signals; }
  updateSignalStatus(id: string, status: Signal["status"], time = Date.now()) { this.signals = this.signals.map((signal) => signal.id !== id ? signal : { ...signal, status, activatedAt: status === "ACTIVE" ? time : signal.activatedAt, closedAt: status === "TP" || status === "SL" ? time : signal.closedAt, result: status === "TP" || status === "SL" ? status : signal.result }); }
}

export class SessionFilter {
  private newsEvents: Array<{ time: number; impact: string; description: string }> = []; private lastSlTime?: number; private suspended = false; private slCount = 0; private lastReset = "";
  private resetDaily() { const today = dateKey(Date.now()); if (today !== this.lastReset) { this.lastReset = today; this.lastSlTime = undefined; this.slCount = 0; this.suspended = false; } }
  isInTradingWindow(timestamp = Date.now()) { const eatHour = (new Date(timestamp).getUTCHours() + 3) % 24; return eatHour >= 6 && eatHour <= 19; }
  getCurrentSession(timestamp = Date.now()) { return getSession(timestamp); }
  isNearNews(timestamp = Date.now()): [boolean, string] { const event = this.newsEvents.find((item) => item.impact === "HIGH" && Math.abs(item.time - timestamp) <= 30 * 60_000); return event ? [true, event.description] : [false, ""]; }
  isPostSlPause(timestamp = Date.now()) { this.resetDaily(); return Boolean(this.lastSlTime && timestamp < this.lastSlTime + 2 * 60 * 60_000); }
  registerSl() { this.resetDaily(); this.lastSlTime = Date.now(); this.slCount += 1; }
  registerBoom() { this.suspended = true; }
  resume() { this.suspended = false; }
  canSendSignal(timestamp = Date.now()): [boolean, string] { this.resetDaily(); if (this.suspended) return [false, "Signaux suspendus (boom/spike détecté)"]; if (!this.isInTradingWindow(timestamp)) return [false, "Hors fenêtre de trading (06h–19h EAT)"]; const [nearNews, description] = this.isNearNews(timestamp); if (nearNews) return [false, `News HIGH IMPACT proche : ${description}`]; if (this.isPostSlPause(timestamp)) return [false, "Pause post-SL active pendant 2 h"]; if (this.slCount >= 2) return [false, "2 SL consécutifs aujourd’hui — stop journée"]; return [true, ""]; }
  addNewsEvent(time: number, impact: string, description: string) { this.newsEvents = [...this.newsEvents, { time, impact: impact.toUpperCase(), description }].filter((item) => item.time > Date.now() - 24 * 60 * 60_000); }
}

export class PropfirmRules {
  private currentBalance: number; private peakBalance: number; private dailyStartBalance: number; private todayPnl = 0; private totalPnl = 0; private challengeFailed = false; private challengePassed = false; private trades: Array<{ time: number; pnlUsd: number; signalId: string; result?: "TP" | "SL" }> = []; private lastReset = "";
  constructor(private initialCapital = PROPFIRM_RULES.initialCapital) { this.currentBalance = initialCapital; this.peakBalance = initialCapital; this.dailyStartBalance = initialCapital; }
  private get maxDailyLoss() { return this.initialCapital * PROPFIRM_RULES.maxDailyLossPct; } private get maxTotalDd() { return this.initialCapital * PROPFIRM_RULES.maxTotalDdPct; } private get profitGoal() { return this.initialCapital * PROPFIRM_RULES.profitGoalPct; }
  private resetDaily() { const today = dateKey(Date.now()); if (today !== this.lastReset) { this.lastReset = today; this.dailyStartBalance = this.currentBalance; this.todayPnl = 0; } }
  get dailyLossPct() { return this.todayPnl / this.initialCapital; } get totalDdPct() { return (this.currentBalance - this.peakBalance) / this.initialCapital; } get profitPct() { return (this.currentBalance - this.initialCapital) / this.initialCapital; }
  canTrade(): [boolean, string] { this.resetDaily(); if (this.challengeFailed) return [false, "Challenge échoué — DD max atteint"]; if (this.challengePassed) return [false, "Profit goal atteint — challenge validé"]; if (this.todayPnl <= -this.maxDailyLoss) return [false, "Limite de perte journalière atteinte"]; if (this.totalDdPct <= -PROPFIRM_RULES.maxTotalDdPct) { this.challengeFailed = true; return [false, "DD total maximum atteint"]; } return [true, ""]; }
  recordTrade(pnlUsd: number, signal: Signal) { this.resetDaily(); this.todayPnl += pnlUsd; this.totalPnl += pnlUsd; this.currentBalance += pnlUsd; this.peakBalance = Math.max(this.peakBalance, this.currentBalance); if (this.profitPct >= PROPFIRM_RULES.profitGoalPct) this.challengePassed = true; this.trades.push({ time: Date.now(), pnlUsd, signalId: signal.id, result: signal.result }); }
  getAlerts(): PropfirmDashboard["alerts"] { const alerts: PropfirmDashboard["alerts"] = []; if (this.todayPnl <= -this.maxDailyLoss * 0.8) alerts.push({ type: "WARNING_DAILY", message: "ALERTE PERTE JOURNALIÈRE", detail: `Limite utilisée : ${round(Math.abs(this.dailyLossPct) / PROPFIRM_RULES.maxDailyLossPct * 100)}%`, level: "warning" }); if (this.totalDdPct <= -PROPFIRM_RULES.maxTotalDdPct * 0.85) alerts.push({ type: "WARNING_DD", message: "ALERTE DRAWDOWN CRITIQUE", detail: `DD total : ${round(this.totalDdPct * 100, 2)}%`, level: "critical" }); if (this.challengeFailed) alerts.push({ type: "FAILED", message: "DRAWDOWN MAXIMUM ATTEINT", level: "fatal" }); if (this.challengePassed) alerts.push({ type: "PASSED", message: "PROFIT GOAL ATTEINT", detail: `+${round(this.profitPct * 100, 2)}%`, level: "success" }); return alerts; }
  getDashboard(): PropfirmDashboard { this.resetDaily(); return { initialCapital: this.initialCapital, currentBalance: round(this.currentBalance), peakBalance: round(this.peakBalance), todayPnl: round(this.todayPnl), totalPnl: round(this.totalPnl), dailyLossPct: round(this.dailyLossPct * 100), dailyLossLimit: -PROPFIRM_RULES.maxDailyLossPct * 100, dailyUsedPct: round(Math.abs(this.dailyLossPct) / PROPFIRM_RULES.maxDailyLossPct * 100, 1), totalDdPct: round(this.totalDdPct * 100), totalDdLimit: -PROPFIRM_RULES.maxTotalDdPct * 100, totalDdUsedPct: round(Math.abs(Math.min(this.totalDdPct, 0)) / PROPFIRM_RULES.maxTotalDdPct * 100, 1), profitPct: round(this.profitPct * 100), profitGoalPct: PROPFIRM_RULES.profitGoalPct * 100, profitProgressPct: round(Math.max(this.profitPct, 0) / PROPFIRM_RULES.profitGoalPct * 100, 1), dailyLossRemaining: round(this.maxDailyLoss + this.todayPnl), totalDdRemaining: round(this.maxTotalDd - Math.abs(Math.min(this.totalDdPct, 0) * this.initialCapital)), challengeFailed: this.challengeFailed, challengePassed: this.challengePassed, alerts: this.getAlerts(), tradesCount: this.trades.length }; }
}

export class BacktestReport {
  private closed: Signal[];
  constructor(private trades: Signal[], private initialCapital = PROPFIRM_RULES.initialCapital) { this.closed = trades.filter((trade) => trade.result === "TP" || trade.result === "SL"); }
  private equityCurve() { let balance = this.initialCapital; return [{ time: 0, balance, pnl: 0 }, ...this.closed.map((trade) => { const pnl = (trade.pnlPts ?? 0) * 0.1; balance += pnl; return { time: trade.closedAt ?? trade.timestamp, balance: round(balance), pnl: round(pnl), result: trade.result, tradeId: trade.id }; })]; }
  private maxDrawdown(curve: ReturnType<BacktestReport["equityCurve"]>) { let peak = curve[0].balance; return curve.reduce((max, point) => { peak = Math.max(peak, point.balance); return Math.max(max, (peak - point.balance) / peak * 100); }, 0); }
  private maxConsecutive(result: "TP" | "SL") { let max = 0; let run = 0; this.closed.forEach((trade) => { run = trade.result === result ? run + 1 : 0; max = Math.max(max, run); }); return max; }
  summary(): BacktestSummary { const wins = this.closed.filter((trade) => trade.result === "TP"); const losses = this.closed.filter((trade) => trade.result === "SL"); const total = this.closed.length; const winRate = total ? wins.length / total * 100 : 0; return { totalTrades: total, wins: wins.length, losses: losses.length, winRate: round(winRate, 1), profitFactor: losses.length ? round(wins.length * 4 / losses.length, 2) : wins.length ? 999 : 0, expectancyRr: round(winRate / 100 * 4 - (1 - winRate / 100), 2), maxConsecutiveWins: this.maxConsecutive("TP"), maxConsecutiveLosses: this.maxConsecutive("SL"), maxDrawdownPct: round(this.maxDrawdown(this.equityCurve()), 2), totalPnlPts: this.closed.reduce((totalPnl, trade) => totalPnl + (trade.pnlPts ?? 0), 0), avgWinPts: round(average(wins.map((trade) => trade.pnlPts ?? 0))), avgLossPts: round(average(losses.map((trade) => trade.pnlPts ?? 0))), bestTradePts: Math.max(0, ...wins.map((trade) => trade.pnlPts ?? 0)), worstTradePts: Math.min(0, ...losses.map((trade) => trade.pnlPts ?? 0)) }; }
  byStrategy() { return Object.fromEntries(Array.from(new Set(this.closed.map((trade) => trade.strategy))).map((strategy) => { const trades = this.closed.filter((trade) => trade.strategy === strategy); const wins = trades.filter((trade) => trade.result === "TP"); return [strategy, { total: trades.length, wins: wins.length, losses: trades.length - wins.length, winRate: round(trades.length ? wins.length / trades.length * 100 : 0, 1), pnlPts: trades.reduce((pnl, trade) => pnl + (trade.pnlPts ?? 0), 0) }]; })); }
  chartData() { return { equityCurve: this.equityCurve(), tradeMarkers: this.closed.map((trade) => ({ time: trade.activatedAt ?? trade.timestamp, entry: trade.entry, sl: trade.sl, tp: trade.tp, result: trade.result, direction: trade.direction, strategy: trade.strategy, score: trade.score, pnlPts: trade.pnlPts ?? 0 })), strategyStats: this.byStrategy() }; }
}
