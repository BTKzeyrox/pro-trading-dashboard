import { CalendarDays, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { BacktestTrace } from "@/lib/trading/backtest-report";
import { formatTraceTime, getTraceDayKey, getTraceKey, getTraceMonthKey, getTraceSession, traceResultMeta } from "@/lib/trading/trade-trace";
import { cn } from "@/lib/utils";

const weekdayLabels = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const monthLabel = (key: string) => new Date(`${key}-01T12:00:00Z`).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "Africa/Nairobi" });
const dateLabel = (key: string) => new Date(`${key}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "2-digit", month: "long", timeZone: "Africa/Nairobi" });
const exactPrice = (price: number) => price.toString();
const dayTone = (types: string[], results: string[]) => {
  const type = types.length === 1 ? types[0] : "MIXED";
  const result = results.includes("AMBIGUOUS") ? "AMBIGU" : results.includes("SL") ? "SL" : results.includes("TP") ? "TP" : results.includes("BE") ? "BE" : "MISSED";
  const bg = result === "TP" ? "rgba(133, 199, 145, .24)" : result === "SL" ? "rgba(214, 113, 101, .24)" : result === "BE" ? "rgba(240, 209, 139, .22)" : result === "AMBIGU" ? "rgba(167, 139, 250, .22)" : "rgba(160, 170, 180, .18)";
  const border = result === "TP" ? "rgba(133, 199, 145, .72)" : result === "SL" ? "rgba(214, 113, 101, .72)" : result === "BE" ? "rgba(240, 209, 139, .72)" : result === "AMBIGU" ? "rgba(167, 139, 250, .72)" : "rgba(160, 170, 180, .62)";
  return { bg, border, label: `${type} · ${result}` };
};

function calendarCells(month: string) {
  if (!month) return [] as Array<string | null>;
  const [year, calendarMonth] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, calendarMonth - 1, 1));
  const mondayOffset = (first.getUTCDay() + 6) % 7;
  const totalDays = new Date(Date.UTC(year, calendarMonth, 0)).getUTCDate();
  return [...Array<string | null>(mondayOffset).fill(null), ...Array.from({ length: totalDays }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`)];
}

export default function TradeLedger({ traces, selectedTraceKey, onSelect }: { traces: BacktestTrace[]; selectedTraceKey?: string; onSelect: (traceKey: string) => void }) {
  const closed = useMemo(() => traces.filter((trace) => trace.result).sort((a, b) => (b.closeTime ?? b.setupTime) - (a.closeTime ?? a.setupTime)), [traces]);
  const months = useMemo(() => Array.from(new Set(closed.map(getTraceMonthKey))).sort().reverse(), [closed]);
  const [month, setMonth] = useState("");
  const days = useMemo(() => Array.from(new Set(closed.filter((trace) => getTraceMonthKey(trace) === month).map(getTraceDayKey))).sort().reverse(), [closed, month]);
  const [day, setDay] = useState("");
  const rows = useMemo(() => closed.filter((trace) => getTraceMonthKey(trace) === month && getTraceDayKey(trace) === day), [closed, month, day]);
  const countsByDay = useMemo(() => new Map(days.map((item) => [item, closed.filter((trace) => getTraceMonthKey(trace) === month && getTraceDayKey(trace) === item).length])), [closed, days, month]);
  const resultsByDay = useMemo(() => new Map(days.map((item) => [item, closed.filter((trace) => getTraceMonthKey(trace) === month && getTraceDayKey(trace) === item).map((trace) => trace.result)])), [closed, days, month]);
  const typesByDay = useMemo(() => {
    return new Map(days.map((item) => {
      const types = closed.filter((trace) => getTraceMonthKey(trace) === month && getTraceDayKey(trace) === item).map((trace) => trace.orderType.replace("_", " "));
      return [item, Array.from(new Set(types))] as const;
    }));
  }, [closed, days, month]);
  const cells = useMemo(() => calendarCells(month), [month]);

  useEffect(() => { if (!months.includes(month)) setMonth(months[0] ?? ""); }, [months, month]);
  useEffect(() => { if (!days.includes(day)) setDay(days[0] ?? ""); }, [days, day]);

  if (!closed.length) return <section className="mt-5 border border-white/[0.07] bg-[#101315] p-4"><p className="font-mono text-[10px] tracking-[0.14em] text-[#7D858E]">REGISTRE DES TRADES</p><p className="mt-2 text-xs text-[#9AA2AA]">Aucun signal finalisé n’est disponible pour cette stratégie et ce marché.</p></section>;

  return <section className="mt-5 border border-white/[0.07] bg-[#101315]" aria-label="Calendrier mensuel et registre des trades">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-3.5"><div><p className="font-mono text-[10px] tracking-[0.14em] text-[#8A939B]">REGISTRE DES SIGNAUX / EAT</p><h2 className="mt-1 font-display text-base font-medium text-[#F1F2EE]">Calendrier 7 jours et statuts vérifiables</h2></div><span className="session-stamp"><CalendarDays className="size-3" /><span>{closed.length} SIGNAL(AUX)</span></span></div>
    <div className="border-b border-white/[0.07] px-4 py-3"><p className="font-mono text-[9px] tracking-[0.12em] text-[#737C85]">MOIS</p><div className="mt-2 flex flex-wrap gap-1">{months.map((item) => <button type="button" key={item} onClick={() => setMonth(item)} className={cn("rounded-sm border px-2.5 py-1.5 font-mono text-[10px] transition-colors", item === month ? "border-[#D9A441]/45 bg-[#D9A441]/[0.09] text-[#F0D18B]" : "border-white/[0.08] text-[#8C959D] hover:bg-white/[0.04] hover:text-[#E7EAEE]")}>{monthLabel(item)}</button>)}</div></div>
    <div className="border-b border-white/[0.07] p-4"><div className="flex items-baseline justify-between gap-3"><div><p className="font-mono text-[9px] tracking-[0.12em] text-[#737C85]">CALENDRIER / 7 COLONNES</p><p className="mt-1 font-display text-sm text-[#F1F2EE]">{monthLabel(month)}</p></div><p className="font-mono text-[10px] text-[#D9A441]">{day ? dateLabel(day) : "—"}</p></div><div className="mt-3 grid grid-cols-7 gap-px border border-white/[0.07] bg-white/[0.07]">{weekdayLabels.map((label) => <span key={label} className="bg-[#0E1113] px-2 py-2 text-center font-mono text-[9px] tracking-[0.08em] text-[#747D86]">{label}</span>)}{cells.map((item, index) => { const count = item ? countsByDay.get(item) ?? 0 : 0; const tone = item && count ? dayTone(typesByDay.get(item) ?? [], resultsByDay.get(item) ?? []) : null; const types = item ? typesByDay.get(item) ?? [] : []; return item ? <button type="button" key={item} disabled={!count} onClick={() => setDay(item)} title={count ? `${types.join(", ")} · ${tone?.label}` : "Aucun signal"} aria-label={count ? `${item}, ${types.join(", ")}, ${tone?.label}` : `${item}, aucun signal`} style={tone ? { backgroundColor: tone.bg, borderColor: tone.border } : undefined} className={cn("min-h-12 border border-transparent px-2 py-2 text-left transition-colors", item === day && "ring-1 ring-inset ring-[#D9A441]/70", !count && "cursor-default opacity-35", count && "hover:brightness-125")}><span className="block font-mono text-[10px] text-[#DDE2E5]">{index - ((new Date(`${month}-01T00:00:00Z`).getUTCDay() + 6) % 7) + 1}</span>{count ? <span className="mt-1 flex flex-wrap items-center gap-1"><span className="inline-flex min-w-4 items-center justify-center rounded-full bg-black/20 px-1.5 py-0.5 font-mono text-[9px] text-[#F5F6F1]">{count}</span><span className="font-mono text-[8px] uppercase text-[#F5F6F1]/80">{tone?.label}</span></span> : <span className="mt-1 block h-3" />}</button> : <span key={`blank-${index}`} className="min-h-12 bg-[#0E1113]" />; })}</div><div className="mt-3 flex flex-wrap gap-2 font-mono text-[9px] text-[#858E97]"><span className="text-[#85C791]">■ fond TP</span><span className="text-[#D67165]">■ fond SL</span><span className="text-[#F0D18B]">■ fond BE</span><span className="text-[#A7AFB7]">■ fond MISSED</span><span className="text-[#A78BFA]">■ fond AMBIGU</span><span className="text-[#8B939B]">type LIMIT/STOP dans la cellule</span></div></div>
    <div className="overflow-x-auto"><table className="w-full min-w-[1040px] text-left font-mono text-[10px]"><thead className="border-b border-white/[0.07] text-[9px] tracking-[0.12em] text-[#737C85]"><tr><th className="px-4 py-3">SIGNAL EAT</th><th className="px-4 py-3">ORDRE</th><th className="px-4 py-3">ENTRY</th><th className="px-4 py-3">TOUCHÉ EAT</th><th className="px-4 py-3">STATUT</th><th className="px-4 py-3">R</th><th className="px-4 py-3" /></tr></thead><tbody>{rows.map((trace) => { const key = getTraceKey(trace); const meta = traceResultMeta[trace.result]; return <tr key={key} className={cn("border-b border-white/[0.055] last:border-0 transition-colors", key === selectedTraceKey ? "bg-[#D9A441]/[0.06]" : "hover:bg-white/[0.025]")}><td className="px-4 py-3 text-[#C1C8CD]">{formatTraceTime(trace.setupTime, { hour: "2-digit", minute: "2-digit" })}</td><td className="px-4 py-3 text-[#D9A441]">{trace.orderType.replace("_", " ")}</td><td className="px-4 py-3 text-[#F0D18B]">{exactPrice(trace.entry)}</td><td className="px-4 py-3 text-[#C1C8CD]">{trace.touchTime ? formatTraceTime(trace.touchTime, { hour: "2-digit", minute: "2-digit" }) : "NON TOUCHÉ"}</td><td className={`px-4 py-3 ${meta.tone}`}>{meta.label}</td><td className={`px-4 py-3 ${meta.tone}`}>{trace.pnlR > 0 ? "+" : ""}{trace.pnlR.toFixed(1)}R</td><td className="px-4 py-2 text-right"><button type="button" onClick={() => onSelect(key)} className="inline-flex items-center gap-1 rounded-sm border border-white/[0.1] px-2 py-1.5 text-[9px] tracking-[0.08em] text-[#C7CDD1] hover:border-[#D9A441]/45 hover:bg-[#D9A441]/[0.07] hover:text-[#F0D18B]">DÉTAIL <ChevronRight className="size-3" /></button></td></tr>; })}</tbody></table></div>
  </section>;
}
