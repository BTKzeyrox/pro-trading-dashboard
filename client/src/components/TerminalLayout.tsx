/**
 * Design reminder — Terminal de confiance: a fixed command column supports a
 * calm, asymmetric workspace where risk and navigation always remain reachable.
 */
import { Link, useLocation } from "wouter";
import { useEffect } from "react";
import { CandlestickChart, Clock3, Gauge, History, LayoutDashboard, LineChart, ShieldCheck } from "lucide-react";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarSeparator, SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import DecisionTrace from "@/components/DecisionTrace";
import { useTerminalStore } from "@/lib/trading/store";
import { ACTIVE_BACKTEST_MARKETS, MARKET_LIST, TRADING_RULES } from "@/lib/trading/config";
import { getSession } from "@/lib/trading/engine";
import type { MarketId } from "@/lib/trading/types";
import { cn } from "@/lib/utils";

const navigation = [
  { href: "/", label: "Poste de contrôle", icon: LayoutDashboard },
  { href: "/chart", label: "Analyse graphique", icon: CandlestickChart },
  { href: "/signals", label: "Signaux", icon: Gauge },
  { href: "/backtest", label: "Backtest", icon: History },
  { href: "/propfirm", label: "Propfirm", icon: ShieldCheck },
];

function LogoMark() {
  return <span aria-label="Pro Trading System" className="relative grid size-9 shrink-0 grid-cols-3 items-end gap-0.5 overflow-hidden rounded-sm border border-[#D9A441]/35 bg-[#D9A441]/[0.07] p-1.5 shadow-[0_0_18px_rgba(217,164,65,.08)]"><span className="h-3 bg-[#D9A441]" /><span className="h-5 bg-[#D9A441]" /><span className="h-2.5 bg-[#F0D18B]" /><span className="absolute right-1.5 top-1.5 size-1 rounded-full bg-[#F5D783] shadow-[0_0_8px_#D9A441]" /></span>;
}

function MarketChip({ market, selected, onSelect }: { market: MarketId; selected: boolean; onSelect: (market: MarketId) => void }) {
  const item = MARKET_LIST.find((entry) => entry.id === market)!;
  return <button type="button" onClick={() => onSelect(market)} className={cn("group relative w-full overflow-hidden rounded-sm px-2 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9A441]", selected ? "bg-[#D9A441]/10 text-[#F7E6BA]" : "text-[#9FA5AC] hover:bg-white/[0.045] hover:text-[#E7EAEE]")}>
    <span className="absolute inset-y-2 left-0 w-px bg-[#D9A441] opacity-0 transition-opacity group-data-[active=true]:opacity-100" data-active={selected} />
    <span className="block font-mono text-[11px] font-medium tracking-[0.12em]">{item.id}</span>
    <span className="mt-0.5 block text-[10px] text-[#6F767E]">{item.label}</span>
  </button>;
}

export default function TerminalLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { selectedMarket, setSelectedMarket } = useTerminalStore();
  const activeMarkets = MARKET_LIST.filter((market) => (ACTIVE_BACKTEST_MARKETS as readonly string[]).includes(market.id));
  useEffect(() => {
    if (!(ACTIVE_BACKTEST_MARKETS as readonly string[]).includes(selectedMarket)) setSelectedMarket(ACTIVE_BACKTEST_MARKETS[0]);
  }, [selectedMarket, setSelectedMarket]);
  const timestamp = Date.now();
  const session = getSession(timestamp).toUpperCase();
  const sessionTime = new Date(timestamp).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" });
  const traceStages = location === "/backtest"
    ? [{ label: "CONTEXTE", value: `${selectedMarket} / 2026` }, { label: "SCORE", value: "WALK-FORWARD" }, { label: "NIVEAUX", value: "ENTRY · SL · TP" }, { label: "RISQUE", value: `RR FIXE 1:${TRADING_RULES.rr}`, tone: "active" as const }, { label: "CONFORMITÉ", value: "PROP FIRM" }]
    : location === "/propfirm"
      ? [{ label: "CONTEXTE", value: "CAPITAL INITIAL" }, { label: "SCORE", value: "SECONDAIRE" }, { label: "NIVEAUX", value: "LIMITES ACTIVES" }, { label: "RISQUE", value: "DD −10%", tone: "danger" as const }, { label: "CONFORMITÉ", value: "CIRCUIT ACTIF", tone: "success" as const }]
      : [{ label: "CONTEXTE", value: `${selectedMarket} / ${session}` }, { label: "SCORE", value: "MIN. 75 / 100" }, { label: "NIVEAUX", value: "STOP ONLY" }, { label: "RISQUE", value: `RR 1:${TRADING_RULES.rr}`, tone: "active" as const }, { label: "CONFORMITÉ", value: "CAP 0 / 2", tone: "success" as const }];
  return <SidebarProvider defaultOpen>
    <Sidebar collapsible="icon" className="border-r border-white/[0.07] bg-[#111417] text-[#E7EAEE]">
      <SidebarHeader className="p-4 pt-5">
        <Link href="/" className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9A441]">
          <LogoMark />
          <div className="group-data-[collapsible=icon]:hidden">
            <div className="font-display text-sm font-semibold tracking-[0.12em] text-[#F5F6F3]">PRO / SYS</div>
            <div className="mt-0.5 font-mono text-[9px] tracking-[0.16em] text-[#777E85]">ANALYSIS TERMINAL</div>
          </div>
        </Link>
      </SidebarHeader>
      <SidebarSeparator className="mx-3 bg-white/[0.07]" />
      <SidebarContent className="gap-3 px-2 py-3">
        <SidebarGroup className="p-0">
          <SidebarGroupLabel className="px-2 font-mono text-[9px] tracking-[0.16em] text-[#6F767E]">VUES</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navigation.map((item) => <SidebarMenuItem key={item.href}>
                <SidebarMenuButton asChild isActive={location === item.href} tooltip={item.label} className={cn("h-9 rounded-sm px-2.5 font-display text-xs font-medium", location === item.href ? "bg-[#D9A441]/10 text-[#F7E6BA] hover:bg-[#D9A441]/10 hover:text-[#F7E6BA]" : "text-[#9FA5AC] hover:bg-white/[0.045] hover:text-[#E7EAEE]")}>
                  <Link href={item.href}><item.icon className="size-4" /><span>{item.label}</span></Link>
                </SidebarMenuButton>
              </SidebarMenuItem>)}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup className="p-0">
          <SidebarGroupLabel className="px-2 font-mono text-[9px] tracking-[0.16em] text-[#6F767E]">MARCHÉS</SidebarGroupLabel>
          <SidebarGroupContent className="space-y-0.5 px-1">
            {activeMarkets.map((item) => <MarketChip key={item.id} market={item.id} selected={selectedMarket === item.id} onSelect={setSelectedMarket} />)}
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-3">
        <div className="rounded-sm border border-white/[0.07] bg-white/[0.025] p-2.5 group-data-[collapsible=icon]:hidden">
          <div className="flex items-center gap-1.5 font-mono text-[9px] tracking-[0.14em] text-[#98A18D]"><span className="size-1.5 rounded-full bg-[#7DBA8A]" />SYSTÈME ACTIF</div>
          <p className="mt-2 text-[10px] leading-4 text-[#757C84]">Analyse uniquement. Aucun ordre n’est transmis.</p>
        </div>
      </SidebarFooter>
    </Sidebar>
    <SidebarInset className="min-h-svh bg-[#0B0D0F] text-[#E7EAEE]">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-white/[0.065] bg-[#0B0D0F]/95 px-4 backdrop-blur-xl sm:px-6">
        <div className="flex items-center gap-2"><SidebarTrigger className="text-[#9FA5AC] hover:bg-white/[0.06] hover:text-[#F4F5F2]" /><span className="hidden font-mono text-[10px] tracking-[0.14em] text-[#6F767E] sm:inline">UTC+3 / EAT</span></div>
        <div className="flex items-center gap-2.5"><div className="session-stamp hidden md:flex"><Clock3 className="size-3" /><span>{sessionTime} EAT</span><b>{session}</b></div><span className="hidden font-mono text-[10px] tracking-[0.12em] text-[#777E85] lg:inline">STOP ONLY · RR 1:{TRADING_RULES.rr} · MIN SCORE 75</span><Button variant="outline" size="sm" className="h-8 rounded-sm border-[#D9A441]/40 bg-[#D9A441]/[0.08] px-3 font-display text-[11px] font-medium text-[#F7E6BA] hover:bg-[#D9A441]/[0.15] hover:text-[#FFF6D8]"><LineChart className="mr-1.5 size-3.5" />Lecture marché</Button></div>
      </header>
      <DecisionTrace stages={traceStages} className="mx-4 mt-0 sm:mx-6 lg:mx-8" />
      {children}
    </SidebarInset>
  </SidebarProvider>;
}
