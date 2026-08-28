/**
 * Design reminder — Terminal de confiance: market data is live when reachable,
 * visibly unavailable when not, and never silently substituted with invented prices.
 */
import { trpc } from "@/lib/trpc";
import type { MarketId, Timeframe } from "@/lib/trading/types";

export function useMarketData(market: MarketId, timeframe: Timeframe) {
  return trpc.market.candles.useQuery({ market, timeframe }, {
    refetchInterval: 60_000,
    staleTime: 50_000,
    retry: 1,
  });
}
