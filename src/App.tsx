import { useEffect, useMemo, useRef, useState } from 'react';
import { TopBar, type WorkspaceTab } from './components/TopBar.tsx';
import { ScreenerWorkspace } from './components/ScreenerWorkspace.tsx';
import { TradingTerminal } from './components/TradingTerminal.tsx';
import { OptionsIntelligence } from './components/OptionsIntelligence.tsx';
import { BacktestWorkspace } from './components/BacktestWorkspace.tsx';
import { MarketIntelligence } from './components/MarketIntelligence.tsx';
import {
  INITIAL_SMART_ALERTS,
  MARKETPLACE_STRATEGIES,
  PRESET_SCREENERS,
  getNifty200Universe,
} from './lib/nseData.ts';
import type {
  JournalEntry,
  MarketplaceStrategy,
  PaperTrade,
  ScreenerDefinition,
  SmartAlert,
  StockUniverseItem,
} from './types/market.ts';

const INITIAL_JOURNAL: JournalEntry[] = [
  {
    id: 'jr-seed-1',
    date: '10 Dec 2026',
    symbol: 'TRENT',
    side: 'LONG',
    setup: 'Multi-TF MACD Bullish Crossover',
    entryPrice: 6320.0,
    exitPrice: 6415.0,
    stopLoss: 6270.0,
    qty: 16,
    pnl: 1520.0,
    rMultiple: 1.9,
    rating: 5,
    notes: 'Entered after 2m MACD crossed signal with 5m and 15m alignment above VWAP.',
  },
  {
    id: 'jr-seed-2',
    date: '09 Dec 2026',
    symbol: 'AXISBANK',
    side: 'LONG',
    setup: '15m Resistance Breakout',
    entryPrice: 1181.0,
    exitPrice: 1173.5,
    stopLoss: 1173.5,
    qty: 80,
    pnl: -600.0,
    rMultiple: -1.0,
    rating: 3,
    notes: 'False breakout with weak 0.7x relative volume. Respected stop-loss immediately.',
  },
];

function loadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const universe = useMemo(() => getNifty200Universe(), []);

  const [darkMode, setDarkMode] = useState<boolean>(() =>
    loadStorage<boolean>('chartpulse_dark', false)
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('screeners');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('TRENT');

  const [savedScreeners, setSavedScreeners] = useState<ScreenerDefinition[]>(() =>
    loadStorage<ScreenerDefinition[]>('chartpulse_saved_screeners', [])
  );
  const allScreeners = useMemo(
    () => [...PRESET_SCREENERS, ...savedScreeners],
    [savedScreeners]
  );
  const [activeScreener, setActiveScreener] = useState<ScreenerDefinition>(
    PRESET_SCREENERS[0]
  );

  const [paperTrades, setPaperTrades] = useState<PaperTrade[]>(() =>
    loadStorage<PaperTrade[]>('chartpulse_paper_trades', [])
  );
  const [journal, setJournal] = useState<JournalEntry[]>(() =>
    loadStorage<JournalEntry[]>('chartpulse_journal', INITIAL_JOURNAL)
  );
  const [alerts, setAlerts] = useState<SmartAlert[]>(INITIAL_SMART_ALERTS);
  const [marketplace, setMarketplace] = useState<MarketplaceStrategy[]>(MARKETPLACE_STRATEGIES);

  const [toast, setToast] = useState<string | null>(null);
  const aiInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('chartpulse_dark', JSON.stringify(darkMode));
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem('chartpulse_saved_screeners', JSON.stringify(savedScreeners));
  }, [savedScreeners]);

  useEffect(() => {
    localStorage.setItem('chartpulse_paper_trades', JSON.stringify(paperTrades));
  }, [paperTrades]);

  useEffect(() => {
    localStorage.setItem('chartpulse_journal', JSON.stringify(journal));
  }, [journal]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const showToast = (msg: string) => setToast(msg);

  const handleSaveScreener = (screener: ScreenerDefinition) => {
    const clean: ScreenerDefinition = {
      ...screener,
      id: screener.isSaved ? screener.id : `saved-${Date.now()}`,
      isSaved: true,
      createdAt: new Date().toISOString(),
    };
    setSavedScreeners((prev) => {
      const exists = prev.some((s) => s.id === clean.id);
      return exists ? prev.map((s) => (s.id === clean.id ? clean : s)) : [clean, ...prev];
    });
    setActiveScreener(clean);
    showToast(`Saved "${clean.name}" to your screeners.`);
  };

  const handleDeleteScreener = (id: string) => {
    setSavedScreeners((prev) => prev.filter((s) => s.id !== id));
    setActiveScreener(PRESET_SCREENERS[0]);
    showToast('Deleted custom screener.');
  };

  const handleExecutePaperTrade = (params: {
    symbol: string;
    side: 'LONG' | 'SHORT';
    entryPrice: number;
    stopLoss: number;
    target: number;
    qty: number;
    sourceScanner: string;
  }) => {
    const newTrade: PaperTrade = {
      id: `pt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      symbol: params.symbol,
      side: params.side,
      sourceScanner: params.sourceScanner,
      qty: params.qty,
      entryPrice: params.entryPrice,
      currentPrice: params.entryPrice,
      stopLoss: params.stopLoss,
      target: params.target,
      status: 'OPEN',
      openedAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    };
    setPaperTrades((prev) => [newTrade, ...prev]);
    showToast(
      `Paper ${params.side}: ${params.qty} ${params.symbol} @ ₹${params.entryPrice.toFixed(2)}`
    );
  };

  const handlePaperTradeStock = (stock: StockUniverseItem, sourceName: string) => {
    const ltp = stock.series['5m'].candles.at(-1)!.close;
    const isBear = stock.outlook === 'Bearish';
    const qty = Math.max(1, Math.floor(50000 / ltp));
    handleExecutePaperTrade({
      symbol: stock.symbol,
      side: isBear ? 'SHORT' : 'LONG',
      entryPrice: ltp,
      stopLoss: Number((ltp * (isBear ? 1.009 : 0.991)).toFixed(2)),
      target: Number((ltp * (isBear ? 0.982 : 1.018)).toFixed(2)),
      qty,
      sourceScanner: sourceName,
    });
  };

  const handleAutoPaperTradeAll = (stocks: StockUniverseItem[], sourceName: string) => {
    if (stocks.length === 0) return;
    const batch: PaperTrade[] = stocks.map((stock, idx) => {
      const ltp = stock.series['5m'].candles.at(-1)!.close;
      const isBear = stock.outlook === 'Bearish';
      const qty = Math.max(1, Math.floor(50000 / ltp));
      return {
        id: `pt-${Date.now()}-${idx}`,
        symbol: stock.symbol,
        side: isBear ? 'SHORT' : 'LONG',
        sourceScanner: sourceName,
        qty,
        entryPrice: ltp,
        currentPrice: ltp,
        stopLoss: Number((ltp * (isBear ? 1.009 : 0.991)).toFixed(2)),
        target: Number((ltp * (isBear ? 0.982 : 1.018)).toFixed(2)),
        status: 'OPEN',
        openedAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      };
    });
    setPaperTrades((prev) => [...batch, ...prev]);
    showToast(`Auto-simulated ${batch.length} paper trades from "${sourceName}".`);
  };

  const recordClosedTradeToJournal = (closed: PaperTrade) => {
    const exitPrice = closed.exitPrice ?? closed.currentPrice;
    const pnl = closed.realizedPnl ?? 0;
    const riskPerUnit = Math.max(1, Math.abs(closed.entryPrice - closed.stopLoss));
    const rMult =
      (closed.side === 'LONG'
        ? exitPrice - closed.entryPrice
        : closed.entryPrice - exitPrice) / riskPerUnit;

    const entry: JournalEntry = {
      id: `jr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      date: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      symbol: closed.symbol,
      side: closed.side,
      setup: closed.sourceScanner,
      entryPrice: closed.entryPrice,
      exitPrice,
      stopLoss: closed.stopLoss,
      qty: closed.qty,
      pnl: Number(pnl.toFixed(2)),
      rMultiple: Number(rMult.toFixed(2)),
      rating: pnl >= 0 ? 4 : 3,
      notes: `Auto-logged from Paper Trading (${closed.exitReason ?? 'Closed'}).`,
    };
    setJournal((prev) => [entry, ...prev]);
  };

  const handleClosePaperTrade = (id: string) => {
    setPaperTrades((prev) =>
      prev.map((pt) => {
        if (pt.id !== id || pt.status === 'CLOSED') return pt;
        const pnl =
          (pt.side === 'LONG'
            ? pt.currentPrice - pt.entryPrice
            : pt.entryPrice - pt.currentPrice) * pt.qty;
        const closed: PaperTrade = {
          ...pt,
          status: 'CLOSED',
          exitPrice: pt.currentPrice,
          exitReason: 'Manual Square Off',
          realizedPnl: Number(pnl.toFixed(2)),
          closedAt: new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        };
        recordClosedTradeToJournal(closed);
        return closed;
      })
    );
    showToast('Position squared off and logged to Trading Journal.');
  };

  const handleSimulateTick = () => {
    let closedCount = 0;
    setPaperTrades((prev) =>
      prev.map((pt) => {
        if (pt.status === 'CLOSED') return pt;
        // Simulate realistic directional drift biased slightly by momentum
        const deltaPct = (Math.random() - 0.43) * 0.011;
        const nextPrice = Number((pt.currentPrice * (1 + deltaPct)).toFixed(2));
        let hitReason: string | null = null;
        let finalExit = nextPrice;

        if (pt.side === 'LONG') {
          if (nextPrice >= pt.target) {
            hitReason = 'Target Hit';
            finalExit = pt.target;
          } else if (nextPrice <= pt.stopLoss) {
            hitReason = 'Stop-Loss Hit';
            finalExit = pt.stopLoss;
          }
        } else {
          if (nextPrice <= pt.target) {
            hitReason = 'Target Hit';
            finalExit = pt.target;
          } else if (nextPrice >= pt.stopLoss) {
            hitReason = 'Stop-Loss Hit';
            finalExit = pt.stopLoss;
          }
        }

        if (hitReason) {
          closedCount++;
          const pnl =
            (pt.side === 'LONG' ? finalExit - pt.entryPrice : pt.entryPrice - finalExit) *
            pt.qty;
          const closed: PaperTrade = {
            ...pt,
            currentPrice: finalExit,
            status: 'CLOSED',
            exitPrice: finalExit,
            exitReason: hitReason,
            realizedPnl: Number(pnl.toFixed(2)),
            closedAt: new Date().toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          };
          recordClosedTradeToJournal(closed);
          return closed;
        }

        return { ...pt, currentPrice: nextPrice };
      })
    );
    showToast(
      closedCount > 0
        ? `Market tick simulated: ${closedCount} trade(s) hit SL/Target and logged to Journal.`
        : 'Market tick simulated: live MTM prices updated.'
    );
  };

  const handleCloneStrategy = (strat: MarketplaceStrategy) => {
    const cloned: ScreenerDefinition = {
      id: `saved-${Date.now()}`,
      name: `${strat.name} (Clone)`,
      description: strat.description,
      category: strat.category,
      universe: 'NIFTY 200',
      matchMode: strat.matchMode,
      rules: strat.rules.map((r, i) => ({ ...r, id: `cl-${Date.now()}-${i}` })),
      isSaved: true,
    };
    setSavedScreeners((prev) => [cloned, ...prev]);
    setActiveScreener(cloned);
    showToast(`Cloned "${strat.name}" to your Screeners.`);
  };

  const handlePublishActiveScreener = () => {
    const published: MarketplaceStrategy = {
      id: `mkt-user-${Date.now()}`,
      name: activeScreener.name,
      author: 'You',
      authorRole: 'Independent Trader',
      description: activeScreener.description,
      category: activeScreener.category,
      timeframe: activeScreener.rules[0]?.timeframe ?? '5m',
      verifiedWinRate: 62.4,
      verifiedProfitFactor: 1.92,
      verifiedMaxDrawdown: 4.5,
      followers: 1,
      matchMode: activeScreener.matchMode,
      rules: activeScreener.rules,
    };
    setMarketplace((prev) => [published, ...prev]);
    showToast(`Published "${activeScreener.name}" to Marketplace.`);
  };

  const handleFocusAIScanner = () => {
    setActiveTab('screeners');
    setTimeout(() => {
      aiInputRef.current?.focus();
      aiInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onFocusAIScanner={handleFocusAIScanner}
      />

      <main className="flex-1">
        {activeTab === 'screeners' && (
          <ScreenerWorkspace
            universe={universe}
            screeners={allScreeners}
            activeScreener={activeScreener}
            onSelectScreener={setActiveScreener}
            onUpdateScreener={setActiveScreener}
            onSaveScreener={handleSaveScreener}
            onDeleteScreener={handleDeleteScreener}
            onOpenTerminal={(symbol) => {
              setSelectedSymbol(symbol);
              setActiveTab('terminal');
            }}
            onPaperTrade={handlePaperTradeStock}
            onAutoPaperTradeAll={handleAutoPaperTradeAll}
            aiInputRef={aiInputRef}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((d) => !d)}
          />
        )}

        {activeTab === 'terminal' && (
          <TradingTerminal
            universe={universe}
            selectedSymbol={selectedSymbol}
            onSelectSymbol={setSelectedSymbol}
            activeScreener={activeScreener}
            alerts={alerts}
            onAcknowledgeAlert={(id) =>
              setAlerts((prev) =>
                prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a))
              )
            }
            onExecutePaperTrade={handleExecutePaperTrade}
          />
        )}

        {activeTab === 'options' && (
          <OptionsIntelligence
            universe={universe}
            onSimulateOptionTrade={handleExecutePaperTrade}
          />
        )}

        {activeTab === 'backtest' && (
          <BacktestWorkspace
            universe={universe}
            screeners={allScreeners}
            activeScreener={activeScreener}
            paperTrades={paperTrades}
            onClosePaperTrade={handleClosePaperTrade}
            onSimulateTick={handleSimulateTick}
            onAutoPaperTradeScanner={handleAutoPaperTradeAll}
            journal={journal}
            onAddJournalEntry={(entry) => {
              setJournal((prev) => [entry, ...prev]);
              showToast(`Logged ${entry.symbol} trade to Journal.`);
            }}
            onUpdateJournalNote={(id, notes, rating) =>
              setJournal((prev) =>
                prev.map((j) => (j.id === id ? { ...j, notes, rating } : j))
              )
            }
            marketplace={marketplace}
            onCloneStrategy={handleCloneStrategy}
            onPublishActiveScreener={handlePublishActiveScreener}
          />
        )}

        {activeTab === 'market' && (
          <MarketIntelligence
            universe={universe}
            paperTrades={paperTrades}
            onOpenTerminal={(symbol) => {
              setSelectedSymbol(symbol);
              setActiveTab('terminal');
            }}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-4 mt-10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>ChartPulse · NSE Equity &amp; F&amp;O Technical Screener</span>
          <span>
            Historical statistics &amp; simulated paper trading are for educational analysis only, not investment advice.
          </span>
        </div>
      </footer>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
