import React, { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, ShieldAlert } from 'lucide-react';
import type { PaperTrade, StockUniverseItem } from '../types/market.ts';
import { EARNINGS_AND_NEWS, getSectorMetrics } from '../lib/nseData.ts';

interface MarketIntelligenceProps {
  universe: StockUniverseItem[];
  paperTrades: PaperTrade[];
  onOpenTerminal: (symbol: string) => void;
}

export const MarketIntelligence: React.FC<MarketIntelligenceProps> = ({
  universe,
  paperTrades,
  onOpenTerminal,
}) => {
  const [subTab, setSubTab] = useState<'breadth' | 'gaps' | 'earnings' | 'portfolio'>('breadth');

  const sectorMetrics = useMemo(() => getSectorMetrics(universe), [universe]);

  const breadthStats = useMemo(() => {
    let advances = 0;
    let declines = 0;
    let aboveEma20 = 0;
    let aboveVwap = 0;

    for (const s of universe) {
      const s15 = s.series['15m'];
      const idx = s15.candles.length - 1;
      const close = s15.candles[idx].close;
      if (close >= s.prevClose) advances++;
      else declines++;
      if (close >= s15.ema20[idx]) aboveEma20++;
      if (close >= s15.vwap[idx]) aboveVwap++;
    }

    const total = universe.length;
    return {
      advances,
      declines,
      aboveEma20Pct: Math.round((aboveEma20 / total) * 100),
      aboveVwapPct: Math.round((aboveVwap / total) * 100),
      adRatio: Number((advances / Math.max(1, declines)).toFixed(2)),
    };
  }, [universe]);

  const rsAndGaps = useMemo(() => {
    return [...universe]
      .map((s) => {
        const s5 = s.series['5m'];
        const idx = s5.candles.length - 1;
        const ltp = s5.candles[idx].close;
        const aboveVwap = ltp > s5.vwap[idx];
        const gapType = s.gapPct > 0.4 ? 'Gap Up' : s.gapPct < -0.4 ? 'Gap Down' : 'Flat Open';
        const gapPrediction =
          Math.abs(s.gapPct) <= 0.4
            ? 'Normal Open'
            : s.gapPct > 0.4 && aboveVwap && s.volumeIntel.relVolume >= 1.15
            ? 'Continuation Likely (72%)'
            : s.gapPct > 0.4 && !aboveVwap
            ? 'Gap Fill Risk (64%)'
            : s.gapPct < -0.4 && !aboveVwap
            ? 'Breakdown Continuation (68%)'
            : 'Short-Covering Bounce (59%)';
        return { stock: s, ltp, gapType, gapPrediction };
      })
      .sort((a, b) => Math.abs(b.stock.gapPct) - Math.abs(a.stock.gapPct));
  }, [universe]);

  // Portfolio Risk Intelligence
  const portfolioRisk = useMemo(() => {
    const openEquityPositions = paperTrades.filter((p) => p.status === 'OPEN');
    const sampleFallback = openEquityPositions.length === 0;
    const holdings = sampleFallback
      ? [
          { symbol: 'TRENT', qty: 15, entry: 6400 },
          { symbol: 'BEL', qty: 250, entry: 310 },
          { symbol: 'SBIN', qty: 90, entry: 842 },
          { symbol: 'ICICIBANK', qty: 60, entry: 1315 },
        ]
      : openEquityPositions.map((p) => ({
          symbol: p.symbol.split(' ')[0],
          qty: p.qty,
          entry: p.currentPrice,
        }));

    let totalValue = 0;
    let weightedBeta = 0;
    const sectorMap = new Map<string, number>();

    const enriched = holdings.map((h) => {
      const match = universe.find((u) => u.symbol === h.symbol);
      const val = h.qty * h.entry;
      const sector = match?.sector ?? 'Derivatives / Index';
      const beta = match?.beta ?? 1.15;
      totalValue += val;
      weightedBeta += val * beta;
      sectorMap.set(sector, (sectorMap.get(sector) ?? 0) + val);
      return { ...h, val, sector, beta };
    });

    const safeTotal = Math.max(1, totalValue);
    const portfolioBeta = Number((weightedBeta / safeTotal).toFixed(2));
    const shockDrawdownPct = Number((portfolioBeta * 3.0).toFixed(2));
    const sectorExposure = Array.from(sectorMap.entries())
      .map(([sector, val]) => ({
        sector,
        value: Math.round(val),
        pct: Number(((val / safeTotal) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.pct - a.pct);

    const maxConc = sectorExposure[0]?.pct ?? 0;
    const concentrationRisk = maxConc > 45 ? 'High Concentration' : maxConc > 30 ? 'Moderate' : 'Diversified';

    return {
      sampleFallback,
      totalValue: Math.round(totalValue),
      portfolioBeta,
      shockDrawdownPct,
      shockLossInr: Math.round((totalValue * shockDrawdownPct) / 100),
      concentrationRisk,
      sectorExposure,
      holdings: enriched,
    };
  }, [paperTrades, universe]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Institutional Market Structure, Macro Breadth &amp; Risk Analytics
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
            Market Intelligence &amp; Portfolio Risk
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          {[
            { id: 'breadth', label: 'Breadth & Sectors' },
            { id: 'gaps', label: 'RS & Gap Analysis' },
            { id: 'earnings', label: 'Earnings & News' },
            { id: 'portfolio', label: 'Portfolio Risk' },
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

      {/* TAB 1: MARKET BREADTH & SECTOR ROTATION */}
      {subTab === 'breadth' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="p-4">
              <div className="text-xs text-slate-500">Advances vs Declines</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums">
                <span className="text-emerald-600 dark:text-emerald-400">{breadthStats.advances}</span>
                <span className="text-slate-400 mx-1.5">/</span>
                <span className="text-rose-600 dark:text-rose-400">{breadthStats.declines}</span>
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Advance / Decline Ratio</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {breadthStats.adRatio}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Stocks Above 20 EMA (15m)</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {breadthStats.aboveEma20Pct}%
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Stocks Above Intraday VWAP</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {breadthStats.aboveVwapPct}%
              </div>
            </div>
          </div>

          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Sector Rotation &amp; Institutional Money Flow
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tracks capital rotating between Leading, Improving, Weakening, and Lagging NSE sectors vs Nifty 50.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] text-slate-500">
                    <th className="py-2.5 px-4">Sector</th>
                    <th className="py-2.5 px-3 text-right">Sector Chg %</th>
                    <th className="py-2.5 px-3 text-right">RS vs Nifty 50</th>
                    <th className="py-2.5 px-3 text-right">Adv / Dec</th>
                    <th className="py-2.5 px-3">Money Flow</th>
                    <th className="py-2.5 px-4">Rotation Phase</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {sectorMetrics.map((sec) => (
                    <tr key={sec.sector} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                        {sec.sector}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums font-medium ${
                          sec.changePct >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {sec.changePct >= 0 ? '+' : ''}
                        {sec.changePct}%
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums ${
                          sec.relStrengthVsNifty >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {sec.relStrengthVsNifty >= 0 ? '+' : ''}
                        {sec.relStrengthVsNifty}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {sec.advances} / {sec.declines}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2 font-mono tabular-nums">
                          <div className="w-24 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-sm overflow-hidden">
                            <div
                              className={sec.moneyFlowScore >= 0 ? 'h-full bg-emerald-600' : 'h-full bg-rose-600'}
                              style={{ width: `${Math.min(100, Math.abs(sec.moneyFlowScore) + 15)}%` }}
                            />
                          </div>
                          <span>{sec.moneyFlowScore > 0 ? `+${sec.moneyFlowScore}` : sec.moneyFlowScore}</span>
                        </div>
                      </td>
                      <td
                        className={`py-3 px-4 font-semibold ${
                          sec.rotationPhase === 'Leading'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : sec.rotationPhase === 'Improving'
                            ? 'text-blue-600 dark:text-blue-400'
                            : sec.rotationPhase === 'Weakening'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {sec.rotationPhase}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: RELATIVE STRENGTH & GAP PREDICTION ANALYSIS */}
      {subTab === 'gaps' && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Relative Strength vs Nifty 50 &amp; Gap Continuation / Fill Analysis
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Evaluates gap-up and gap-down opens against VWAP hold and relative volume to separate continuations from fades.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] text-slate-500">
                  <th className="py-2.5 px-4">Stock</th>
                  <th className="py-2.5 px-3 text-right">LTP</th>
                  <th className="py-2.5 px-3 text-right">Opening Gap %</th>
                  <th className="py-2.5 px-3 text-right">RS vs Nifty 50</th>
                  <th className="py-2.5 px-3 text-right">Rel Volume</th>
                  <th className="py-2.5 px-4">Gap Prediction Assessment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                {rsAndGaps.slice(0, 18).map(({ stock, ltp, gapType, gapPrediction }) => (
                  <tr key={stock.symbol} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-4 font-sans">
                      <button
                        type="button"
                        onClick={() => onOpenTerminal(stock.symbol)}
                        className="font-semibold text-slate-900 dark:text-white hover:text-blue-600"
                      >
                        {stock.symbol}
                      </button>
                      <span className="ml-2 text-[11px] text-slate-500">{stock.sector}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right">₹{ltp.toFixed(2)}</td>
                    <td
                      className={`py-2.5 px-3 text-right font-semibold ${
                        stock.gapPct >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {stock.gapPct >= 0 ? '+' : ''}
                      {stock.gapPct.toFixed(2)}% ({gapType})
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right ${
                        stock.relativeStrengthVsNifty >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {stock.relativeStrengthVsNifty >= 0 ? '+' : ''}
                      {stock.relativeStrengthVsNifty}%
                    </td>
                    <td className="py-2.5 px-3 text-right">{stock.volumeIntel.relVolume.toFixed(2)}x</td>
                    <td className="py-2.5 px-4 font-sans font-medium text-slate-800 dark:text-slate-200">
                      {gapPrediction}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: EARNINGS INTELLIGENCE & NEWS SENTIMENT */}
      {subTab === 'earnings' && (
        <div className="space-y-3">
          {EARNINGS_AND_NEWS.map((item) => (
            <div
              key={item.id}
              className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 flex-1">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <button
                    type="button"
                    onClick={() => onOpenTerminal(item.symbol)}
                    className="font-bold text-slate-900 dark:text-white hover:text-blue-600"
                  >
                    {item.symbol}
                  </button>
                  <span>·</span>
                  <span>{item.type}</span>
                  <span>·</span>
                  <span>{item.date}</span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {item.headline}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {item.impactSummary}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-5 text-xs font-mono tabular-nums shrink-0">
                {item.revenueGrowthYoY && (
                  <div>
                    <span className="text-[10px] text-slate-500 font-sans block">Rev YoY</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {item.revenueGrowthYoY}
                    </span>
                  </div>
                )}
                {item.patGrowthYoY && (
                  <div>
                    <span className="text-[10px] text-slate-500 font-sans block">PAT YoY</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {item.patGrowthYoY}
                    </span>
                  </div>
                )}
                <div>
                  <span className="text-[10px] text-slate-500 font-sans block">Sentiment</span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      item.sentiment === 'Positive'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : item.sentiment === 'Negative'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {item.sentiment === 'Positive' ? (
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    ) : item.sentiment === 'Negative' ? (
                      <ArrowDownRight className="w-3.5 h-3.5" />
                    ) : null}
                    {item.sentiment} ({item.sentimentScore > 0 ? `+${item.sentimentScore}` : item.sentimentScore})
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: PORTFOLIO RISK INTELLIGENCE */}
      {subTab === 'portfolio' && (
        <div className="space-y-5">
          {portfolioRisk.sampleFallback && (
            <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 text-xs text-slate-700 dark:text-slate-300">
              Showing risk analysis for a sample 4-stock Nifty portfolio because you currently have no open paper positions. Execute paper trades to analyze your live simulated book.
            </div>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="p-4">
              <div className="text-xs text-slate-500">Gross Exposure</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                ₹{portfolioRisk.totalValue.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Portfolio Beta vs Nifty</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {portfolioRisk.portfolioBeta}x
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Sector Concentration</div>
              <div className="mt-1 text-lg font-bold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" />
                {portfolioRisk.concentrationRisk}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Stress Test (-3% Nifty Shock)</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
                -{portfolioRisk.shockDrawdownPct}% (-₹{portfolioRisk.shockLossInr.toLocaleString('en-IN')})
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Sector Exposure Breakdown
              </h3>
              <div className="space-y-3">
                {portfolioRisk.sectorExposure.map((sec) => (
                  <div key={sec.sector} className="space-y-1 text-xs">
                    <div className="flex justify-between font-medium">
                      <span className="text-slate-800 dark:text-slate-200">{sec.sector}</span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {sec.pct}% · ₹{sec.value.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                      <div
                        className={`h-full ${sec.pct > 45 ? 'bg-amber-500' : 'bg-blue-600'}`}
                        style={{ width: `${sec.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
                Position Risk Attribution
              </div>
              <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] font-sans text-slate-500">
                    <th className="py-2.5 px-4">Symbol</th>
                    <th className="py-2.5 px-3 text-right">Exposure</th>
                    <th className="py-2.5 px-3 text-right">Beta</th>
                    <th className="py-2.5 px-4 text-right">Weight</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {portfolioRisk.holdings.map((h, i) => (
                    <tr key={i}>
                      <td className="py-2.5 px-4 font-sans font-semibold text-slate-900 dark:text-white">
                        {h.symbol}
                      </td>
                      <td className="py-2.5 px-3 text-right">₹{Math.round(h.val).toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3 text-right">{h.beta.toFixed(2)}</td>
                      <td className="py-2.5 px-4 text-right">
                        {((h.val / Math.max(1, portfolioRisk.totalValue)) * 100).toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
