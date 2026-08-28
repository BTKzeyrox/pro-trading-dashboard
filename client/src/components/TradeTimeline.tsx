import { CheckCircle2, CircleDot, Clock3, MinusCircle, OctagonX } from "lucide-react";
import type { BacktestTrace } from "@/lib/trading/backtest-report";
import { formatTraceTime, getTraceCloseTime, getTraceSession, traceResultMeta } from "@/lib/trading/trade-trace";

const exactPrice = (price: number) => price.toString();
const timeWithDate = (time: number | null) => formatTraceTime(time, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default function TradeTimeline({ trace }: { trace?: BacktestTrace }) {
  if (!trace) return null;
  const closingTime = getTraceCloseTime(trace);
  const resultMeta = traceResultMeta[trace.result];
  const terminalIcon = trace.result === "TP" ? CheckCircle2 : trace.result === "SL" ? OctagonX : trace.result === "BE" ? MinusCircle : Clock3;
  const resultPrice = trace.result === "TP" ? trace.tp : trace.result === "SL" ? trace.sl : trace.result === "BE" ? trace.entry : null;
  const events = [
    { label: "SIGNAL", value: `${trace.orderType.replace("_", " ")} · ${timeWithDate(trace.setupTime)} EAT`, detail: `entrée prévue : ${exactPrice(trace.entry)}`, time: trace.setupTime, icon: CircleDot, tone: "text-[#C5CDD3]" },
    trace.touchTime
      ? { label: "TOUCHÉ", value: `${timeWithDate(trace.touchTime)} EAT`, detail: `niveau d’entrée touché : ${exactPrice(trace.entry)}`, time: trace.touchTime, icon: CircleDot, tone: "text-[#F0D18B]" }
      : { label: "MISSED", value: `${timeWithDate(closingTime)} EAT`, detail: `entrée ${exactPrice(trace.entry)} non touchée avant clôture`, time: closingTime, icon: Clock3, tone: "text-[#A7AFB7]" },
    { label: "RÉSULTAT", value: `${resultMeta.label} · ${timeWithDate(closingTime)} EAT`, detail: resultPrice === null ? "ordre intrabougie indéterminable : exclu" : `niveau final : ${exactPrice(resultPrice)}`, time: closingTime, icon: terminalIcon, tone: resultMeta.tone },
  ];

  return <section className="border border-white/[0.07] bg-[#101315] px-4 py-3.5" aria-label="Lecture linéaire du trade"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-mono text-[10px] tracking-[0.14em] text-[#8A939B]">EXÉCUTION VÉRIFIABLE / EAT</p><h3 className="mt-1 font-display text-sm font-medium text-[#F1F2EE]">Signal, touche et résultat exacts</h3></div><div className="flex gap-2"><span className="session-stamp"><span>SESSION</span><b>{getTraceSession(trace)}</b></span><span className={`session-stamp ${resultMeta.badge}`}>{resultMeta.label} VERROUILLÉ</span></div></div><ol className="mt-4 grid gap-3 md:grid-cols-3">{events.map((event, index) => <li className="relative min-w-0 border-l border-white/[0.13] pl-3 md:first:border-l-0 md:first:pl-0" key={`${event.label}-${event.time}`}><span className="absolute -left-1.5 top-0.5 size-2.5 rounded-full bg-[#101315] ring-1 ring-white/[0.2] md:first:left-0" /><div className="flex items-center gap-1.5"><event.icon className={`size-3.5 ${event.tone}`} /><span className="font-mono text-[9px] tracking-[0.12em] text-[#78818A]">{index + 1}. {event.label}</span></div><p className={`mt-2 font-mono text-[11px] ${event.tone}`}>{event.value}</p><p className="mt-1 font-mono text-[10px] leading-4 text-[#9CA5AD]">{event.detail}</p></li>)}</ol><p className="mt-3 border-t border-white/[0.06] pt-3 text-[10px] leading-4 text-[#7C858E]">Aucun nouveau signal n’est admis après 19 h EAT. À 23 h EAT, un ordre non touché devient missed ; un ordre touché sans TP ni SL devient BE. Une séquence intrabougie inconnue reste ambiguë et n’est pas comptée comme gain ou perte.</p></section>;
}
