import React, { useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Copy,
  Play,
  Plus,
  RefreshCw,
  Share2,
  Star,
  Users,
} from 'lucide-react';
import type {
  BacktestConfig,
  JournalEntry,
  MarketplaceStrategy,
  PaperTrade,
  ScreenerDefinition,
  StockUniverseItem,
  Timeframe,
} from '../types/market.ts';
import { runScreener, runStrategyBacktest } from '../lib/screenerEngine.ts';

interface BacktestWorkspaceProps {
  universe: StockUniverseItem[];
  screeners: ScreenerDefinition[];
  activeScreener: ScreenerDefinition;
  paperTrades: PaperTrade[];
  onClosePaperTrade: (id: string) => void;
  onSimulateTick: () => void;
  onAutoPaperTradeScanner: (stocks: StockUniverseItem[], sourceName: string) => void;
  journal: JournalEntry[];
  onAddJournalEntry: (entry: JournalEntry) => void;
  onUpdateJournalNote: (id: string, notes: string, rating: 1 | 2 | 3 | 4 | 5) => void;
  marketplace: MarketplaceStrategy[];
  onCloneStrategy: (strategy: MarketplaceStrategy) => void;
  onPublishActiveScreener: () => void;
}

export const BacktestWorkspace: React.FC<BacktestWorkspaceProps> = ({
  universe,
  screeners,
  activeScreener,
  paperTrades,
  onClosePaperTrade,
  onSimulateTick,
  onAutoPaperTradeScanner,
  journal,
  onAddJournalEntry,
  onUpdateJournalNote,
  marketplace,
  onCloneStrategy,
  onPublishActiveScreener,
}) => {
  const [subTab, setSubTab] = useState<'backtest' | 'paper' | 'journal' | 'marketplace'>('backtest');

  // Backtest Config State
  const [selectedScreenerId, setSelectedScreenerId] = useState(activeScreener.id);
  const [btUniverse, setBtUniverse] = useState<'NIFTY 50' | 'NIFTY 200' | 'F&O'>('NIFTY 200');
  const [btTimeframe, setBtTimeframe] = useState<Timeframe>('5m');
  const [stopLossPct, setStopLossPct] = useState(0.8);
  const [targetPct, setTargetPct] = useState(1.6);
  const [trailingSl, setTrailingSl] = useState(true);
  const [capitalPerTrade, setCapitalPerTrade] = useState(100000);
  const [brokeragePerOrder, setBrokeragePerOrder] = useState(20);
  const [slippagePct, setSlippagePct] = useState(0.05);

  // Manual Journal Entry Form
  const [showJournalForm, setShowJournalForm] = useState(false);
  const [jSymbol, setJSymbol] = useState('TRENT');
  const [jSide, setJSide] = useState<'LONG' | 'SHORT'>('LONG');
  const [jSetup, setJSetup] = useState('Multi-TF MACD Breakout');
  const [jEntry, setJEntry] = useState(6400);
  const [jExit, setJExit] = useState(6495);
  const [jSl, setJSl] = useState(6350);
  const [jQty, setJQty] = useState(15);
  const [jNotes, setJNotes] = useState('');
  const [jRating, setJRating] = useState<1 | 2 | 3 | 4 | 5>(4);

  const [marketNotice, setMarketNotice] = useState<string | null>(null);

  const targetScreener = useMemo(
    () => screeners.find((s) => s.id === selectedScreenerId) ?? activeScreener,
    [screeners, selectedScreenerId, activeScreener]
  );

  const btConfig: BacktestConfig = {
    screenerId: targetScreener.id,
    universe: btUniverse,
    timeframe: btTimeframe,
    stopLossPct,
    targetPct,
    trailingSl,
    capitalPerTrade,
    brokeragePerOrder,
    slippagePct,
  };

  const btResult = useMemo(
    () => runStrategyBacktest(universe, targetScreener, btConfig),
    [universe, targetScreener, btUniverse, btTimeframe, stopLossPct, targetPct, trailingSl, capitalPerTrade, brokeragePerOrder, slippagePct]
  );

  // Equity Curve SVG Bounds
  const eqPoints = useMemo(() => {
    const pts = btResult.equityCurve;
    if (pts.length < 2) return '';
    const minE = Math.min(...pts.map((p) => p.equity));
    const maxE = Math.max(...pts.map((p) => p.equity));
    const range = Math.max(100, maxE - minE);
    return pts
      .map((p, i) => {
        const x = 16 + (i / (pts.length - 1)) * 668;
        const y = 148 - ((p.equity - minE) / range) * 124;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [btResult.equityCurve]);

  // Paper Trading Metrics
  const openPaper = paperTrades.filter((p) => p.status === 'OPEN');
  const closedPaper = paperTrades.filter((p) => p.status === 'CLOSED');
  const openMtm = openPaper.reduce((acc, p) => {
    const diff = p.side === 'LONG' ? p.currentPrice - p.entryPrice : p.entryPrice - p.currentPrice;
    return acc + diff * p.qty;
  }, 0);
  const realizedTotal = closedPaper.reduce((acc, p) => acc + (p.realizedPnl ?? 0), 0);

  // Journal Metrics
  const journalNetPnl = journal.reduce((acc, j) => acc + j.pnl, 0);
  const journalWins = journal.filter((j) => j.pnl > 0).length;
  const journalWinRate = journal.length > 0 ? ((journalWins / journal.length) * 100).toFixed(1) : '0.0';

  const handleSaveJournal = (e: React.FormEvent) => {
    e.preventDefault();
    const pnl = (jSide === 'LONG' ? jExit - jEntry : jEntry - jExit) * jQty;
    const riskPerUnit = Math.max(1, Math.abs(jEntry - jSl));
    const rMult = (jSide === 'LONG' ? jExit - jEntry : jEntry - jExit) / riskPerUnit;

    onAddJournalEntry({
      id: `jr-${Date.now()}`,
      date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      symbol: jSymbol.toUpperCase(),
      side: jSide,
      setup: jSetup,
      entryPrice: jEntry,
      exitPrice: jExit,
      stopLoss: jSl,
      qty: jQty,
      pnl: Number(pnl.toFixed(2)),
      rMultiple: Number(rMult.toFixed(2)),
      rating: jRating,
      notes: jNotes || 'Logged via Trading Journal.',
    });
    setShowJournalForm(false);
    setJNotes('');
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header + Sub-navigation */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Validation, Execution &amp; Community Intelligence
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
            Backtesting, Paper Trading &amp; Strategy Hub
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          {[
            { id: 'backtest', label: 'Strategy Backtester' },
            { id: 'paper', label: `Auto Paper Trading (${openPaper.length})` },
            { id: 'journal', label: `Trading Journal (${journal.length})` },
            { id: 'marketplace', label: 'Strategy Marketplace' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as typeof subTab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                subTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: STRATEGY BACKTESTER */}
      {subTab === 'backtest' && (
        <div className="space-y-5">
          {/* Config Strip */}
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-xs">
              <label className="col-span-2 space-y-1">
                <span className="text-slate-500 block">Strategy / Scanner</span>
                <select
                  value={targetScreener.id}
                  onChange={(e) => setSelectedScreenerId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-medium text-slate-900 dark:text-white"
                >
                  {screeners.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-500 block">Universe</span>
                <select
                  value={btUniverse}
                  onChange={(e) => setBtUniverse(e.target.value as typeof btUniverse)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="NIFTY 200">Nifty 200</option>
                  <option value="NIFTY 50">Nifty 50</option>
                  <option value="F&O">F&amp;O</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-500 block">Timeframe</span>
                <select
                  value={btTimeframe}
                  onChange={(e) => setBtTimeframe(e.target.value as Timeframe)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                >
                  <option value="2m">2m</option>
                  <option value="5m">5m</option>
                  <option value="15m">15m</option>
                  <option value="1h">1h</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-500 block">Stop-Loss %</span>
                <input
                  type="number"
                  step="0.1"
                  value={stopLossPct}
                  onChange={(e) => setStopLossPct(Number(e.target.value) || 0.5)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-500 block">Target %</span>
                <input
                  type="number"
                  step="0.1"
                  value={targetPct}
                  onChange={(e) => setTargetPct(Number(e.target.value) || 1.0)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-500 block">Brokerage (₹)</span>
                <input
                  type="number"
                  value={brokeragePerOrder}
                  onChange={(e) => setBrokeragePerOrder(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-500 block">Slippage %</span>
                <input
                  type="number"
                  step="0.01"
                  value={slippagePct}
                  onChange={(e) => setSlippagePct(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </label>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={trailingSl}
                    onChange={(e) => setTrailingSl(e.target.checked)}
                    className="accent-blue-600 rounded"
                  />
                  Enable Trailing Stop-Loss
                </label>
                <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <span>Capital/Trade (₹):</span>
                  <input
                    type="number"
                    step="10000"
                    value={capitalPerTrade}
                    onChange={(e) => setCapitalPerTrade(Number(e.target.value) || 50000)}
                    className="w-24 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </label>
              </div>
              <span className="text-slate-500 dark:text-slate-400">
                Includes STT, exchange fees &amp; ₹{brokeragePerOrder}/order brokerage
              </span>
            </div>
          </div>

          {/* Backtest KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="p-4">
              <div className="text-xs text-slate-500">Win Rate ({btResult.totalTrades} Trades)</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {btResult.winRate}%
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Profit Factor</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {btResult.profitFactor}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Max Drawdown</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
                -{btResult.maxDrawdownPct}%
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Expectancy / Trade</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                ₹{btResult.expectancy.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Net P&amp;L (After Costs)</div>
              <div
                className={`mt-1 text-2xl font-bold font-mono tabular-nums ${
                  btResult.netPnl >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {btResult.netPnl >= 0 ? '+' : ''}₹{btResult.netPnl.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          {/* Equity Curve & Trade Ledger */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
                Simulated Equity Curve
              </h3>
              {btResult.equityCurve.length < 2 ? (
                <div className="h-44 flex items-center justify-center text-xs text-slate-500">
                  No historical signals triggered for this combination. Try a 2m/5m timeframe or relax rules.
                </div>
              ) : (
                <svg viewBox="0 0 700 170" className="w-full h-auto">
                  <line x1="16" x2="684" y1="148" y2="148" className="stroke-slate-200 dark:stroke-slate-800" />
                  <line x1="16" x2="684" y1="24" y2="24" className="stroke-slate-200 dark:stroke-slate-800" strokeDasharray="3 3" />
                  <polyline
                    fill="none"
                    strokeWidth="2.5"
                    className={btResult.netPnl >= 0 ? 'stroke-emerald-600' : 'stroke-rose-600'}
                    points={eqPoints}
                  />
                </svg>
              )}
              <div className="mt-2 flex justify-between text-xs font-mono tabular-nums text-slate-500">
                <span>Avg Win: +{btResult.avgWinPct}%</span>
                <span>Avg Loss: {btResult.avgLossPct}%</span>
                <span>Return: {btResult.totalReturnPct}%</span>
              </div>
            </div>

            <div className="lg:col-span-7 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
                Backtest Trade Ledger ({btResult.trades.length} Executions)
              </div>
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] font-sans text-slate-500">
                      <th className="py-2 px-3">Stock</th>
                      <th className="py-2 px-3">Window</th>
                      <th className="py-2 px-3 text-right">Entry → Exit</th>
                      <th className="py-2 px-3">Reason</th>
                      <th className="py-2 px-3 text-right">Net P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {btResult.trades.slice(0, 40).map((tr) => (
                      <tr key={tr.id}>
                        <td className="py-2 px-3 font-sans font-semibold text-slate-900 dark:text-white">
                          {tr.symbol} · {tr.side}
                        </td>
                        <td className="py-2 px-3 text-slate-500">
                          {tr.entryTime}–{tr.exitTime}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {tr.entryPrice.toFixed(1)} → {tr.exitPrice.toFixed(1)}
                        </td>
                        <td className="py-2 px-3 font-sans text-slate-600 dark:text-slate-400">
                          {tr.exitReason}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-semibold ${
                            tr.netPnl >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {tr.netPnl >= 0 ? '+' : ''}₹{tr.netPnl.toFixed(0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: AUTOMATIC PAPER TRADING */}
      {subTab === 'paper' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Automatic Paper Trading Desk
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Simulates live entry, stop-loss, target, and MTM P&amp;L directly from scanner signals.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const matches = runScreener(universe, activeScreener, 0).slice(0, 4);
                  onAutoPaperTradeScanner(matches, activeScreener.name);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg"
              >
                <Play className="w-3.5 h-3.5" />
                Auto-Trade “{activeScreener.name.slice(0, 26)}”
              </button>
              <button
                type="button"
                onClick={onSimulateTick}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-slate-700 dark:text-slate-200"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Simulate Market Tick
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="p-4">
              <div className="text-xs text-slate-500">Open Simulated Positions</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {openPaper.length}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Open Unrealized MTM P&amp;L</div>
              <div
                className={`mt-1 text-2xl font-bold font-mono tabular-nums ${
                  openMtm >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {openMtm >= 0 ? '+' : ''}₹{openMtm.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Realized Paper P&amp;L ({closedPaper.length} Closed)</div>
              <div
                className={`mt-1 text-2xl font-bold font-mono tabular-nums ${
                  realizedTotal >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {realizedTotal >= 0 ? '+' : ''}₹{realizedTotal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </div>
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
              Active &amp; Historical Paper Positions
            </div>
            {paperTrades.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No paper trades yet. Click “Auto-Trade” above or “Simulate” on any stock in the Screener or Terminal.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] font-sans text-slate-500">
                      <th className="py-2.5 px-4">Symbol · Scanner</th>
                      <th className="py-2.5 px-3 text-right">Qty</th>
                      <th className="py-2.5 px-3 text-right">Entry</th>
                      <th className="py-2.5 px-3 text-right">LTP / Exit</th>
                      <th className="py-2.5 px-3 text-right">SL / Target</th>
                      <th className="py-2.5 px-3 text-right">P&amp;L</th>
                      <th className="py-2.5 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {paperTrades.map((pt) => {
                      const pnl =
                        pt.status === 'CLOSED'
                          ? pt.realizedPnl ?? 0
                          : (pt.side === 'LONG'
                              ? pt.currentPrice - pt.entryPrice
                              : pt.entryPrice - pt.currentPrice) * pt.qty;
                      return (
                        <tr key={pt.id}>
                          <td className="py-2.5 px-4 font-sans">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {pt.symbol} · {pt.side}
                            </div>
                            <div className="text-[11px] text-slate-500">{pt.sourceScanner}</div>
                          </td>
                          <td className="py-2.5 px-3 text-right">{pt.qty}</td>
                          <td className="py-2.5 px-3 text-right">₹{pt.entryPrice.toFixed(2)}</td>
                          <td className="py-2.5 px-3 text-right">
                            ₹{(pt.status === 'CLOSED' ? pt.exitPrice ?? pt.currentPrice : pt.currentPrice).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-500">
                            {pt.stopLoss.toFixed(1)} / {pt.target.toFixed(1)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-semibold ${
                              pnl >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {pnl >= 0 ? '+' : ''}₹{pnl.toFixed(0)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-sans">
                            {pt.status === 'OPEN' ? (
                              <button
                                type="button"
                                onClick={() => onClosePaperTrade(pt.id)}
                                className="px-2.5 py-1 text-[11px] font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                              >
                                Square Off
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-500">
                                Closed ({pt.exitReason})
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TRADING JOURNAL */}
      {subTab === 'journal' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4">
            <div className="flex items-center gap-6 text-xs">
              <div>
                <span className="text-slate-500 block">Logged Trades</span>
                <span className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {journal.length}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Journal Win Rate</span>
                <span className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {journalWinRate}%
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Cumulative Net P&amp;L</span>
                <span
                  className={`text-lg font-bold font-mono tabular-nums ${
                    journalNetPnl >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {journalNetPnl >= 0 ? '+' : ''}₹{journalNetPnl.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowJournalForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              Log New Trade
            </button>
          </div>

          {showJournalForm && (
            <form
              onSubmit={handleSaveJournal}
              className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs"
            >
              <label className="space-y-1">
                <span className="text-slate-500 block">Symbol</span>
                <input
                  value={jSymbol}
                  onChange={(e) => setJSymbol(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 block">Side</span>
                <select
                  value={jSide}
                  onChange={(e) => setJSide(e.target.value as 'LONG' | 'SHORT')}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="LONG">LONG</option>
                  <option value="SHORT">SHORT</option>
                </select>
              </label>
              <label className="space-y-1 col-span-2">
                <span className="text-slate-500 block">Setup Tag</span>
                <input
                  value={jSetup}
                  onChange={(e) => setJSetup(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 block">Entry (₹)</span>
                <input
                  type="number"
                  value={jEntry}
                  onChange={(e) => setJEntry(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 block">Exit (₹)</span>
                <input
                  type="number"
                  value={jExit}
                  onChange={(e) => setJExit(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 block">Stop-Loss (₹)</span>
                <input
                  type="number"
                  value={jSl}
                  onChange={(e) => setJSl(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 block">Qty</span>
                <input
                  type="number"
                  value={jQty}
                  onChange={(e) => setJQty(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </label>
              <label className="space-y-1 col-span-2 sm:col-span-3">
                <span className="text-slate-500 block">Execution Notes</span>
                <input
                  value={jNotes}
                  onChange={(e) => setJNotes(e.target.value)}
                  placeholder="Why did you enter? Did you respect stop-loss and multi-TF confirmation?"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 block">Execution Rating</span>
                <select
                  value={jRating}
                  onChange={(e) => setJRating(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value={5}>5 / 5 Disciplined</option>
                  <option value={4}>4 / 5 Good</option>
                  <option value={3}>3 / 5 Average</option>
                  <option value={2}>2 / 5 Impulsive</option>
                  <option value={1}>1 / 5 Rule Break</option>
                </select>
              </label>
              <div className="col-span-full flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowJournalForm(false)}
                  className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold rounded"
                >
                  Save Entry
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {journal.map((entry) => (
              <div
                key={entry.id}
                className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                    <span className="font-semibold text-sm text-slate-900 dark:text-white">
                      {entry.symbol} · {entry.side}
                    </span>
                    <span className="text-slate-500">
                      {entry.setup} · {entry.date}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{entry.notes}</p>
                </div>

                <div className="flex flex-wrap items-center gap-5 font-mono tabular-nums">
                  <div>
                    <span className="text-[10px] text-slate-500 font-sans block">Entry → Exit</span>
                    <span>
                      ₹{entry.entryPrice.toFixed(1)} → ₹{entry.exitPrice.toFixed(1)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 font-sans block">R-Multiple</span>
                    <span
                      className={
                        entry.rMultiple >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }
                    >
                      {entry.rMultiple >= 0 ? '+' : ''}
                      {entry.rMultiple}R
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 font-sans block">Net P&amp;L</span>
                    <span
                      className={`font-semibold ${
                        entry.pnl >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {entry.pnl >= 0 ? '+' : ''}₹{entry.pnl.toFixed(0)}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => onUpdateJournalNote(entry.id, entry.notes, star as 1 | 2 | 3 | 4 | 5)}
                        title={`Rate ${star}/5`}
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            star <= entry.rating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300 dark:text-slate-700'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: COMMUNITY STRATEGY MARKETPLACE */}
      {subTab === 'marketplace' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Community Strategy Marketplace
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Clone verified scanners with transparent backtest metrics or publish your active scanner.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onPublishActiveScreener();
                setMarketNotice(`Published "${activeScreener.name}" to the Community Marketplace.`);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg"
            >
              <Share2 className="w-3.5 h-3.5" />
              Publish Active Screener
            </button>
          </div>

          {marketNotice && (
            <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-700 dark:text-emerald-300">
              {marketNotice}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {marketplace.map((strat) => (
              <div
                key={strat.id}
                className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      {strat.author} · {strat.authorRole}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Users className="w-3.5 h-3.5" />
                      {strat.followers}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {strat.name}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {strat.description}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 py-3 border-y border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums">
                  <div>
                    <span className="text-[10px] text-slate-500 font-sans block">Verified Win Rate</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {strat.verifiedWinRate}%
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 font-sans block">Profit Factor</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {strat.verifiedProfitFactor}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 font-sans block">Max Drawdown</span>
                    <span className="font-semibold text-rose-600 dark:text-rose-400">
                      -{strat.verifiedMaxDrawdown}%
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onCloneStrategy(strat);
                      setMarketNotice(`Cloned "${strat.name}" into your Screeners workspace.`);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Clone to My Screeners
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCloneStrategy(strat);
                      setSubTab('backtest');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    Verify Backtest
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
