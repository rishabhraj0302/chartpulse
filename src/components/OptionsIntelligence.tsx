import React, { useMemo, useState } from 'react';
import { ArrowUpRight, ShieldCheck, Zap } from 'lucide-react';
import type { StockUniverseItem } from '../types/market.ts';
import { generateOptionChain } from '../lib/nseData.ts';

interface OptionsIntelligenceProps {
  universe: StockUniverseItem[];
  onSimulateOptionTrade: (params: {
    symbol: string;
    side: 'LONG' | 'SHORT';
    entryPrice: number;
    stopLoss: number;
    target: number;
    qty: number;
    sourceScanner: string;
  }) => void;
}

export const OptionsIntelligence: React.FC<OptionsIntelligenceProps> = ({
  universe,
  onSimulateOptionTrade,
}) => {
  const [underlying, setUnderlying] = useState('NIFTY');
  const [focusMode, setFocusMode] = useState<'ALL' | 'CE' | 'PE'>('ALL');
  const [orderNotice, setOrderNotice] = useState<string | null>(null);

  const chain = useMemo(() => generateOptionChain(underlying), [underlying]);

  const premiumScanners = useMemo(() => {
    const picks: {
      contract: string;
      type: 'CE' | 'PE';
      strike: number;
      ltp: number;
      changePct: number;
      oiChange: number;
      delta: number;
      liquidity: number;
      reason: string;
    }[] = [];

    for (const row of chain.contracts) {
      if (row.ce.changePct > 8 && row.ce.liquidityScore >= 75) {
        picks.push({
          contract: `${chain.underlying} ${row.strike} CE`,
          type: 'CE',
          strike: row.strike,
          ltp: row.ce.ltp,
          changePct: row.ce.changePct,
          oiChange: row.ce.oiChange,
          delta: row.ce.delta,
          liquidity: row.ce.liquidityScore,
          reason: row.isATM
            ? 'ATM optimal Theta/Delta balance with tight spread'
            : row.ce.delta > 0.55
            ? 'ITM high-delta momentum capture'
            : 'OTM Gamma acceleration on call buying',
        });
      }
      if (row.pe.changePct > 5 && row.pe.liquidityScore >= 75) {
        picks.push({
          contract: `${chain.underlying} ${row.strike} PE`,
          type: 'PE',
          strike: row.strike,
          ltp: row.pe.ltp,
          changePct: row.pe.changePct,
          oiChange: row.pe.oiChange,
          delta: row.pe.delta,
          liquidity: row.pe.liquidityScore,
          reason: row.isATM
            ? 'ATM liquid hedge & downside scalp'
            : 'OTM put momentum expansion',
        });
      }
    }

    return picks.sort((a, b) => b.changePct - a.changePct).slice(0, 6);
  }, [chain]);

  const handlePaperOption = (contractName: string, ltp: number, type: 'CE' | 'PE') => {
    const lot = underlying === 'NIFTY' ? 75 : underlying === 'BANKNIFTY' ? 30 : 250;
    onSimulateOptionTrade({
      symbol: contractName,
      side: 'LONG',
      entryPrice: ltp,
      stopLoss: Number((ltp * 0.82).toFixed(2)),
      target: Number((ltp * 1.32).toFixed(2)),
      qty: lot,
      sourceScanner: `Options ${type} Momentum Assistant`,
    });
    setOrderNotice(`Paper trade logged: 1 Lot (${lot} qty) ${contractName} @ ₹${ltp.toFixed(2)}`);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Derivatives &amp; Option Chain Intelligence · CE / PE Buying Desk
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
            Advanced Options Intelligence
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={underlying}
            onChange={(e) => setUnderlying(e.target.value)}
            className="px-3 py-2 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
          >
            <option value="NIFTY">NIFTY 50 Index</option>
            <option value="BANKNIFTY">BANKNIFTY Index</option>
            {universe.slice(0, 14).map((s) => (
              <option key={s.symbol} value={s.symbol}>
                {s.symbol} (Lot {s.lotSize})
              </option>
            ))}
          </select>

          <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs">
            {(['ALL', 'CE', 'PE'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFocusMode(mode)}
                className={`px-3 py-1.5 font-medium rounded-md transition-colors ${
                  focusMode === mode
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {mode === 'ALL' ? 'Full Chain' : `${mode} Focus`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Options KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Spot · Expiry {chain.expiry}
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            ₹{chain.spotPrice.toLocaleString('en-IN')}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Put-Call Ratio (PCR)</div>
          <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-xl font-bold text-slate-900 dark:text-white">
              {chain.pcr}
            </span>
            <span
              className={`text-xs font-sans font-medium ${
                chain.pcr >= 1.05
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : chain.pcr <= 0.85
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-500'
              }`}
            >
              {chain.pcr >= 1.05 ? 'Bullish Support' : chain.pcr <= 0.85 ? 'Call Resistance' : 'Balanced'}
            </span>
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Max Pain &amp; ATM IV</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {chain.maxPain} · {chain.atmIV}%
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">CE vs PE Momentum</div>
          <div className="mt-2 space-y-1">
            <div className="flex justify-between text-[11px] font-mono tabular-nums">
              <span className="text-emerald-600 dark:text-emerald-400">CE {chain.ceMomentumScore}</span>
              <span className="text-rose-600 dark:text-rose-400">PE {chain.peMomentumScore}</span>
            </div>
            <div className="w-full h-1.5 bg-rose-500/30 rounded-sm overflow-hidden">
              <div
                className="h-full bg-emerald-600"
                style={{
                  width: `${Math.round(
                    (chain.ceMomentumScore / (chain.ceMomentumScore + chain.peMomentumScore)) * 100
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Net OI Change (CE / PE)</div>
          <div className="mt-1 text-xs font-mono tabular-nums space-y-0.5">
            <div className="text-slate-700 dark:text-slate-300">
              CE: {(chain.totalCeOiChange / 100000).toFixed(1)}L
            </div>
            <div className="text-slate-700 dark:text-slate-300">
              PE: {(chain.totalPeOiChange / 100000).toFixed(1)}L
            </div>
          </div>
        </div>
      </div>

      {orderNotice && (
        <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-700 dark:text-emerald-300">
          {orderNotice}
        </div>
      )}

      {/* Premium Momentum Scanner & Strike Selection Assistant */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-blue-600" />
              Premium Momentum Scanner &amp; ATM/ITM/OTM Selection Assistant
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ranks liquid option strikes with active Gamma/Delta momentum and minimal bid-ask slippage.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {premiumScanners.map((pick) => (
            <div
              key={pick.contract}
              className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-slate-900 dark:text-white">
                  {pick.contract}
                </span>
                <span className="font-mono tabular-nums text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center">
                  <ArrowUpRight className="w-3.5 h-3.5" />+{pick.changePct}%
                </span>
              </div>

              <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                <span>LTP ₹{pick.ltp.toFixed(2)}</span>
                <span>Δ {pick.delta}</span>
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-blue-600" />
                  Liq {pick.liquidity}
                </span>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400">{pick.reason}</p>

              <button
                type="button"
                onClick={() => handlePaperOption(pick.contract, pick.ltp, pick.type)}
                className="mt-1 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded hover:opacity-90"
              >
                Paper Buy 1 Lot
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Live Option Chain Table */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Live Option Chain &amp; Black-Scholes Greeks — {chain.underlying}
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Click any CE or PE LTP to simulate an options paper trade
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                {focusMode !== 'PE' && (
                  <>
                    <th className="py-2.5 px-2.5">CE OI (L)</th>
                    <th className="py-2.5 px-2.5">OI Chg</th>
                    <th className="py-2.5 px-2.5">IV %</th>
                    <th className="py-2.5 px-2.5">Delta</th>
                    <th className="py-2.5 px-2.5">Gamma</th>
                    <th className="py-2.5 px-2.5">Theta</th>
                    <th className="py-2.5 px-2.5">Liq</th>
                    <th className="py-2.5 px-3">CE LTP</th>
                  </>
                )}
                <th className="py-2.5 px-4 text-center bg-slate-100 dark:bg-slate-900 font-semibold text-slate-900 dark:text-white">
                  Strike
                </th>
                {focusMode !== 'CE' && (
                  <>
                    <th className="py-2.5 px-3 text-left">PE LTP</th>
                    <th className="py-2.5 px-2.5">Liq</th>
                    <th className="py-2.5 px-2.5">Theta</th>
                    <th className="py-2.5 px-2.5">Gamma</th>
                    <th className="py-2.5 px-2.5">Delta</th>
                    <th className="py-2.5 px-2.5">IV %</th>
                    <th className="py-2.5 px-2.5">OI Chg</th>
                    <th className="py-2.5 px-2.5">PE OI (L)</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {chain.contracts.map((row) => {
                const ceITM = row.strike < chain.spotPrice;
                const peITM = row.strike > chain.spotPrice;

                return (
                  <tr
                    key={row.strike}
                    className={
                      row.isATM
                        ? 'bg-blue-50/70 dark:bg-blue-950/30 font-semibold'
                        : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/30'
                    }
                  >
                    {focusMode !== 'PE' && (
                      <>
                        <td className={`py-2.5 px-2.5 ${ceITM ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`}>
                          {(row.ce.oi / 100000).toFixed(1)}
                        </td>
                        <td
                          className={`py-2.5 px-2.5 ${
                            row.ce.oiChange >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          } ${ceITM ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`}
                        >
                          {row.ce.oiChange >= 0 ? '+' : ''}
                          {(row.ce.oiChange / 100000).toFixed(1)}L
                        </td>
                        <td className={`py-2.5 px-2.5 ${ceITM ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`}>
                          {row.ce.iv.toFixed(1)}
                        </td>
                        <td className={`py-2.5 px-2.5 ${ceITM ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`}>
                          {row.ce.delta.toFixed(2)}
                        </td>
                        <td className={`py-2.5 px-2.5 text-slate-500 ${ceITM ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`}>
                          {row.ce.gamma.toFixed(4)}
                        </td>
                        <td className={`py-2.5 px-2.5 text-rose-600/80 ${ceITM ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`}>
                          {row.ce.theta.toFixed(1)}
                        </td>
                        <td className={`py-2.5 px-2.5 text-slate-500 ${ceITM ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`}>
                          {row.ce.liquidityScore}
                        </td>
                        <td className={`py-2.5 px-3 ${ceITM ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`}>
                          <button
                            type="button"
                            onClick={() =>
                              handlePaperOption(`${chain.underlying} ${row.strike} CE`, row.ce.ltp, 'CE')
                            }
                            className="text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                          >
                            ₹{row.ce.ltp.toFixed(2)}
                          </button>
                          <div className="text-[10px] text-emerald-600 dark:text-emerald-400">
                            {row.ce.changePct >= 0 ? '+' : ''}
                            {row.ce.changePct}%
                          </div>
                        </td>
                      </>
                    )}

                    <td className="py-2.5 px-4 text-center bg-slate-100 dark:bg-slate-900 font-bold text-slate-900 dark:text-white">
                      {row.strike}
                      {row.isATM && (
                        <div className="text-[9px] font-sans font-semibold text-blue-600 dark:text-blue-400">
                          ATM
                        </div>
                      )}
                    </td>

                    {focusMode !== 'CE' && (
                      <>
                        <td className={`py-2.5 px-3 text-left ${peITM ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`}>
                          <button
                            type="button"
                            onClick={() =>
                              handlePaperOption(`${chain.underlying} ${row.strike} PE`, row.pe.ltp, 'PE')
                            }
                            className="text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                          >
                            ₹{row.pe.ltp.toFixed(2)}
                          </button>
                          <div className="text-[10px] text-slate-500">
                            {row.pe.changePct >= 0 ? '+' : ''}
                            {row.pe.changePct}%
                          </div>
                        </td>
                        <td className={`py-2.5 px-2.5 text-slate-500 ${peITM ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`}>
                          {row.pe.liquidityScore}
                        </td>
                        <td className={`py-2.5 px-2.5 text-rose-600/80 ${peITM ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`}>
                          {row.pe.theta.toFixed(1)}
                        </td>
                        <td className={`py-2.5 px-2.5 text-slate-500 ${peITM ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`}>
                          {row.pe.gamma.toFixed(4)}
                        </td>
                        <td className={`py-2.5 px-2.5 ${peITM ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`}>
                          {row.pe.delta.toFixed(2)}
                        </td>
                        <td className={`py-2.5 px-2.5 ${peITM ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`}>
                          {row.pe.iv.toFixed(1)}
                        </td>
                        <td
                          className={`py-2.5 px-2.5 ${
                            row.pe.oiChange >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          } ${peITM ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`}
                        >
                          {row.pe.oiChange >= 0 ? '+' : ''}
                          {(row.pe.oiChange / 100000).toFixed(1)}L
                        </td>
                        <td className={`py-2.5 px-2.5 ${peITM ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`}>
                          {(row.pe.oi / 100000).toFixed(1)}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
