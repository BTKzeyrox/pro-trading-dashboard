/**
 * Design reminder — Terminal de confiance: market cards remain compact,
 * numerical and neutral; color appears only for meaningful price direction.
 */
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { useMarketData } from "@/hooks/useMarketData";
import { useTerminalStore } from "@/lib/trading/store";
import { MARKETS } from "@/lib/trading/config";
import type { MarketId } from "@/lib/trading/types";
import { cn } from "@/lib/utils";

export default function MarketCard({ market }: { market: MarketId }) {
  const config = MARKETS[market]; const { data, isLoading, isError } = useMarketData(market, "M15"); const { selectedMarket, setSelectedMarket } = useTerminalStore();
  const last = data?.at(-1); const previous = data?.at(-2); const change = last && previous ? (last.close - previous.close) / previous.close * 100 : 0; const positive = change > 0; const negative = change < 0;
  return <button type="button" onClick={() => setSelectedMarket(market)} className={cn("relative min-h-[118px] overflow-hidden border p-3.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9A441]", selectedMarket === market ? "border-[#D9A441]/40 bg-[#D9A441]/[0.055]" : "border-white/[0.07] bg-white/[0.018] hover:border-white/[0.14] hover:bg-white/[0.035]")}>
    <span className={cn("absolute left-0 top-0 h-full w-[2px]", selectedMarket === market ? "bg-[#D9A441]" : "bg-transparent")} />
    <div className="flex items-start justify-between"><div><div className="font-mono text-[10px] tracking-[0.14em] text-[#AEB5BC]">{market}</div><div className="mt-1 text-[10px] text-[#6F767E]">{config.label}</div></div><span className={cn("flex size-6 items-center justify-center rounded-full", positive ? "bg-[#7DBA8A]/10 text-[#88C998]" : negative ? "bg-[#D26A5D]/10 text-[#E17A6E]" : "bg-white/[0.05] text-[#6F767E]")}>{positive ? <ArrowUpRight className="size-3.5" /> : negative ? <ArrowDownRight className="size-3.5" /> : <Minus className="size-3.5" />}</span></div>
    {isLoading ? <div className="mt-5 h-6 w-24 animate-pulse bg-white/[0.07]" /> : isError || !last ? <div className="mt-5 font-mono text-[10px] text-[#A2706C]">SOURCE EN ATTENTE</div> : <><div className="mt-5 font-mono text-lg font-medium tracking-tight text-[#F3F4F0]">{last.close.toLocaleString("en-US", { minimumFractionDigits: config.digits, maximumFractionDigits: config.digits })}</div><div className={cn("mt-1 font-mono text-[10px]", positive ? "text-[#88C998]" : negative ? "text-[#E17A6E]" : "text-[#777E85]")}>{positive ? "+" : ""}{change.toFixed(2)}% <span className="text-[#626A73]">/ 15M</span></div></>}
  </button>;
}
