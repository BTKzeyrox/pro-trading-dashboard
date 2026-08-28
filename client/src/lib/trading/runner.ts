/**
 * Design reminder — Terminal de confiance: historical simulation must be
 * deterministic, walk-forward and explicit about its approximations.
 */
import { analyzeConfluence, BacktestReport, buildSignal, detectFvg, detectMarketStructure, detectOrderBlocks, PropfirmRules, SessionFilter, SignalSelector } from "./engine";
import type { Candle, Direction, MarketId, OrderType, Signal } from "./types";
import { MARKETS } from "./config";

export class BacktestRunner {
  private propfirm: PropfirmRules;
  private sessionFilter = new SessionFilter();
  private selector: SignalSelector;
  private results: Signal[] = [];

  constructor(private initialCapital = 5000) {
    this.propfirm = new PropfirmRules(initialCapital);
    this.selector = new SignalSelector(this.propfirm);
  }

  run(m15: Candle[], h1: Candle[], h4: Candle[], market: MarketId) {
    const warmup = 50;
    for (let index = warmup; index < m15.length - 1; index += 1) {
      const current = m15[index];
      const timestamp = current.time * 1000;
      const sliceM15 = m15.slice(0, index + 1);
      const sliceH1 = h1.filter((candle) => candle.time <= current.time).slice(-100);
      const sliceH4 = h4.filter((candle) => candle.time <= current.time).slice(-50);
      if (sliceH1.length < 20 || sliceH4.length < 10 || !this.sessionFilter.canSendSignal(timestamp)[0] || !this.propfirm.canTrade()[0]) continue;
      (["bullish", "bearish"] as Direction[]).forEach((direction) => {
        const confluence = analyzeConfluence(sliceM15.slice(-100), sliceH1, sliceH4, current.close, direction, timestamp);
        if (!confluence.valid) return;
        const entry = this.determineEntry(sliceH1, direction);
        if (!entry) return;
        const signal = buildSignal({ market, direction, entry: entry.price, orderType: entry.orderType, strategy: "SMC", score: confluence.totalScore, grade: confluence.grade, breakdown: confluence.breakdown, zoneDescription: this.describeZone(confluence), regime: "BREAKOUT", timestamp });
        const evaluated = this.selector.evaluateSetup(signal, confluence);
        if (evaluated && this.selector.addSignal(evaluated)) this.simulatePendingSignals(m15, index, market);
      });
    }
    const report = new BacktestReport(this.results, this.initialCapital).summary();
    const dashboard = this.propfirm.getDashboard();
    return { market, totalTrades: report.totalTrades, wins: report.wins, losses: report.losses, winRate: report.winRate, profitFactor: report.profitFactor, totalPnlPts: report.totalPnlPts, maxDdPct: dashboard.totalDdPct, finalBalance: dashboard.currentBalance, profitPct: dashboard.profitPct, challengePassed: dashboard.challengePassed, challengeFailed: dashboard.challengeFailed, trades: this.results, propfirm: dashboard };
  }

  private determineEntry(candles: Candle[], direction: Direction): { orderType: OrderType; price: number } | null {
    const structure = detectMarketStructure(candles);
    const blocks = detectOrderBlocks(candles, structure.bosList).filter((block) => block.type === direction && !block.mitigated);
    const fvgs = detectFvg(candles).filter((fvg) => fvg.type === direction && !fvg.filled);
    if (direction === "bullish") {
      if (blocks.length) return { orderType: "BUY_LIMIT", price: blocks.at(-1)!.high };
      if (fvgs.length) return { orderType: "BUY_LIMIT", price: fvgs.at(-1)!.top };
      if (structure.lastBos?.type === "bullish") return { orderType: "BUY_STOP", price: structure.lastBos.level * 1.0005 };
    }
    if (direction === "bearish") {
      if (blocks.length) return { orderType: "SELL_LIMIT", price: blocks.at(-1)!.low };
      if (fvgs.length) return { orderType: "SELL_LIMIT", price: fvgs.at(-1)!.bottom };
      if (structure.lastBos?.type === "bearish") return { orderType: "SELL_STOP", price: structure.lastBos.level * 0.9995 };
    }
    return null;
  }

  private simulatePendingSignals(candles: Candle[], currentIndex: number, market: MarketId) {
    this.selector.getTodaySignals().filter((signal) => signal.status === "PENDING").forEach((signal) => {
      const future = candles.slice(currentIndex + 1, currentIndex + 97);
      const activation = future.find((candle) => signal.orderType.includes("LIMIT") ? signal.direction === "bullish" ? candle.low <= signal.entry : candle.high >= signal.entry : signal.direction === "bullish" ? candle.high >= signal.entry : candle.low <= signal.entry);
      if (!activation) return;
      this.selector.updateSignalStatus(signal.id, "ACTIVE", activation.time * 1000);
      const closure = future.slice(future.findIndex((candle) => candle.time === activation.time)).find((candle) => {
        const slHit = signal.direction === "bullish" ? candle.low <= signal.sl : candle.high >= signal.sl;
        const tpHit = signal.direction === "bullish" ? candle.high >= signal.tp : candle.low <= signal.tp;
        if (tpHit && !slHit) { this.closeSignal(signal, "TP", candle.time * 1000, market); return true; }
        if (slHit) { this.closeSignal(signal, "SL", candle.time * 1000, market); return true; }
        return false;
      });
      void closure;
    });
  }

  private closeSignal(signal: Signal, result: "TP" | "SL", time: number, market: MarketId) {
    const pnlPts = result === "TP" ? signal.tpPts : -signal.slPts;
    this.selector.updateSignalStatus(signal.id, result, time);
    const closed = this.selector.getTodaySignals().find((item) => item.id === signal.id);
    if (!closed) return;
    closed.pnlPts = pnlPts;
    this.propfirm.recordTrade(this.pointsToUsd(Math.abs(pnlPts), market) * (result === "TP" ? 1 : -1), closed);
    if (result === "SL") this.sessionFilter.registerSl();
    this.results.push(closed);
  }

  private pointsToUsd(points: number, market: MarketId, lotSize = 0.01) {
    const pipValue: Record<MarketId, number> = { XAUUSD: 1, USDJPY: 0.7, GBPUSD: 1, BTCUSD: 1 };
    return points * pipValue[market] * lotSize * 100;
  }

  private describeZone(confluence: ReturnType<typeof analyzeConfluence>) {
    const parts = [confluence.details.zones.obCount ? "OB" : "", confluence.details.zones.fvgCount ? "FVG" : "", confluence.details.zones.breakerCount ? "Breaker" : "", confluence.details.liquidity.sweeps ? "Sweep" : ""].filter(Boolean);
    return parts.join(" + ") || "Zone SMC";
  }
}
