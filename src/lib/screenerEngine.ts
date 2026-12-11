import type {
  BacktestConfig,
  BacktestResult,
  BacktestTrade,
  ComputedSeries,
  ScreenerDefinition,
  ScreenerOperand,
  ScreenerRule,
  StockUniverseItem,
} from '../types/market.ts';

function getOperandValue(
  stock: StockUniverseItem,
  series: ComputedSeries,
  operand: ScreenerOperand,
  index: number
): number {
  const c = series.candles[index];
  if (!c) return 0;

  switch (operand) {
    case 'close':
      return c.close;
    case 'open':
      return c.open;
    case 'high':
      return c.high;
    case 'low':
      return c.low;
    case 'rsi14':
      return series.rsi14[index] ?? 50;
    case 'macdLine':
      return series.macdLine[index] ?? 0;
    case 'macdSignal':
      return series.macdSignal[index] ?? 0;
    case 'macdHist':
      return series.macdHist[index] ?? 0;
    case 'ema20':
      return series.ema20[index] ?? c.close;
    case 'ema50':
      return series.ema50[index] ?? c.close;
    case 'vwap':
      return series.vwap[index] ?? c.close;
    case 'supertrend':
      return series.supertrend[index] ?? c.close;
    case 'volume':
      return c.volume;
    case 'avgVol20':
      return series.avgVol20[index] ?? c.volume;
    case 'relVol':
      return series.relVol[index] ?? 1;
    case 'gapPct':
      return stock.gapPct;
    case 'changePct':
      return ((c.close - stock.prevClose) / stock.prevClose) * 100;
  }
}

export function evaluateRuleAtBar(
  stock: StockUniverseItem,
  rule: ScreenerRule,
  barIndexFromEnd = 0
): boolean {
  const series = stock.series[rule.timeframe];
  if (!series || series.candles.length < 3) return false;
  const idx = series.candles.length - 1 - barIndexFromEnd;
  if (idx < 1) return false;

  const leftCurr = getOperandValue(stock, series, rule.left, idx);
  const leftPrev = getOperandValue(stock, series, rule.left, idx - 1);

  const mult = rule.rightMultiplier ?? 1;
  const rightCurr =
    rule.rightType === 'indicator' && rule.rightIndicator
      ? getOperandValue(stock, series, rule.rightIndicator, idx) * mult
      : rule.rightValue ?? 0;

  const rightPrev =
    rule.rightType === 'indicator' && rule.rightIndicator
      ? getOperandValue(stock, series, rule.rightIndicator, idx - 1) * mult
      : rule.rightValue ?? 0;

  switch (rule.operator) {
    case '>':
      return leftCurr > rightCurr;
    case '<':
      return leftCurr < rightCurr;
    case '>=':
      return leftCurr >= rightCurr;
    case '<=':
      return leftCurr <= rightCurr;
    case 'crosses_above':
      return leftPrev <= rightPrev && leftCurr > rightCurr;
    case 'crosses_below':
      return leftPrev >= rightPrev && leftCurr < rightCurr;
  }
}

export function runScreener(
  universe: StockUniverseItem[],
  screener: ScreenerDefinition,
  barIndexFromEnd = 0
): StockUniverseItem[] {
  const filteredByUniverse = universe.filter((s) =>
    s.indexMembership.includes(screener.universe)
  );

  if (screener.rules.length === 0) {
    return [...filteredByUniverse].sort((a, b) => b.momentumScore - a.momentumScore);
  }

  return filteredByUniverse
    .filter((stock) => {
      if (screener.matchMode === 'ALL') {
        return screener.rules.every((rule) =>
          evaluateRuleAtBar(stock, rule, barIndexFromEnd)
        );
      }
      return screener.rules.some((rule) =>
        evaluateRuleAtBar(stock, rule, barIndexFromEnd)
      );
    })
    .sort((a, b) => b.momentumScore - a.momentumScore);
}

export function runStrategyBacktest(
  universe: StockUniverseItem[],
  screener: ScreenerDefinition,
  config: BacktestConfig
): BacktestResult {
  const pool = universe.filter((s) => s.indexMembership.includes(config.universe));
  const trades: BacktestTrade[] = [];
  const tf = config.timeframe;
  const isBearish = screener.category === 'Bearish';

  for (const stock of pool) {
    const series = stock.series[tf];
    const candles = series.candles;
    if (candles.length < 35) continue;

    let cooldownUntil = 20;
    for (let i = 20; i < candles.length - 5; i++) {
      if (i < cooldownUntil) continue;
      const offsetFromEnd = candles.length - 1 - i;

      // Evaluate screener rules on the historical bar
      const triggered =
        screener.rules.length === 0
          ? false
          : screener.matchMode === 'ALL'
          ? screener.rules.every((r) =>
              evaluateRuleAtBar(stock, { ...r, timeframe: tf }, offsetFromEnd)
            )
          : screener.rules.some((r) =>
              evaluateRuleAtBar(stock, { ...r, timeframe: tf }, offsetFromEnd)
            );

      if (!triggered) continue;

      const entryRaw = candles[i].close;
      const slipMult = config.slippagePct / 100;
      const entryPrice = Number(
        (isBearish ? entryRaw * (1 - slipMult) : entryRaw * (1 + slipMult)).toFixed(2)
      );
      const qty = Math.max(1, Math.floor(config.capitalPerTrade / entryPrice));

      let stopPrice = isBearish
        ? entryPrice * (1 + config.stopLossPct / 100)
        : entryPrice * (1 - config.stopLossPct / 100);
      const targetPrice = isBearish
        ? entryPrice * (1 - config.targetPct / 100)
        : entryPrice * (1 + config.targetPct / 100);

      let exitPrice = candles[Math.min(candles.length - 1, i + 12)].close;
      let exitTime = candles[Math.min(candles.length - 1, i + 12)].timeLabel;
      let exitReason: BacktestTrade['exitReason'] = 'Session Close';
      let exitIdx = Math.min(candles.length - 1, i + 12);

      for (let j = i + 1; j <= Math.min(candles.length - 1, i + 12); j++) {
        const bar = candles[j];
        if (!isBearish) {
          if (config.trailingSl && bar.high > entryPrice * 1.006) {
            stopPrice = Math.max(stopPrice, bar.high * (1 - config.stopLossPct / 100));
          }
          if (bar.low <= stopPrice) {
            exitPrice = Number((stopPrice * (1 - slipMult)).toFixed(2));
            exitTime = bar.timeLabel;
            exitReason = config.trailingSl && stopPrice > entryPrice ? 'Trailing SL' : 'Stop-Loss';
            exitIdx = j;
            break;
          }
          if (bar.high >= targetPrice) {
            exitPrice = Number((targetPrice * (1 - slipMult)).toFixed(2));
            exitTime = bar.timeLabel;
            exitReason = 'Target Hit';
            exitIdx = j;
            break;
          }
        } else {
          if (config.trailingSl && bar.low < entryPrice * 0.994) {
            stopPrice = Math.min(stopPrice, bar.low * (1 + config.stopLossPct / 100));
          }
          if (bar.high >= stopPrice) {
            exitPrice = Number((stopPrice * (1 + slipMult)).toFixed(2));
            exitTime = bar.timeLabel;
            exitReason = config.trailingSl && stopPrice < entryPrice ? 'Trailing SL' : 'Stop-Loss';
            exitIdx = j;
            break;
          }
          if (bar.low <= targetPrice) {
            exitPrice = Number((targetPrice * (1 + slipMult)).toFixed(2));
            exitTime = bar.timeLabel;
            exitReason = 'Target Hit';
            exitIdx = j;
            break;
          }
        }
      }

      const grossPnl = isBearish
        ? (entryPrice - exitPrice) * qty
        : (exitPrice - entryPrice) * qty;
      const turnover = (entryPrice + exitPrice) * qty;
      const sttAndCharges = turnover * 0.00055;
      const costs = Number((config.brokeragePerOrder * 2 + sttAndCharges).toFixed(2));
      const netPnl = Number((grossPnl - costs).toFixed(2));
      const returnPct = Number(((netPnl / (entryPrice * qty)) * 100).toFixed(2));

      trades.push({
        id: `bt-${stock.symbol}-${i}`,
        symbol: stock.symbol,
        side: isBearish ? 'SHORT' : 'LONG',
        entryTime: candles[i].timeLabel,
        exitTime,
        entryPrice,
        exitPrice,
        qty,
        grossPnl: Number(grossPnl.toFixed(2)),
        costs,
        netPnl,
        returnPct,
        exitReason,
      });

      cooldownUntil = exitIdx + 4;
    }
  }

  trades.sort((a, b) => a.entryTime.localeCompare(b.entryTime));

  const wins = trades.filter((t) => t.netPnl > 0);
  const losses = trades.filter((t) => t.netPnl <= 0);
  const grossWin = wins.reduce((acc, t) => acc + t.netPnl, 0);
  const grossLoss = Math.abs(losses.reduce((acc, t) => acc + t.netPnl, 0));

  let equity = config.capitalPerTrade;
  let peak = equity;
  let maxDd = 0;
  const equityCurve = [{ step: 0, label: 'Start', equity: Math.round(equity) }];

  trades.forEach((t, idx) => {
    equity += t.netPnl;
    if (equity > peak) peak = equity;
    const dd = ((peak - equity) / peak) * 100;
    if (dd > maxDd) maxDd = dd;
    equityCurve.push({
      step: idx + 1,
      label: t.symbol,
      equity: Math.round(equity),
    });
  });

  const totalTrades = trades.length;
  const netPnl = Number(trades.reduce((acc, t) => acc + t.netPnl, 0).toFixed(2));
  const winRate = totalTrades > 0 ? Number(((wins.length / totalTrades) * 100).toFixed(1)) : 0;
  const profitFactor =
    grossLoss > 0 ? Number((grossWin / grossLoss).toFixed(2)) : grossWin > 0 ? 3.5 : 0;
  const expectancy = totalTrades > 0 ? Number((netPnl / totalTrades).toFixed(2)) : 0;
  const avgWinPct =
    wins.length > 0
      ? Number((wins.reduce((a, b) => a + b.returnPct, 0) / wins.length).toFixed(2))
      : 0;
  const avgLossPct =
    losses.length > 0
      ? Number((losses.reduce((a, b) => a + b.returnPct, 0) / losses.length).toFixed(2))
      : 0;

  return {
    totalTrades,
    winRate,
    profitFactor,
    maxDrawdownPct: Number(maxDd.toFixed(2)),
    expectancy,
    netPnl,
    totalReturnPct: Number(((netPnl / config.capitalPerTrade) * 100).toFixed(2)),
    avgWinPct,
    avgLossPct,
    equityCurve,
    trades,
  };
}
