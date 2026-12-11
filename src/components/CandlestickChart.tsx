import React, { useMemo, useState } from 'react';
import type { ComputedSeries, FalseBreakoutSignal, SupportResistanceZone } from '../types/market.ts';

interface CandlestickChartProps {
  symbol: string;
  series: ComputedSeries;
  supportResistance: SupportResistanceZone[];
  falseBreakout: FalseBreakoutSignal;
  visibleCount: number; // Used for Historical Market Replay
  showEma20: boolean;
  showEma50: boolean;
  showVwap: boolean;
  showSR: boolean;
  showSupertrend: boolean;
}

export const CandlestickChart: React.FC<CandlestickChartProps> = ({
  symbol,
  series,
  supportResistance,
  falseBreakout,
  visibleCount,
  showEma20,
  showEma50,
  showVwap,
  showSR,
  showSupertrend,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const sliceEnd = Math.max(12, Math.min(series.candles.length, visibleCount));
  const candles = series.candles.slice(0, sliceEnd);
  const ema20 = series.ema20.slice(0, sliceEnd);
  const ema50 = series.ema50.slice(0, sliceEnd);
  const vwap = series.vwap.slice(0, sliceEnd);
  const supertrend = series.supertrend.slice(0, sliceEnd);
  const supertrendDir = series.supertrendDir.slice(0, sliceEnd);
  const rsi14 = series.rsi14.slice(0, sliceEnd);
  const macdLine = series.macdLine.slice(0, sliceEnd);
  const macdSignal = series.macdSignal.slice(0, sliceEnd);
  const macdHist = series.macdHist.slice(0, sliceEnd);

  const displayStart = Math.max(0, candles.length - 56);
  const viewCandles = candles.slice(displayStart);
  const viewEma20 = ema20.slice(displayStart);
  const viewEma50 = ema50.slice(displayStart);
  const viewVwap = vwap.slice(displayStart);
  const viewST = supertrend.slice(displayStart);
  const viewSTDir = supertrendDir.slice(displayStart);
  const viewRsi = rsi14.slice(displayStart);
  const viewMacdLine = macdLine.slice(displayStart);
  const viewMacdSig = macdSignal.slice(displayStart);
  const viewMacdHist = macdHist.slice(displayStart);

  const W = 880;
  const PRICE_H = 260;
  const VOL_TOP = 272;
  const VOL_H = 54;
  const RSI_TOP = 340;
  const RSI_H = 56;
  const MACD_TOP = 410;
  const MACD_H = 62;
  const TOTAL_H = 492;
  const PAD_L = 12;
  const PAD_R = 66;
  const CHART_W = W - PAD_L - PAD_R;

  const { minPrice, maxPrice, maxVol, macdAbsMax } = useMemo(() => {
    let minP = Infinity;
    let maxP = -Infinity;
    let maxV = 1;
    let mAbs = 0.5;

    viewCandles.forEach((c, idx) => {
      if (c.low < minP) minP = c.low;
      if (c.high > maxP) maxP = c.high;
      if (c.volume > maxV) maxV = c.volume;
      if (showEma20 && viewEma20[idx] < minP) minP = viewEma20[idx];
      if (showEma20 && viewEma20[idx] > maxP) maxP = viewEma20[idx];
      if (showVwap && viewVwap[idx] < minP) minP = viewVwap[idx];
      if (showVwap && viewVwap[idx] > maxP) maxP = viewVwap[idx];
      mAbs = Math.max(
        mAbs,
        Math.abs(viewMacdLine[idx]),
        Math.abs(viewMacdSig[idx]),
        Math.abs(viewMacdHist[idx])
      );
    });

    if (showSR) {
      for (const z of supportResistance) {
        if (z.price >= minP * 0.985 && z.price <= maxP * 1.015) {
          minP = Math.min(minP, z.price);
          maxP = Math.max(maxP, z.price);
        }
      }
    }

    const pad = (maxP - minP) * 0.08 || 1;
    return {
      minPrice: minP - pad,
      maxPrice: maxP + pad,
      maxVol: maxV,
      macdAbsMax: mAbs * 1.15,
    };
  }, [
    viewCandles,
    viewEma20,
    viewVwap,
    viewMacdLine,
    viewMacdSig,
    viewMacdHist,
    showEma20,
    showVwap,
    showSR,
    supportResistance,
  ]);

  const yPrice = (p: number) =>
    12 + ((maxPrice - p) / Math.max(0.001, maxPrice - minPrice)) * (PRICE_H - 20);

  const stepX = CHART_W / Math.max(1, viewCandles.length);
  const candleW = Math.max(3, Math.min(10, stepX * 0.62));
  const xAt = (i: number) => PAD_L + i * stepX + stepX / 2;

  const polyline = (vals: number[], yFn: (v: number) => number) =>
    vals.map((v, i) => `${xAt(i).toFixed(1)},${yFn(v).toFixed(1)}`).join(' ');

  const activeIdx =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < viewCandles.length
      ? hoverIdx
      : viewCandles.length - 1;
  const activeCandle = viewCandles[activeIdx];
  const activeRsi = viewRsi[activeIdx] ?? 50;
  const activeMacdHist = viewMacdHist[activeIdx] ?? 0;

  const priceTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const val = minPrice + (maxPrice - minPrice) * (1 - t);
    return { y: yPrice(val), label: val.toFixed(1) };
  });

  const relTrapIdx = falseBreakout.candleIndex - displayStart;

  return (
    <div className="w-full select-none">
      {/* Crosshair OHLCV Readout Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 border-b border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-slate-900 dark:text-slate-100 font-sans">
            {symbol}
          </span>
          <span className="text-slate-500">{activeCandle?.timeLabel}</span>
          <span>
            O <strong className="text-slate-900 dark:text-slate-100">{activeCandle?.open.toFixed(2)}</strong>
          </span>
          <span>
            H <strong className="text-slate-900 dark:text-slate-100">{activeCandle?.high.toFixed(2)}</strong>
          </span>
          <span>
            L <strong className="text-slate-900 dark:text-slate-100">{activeCandle?.low.toFixed(2)}</strong>
          </span>
          <span>
            C{' '}
            <strong
              className={
                activeCandle && activeCandle.close >= activeCandle.open
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }
            >
              {activeCandle?.close.toFixed(2)}
            </strong>
          </span>
          <span className="text-slate-500">
            Vol {(activeCandle?.volume ?? 0).toLocaleString('en-IN')}
          </span>
        </div>
        <div className="flex items-center gap-4 text-[11px]">
          {showEma20 && <span className="text-blue-600 dark:text-blue-400">EMA20: {viewEma20[activeIdx]?.toFixed(1)}</span>}
          {showVwap && <span className="text-amber-600 dark:text-amber-400">VWAP: {viewVwap[activeIdx]?.toFixed(1)}</span>}
          <span className="text-slate-600 dark:text-slate-300">RSI: {activeRsi.toFixed(1)}</span>
          <span className={activeMacdHist >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
            MACD Hist: {activeMacdHist.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Main SVG Canvas */}
      <div className="relative w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${W} ${TOTAL_H}`}
          className="w-full h-auto block"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * W;
            const idx = Math.floor((relX - PAD_L) / stepX);
            if (idx >= 0 && idx < viewCandles.length) {
              setHoverIdx(idx);
            }
          }}
        >
          {/* Price Grid Lines */}
          {priceTicks.map((t, i) => (
            <g key={i}>
              <line
                x1={PAD_L}
                x2={W - PAD_R}
                y1={t.y}
                y2={t.y}
                className="stroke-slate-200 dark:stroke-slate-800/80"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
              <text
                x={W - PAD_R + 6}
                y={t.y + 3}
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
              >
                {t.label}
              </text>
            </g>
          ))}

          {/* Smart Support / Resistance Zones */}
          {showSR &&
            supportResistance.map((zone, i) => {
              if (zone.price < minPrice || zone.price > maxPrice) return null;
              const y = yPrice(zone.price);
              const isRes = zone.type === 'resistance';
              return (
                <g key={i}>
                  <rect
                    x={PAD_L}
                    y={y - 4}
                    width={CHART_W}
                    height={8}
                    className={
                      isRes
                        ? 'fill-rose-500/10 dark:fill-rose-500/15'
                        : 'fill-emerald-500/10 dark:fill-emerald-500/15'
                    }
                  />
                  <line
                    x1={PAD_L}
                    x2={W - PAD_R}
                    y1={y}
                    y2={y}
                    className={
                      isRes
                        ? 'stroke-rose-500/60 dark:stroke-rose-400/60'
                        : 'stroke-emerald-500/60 dark:stroke-emerald-400/60'
                    }
                    strokeWidth="1"
                    strokeDasharray="4 4"
                  />
                  <text
                    x={PAD_L + 4}
                    y={y - 3}
                    className={`text-[9px] font-medium ${
                      isRes
                        ? 'fill-rose-600 dark:fill-rose-400'
                        : 'fill-emerald-600 dark:fill-emerald-400'
                    }`}
                  >
                    {isRes ? 'RES' : 'SUP'} ₹{zone.price.toFixed(1)}
                  </text>
                </g>
              );
            })}

          {/* Candlesticks */}
          {viewCandles.map((c, i) => {
            const x = xAt(i);
            const isUp = c.close >= c.open;
            const yHigh = yPrice(c.high);
            const yLow = yPrice(c.low);
            const yTop = yPrice(Math.max(c.open, c.close));
            const yBot = yPrice(Math.min(c.open, c.close));
            const bodyH = Math.max(1.5, yBot - yTop);
            const colorClass = isUp
              ? 'fill-emerald-600 stroke-emerald-600 dark:fill-emerald-500 dark:stroke-emerald-500'
              : 'fill-rose-600 stroke-rose-600 dark:fill-rose-500 dark:stroke-rose-500';

            return (
              <g key={i}>
                <line x1={x} x2={x} y1={yHigh} y2={yLow} strokeWidth="1.2" className={colorClass} />
                <rect
                  x={x - candleW / 2}
                  y={yTop}
                  width={candleW}
                  height={bodyH}
                  rx="0.5"
                  className={colorClass}
                />
              </g>
            );
          })}

          {/* Technical Overlays */}
          {showEma50 && (
            <polyline
              fill="none"
              strokeWidth="1.4"
              className="stroke-slate-500 dark:stroke-slate-400"
              points={polyline(viewEma50, yPrice)}
            />
          )}
          {showEma20 && (
            <polyline
              fill="none"
              strokeWidth="1.5"
              className="stroke-blue-600 dark:stroke-blue-400"
              points={polyline(viewEma20, yPrice)}
            />
          )}
          {showVwap && (
            <polyline
              fill="none"
              strokeWidth="1.5"
              strokeDasharray="3 2"
              className="stroke-amber-600 dark:stroke-amber-400"
              points={polyline(viewVwap, yPrice)}
            />
          )}
          {showSupertrend &&
            viewST.map((val, i) => {
              if (i === 0) return null;
              const isBull = viewSTDir[i] === 'bull';
              return (
                <line
                  key={`st-${i}`}
                  x1={xAt(i - 1)}
                  y1={yPrice(viewST[i - 1])}
                  x2={xAt(i)}
                  y2={yPrice(val)}
                  strokeWidth="1.6"
                  className={isBull ? 'stroke-emerald-500' : 'stroke-rose-500'}
                />
              );
            })}

          {/* False Breakout Marker if visible in slice */}
          {falseBreakout.detected && relTrapIdx >= 0 && relTrapIdx < viewCandles.length && (
            <g>
              <circle
                cx={xAt(relTrapIdx)}
                cy={yPrice(viewCandles[relTrapIdx].high) - 10}
                r="4"
                className="fill-amber-500"
              />
              <text
                x={xAt(relTrapIdx)}
                y={yPrice(viewCandles[relTrapIdx].high) - 17}
                textAnchor="middle"
                className="fill-amber-600 dark:fill-amber-400 text-[9px] font-semibold"
              >
                Trap Risk
              </text>
            </g>
          )}

          {/* Section Dividers */}
          <line x1={PAD_L} x2={W - PAD_R} y1={VOL_TOP - 6} y2={VOL_TOP - 6} className="stroke-slate-200 dark:stroke-slate-800" />
          <text x={PAD_L} y={VOL_TOP + 6} className="fill-slate-400 text-[9px] font-medium">
            Volume (Buy/Sell Pressure)
          </text>

          {/* Volume Sub-pane */}
          {viewCandles.map((c, i) => {
            const h = (c.volume / maxVol) * (VOL_H - 10);
            const isBuyDom = c.buyVolume >= c.sellVolume;
            return (
              <rect
                key={`v-${i}`}
                x={xAt(i) - candleW / 2}
                y={VOL_TOP + VOL_H - h}
                width={candleW}
                height={Math.max(1, h)}
                className={
                  isBuyDom
                    ? 'fill-emerald-500/65 dark:fill-emerald-400/60'
                    : 'fill-rose-500/65 dark:fill-rose-400/60'
                }
              />
            );
          })}

          {/* RSI(14) Sub-pane */}
          <line x1={PAD_L} x2={W - PAD_R} y1={RSI_TOP - 6} y2={RSI_TOP - 6} className="stroke-slate-200 dark:stroke-slate-800" />
          <text x={PAD_L} y={RSI_TOP + 6} className="fill-slate-400 text-[9px] font-medium">
            RSI (14)
          </text>
          {[70, 30].map((lvl) => {
            const y = RSI_TOP + ((100 - lvl) / 100) * RSI_H;
            return (
              <g key={lvl}>
                <line
                  x1={PAD_L}
                  x2={W - PAD_R}
                  y1={y}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeDasharray="2 3"
                />
                <text x={W - PAD_R + 6} y={y + 3} className="fill-slate-400 text-[9px] font-mono">
                  {lvl}
                </text>
              </g>
            );
          })}
          <polyline
            fill="none"
            strokeWidth="1.4"
            className="stroke-indigo-600 dark:stroke-indigo-400"
            points={polyline(viewRsi, (v) => RSI_TOP + ((100 - v) / 100) * RSI_H)}
          />

          {/* MACD Sub-pane */}
          <line x1={PAD_L} x2={W - PAD_R} y1={MACD_TOP - 6} y2={MACD_TOP - 6} className="stroke-slate-200 dark:stroke-slate-800" />
          <text x={PAD_L} y={MACD_TOP + 6} className="fill-slate-400 text-[9px] font-medium">
            MACD (12, 26, 9)
          </text>
          <line
            x1={PAD_L}
            x2={W - PAD_R}
            y1={MACD_TOP + MACD_H / 2}
            y2={MACD_TOP + MACD_H / 2}
            className="stroke-slate-300 dark:stroke-slate-700"
          />
          {viewMacdHist.map((val, i) => {
            const zeroY = MACD_TOP + MACD_H / 2;
            const barH = (Math.abs(val) / macdAbsMax) * (MACD_H / 2 - 4);
            const y = val >= 0 ? zeroY - barH : zeroY;
            return (
              <rect
                key={`mh-${i}`}
                x={xAt(i) - candleW / 2}
                y={y}
                width={candleW}
                height={Math.max(1, barH)}
                className={val >= 0 ? 'fill-emerald-500/70' : 'fill-rose-500/70'}
              />
            );
          })}
          <polyline
            fill="none"
            strokeWidth="1.2"
            className="stroke-blue-600 dark:stroke-blue-400"
            points={polyline(
              viewMacdLine,
              (v) => MACD_TOP + MACD_H / 2 - (v / macdAbsMax) * (MACD_H / 2 - 4)
            )}
          />
          <polyline
            fill="none"
            strokeWidth="1.2"
            className="stroke-amber-500"
            points={polyline(
              viewMacdSig,
              (v) => MACD_TOP + MACD_H / 2 - (v / macdAbsMax) * (MACD_H / 2 - 4)
            )}
          />

          {/* Hover Crosshair */}
          {hoverIdx !== null && hoverIdx < viewCandles.length && (
            <line
              x1={xAt(hoverIdx)}
              x2={xAt(hoverIdx)}
              y1={8}
              y2={TOTAL_H - 14}
              className="stroke-slate-400/60 dark:stroke-slate-500/60"
              strokeDasharray="3 3"
            />
          )}

          {/* X-Axis Timestamps */}
          {viewCandles.map((c, i) => {
            if (i % 9 !== 0 && i !== viewCandles.length - 1) return null;
            return (
              <text
                key={`t-${i}`}
                x={xAt(i)}
                y={TOTAL_H - 2}
                textAnchor="middle"
                className="fill-slate-400 text-[9px] font-mono"
              >
                {c.timeLabel}
              </text>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
