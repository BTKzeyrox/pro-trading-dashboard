/**
 * Design reminder — Terminal de confiance: routes share one durable command surface
 * so every analytical view retains an escape route and its risk context.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import TerminalLayout from "./components/TerminalLayout";
import { ThemeProvider } from "./contexts/ThemeContext";
import Backtest from "./pages/Backtest";
import ChartPage from "./pages/ChartPage";
import Home from "./pages/Home";
import NotFound from "./pages/NotFound";
import Propfirm from "./pages/Propfirm";
import Signals from "./pages/Signals";

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } });
function Router() {
  // make sure to consider if you need authentication for certain routes
  return <TerminalLayout><Switch><Route path="/" component={Home} /><Route path="/chart" component={ChartPage} /><Route path="/signals" component={Signals} /><Route path="/backtest" component={Backtest} /><Route path="/propfirm" component={Propfirm} /><Route component={NotFound} /></Switch></TerminalLayout>;
}

export default function App() {
  return <ErrorBoundary><ThemeProvider defaultTheme="dark"><QueryClientProvider client={queryClient}><TooltipProvider><Toaster theme="dark" /><Router /></TooltipProvider></QueryClientProvider></ThemeProvider></ErrorBoundary>;
}
