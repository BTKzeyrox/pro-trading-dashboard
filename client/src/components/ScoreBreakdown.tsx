/**
 * Design reminder — Terminal de confiance: scores must show their underlying
 * criteria, reinforcing traceability rather than presenting a black-box verdict.
 */
import type { ScoreBreakdown as Breakdown } from "@/lib/trading/types";
import { cn } from "@/lib/utils";

const labels: Array<{ key: keyof Breakdown; label: string; max: number }> = [
  { key: "structure", label: "Structure", max: 20 }, { key: "zones", label: "Zones", max: 20 }, { key: "liquidity", label: "Liquidité", max: 20 }, { key: "orderflow", label: "Orderflow", max: 15 }, { key: "priceAction", label: "Price action", max: 15 }, { key: "session", label: "Session", max: 10 },
];

export default function ScoreBreakdown({ breakdown, total }: { breakdown?: Breakdown; total?: number }) {
  return <section className="border border-white/[0.07] bg-[#101315] p-4"><div className="flex items-start justify-between"><div><p className="font-mono text-[10px] tracking-[0.15em] text-[#7F878F]">CONFLUENCE</p><h3 className="mt-1 font-display text-sm font-medium text-[#F0F1ED]">Trace de score</h3></div><div className={cn("font-mono text-2xl font-medium", total && total >= 75 ? "text-[#F0D18B]" : "text-[#6F767E]")}>{total ?? "—"}<span className="text-[11px] text-[#6F767E]">/100</span></div></div>
    <div className="mt-5 space-y-3">{labels.map((item) => { const value = breakdown?.[item.key] ?? 0; return <div key={item.key}><div className="mb-1.5 flex items-center justify-between font-mono text-[10px]"><span className="text-[#AEB5BC]">{item.label}</span><span className="text-[#7F878F]">{breakdown ? `${value}/${item.max}` : "en attente"}</span></div><div className="h-1 overflow-hidden bg-white/[0.06]"><div className="h-full bg-[#D9A441] transition-[width] duration-300" style={{ width: `${breakdown ? value / item.max * 100 : 0}%` }} /></div></div>; })}</div>
    <p className="mt-5 border-t border-white/[0.06] pt-3 text-[10px] leading-4 text-[#737B84]">Seuls les scores ≥ 75 peuvent être considérés par le filtre. Limite système : deux signaux maximum par jour.</p>
  </section>;
}
