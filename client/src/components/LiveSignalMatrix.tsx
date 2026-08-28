import { Activity, CircleAlert } from "lucide-react";
import { useMemo } from "react";
import { useMarketData } from "@/hooks/useMarketData";
import { analyzeStrategySetups, strategyEvidenceLabel } from "@/lib/trading/strategy-analysis";
import { ACTIVE_BACKTEST_MARKETS } from "@/lib/trading/config";
import type { Candle, MarketId } from "@/lib/trading/types";

const marketIds = ACTIVE_BACKTEST_MARKETS;

function aggregate(candles: Candle[], size: number): Candle[] {
  const rows: Candle[] = [];
  for (let index = 0; index + size <= candles.length; index += size) {
    const slice = candles.slice(index, index + size);
    rows.push({ time: slice[0].time, open: slice[0].open, high: Math.max(...slice.map((item) => item.high)), low: Math.min(...slice.map((item) => item.low)), close: slice.at(-1)!.close, volume: slice.reduce((sum, item) => sum + item.volume, 0) });
  }
  return rows;
}

function ScanRow({ market, strategies, onMarket }: { market: MarketId; strategies: string[]; onMarket: (market: MarketId) => void }) {
  const query = useMarketData(market, "M15");
  const scan = useMemo(() => {
    const m15 = query.data;
    if (!m15 || m15.length < 80) return undefined;
    const last = m15.at(-1)!;
    const previous = m15.at(-2)!;
    const direction = last.close >= previous.close ? "bullish" as const : "bearish" as const;
    const h1 = aggregate(m15, 4);
    const h4 = aggregate(m15, 16);
    const strategyAnalysis = h1.length && h4.length ? analyzeStrategySetups(m15, h1, h4, last.close, direction, last.time * 1000, market) : undefined;
    return { direction, strategyAnalysis, price: last.close };
  }, [market, query.data]);
  return <tr className="border-b border-white/[0.06] last:border-0"><th className="sticky left-0 z-10 bg-[#101315] px-4 py-3 text-left"><button type="button" onClick={() => onMarket(market)} className="text-[#E7EAEE] hover:text-[#F0D18B]">{market}</button><p className="mt-1 font-mono text-[8px] font-normal text-[#7D858E]">{scan ? scan.price.toLocaleString("en-US", { maximumFractionDigits: market === "USDJPY" ? 3 : 2 }) : query.isLoading ? "scan…" : "sans flux"}</p></th>{strategies.map((strategy) => { const setup = scan?.strategyAnalysis?.setups[strategy]; const eligible = Boolean(setup?.eligible); const conditional = Boolean(setup?.factors.length && !eligible); const tone = eligible ? "flex h-16 w-full flex-col justify-between border border-[#85C791]/40 bg-[#85C791]/[0.07] p-2 text-left" : conditional ? "flex h-16 w-full flex-col justify-between border border-[#D9A441]/30 bg-[#D9A441]/[0.04] p-2 text-left" : "flex h-16 w-full flex-col justify-between border border-white/[0.06] bg-white/[0.012] p-2 text-left"; return <td key={strategy} className="p-1.5"><button type="button" onClick={() => onMarket(market)} className={tone}>{eligible ? <><span className={scan?.direction === "bullish" ? "text-[#A7DAB1]" : "text-[#E89F96]"}>{scan?.direction === "bullish" ? "LONG" : "SHORT"} · {setup?.orderType.replace("_", " ")}</span><span className="text-[#A7DAB1]">{strategyEvidenceLabel(setup)}</span></> : conditional ? <><span className="text-[#E7C875]">CONDITIONNEL</span><span className="truncate text-[#A5ADB4]">{setup?.factors.join(" + ")}</span></> : <><span className="text-[#6F7780]">AUCUN SETUP</span><span className="text-[#626A72]">Pas de preuve exploitable</span></>}</button></td>; })}</tr>;
}

export default function LiveSignalMatrix({ strategies, onMarket }: { strategies: string[]; onMarket: (market: MarketId) => void }) {
  return <section className="mt-5 border border-white/[0.07] bg-[#101315]"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-3.5"><div><p className="font-mono text-[10px] tracking-[0.14em] text-[#7F878F]">SCAN COURANT / PORTEFEUILLE ACTIF</p><h2 className="mt-1 font-display text-base text-[#F1F2EE]">{marketIds.length} marchés × stratégie SMC_BOS</h2></div><span className="session-stamp"><Activity className="size-3" /><span>1 FLUX M15 / MARCHÉ</span><b>60 S</b></span></div><p className="border-b border-white/[0.07] px-4 py-3 text-xs leading-5 text-[#89929A]">Le portefeuille actif se limite aux preuves de cassure de structure SMC_BOS. Les autres stratégies restent exclues car elles sont négatives dans le rapport recalibré ; aucune cellule ne constitue un ordre envoyé.</p><div className="overflow-x-auto"><table className="min-w-[720px] w-full border-collapse font-mono text-[9px]"><thead><tr className="border-b border-white/[0.07] text-[#747D86]"><th className="sticky left-0 z-10 bg-[#101315] px-4 py-3 text-left tracking-[0.12em]">MARCHÉ</th>{strategies.map((strategy) => <th key={strategy} className="min-w-28 px-2 py-3 text-center tracking-[0.08em]">{strategy}</th>)}</tr></thead><tbody>{marketIds.map((market) => <ScanRow key={market} market={market} strategies={strategies} onMarket={onMarket} />)}</tbody></table></div><p className="flex items-start gap-2 px-4 py-3 text-[10px] leading-4 text-[#747C85]"><CircleAlert className="mt-0.5 size-3 shrink-0 text-[#D9A441]" />Les cellules de ce tableau sont une analyse de conditions issue du flux API côté serveur, pas des ordres envoyés.</p></section>;
}
