import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bookmark,
  Download,
  Play,
  Plus,
  Search,
  Sparkles,
  Sun,
  Moon,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {
  ScreenerDefinition,
  ScreenerOperand,
  ScreenerOperator,
  ScreenerRule,
  StockUniverseItem,
  Timeframe,
} from '../types/market.ts';
import { runScreener } from '../lib/screenerEngine.ts';

interface ScreenerWorkspaceProps {
  universe: StockUniverseItem[];
  screeners: ScreenerDefinition[];
  activeScreener: ScreenerDefinition;
  onSelectScreener: (screener: ScreenerDefinition) => void;
  onUpdateScreener: (updated: ScreenerDefinition) => void;
  onSaveScreener: (screener: ScreenerDefinition) => void;
  onDeleteScreener: (id: string) => void;
  onOpenTerminal: (symbol: string) => void;
  onPaperTrade: (stock: StockUniverseItem, sourceName: string) => void;
  onAutoPaperTradeAll: (stocks: StockUniverseItem[], sourceName: string) => void;
  aiInputRef: React.RefObject<HTMLInputElement | null>;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

const TIMEFRAMES: Timeframe[] = ['2m', '5m', '15m', '1h', '1D'];

const OPERANDS: { value: ScreenerOperand; label: string }[] = [
  { value: 'close', label: 'Close' },
  { value: 'open', label: 'Open' },
  { value: 'high', label: 'High' },
  { value: 'low', label: 'Low' },
  { value: 'vwap', label: 'VWAP' },
  { value: 'ema20', label: 'EMA (20)' },
  { value: 'ema50', label: 'EMA (50)' },
  { value: 'supertrend', label: 'SuperTrend (10,3)' },
  { value: 'rsi14', label: 'RSI (14)' },
  { value: 'macdLine', label: 'MACD Line' },
  { value: 'macdSignal', label: 'MACD Signal' },
  { value: 'macdHist', label: 'MACD Histogram' },
  { value: 'relVol', label: 'Relative Volume' },
  { value: 'volume', label: 'Volume' },
  { value: 'avgVol20', label: 'Avg Volume (20)' },
  { value: 'gapPct', label: 'Gap %' },
  { value: 'changePct', label: 'Day Change %' },
];

const OPERATORS: { value: ScreenerOperator; label: string }[] = [
  { value: '>', label: 'Greater than (>)' },
  { value: '<', label: 'Less than (<)' },
  { value: '>=', label: 'Greater or equal (>=)' },
  { value: '<=', label: 'Less or equal (<=)' },
  { value: 'crosses_above', label: 'Crosses Above' },
  { value: 'crosses_below', label: 'Crosses Below' },
];

const PROMPT_EXAMPLES = [
  'Find Nifty 200 stocks with MACD bullish crossover on 2-minute charts, confirmed by 5-minute and 15-minute charts, with volume above average.',
  'Show Nifty 50 stocks trading above VWAP and EMA 20 on 15m charts with RSI above 60 and relative volume >= 1.3.',
  'Find bearish F&O breakdown stocks below VWAP and SuperTrend on 5m and 15m charts with RSI below 45.',
];

export const ScreenerWorkspace: React.FC<ScreenerWorkspaceProps> = ({
  universe,
  screeners,
  activeScreener,
  onSelectScreener,
  onUpdateScreener,
  onSaveScreener,
  onDeleteScreener,
  onOpenTerminal,
  onPaperTrade,
  onAutoPaperTradeAll,
  aiInputRef,
  darkMode,
  onToggleDarkMode,
}) => {
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'momentum' | 'change' | 'relVol' | 'winRate'>('momentum');
  const [scanPulseKey, setScanPulseKey] = useState(0);

  const rawMatches = useMemo(
    () => runScreener(universe, activeScreener, 0),
    [universe, activeScreener, scanPulseKey]
  );

  const displayedResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? rawMatches.filter(
          (s) =>
            s.symbol.toLowerCase().includes(q) ||
            s.name.toLowerCase().includes(q) ||
            s.sector.toLowerCase().includes(q)
        )
      : rawMatches;

    return [...filtered].sort((a, b) => {
      if (sortBy === 'momentum') return b.momentumScore - a.momentumScore;
      if (sortBy === 'relVol') return b.volumeIntel.relVolume - a.volumeIntel.relVolume;
      if (sortBy === 'winRate') return b.breakoutStats.successRate - a.breakoutStats.successRate;
      const aChg = ((a.series['5m'].candles.at(-1)!.close - a.prevClose) / a.prevClose) * 100;
      const bChg = ((b.series['5m'].candles.at(-1)!.close - b.prevClose) / b.prevClose) * 100;
      return bChg - aChg;
    });
  }, [rawMatches, searchQuery, sortBy]);

  const topOpportunities = useMemo(() => {
    const sorted = [...universe].sort((a, b) => b.momentumScore - a.momentumScore);
    const avgTop = Math.round(
      sorted.slice(0, 5).reduce((acc, s) => acc + s.momentumScore, 0) / 5
    );
    const topBear = [...universe].sort((a, b) => a.momentumScore - b.momentumScore)[0];
    return {
      marketPulseScore: avgTop,
      topBull1: sorted[0],
      topBull2: sorted[1],
      topBear,
    };
  }, [universe]);

  const handleBuildAIScanner = async (promptOverride?: string) => {
    const query = (promptOverride ?? aiPrompt).trim();
    if (!query) return;
    if (promptOverride) setAiPrompt(promptOverride);

    setAiLoading(true);
    setAiError(null);
    setAiExplanation(null);

    try {
      const res = await fetch('/api/ai/build-scanner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: query }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to generate scanner.');
      }

      const validTfs = new Set<Timeframe>(['2m', '5m', '15m', '1h', '1D']);
      const validOperands = new Set<ScreenerOperand>(OPERANDS.map((o) => o.value));
      const validOps = new Set<ScreenerOperator>(OPERATORS.map((o) => o.value));

      const rules: ScreenerRule[] = Array.isArray(data.rules)
        ? data.rules.map((r: Record<string, unknown>, idx: number) => ({
            id: `ai-${Date.now()}-${idx}`,
            timeframe: validTfs.has(r.timeframe as Timeframe)
              ? (r.timeframe as Timeframe)
              : '5m',
            left: validOperands.has(r.left as ScreenerOperand)
              ? (r.left as ScreenerOperand)
              : 'close',
            operator: validOps.has(r.operator as ScreenerOperator)
              ? (r.operator as ScreenerOperator)
              : '>',
            rightType: r.rightType === 'number' ? 'number' : 'indicator',
            rightIndicator: validOperands.has(r.rightIndicator as ScreenerOperand)
              ? (r.rightIndicator as ScreenerOperand)
              : 'ema20',
            rightMultiplier:
              typeof r.rightMultiplier === 'number' && r.rightMultiplier > 0
                ? r.rightMultiplier
                : 1,
            rightValue: typeof r.rightValue === 'number' ? r.rightValue : 0,
          }))
        : [];

      const generated: ScreenerDefinition = {
        id: `custom-${Date.now()}`,
        name: String(data.name || 'AI Generated Scanner'),
        description: String(data.description || query),
        category: 'AI Custom',
        universe:
          data.universe === 'NIFTY 50' || data.universe === 'F&O'
            ? data.universe
            : 'NIFTY 200',
        matchMode: data.matchMode === 'ANY' ? 'ANY' : 'ALL',
        rules,
        isSaved: false,
      };

      onUpdateScreener(generated);
      setAiExplanation(String(data.explanation || 'Scanner rules compiled and executed across Nifty 200.'));
      setScanPulseKey((k) => k + 1);
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Failed to build AI scanner.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleRuleChange = (ruleId: string, patch: Partial<ScreenerRule>) => {
    onUpdateScreener({
      ...activeScreener,
      rules: activeScreener.rules.map((r) => (r.id === ruleId ? { ...r, ...patch } : r)),
    });
  };

  const handleAddRule = () => {
    const newRule: ScreenerRule = {
      id: `r-${Date.now()}`,
      timeframe: '5m',
      left: 'close',
      operator: '>',
      rightType: 'indicator',
      rightIndicator: 'vwap',
      rightMultiplier: 1,
    };
    onUpdateScreener({
      ...activeScreener,
      rules: [...activeScreener.rules, newRule],
    });
  };

  const handleRemoveRule = (ruleId: string) => {
    onUpdateScreener({
      ...activeScreener,
      rules: activeScreener.rules.filter((r) => r.id !== ruleId),
    });
  };

  const handleExportCsv = () => {
    const headers = [
      'Symbol',
      'Sector',
      'LTP',
      'Change %',
      'AI Momentum Score',
      'Outlook',
      'MTF Alignment',
      'Rel Volume',
      'Buy Pressure %',
      'Breakout Win Rate %',
      'False Breakout Risk',
    ];
    const rows = displayedResults.map((s) => {
      const ltp = s.series['5m'].candles.at(-1)!.close;
      const chg = (((ltp - s.prevClose) / s.prevClose) * 100).toFixed(2);
      return [
        s.symbol,
        s.sector,
        ltp.toFixed(2),
        chg,
        s.momentumScore,
        s.outlook,
        s.mtfAlignment,
        s.volumeIntel.relVolume,
        s.volumeIntel.buyPressurePct,
        s.breakoutStats.successRate,
        s.falseBreakout.riskLevel,
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeScreener.name.toLowerCase().replace(/\s+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Workspace Header & Top Momentum Snapshot */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            NSE Equity &amp; F&amp;O Intelligence · Multi-Timeframe Scanner
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
            AI Stock Screener &amp; Momentum Engine
          </h1>
        </div>
        <div className="flex items-center gap-3 self-start lg:self-auto">
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {darkMode ? 'Light Theme' : 'Dark Theme'}
          </button>
        </div>
      </div>

      {/* Top Momentum Strip (4-column full-width KPI strip) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Nifty 200 Momentum Index
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {topOpportunities.marketPulseScore}/100
            </span>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Bullish Breadth
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenTerminal(topOpportunities.topBull1.symbol)}
          className="p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
        >
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Top Momentum Leader · {topOpportunities.topBull1.sector}
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-lg font-bold text-slate-900 dark:text-white">
              {topOpportunities.topBull1.symbol}
            </span>
            <span className="text-sm font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              Score {topOpportunities.topBull1.momentumScore} · Bullish
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenTerminal(topOpportunities.topBull2.symbol)}
          className="p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
        >
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Runner-Up Setup · {topOpportunities.topBull2.sector}
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-lg font-bold text-slate-900 dark:text-white">
              {topOpportunities.topBull2.symbol}
            </span>
            <span className="text-sm font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              Score {topOpportunities.topBull2.momentumScore} · Bullish
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenTerminal(topOpportunities.topBear.symbol)}
          className="p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
        >
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Weakest Breakdown · {topOpportunities.topBear.sector}
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-lg font-bold text-slate-900 dark:text-white">
              {topOpportunities.topBear.symbol}
            </span>
            <span className="text-sm font-semibold font-mono tabular-nums text-rose-600 dark:text-rose-400">
              Score {topOpportunities.topBear.momentumScore} · Bearish
            </span>
          </div>
        </button>
      </div>

      {/* Chat With Your Stock Market Scanner (Primary Focal Anchor) */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Chat With Your Stock Market Scanner
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Describe any multi-timeframe condition in plain English to generate live Chartink-compatible filter clauses.
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleBuildAIScanner();
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={aiInputRef}
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder='e.g. "Find Nifty 200 stocks with MACD bullish crossover on 2m charts, confirmed by 5m and 15m charts, with volume above average"'
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <button
            type="submit"
            disabled={aiLoading || !aiPrompt.trim()}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {aiLoading ? 'Generating Scan...' : 'Generate Scanner'}
          </button>
        </form>

        {/* Prompt Starters */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">Try:</span>
          {PROMPT_EXAMPLES.map((ex, i) => (
            <button
              key={i}
              type="button"
              onClick={() => handleBuildAIScanner(ex)}
              className="text-xs text-left text-blue-600 dark:text-blue-400 hover:underline truncate max-w-xs sm:max-w-md"
            >
              “{ex.slice(0, 68)}...”
            </button>
          ))}
        </div>

        {aiError && (
          <div className="mt-3 p-3 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {aiError}
          </div>
        )}

        {aiExplanation && (
          <div className="mt-3 p-3 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 text-xs text-slate-700 dark:text-slate-300">
            <strong className="font-semibold text-slate-900 dark:text-white">AI Scanner Logic: </strong>
            {aiExplanation}
          </div>
        )}
      </section>

      {/* Preset & Saved Screeners Selector + Chartink Rule Builder */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
        {/* Screener Tabs Bar */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto">
          {screeners.map((scr) => {
            const selected = scr.id === activeScreener.id;
            return (
              <button
                key={scr.id}
                type="button"
                onClick={() => {
                  onSelectScreener(scr);
                  setAiExplanation(null);
                  setAiError(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selected
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {scr.name}
              </button>
            );
          })}
        </div>

        {/* Rule Builder Body */}
        <div className="p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <span>Stock passes</span>
              <select
                value={activeScreener.matchMode}
                onChange={(e) =>
                  onUpdateScreener({
                    ...activeScreener,
                    matchMode: e.target.value === 'ANY' ? 'ANY' : 'ALL',
                  })
                }
                className="px-2.5 py-1 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="ALL">ALL (AND)</option>
                <option value="ANY">ANY (OR)</option>
              </select>
              <span>of the below filters in</span>
              <select
                value={activeScreener.universe}
                onChange={(e) =>
                  onUpdateScreener({
                    ...activeScreener,
                    universe: e.target.value as ScreenerDefinition['universe'],
                  })
                }
                className="px-2.5 py-1 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="NIFTY 200">NIFTY 200</option>
                <option value="NIFTY 50">NIFTY 50</option>
                <option value="F&O">F&amp;O Segment</option>
              </select>
              <span>segment:</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAddRule}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Filter
              </button>
              <button
                type="button"
                onClick={() => onSaveScreener(activeScreener)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
              >
                <Bookmark className="w-3.5 h-3.5" />
                Save Screener
              </button>
              {activeScreener.isSaved && (
                <button
                  type="button"
                  onClick={() => onDeleteScreener(activeScreener.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
              <button
                type="button"
                onClick={() => setScanPulseKey((k) => k + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                Run Scan ({rawMatches.length})
              </button>
            </div>
          </div>

          {/* Filter Clause Rows */}
          <div className="space-y-2">
            {activeScreener.rules.length === 0 ? (
              <div className="p-4 text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                No filters active. Showing all stocks in {activeScreener.universe}. Click “Add Filter” or use the AI Scanner above.
              </div>
            ) : (
              activeScreener.rules.map((rule, idx) => (
                <div
                  key={rule.id}
                  className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                >
                  <span className="text-[11px] font-mono text-slate-400 w-6 text-center">
                    {idx + 1}.
                  </span>

                  {/* Timeframe */}
                  <select
                    value={rule.timeframe}
                    onChange={(e) =>
                      handleRuleChange(rule.id, { timeframe: e.target.value as Timeframe })
                    }
                    className="px-2.5 py-1.5 text-xs font-mono font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    {TIMEFRAMES.map((tf) => (
                      <option key={tf} value={tf}>
                        [{tf}]
                      </option>
                    ))}
                  </select>

                  {/* Left Operand */}
                  <select
                    value={rule.left}
                    onChange={(e) =>
                      handleRuleChange(rule.id, { left: e.target.value as ScreenerOperand })
                    }
                    className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    {OPERANDS.map((op) => (
                      <option key={op.value} value={op.value}>
                        {op.label}
                      </option>
                    ))}
                  </select>

                  {/* Operator */}
                  <select
                    value={rule.operator}
                    onChange={(e) =>
                      handleRuleChange(rule.id, { operator: e.target.value as ScreenerOperator })
                    }
                    className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400"
                  >
                    {OPERATORS.map((op) => (
                      <option key={op.value} value={op.value}>
                        {op.label}
                      </option>
                    ))}
                  </select>

                  {/* Right Type Toggle */}
                  <select
                    value={rule.rightType}
                    onChange={(e) =>
                      handleRuleChange(rule.id, {
                        rightType: e.target.value === 'number' ? 'number' : 'indicator',
                      })
                    }
                    className="px-2 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                  >
                    <option value="indicator">Indicator</option>
                    <option value="number">Number</option>
                  </select>

                  {rule.rightType === 'indicator' ? (
                    <>
                      <select
                        value={rule.rightIndicator ?? 'ema20'}
                        onChange={(e) =>
                          handleRuleChange(rule.id, {
                            rightIndicator: e.target.value as ScreenerOperand,
                          })
                        }
                        className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      >
                        {OPERANDS.map((op) => (
                          <option key={op.value} value={op.value}>
                            {op.label}
                          </option>
                        ))}
                      </select>
                      <span className="text-xs text-slate-400">×</span>
                      <input
                        type="number"
                        step="0.1"
                        value={rule.rightMultiplier ?? 1}
                        onChange={(e) =>
                          handleRuleChange(rule.id, {
                            rightMultiplier: Number(e.target.value) || 1,
                          })
                        }
                        className="w-16 px-2 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </>
                  ) : (
                    <input
                      type="number"
                      step="0.1"
                      value={rule.rightValue ?? 0}
                      onChange={(e) =>
                        handleRuleChange(rule.id, {
                          rightValue: Number(e.target.value) || 0,
                        })
                      }
                      className="w-24 px-2.5 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => handleRemoveRule(rule.id)}
                    aria-label="Remove filter"
                    className="ml-auto p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Screener Results Table */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {activeScreener.name} — {displayedResults.length} Matches
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeScreener.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter symbol or sector..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 w-44"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
            >
              <option value="momentum">Sort: AI Score</option>
              <option value="change">Sort: Day Change %</option>
              <option value="relVol">Sort: Rel Volume</option>
              <option value="winRate">Sort: Breakout Prob.</option>
            </select>

            {displayedResults.length > 0 && (
              <button
                type="button"
                onClick={() => onAutoPaperTradeAll(displayedResults.slice(0, 5), activeScreener.name)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:opacity-90 whitespace-nowrap shrink-0"
              >
                <TrendingUp className="w-3.5 h-3.5" />
                Paper Trade Top 5
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {displayedResults.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              No stocks matched all active conditions
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Switch match mode from ALL (AND) to ANY (OR), relax a threshold, or choose another preset scanner above.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Stock · Sector</th>
                  <th className="py-2.5 px-3 text-right">LTP &amp; Chg%</th>
                  <th className="py-2.5 px-3">AI Momentum</th>
                  <th className="py-2.5 px-3">Multi-TF Sync (2m·5m·15m·1h)</th>
                  <th className="py-2.5 px-3 text-right">Smart Volume</th>
                  <th className="py-2.5 px-3 text-right">Breakout Stats</th>
                  <th className="py-2.5 px-3">False Breakout</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {displayedResults.map((stock) => {
                  const s5 = stock.series['5m'];
                  const ltp = s5.candles.at(-1)!.close;
                  const chgPct = ((ltp - stock.prevClose) / stock.prevClose) * 100;
                  const isUp = chgPct >= 0;

                  return (
                    <tr
                      key={stock.symbol}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onOpenTerminal(stock.symbol)}
                          className="text-left group"
                        >
                          <div className="font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400">
                            {stock.symbol}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {stock.sector} · RS {stock.relativeStrengthVsNifty >= 0 ? '+' : ''}
                            {stock.relativeStrengthVsNifty}%
                          </div>
                        </button>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          ₹{ltp.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                        <div
                          className={`inline-flex items-center justify-end gap-0.5 text-[11px] font-medium ${
                            isUp
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isUp ? (
                            <ArrowUpRight className="w-3 h-3" />
                          ) : (
                            <ArrowDownRight className="w-3 h-3" />
                          )}
                          {isUp ? '+' : ''}
                          {chgPct.toFixed(2)}%
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white w-7">
                            {stock.momentumScore}
                          </span>
                          <div className="w-16 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-sm overflow-hidden">
                            <div
                              className={`h-full ${
                                stock.momentumScore >= 70
                                  ? 'bg-emerald-600'
                                  : stock.momentumScore >= 45
                                  ? 'bg-amber-500'
                                  : 'bg-rose-600'
                              }`}
                              style={{ width: `${stock.momentumScore}%` }}
                            />
                          </div>
                          <span
                            className={`text-[11px] font-medium ${
                              stock.outlook === 'Bullish'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : stock.outlook === 'Bearish'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-500'
                            }`}
                          >
                            {stock.outlook}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5 font-mono text-[11px]">
                          {(['2m', '5m', '15m', '1h'] as Timeframe[]).map((tf) => {
                            const t = stock.mtfSync[tf].trend;
                            return (
                              <span
                                key={tf}
                                title={`${tf}: ${t} (RSI ${stock.mtfSync[tf].rsi})`}
                                className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${
                                  t === 'Bullish'
                                    ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                    : t === 'Bearish'
                                    ? 'border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                                    : 'border-slate-200 dark:border-slate-800 text-slate-500'
                                }`}
                              >
                                {tf}
                              </span>
                            );
                          })}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {stock.volumeIntel.relVolume.toFixed(2)}x Vol
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {stock.volumeIntel.buyPressurePct}% Buy · {stock.volumeIntel.divergence}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {stock.breakoutStats.successRate}% Win
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          +{stock.breakoutStats.avgMovePct}% Avg / {stock.breakoutStats.maxAdversePct}% MAE
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div
                          className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                            stock.falseBreakout.detected || stock.falseBreakout.riskLevel === 'High'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {stock.falseBreakout.detected && (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>
                            {stock.falseBreakout.detected
                              ? `Trap (${stock.falseBreakout.riskLevel})`
                              : `${stock.falseBreakout.riskLevel} Risk`}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenTerminal(stock.symbol)}
                            className="px-2.5 py-1 text-[11px] font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-800 dark:text-slate-200"
                          >
                            Terminal
                          </button>
                          <button
                            type="button"
                            onClick={() => onPaperTrade(stock, activeScreener.name)}
                            className="px-2.5 py-1 text-[11px] font-medium bg-blue-600 hover:bg-blue-700 text-white rounded"
                          >
                            Simulate
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
