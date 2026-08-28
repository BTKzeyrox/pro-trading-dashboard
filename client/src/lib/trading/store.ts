/**
 * Design reminder — Terminal de confiance: selection state stays small, predictable
 * and focused on context; trading execution state does not exist in the browser.
 */
import { create } from "zustand";
import type { MarketId, Timeframe } from "./types";

interface TerminalStore {
  selectedMarket: MarketId;
  selectedTimeframe: Timeframe;
  setSelectedMarket: (market: MarketId) => void;
  setSelectedTimeframe: (timeframe: Timeframe) => void;
}

export const useTerminalStore = create<TerminalStore>((set) => ({
  selectedMarket: "XAUUSD",
  selectedTimeframe: "M15",
  setSelectedMarket: (selectedMarket) => set({ selectedMarket }),
  setSelectedTimeframe: (selectedTimeframe) => set({ selectedTimeframe }),
}));
