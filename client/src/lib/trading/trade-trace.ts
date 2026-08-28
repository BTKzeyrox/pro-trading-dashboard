import type { BacktestTrace } from "@/lib/trading/backtest-report";
import type { Candle } from "@/lib/trading/types";

export const traceResultMeta = {
  TP: { label: "TP", tone: "text-[#85C791]", badge: "border-[#85C791]/35 bg-[#85C791]/[0.06] text-[#A7DAB1]" },
  SL: { label: "SL", tone: "text-[#E17A6E]", badge: "border-[#D67165]/35 bg-[#D67165]/[0.06] text-[#E89F96]" },
  MISSED: { label: "MISSED", tone: "text-[#A7AFB7]", badge: "border-white/[0.14] bg-white/[0.04] text-[#C5CDD3]" },
  BE: { label: "BE", tone: "text-[#F0D18B]", badge: "border-[#D9A441]/35 bg-[#D9A441]/[0.06] text-[#F0D18B]" },
  AMBIGUOUS: { label: "AMBIGU", tone: "text-[#B9A6F7]", badge: "border-[#A78BFA]/35 bg-[#A78BFA]/[0.08] text-[#C5B8FA]" },
} as const;

export const getTraceKey = (trace: BacktestTrace) => `${trace.market}-${trace.strategy}-${trace.setupTime}-${trace.closeTime ?? "open"}-${trace.entry}`;

export const getTraceCloseTime = (trace: BacktestTrace) => trace.closeTime ?? trace.sessionCloseTime ?? trace.touchTime ?? trace.setupTime;

export const getClosedTraceCandles = (trace: BacktestTrace): Candle[] => {
  const closeTime = getTraceCloseTime(trace);
  const activationTime = trace.touchTime ?? trace.setupTime;
  return (trace.candles ?? []).filter((candle) => candle.time >= activationTime && candle.time <= closeTime);
};

export const getTradeVerificationCandles = (trace: BacktestTrace, marketCandles: Candle[], contextBars = 32): Candle[] => {
  const closeTime = getTraceCloseTime(trace);
  const setupIndex = marketCandles.findIndex((candle) => candle.time >= trace.setupTime);
  if (setupIndex < 0) return getClosedTraceCandles(trace);
  const endIndex = marketCandles.findIndex((candle) => candle.time > closeTime);
  const terminalIndex = endIndex < 0 ? marketCandles.length : endIndex;
  return marketCandles.slice(Math.max(0, setupIndex - contextBars), terminalIndex);
};

const eatKey = (time: number) => new Date((time + 3 * 3600) * 1000).toISOString();

export const getTraceMonthKey = (trace: BacktestTrace) => eatKey(getTraceCloseTime(trace)).slice(0, 7);

export const getTraceDayKey = (trace: BacktestTrace) => eatKey(getTraceCloseTime(trace)).slice(0, 10);

export const getTraceSession = (trace: BacktestTrace) => {
  const hour = (new Date(trace.setupTime * 1000).getUTCHours() + 3) % 24;
  if (hour < 8) return "ASIAN";
  if (hour < 16) return "LONDON";
  if (hour < 19) return "NEW YORK";
  return "HORS SESSION";
};

export const formatTraceTime = (time: number | null, options: Intl.DateTimeFormatOptions) => time ? new Date(time * 1000).toLocaleString("fr-FR", { timeZone: "Africa/Nairobi", ...options }) : "—";
