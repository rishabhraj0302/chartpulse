import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calculator,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import type {
  AIStockAnalysis,
  ScreenerDefinition,
  SmartAlert,
  StockUniverseItem,
  Timeframe,
} from '../types/market.ts';
import { CandlestickChart } from './CandlestickChart.tsx';
import { evaluateRuleAtBar } from '../lib/screenerEngine.ts';

interface TradingTerminalProps {
  universe: StockUniverseItem[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  activeScreener: ScreenerDefinition;
  alerts: SmartAlert[];
  onAcknowledgeAlert: (id: string) => void;
  onExecutePaperTrade: (params: {
    symbol: string;
    side: 'LONG' | 'SHORT';
    entryPrice: number;
    stopLoss: number;
    target: number;
    qty: number;
    sourceScanner: string;
  }) => void;
}

export const TradingTerminal: React.FC<TradingTerminalProps> = ({
  universe,
  selectedSymbol,
  onSelectSymbol,
  activeScreener,
  alerts,
  onAcknowledgeAlert,
  onExecutePaperTrade,
}) => {
  const stock = useMemo(
    () => universe.find((s) => s.symbol === selectedSymbol) ?? universe[0],
    [universe, selectedSymbol]
  );

  const [timeframe, setTimeframe] = useState<Timeframe>('5m');
  const [showEma20, setShowEma20] = useState(true);
  const [showEma50, setShowEma50] = useState(false);
  const [showVwap, setShowVwap] = useState(true);
  const [showSR, setShowSR] = useState(true);
  const [showSupertrend, setShowSupertrend] = useState(false);

  // Historical Market Replay State
  const totalCandles = stock.series[timeframe].candles.length;
  const [replayMode, setReplayMode] = useState(false);
  const [replayCount, setReplayCount] = useState(totalCandles);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState<1 | 2 | 4>(1);

  // Right Intelligence Tabs
  const [rightTab, setRightTab] = useState<'ai' | 'alerts' | 'risk'>('ai');

  // Gemini AI Stock Analysis State
  const [aiAnalysis, setAiAnalysis] = useState<AIStockAnalysis | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Risk Calculator State
  const series = stock.series[timeframe];
  const currentBarIdx = replayMode
    ? Math.max(12, Math.min(totalCandles, replayCount)) - 1
    : totalCandles - 1;
  const currentBar = series.candles[currentBarIdx];
  const ltp = currentBar.close;

  const [capital, setCapital] = useState(200000);
  const [riskPct, setRiskPct] = useState(1.0);
  const [side, setSide] = useState<'LONG' | 'SHORT'>(
    stock.outlook === 'Bearish' ? 'SHORT' : 'LONG'
  );
  const [entryInput, setEntryInput] = useState(ltp);
  const [slInput, setSlInput] = useState(Number((ltp * 0.99).toFixed(2)));
  const [targetInput, setTargetInput] = useState(Number((ltp * 1.02).toFixed(2)));
  const [tradeFeedback, setTradeFeedback] = useState<string | null>(null);

  useEffect(() => {
    setReplayCount(stock.series[timeframe].candles.length);
    setReplayPlaying(false);
    setAiAnalysis(null);
    setAiError(null);
    const barClose = stock.series[timeframe].candles.at(-1)!.close;
    const isBear = stock.outlook === 'Bearish';
    setSide(isBear ? 'SHORT' : 'LONG');
    setEntryInput(barClose);
    setSlInput(Number((barClose * (isBear ? 1.01 : 0.99)).toFixed(2)));
    setTargetInput(Number((barClose * (isBear ? 0.98 : 1.02)).toFixed(2)));
  }, [stock.symbol, timeframe]);

  useEffect(() => {
    if (!replayMode || !replayPlaying) return;
    const interval = setInterval(() => {
      setReplayCount((prev) => {
        if (prev >= totalCandles) {
          setReplayPlaying(false);
          return totalCandles;
        }
        return prev + 1;
      });
    }, 900 / replaySpeed);
    return () => clearInterval(interval);
  }, [replayMode, replayPlaying, replaySpeed, totalCandles]);

  // Check if active scanner triggers on current replayed candle
  const scannerTriggeredOnReplay = useMemo(() => {
    if (activeScreener.rules.length === 0) return false;
    const offset = totalCandles - 1 - currentBarIdx;
    if (activeScreener.matchMode === 'ALL') {
      return activeScreener.rules.every((r) =>
        evaluateRuleAtBar(stock, { ...r, timeframe }, offset)
      );
    }
    return activeScreener.rules.some((r) =>
      evaluateRuleAtBar(stock, { ...r, timeframe }, offset)
    );
  }, [stock, activeScreener, timeframe, totalCandles, currentBarIdx]);

  const handleRunAIAnalysis = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const idx = series.candles.length - 1;
      const payload = {
        symbol: stock.symbol,
        name: stock.name,
        sector: stock.sector,
        timeframe,
        price: series.candles[idx].close,
        prevClose: stock.prevClose,
        gapPct: stock.gapPct,
        momentumScore: stock.momentumScore,
        mtfSync: stock.mtfSync,
        volumeIntel: stock.volumeIntel,
        breakoutStats: stock.breakoutStats,
        falseBreakout: stock.falseBreakout,
        supportResistance: stock.supportResistance,
        indicators: {
          rsi14: series.rsi14[idx],
          ema20: series.ema20[idx],
          ema50: series.ema50[idx],
          vwap: series.vwap[idx],
          macdLine: series.macdLine[idx],
          macdSignal: series.macdSignal[idx],
          macdHist: series.macdHist[idx],
          supertrend: series.supertrend[idx],
          supertrendDir: series.supertrendDir[idx],
        },
      };

      const res = await fetch('/api/ai/analyze-stock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI analysis failed.');
      }
      setAiAnalysis(data as AIStockAnalysis);
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate AI analysis.');
    } finally {
      setAiLoading(false);
    }
  };

  // Risk & Position Sizing Math
  const riskAmount = (capital * riskPct) / 100;
  const riskPerShare = Math.max(0.5, Math.abs(entryInput - slInput));
  const rewardPerShare = Math.abs(targetInput - entryInput);
  const recommendedQty = Math.max(1, Math.floor(riskAmount / riskPerShare));
  const riskReward = Number((rewardPerShare / riskPerShare).toFixed(2));
  const capitalRequired = Number((recommendedQty * entryInput).toFixed(0));

  const chgPct = ((ltp - stock.prevClose) / stock.prevClose) * 100;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-4">
      {/* Terminal Top Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={stock.symbol}
            onChange={(e) => onSelectSymbol(e.target.value)}
            className="px-3 py-2 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
          >
            {universe.map((s) => (
              <option key={s.symbol} value={s.symbol}>
                {s.symbol} — {s.name}
              </option>
            ))}
          </select>

          <div className="font-mono tabular-nums">
            <span className="text-xl font-bold text-slate-900 dark:text-white">
              ₹{ltp.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
            <span
              className={`ml-2 text-xs font-semibold ${
                chgPct >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {chgPct >= 0 ? '+' : ''}
              {chgPct.toFixed(2)}%
            </span>
          </div>

          <span className="text-xs text-slate-500 dark:text-slate-400">
            {stock.sector} · Momentum {stock.momentumScore}/100 · {stock.mtfAlignment}
          </span>
        </div>

        {/* Timeframe & Replay Switch */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
            {(['2m', '5m', '15m', '1h', '1D'] as Timeframe[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors ${
                  timeframe === tf
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !replayMode;
              setReplayMode(next);
              setReplayPlaying(false);
              setReplayCount(next ? Math.max(24, Math.floor(totalCandles * 0.6)) : totalCandles);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              replayMode
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-700 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {replayMode ? 'Exit Replay' : 'Market Replay'}
          </button>
        </div>
      </div>

      {/* Main Split Grid: Left Chart + Bottom Watchlist, Right Intelligence Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 8 columns: Chart & Replay & Multi-TF Matrix */}
        <div className="lg:col-span-8 space-y-4">
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
            {/* Chart Overlays Toolbar */}
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: 'EMA 20', active: showEma20, toggle: () => setShowEma20((v) => !v) },
                  { label: 'EMA 50', active: showEma50, toggle: () => setShowEma50((v) => !v) },
                  { label: 'VWAP', active: showVwap, toggle: () => setShowVwap((v) => !v) },
                  { label: 'Smart S/R', active: showSR, toggle: () => setShowSR((v) => !v) },
                  { label: 'SuperTrend', active: showSupertrend, toggle: () => setShowSupertrend((v) => !v) },
                ].map((ov) => (
                  <button
                    key={ov.label}
                    type="button"
                    onClick={ov.toggle}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors ${
                      ov.active
                        ? 'border-blue-600/40 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {ov.label}
                  </button>
                ))}
              </div>

              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Vol {stock.volumeIntel.relVolume.toFixed(2)}x · Buy {stock.volumeIntel.buyPressurePct}%
              </div>
            </div>

            {/* Historical Market Replay Control Strip */}
            {replayMode && (
              <div className="px-4 py-2.5 border-b border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReplayCount((c) => Math.max(15, c - 1))}
                    className="p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                    title="Step Back"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplayPlaying((p) => !p)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium"
                  >
                    {replayPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {replayPlaying ? 'Pause' : 'Play'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplayCount((c) => Math.min(totalCandles, c + 1))}
                    className="p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                    title="Step Forward"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReplayPlaying(false);
                      setReplayCount(20);
                    }}
                    className="p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                    title="Reset Replay"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <select
                    value={replaySpeed}
                    onChange={(e) => setReplaySpeed(Number(e.target.value) as 1 | 2 | 4)}
                    className="px-2 py-1 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value={1}>1x</option>
                    <option value={2}>2x</option>
                    <option value={4}>4x</option>
                  </select>
                </div>

                <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                  <input
                    type="range"
                    min={15}
                    max={totalCandles}
                    value={replayCount}
                    onChange={(e) => {
                      setReplayPlaying(false);
                      setReplayCount(Number(e.target.value));
                    }}
                    className="w-full accent-blue-600"
                  />
                  <span className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    Bar {replayCount}/{totalCandles} ({currentBar.timeLabel})
                  </span>
                </div>

                <div
                  className={`text-xs font-medium ${
                    scannerTriggeredOnReplay
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {scannerTriggeredOnReplay
                    ? `Scanner Triggered: ${activeScreener.name}`
                    : 'No scanner trigger on this candle'}
                </div>
              </div>
            )}

            <CandlestickChart
              symbol={stock.symbol}
              series={series}
              supportResistance={stock.supportResistance}
              falseBreakout={stock.falseBreakout}
              visibleCount={replayMode ? replayCount : totalCandles}
              showEma20={showEma20}
              showEma50={showEma50}
              showVwap={showVwap}
              showSR={showSR}
              showSupertrend={showSupertrend}
            />
          </div>

          {/* Multi-Timeframe Synchronization Matrix */}
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Multi-Timeframe Synchronization
              </h3>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Overall Consensus: {stock.mtfAlignment}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(['2m', '5m', '15m', '1h'] as Timeframe[]).map((tf) => {
                const sig = stock.mtfSync[tf];
                return (
                  <div
                    key={tf}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-semibold text-slate-900 dark:text-white">
                        {tf} Chart
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          sig.trend === 'Bullish'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : sig.trend === 'Bearish'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {sig.trend}
                      </span>
                    </div>
                    <div className="mt-2 space-y-1 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      <div className="flex justify-between">
                        <span>RSI(14)</span>
                        <span>{sig.rsi.toFixed(1)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>MACD Hist</span>
                        <span>{sig.macdHist.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>VWAP / EMA20</span>
                        <span>
                          {sig.aboveVwap ? 'Above' : 'Below'} / {sig.aboveEma20 ? 'Above' : 'Below'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right 4 columns: Intelligence Panel */}
        <div className="lg:col-span-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
          <div className="grid grid-cols-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
            {[
              { id: 'ai', label: 'AI Analysis' },
              { id: 'alerts', label: 'Breakout & Alerts' },
              { id: 'risk', label: 'Risk & Trade' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setRightTab(t.id as typeof rightTab)}
                className={`py-2.5 text-xs font-semibold transition-colors ${
                  rightTab === t.id
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 border-b-2 border-blue-600'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-4 space-y-4">
            {rightTab === 'ai' && (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      AI Stock Prediction &amp; Analysis
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Grounded in multi-TF indicators and volume structure
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRunAIAnalysis}
                    disabled={aiLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {aiLoading ? 'Analyzing...' : 'Analyze'}
                  </button>
                </div>

                {aiError && (
                  <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
                    {aiError}
                  </div>
                )}

                {aiAnalysis ? (
                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        Outlook: {aiAnalysis.outlook}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {aiAnalysis.confidenceLabel}
                      </span>
                    </div>

                    <div>
                      <div className="font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                        Momentum &amp; Trend
                      </div>
                      <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                        {aiAnalysis.momentumSummary}
                      </p>
                      <p className="text-slate-600 dark:text-slate-400 mt-1">
                        Trend: {aiAnalysis.trendDirection}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 font-mono tabular-nums pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div>
                        <span className="text-slate-500 block font-sans">Key Support</span>
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          ₹{aiAnalysis.keySupport.toFixed(2)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block font-sans">Key Resistance</span>
                        <span className="font-semibold text-rose-600 dark:text-rose-400">
                          ₹{aiAnalysis.keyResistance.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                      <div>
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          Breakout Assessment:{' '}
                        </span>
                        <span className="text-slate-800 dark:text-slate-200">
                          {aiAnalysis.breakoutAssessment}
                        </span>
                      </div>
                      <div>
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          Trap Check:{' '}
                        </span>
                        <span className="text-slate-800 dark:text-slate-200">
                          {aiAnalysis.falseBreakoutRisk}
                        </span>
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                        <div>
                          <span className="text-[10px] text-slate-500 font-sans block">Entry</span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            ₹{aiAnalysis.suggestedEntry.toFixed(2)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 font-sans block">Stop-Loss</span>
                          <span className="font-semibold text-rose-600 dark:text-rose-400">
                            ₹{aiAnalysis.suggestedStopLoss.toFixed(2)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 font-sans block">Target</span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            ₹{aiAnalysis.suggestedTarget.toFixed(2)}
                          </span>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {aiAnalysis.riskNote}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setEntryInput(aiAnalysis.suggestedEntry);
                          setSlInput(aiAnalysis.suggestedStopLoss);
                          setTargetInput(aiAnalysis.suggestedTarget);
                          setSide(aiAnalysis.outlook === 'Bearish' ? 'SHORT' : 'LONG');
                          setRightTab('risk');
                        }}
                        className="w-full py-1.5 text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded"
                      >
                        Load Levels into Risk Calculator
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-2">
                    <p>
                      Click <strong>Analyze</strong> to generate an AI technical outlook, support/resistance map, breakout validation, and risk-managed entry/SL/target levels for {stock.symbol}.
                    </p>
                  </div>
                )}

                {/* Deterministic Quantitative Summary always visible */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Breakout Probability Engine ({stock.breakoutStats.sampleSize} Historical Setups)
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                    <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] text-slate-500 font-sans block">Historical Win Rate</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {stock.breakoutStats.successRate}%
                      </span>
                    </div>
                    <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] text-slate-500 font-sans block">Avg Subsequent Move</span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        +{stock.breakoutStats.avgMovePct}%
                      </span>
                    </div>
                    <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] text-slate-500 font-sans block">Max Adverse Move</span>
                      <span className="font-semibold text-rose-600 dark:text-rose-400">
                        {stock.breakoutStats.maxAdversePct}%
                      </span>
                    </div>
                    <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] text-slate-500 font-sans block">False Breakout Freq.</span>
                      <span className="font-semibold text-amber-600 dark:text-amber-400">
                        {stock.breakoutStats.falseBreakoutFreq}%
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}

            {rightTab === 'alerts' && (
              <div className="space-y-4 text-xs">
                {/* False Breakout Detector Status */}
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1.5">
                  <div className="flex items-center justify-between font-semibold">
                    <span className="text-slate-900 dark:text-white">
                      False Breakout Detector
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 ${
                        stock.falseBreakout.detected
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {stock.falseBreakout.detected ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      {stock.falseBreakout.detected
                        ? `Warning (${stock.falseBreakout.riskLevel})`
                        : 'Clean Structure'}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    {stock.falseBreakout.reason}
                  </p>
                </div>

                {/* Smart Alert Intelligence Feed */}
                <div>
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white mb-2">
                    <Bell className="w-3.5 h-3.5 text-blue-600" />
                    Smart Alert Intelligence (Grouped Setups)
                  </div>
                  <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                    {alerts.map((al) => (
                      <div
                        key={al.id}
                        className={`p-3 rounded-lg border transition-colors ${
                          al.acknowledged
                            ? 'border-slate-200 dark:border-slate-800 opacity-65'
                            : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectSymbol(al.symbol)}
                            className="font-semibold text-slate-900 dark:text-white hover:text-blue-600"
                          >
                            {al.symbol} · {al.setupType}
                          </button>
                          <span className="text-[11px] font-mono text-slate-500">
                            {al.timeLabel}
                          </span>
                        </div>
                        <div className="font-medium text-slate-800 dark:text-slate-200 mt-1">
                          {al.title}
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 mt-1">
                          {al.summary}
                        </p>
                        <div className="mt-2 text-[11px] text-slate-500">
                          {al.groupedSignals.join(' · ')}
                        </div>
                        {!al.acknowledged && (
                          <button
                            type="button"
                            onClick={() => onAcknowledgeAlert(al.id)}
                            className="mt-2 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            Mark Reviewed
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {rightTab === 'risk' && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                  <Calculator className="w-3.5 h-3.5 text-blue-600" />
                  Position Size &amp; Paper Execution
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSide('LONG')}
                    className={`py-1.5 font-semibold rounded-md border ${
                      side === 'LONG'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    LONG / CE
                  </button>
                  <button
                    type="button"
                    onClick={() => setSide('SHORT')}
                    className={`py-1.5 font-semibold rounded-md border ${
                      side === 'SHORT'
                        ? 'bg-rose-600 border-rose-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    SHORT / PE
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-slate-500 block">Account Capital (₹)</span>
                    <input
                      type="number"
                      value={capital}
                      onChange={(e) => setCapital(Number(e.target.value) || 10000)}
                      className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-500 block">Risk Per Trade (%)</span>
                    <input
                      type="number"
                      step="0.25"
                      value={riskPct}
                      onChange={(e) => setRiskPct(Number(e.target.value) || 0.5)}
                      className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-500 block">Entry Price (₹)</span>
                    <input
                      type="number"
                      step="0.5"
                      value={entryInput}
                      onChange={(e) => setEntryInput(Number(e.target.value) || ltp)}
                      className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-500 block">Stop-Loss (₹)</span>
                    <input
                      type="number"
                      step="0.5"
                      value={slInput}
                      onChange={(e) => setSlInput(Number(e.target.value) || ltp * 0.99)}
                      className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </label>
                  <label className="space-y-1 col-span-2">
                    <span className="text-slate-500 block">Target Price (₹)</span>
                    <input
                      type="number"
                      step="0.5"
                      value={targetInput}
                      onChange={(e) => setTargetInput(Number(e.target.value) || ltp * 1.02)}
                      className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </label>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5 font-mono tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-sans">Recommended Qty</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {recommendedQty} shares
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-sans">Capital Exposure</span>
                    <span>₹{capitalRequired.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-sans">Max Risk</span>
                    <span className="text-rose-600 dark:text-rose-400">
                      ₹{riskAmount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-sans">Risk : Reward Ratio</span>
                    <span
                      className={`font-semibold ${
                        riskReward >= 1.5
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      1 : {riskReward}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onExecutePaperTrade({
                      symbol: stock.symbol,
                      side,
                      entryPrice: entryInput,
                      stopLoss: slInput,
                      target: targetInput,
                      qty: recommendedQty,
                      sourceScanner: 'Terminal Manual Risk Plan',
                    });
                    setTradeFeedback(
                      `Simulated ${side} order placed: ${recommendedQty} ${stock.symbol} @ ₹${entryInput.toFixed(2)}`
                    );
                  }}
                  className="w-full py-2.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
                >
                  Execute Paper Trade
                </button>

                {tradeFeedback && (
                  <div className="p-2.5 rounded border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-[11px]">
                    {tradeFeedback}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
