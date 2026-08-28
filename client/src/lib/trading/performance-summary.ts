export interface MonthlyPerformanceInput {
  market: string;
  strategy: string;
  month: string;
  totalTrades: number;
  wins: number;
  winRate: number;
  profitFactor: number | null;
  pnlUsd: number;
  maxDrawdownPct: number;
  challenge: string;
}

export interface MonthlyStrategyRecommendation {
  market: string;
  month: string;
  strategy: string | null;
  totalTrades: number;
  winRate: number;
  profitFactor: number;
  pnlUsd: number;
  maxDrawdownPct: number;
  challenge: string | null;
  reason: string;
}

export interface MonthlyOutcome {
  result: "TP" | "SL" | "BE" | "MISSED" | "AMBIGUOUS";
  pnlR: number;
}

export function summarizeMonthlyOutcomes(rows: MonthlyOutcome[], rr = 4, initialCapital = 5000) {
  const closed = rows.filter((row) => row.result !== "MISSED");
  const wins = closed.filter((row) => row.result === "TP").length;
  const losses = closed.filter((row) => row.result === "SL").length;
  const pnlUsd = closed.reduce((sum, row) => sum + row.pnlR * 100, 0);
  let balance = initialCapital;
  let peak = initialCapital;
  let maxDrawdownPct = 0;
  for (const row of closed) { balance += row.pnlR * 100; peak = Math.max(peak, balance); maxDrawdownPct = Math.min(maxDrawdownPct, (balance - peak) / peak * 100); }
  const finalBalance = initialCapital + pnlUsd;
  return {
    generatedSignals: rows.length,
    cancelled: 0,
    missed: rows.filter((row) => row.result === "MISSED").length,
    be: rows.filter((row) => row.result === "BE").length,
    ambiguous: rows.filter((row) => row.result === "AMBIGUOUS").length,
    totalTrades: closed.length,
    wins,
    losses,
    winRate: closed.length ? Number((wins / closed.length * 100).toFixed(1)) : 0,
    profitFactor: losses ? Number((wins * rr / losses).toFixed(2)) : wins ? 999 : 0,
    pnlUsd: Number(pnlUsd.toFixed(2)),
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    finalBalance: Number(finalBalance.toFixed(2)),
    challenge: finalBalance >= initialCapital * 1.1 ? "PASSED" : finalBalance <= initialCapital * 0.9 ? "FAILED" : "OPEN",
  } as const;
}

export interface OptimizationInput {
  strategy: string;
  candidates: Array<{ rr: number; totalTrades: number; winRate: number; pnlUsd: number; profitFactor: number | null }>;
}

export function recommendStrategyByMonth(rows: MonthlyPerformanceInput[], market: string, minimumTrades = 5): MonthlyStrategyRecommendation[] {
  const months = Array.from(new Set(rows.filter((row) => row.market === market).map((row) => row.month))).sort();
  return months.map((month) => {
    const candidates = rows.filter((row) => row.market === market && row.month === month && row.totalTrades >= minimumTrades && row.pnlUsd > 0).sort((left, right) => right.pnlUsd - left.pnlUsd || (right.profitFactor ?? 0) - (left.profitFactor ?? 0) || right.winRate - left.winRate);
    const best = candidates[0];
    if (!best) return { market, month, strategy: null, totalTrades: 0, winRate: 0, profitFactor: 0, pnlUsd: 0, maxDrawdownPct: 0, challenge: null, reason: "Aucune stratégie positive avec un échantillon suffisant." };
    return { market, month, strategy: best.strategy, totalTrades: best.totalTrades, winRate: best.winRate, profitFactor: best.profitFactor ?? 0, pnlUsd: best.pnlUsd, maxDrawdownPct: best.maxDrawdownPct, challenge: best.challenge, reason: "Meilleure performance positive observée dans l’échantillon." };
  });
}

export function recommendBestRr(rows: OptimizationInput[], minimumTrades = 5) {
  return rows.flatMap((row) => row.candidates.map((candidate) => ({ ...candidate, strategy: row.strategy }))).filter((candidate) => candidate.totalTrades >= minimumTrades && candidate.pnlUsd > 0).sort((left, right) => right.pnlUsd - left.pnlUsd || (right.profitFactor ?? 0) - (left.profitFactor ?? 0) || right.winRate - left.winRate)[0] ?? null;
}
