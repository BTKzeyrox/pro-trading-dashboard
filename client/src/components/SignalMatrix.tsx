import { Grid2X2, RotateCcw } from "lucide-react";
import { useMemo } from "react";
import type { BacktestTrace } from "@/lib/trading/backtest-report";
import { ACTIVE_BACKTEST_MARKETS } from "@/lib/trading/config";
import { getTraceKey, traceResultMeta } from "@/lib/trading/trade-trace";
import { cn } from "@/lib/utils";

const marketOrder = ACTIVE_BACKTEST_MARKETS;

export default function SignalMatrix({ traces, strategies, selectedMarket, selectedStrategy, onSelect }: { traces: BacktestTrace[]; strategies: string[]; selectedMarket: string; selectedStrategy: string; onSelect: (trace: BacktestTrace) => void }) {
  const latest = useMemo(() => {
    const rows = new Map<string, BacktestTrace>();
    for (const trace of traces) {
      const key = `${trace.market}:${trace.strategy}`;
      const current = rows.get(key);
      if (!current || trace.setupTime > current.setupTime) rows.set(key, trace);
    }
    return rows;
  }, [traces]);
  return <section className="mt-5 border border-white/[0.07] bg-[#101315]" aria-label="Matrice parallèle des signaux historiques"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-3.5"><div><p className="font-mono text-[10px] tracking-[0.14em] text-[#7F878F]">SCAN PARALLÈLE / MARCHÉS × STRATÉGIES</p><h2 className="mt-1 font-display text-base text-[#F1F2EE]">Dernier signal audité par cellule</h2></div><span className="session-stamp"><Grid2X2 className="size-3" /><span>{marketOrder.length} MARCHÉS</span><b>{strategies.length} STRATÉGIES</b></span></div><p className="border-b border-white/[0.07] px-4 py-3 text-xs leading-5 text-[#89929A]">Les cellules sont calculées et affichées simultanément à partir du rapport historique audité. Cliquez une cellule pour charger sa position complète, ses bougies et son registre ; ce n’est pas un signal live ni une instruction de trading.</p><div className="overflow-x-auto"><table className="min-w-[1180px] w-full border-collapse font-mono text-[9px]"><thead><tr className="border-b border-white/[0.07] text-[#747D86]"><th className="sticky left-0 z-10 bg-[#101315] px-4 py-3 text-left tracking-[0.12em]">MARCHÉ</th>{strategies.map((strategy) => <th key={strategy} className="min-w-28 px-2 py-3 text-center tracking-[0.08em]">{strategy}</th>)}</tr></thead><tbody>{marketOrder.map((market) => <tr key={market} className="border-b border-white/[0.06] last:border-0"><th className="sticky left-0 z-10 bg-[#101315] px-4 py-3 text-left text-[#E7EAEE]">{market}</th>{strategies.map((strategy) => { const trace = latest.get(`${market}:${strategy}`); if (!trace) return <td key={strategy} className="p-1.5"><div className="h-14 border border-white/[0.06] bg-white/[0.015]" /></td>; const meta = traceResultMeta[trace.result]; const active = market === selectedMarket && strategy === selectedStrategy; return <td key={strategy} className="p-1.5"><button type="button" onClick={() => onSelect(trace)} className={cn("flex h-14 w-full flex-col justify-between border p-2 text-left transition-colors", active ? "border-[#D9A441]/50 bg-[#D9A441]/[0.09]" : "border-white/[0.08] bg-white/[0.02] hover:border-[#D9A441]/35 hover:bg-white/[0.045]")}><span className={trace.direction === "bullish" ? "text-[#A7DAB1]" : "text-[#E89F96]"}>{trace.direction === "bullish" ? "LONG" : "SHORT"} · {trace.orderType.replace("BUY_", "").replace("SELL_", "")}</span><span className={meta.tone}>{meta.label} <RotateCcw className="ml-1 inline size-2.5" /></span></button></td>; })}</tr>)}</tbody></table></div><p className="px-4 py-3 font-mono text-[9px] leading-4 text-[#747C85]">Matrice limitée aux marchés actifs disposant d’une source API identifiée. Les cellules restent des résultats de backtest, non des instructions de trading.</p></section>;
}
