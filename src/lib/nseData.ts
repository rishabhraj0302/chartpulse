import type {
  Candle,
  ComputedSeries,
  EarningsNewsItem,
  MarketplaceStrategy,
  OptionChainData,
  OptionContract,
  ScreenerDefinition,
  Sector,
  SectorMetric,
  SmartAlert,
  StockUniverseItem,
  Timeframe,
  TimeframeSignal,
} from '../types/market.ts';
import {
  analyzeVolumeIntelligence,
  calcBreakoutProbability,
  computeSeries,
  detectFalseBreakout,
  detectSupportResistance,
} from './indicators.ts';

interface StockSeed {
  symbol: string;
  name: string;
  sector: Sector;
  basePrice: number;
  nifty50: boolean;
  lotSize: number;
  marketCapCr: number;
  beta: number;
  profile:
    | 'macd_mtf_breakout'
    | 'vwap_surge'
    | 'rsi_reversal'
    | 'false_breakout'
    | 'bearish_breakdown'
    | 'gap_momentum'
    | 'steady_uptrend'
    | 'range_bound';
  gapPct: number;
}

const STOCK_SEEDS: StockSeed[] = [
  { symbol: 'TRENT', name: 'Trent Ltd', sector: 'FMCG & Retail', basePrice: 6420, nifty50: true, lotSize: 100, marketCapCr: 228400, beta: 1.28, profile: 'macd_mtf_breakout', gapPct: 1.45 },
  { symbol: 'BEL', name: 'Bharat Electronics Ltd', sector: 'Defence & Capital', basePrice: 312.5, nifty50: true, lotSize: 1425, marketCapCr: 228300, beta: 1.34, profile: 'macd_mtf_breakout', gapPct: 1.12 },
  { symbol: 'HAL', name: 'Hindustan Aeronautics Ltd', sector: 'Defence & Capital', basePrice: 4480, nifty50: false, lotSize: 150, marketCapCr: 299600, beta: 1.38, profile: 'vwap_surge', gapPct: 1.84 },
  { symbol: 'TATAMOTORS', name: 'Tata Motors Ltd', sector: 'Automobiles', basePrice: 892.4, nifty50: true, lotSize: 550, marketCapCr: 328400, beta: 1.31, profile: 'macd_mtf_breakout', gapPct: 0.92 },
  { symbol: 'SBIN', name: 'State Bank of India', sector: 'Banking & Finance', basePrice: 846.2, nifty50: true, lotSize: 750, marketCapCr: 755100, beta: 1.18, profile: 'vwap_surge', gapPct: 0.68 },
  { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd', sector: 'Banking & Finance', basePrice: 1318.5, nifty50: true, lotSize: 700, marketCapCr: 928400, beta: 1.05, profile: 'steady_uptrend', gapPct: 0.54 },
  { symbol: 'RELIANCE', name: 'Reliance Industries Ltd', sector: 'Energy & Oil', basePrice: 1294.0, nifty50: true, lotSize: 500, marketCapCr: 1751200, beta: 1.09, profile: 'vwap_surge', gapPct: 0.42 },
  { symbol: 'BHARTIARTL', name: 'Bharti Airtel Ltd', sector: 'Telecom & Digital', basePrice: 1642.8, nifty50: true, lotSize: 475, marketCapCr: 935800, beta: 0.92, profile: 'steady_uptrend', gapPct: 0.78 },
  { symbol: 'M&M', name: 'Mahindra & Mahindra Ltd', sector: 'Automobiles', basePrice: 3045.0, nifty50: true, lotSize: 175, marketCapCr: 378600, beta: 1.14, profile: 'gap_momentum', gapPct: 2.18 },
  { symbol: 'ZOMATO', name: 'Eternal (Zomato) Ltd', sector: 'Telecom & Digital', basePrice: 268.4, nifty50: false, lotSize: 2000, marketCapCr: 236800, beta: 1.52, profile: 'macd_mtf_breakout', gapPct: 1.95 },
  { symbol: 'LT', name: 'Larsen & Toubro Ltd', sector: 'Defence & Capital', basePrice: 3684.0, nifty50: true, lotSize: 150, marketCapCr: 506400, beta: 1.11, profile: 'steady_uptrend', gapPct: 0.61 },
  { symbol: 'INFY', name: 'Infosys Ltd', sector: 'IT Services', basePrice: 1894.5, nifty50: true, lotSize: 400, marketCapCr: 786400, beta: 0.88, profile: 'rsi_reversal', gapPct: -0.35 },
  { symbol: 'TCS', name: 'Tata Consultancy Services', sector: 'IT Services', basePrice: 4165.0, nifty50: true, lotSize: 175, marketCapCr: 1506900, beta: 0.76, profile: 'range_bound', gapPct: 0.14 },
  { symbol: 'HCLTECH', name: 'HCL Technologies Ltd', sector: 'IT Services', basePrice: 1842.0, nifty50: true, lotSize: 350, marketCapCr: 499800, beta: 0.91, profile: 'gap_momentum', gapPct: 1.62 },
  { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd', sector: 'Banking & Finance', basePrice: 1742.6, nifty50: true, lotSize: 550, marketCapCr: 1326400, beta: 0.96, profile: 'rsi_reversal', gapPct: -0.22 },
  { symbol: 'AXISBANK', name: 'Axis Bank Ltd', sector: 'Banking & Finance', basePrice: 1174.2, nifty50: true, lotSize: 625, marketCapCr: 363200, beta: 1.19, profile: 'false_breakout', gapPct: 0.85 },
  { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank', sector: 'Banking & Finance', basePrice: 1788.0, nifty50: true, lotSize: 400, marketCapCr: 355400, beta: 0.94, profile: 'range_bound', gapPct: -0.18 },
  { symbol: 'BAJFINANCE', name: 'Bajaj Finance Ltd', sector: 'Banking & Finance', basePrice: 6940.0, nifty50: true, lotSize: 125, marketCapCr: 429600, beta: 1.24, profile: 'false_breakout', gapPct: 1.05 },
  { symbol: 'SUNPHARMA', name: 'Sun Pharmaceutical Ind', sector: 'Pharma', basePrice: 1862.4, nifty50: true, lotSize: 350, marketCapCr: 446800, beta: 0.68, profile: 'steady_uptrend', gapPct: 0.44 },
  { symbol: 'CIPLA', name: 'Cipla Ltd', sector: 'Pharma', basePrice: 1534.0, nifty50: true, lotSize: 325, marketCapCr: 123900, beta: 0.64, profile: 'rsi_reversal', gapPct: -0.41 },
  { symbol: 'DRREDDY', name: "Dr. Reddy's Laboratories", sector: 'Pharma', basePrice: 1264.5, nifty50: true, lotSize: 625, marketCapCr: 105500, beta: 0.69, profile: 'range_bound', gapPct: 0.12 },
  { symbol: 'TATASTEEL', name: 'Tata Steel Ltd', sector: 'Metals & Mining', basePrice: 148.6, nifty50: true, lotSize: 5500, marketCapCr: 185400, beta: 1.42, profile: 'bearish_breakdown', gapPct: -1.32 },
  { symbol: 'HINDALCO', name: 'Hindalco Industries Ltd', sector: 'Metals & Mining', basePrice: 658.4, nifty50: true, lotSize: 1400, marketCapCr: 147900, beta: 1.36, profile: 'bearish_breakdown', gapPct: -1.14 },
  { symbol: 'JSWSTEEL', name: 'JSW Steel Ltd', sector: 'Metals & Mining', basePrice: 964.2, nifty50: true, lotSize: 675, marketCapCr: 235800, beta: 1.29, profile: 'false_breakout', gapPct: 0.56 },
  { symbol: 'NTPC', name: 'NTPC Ltd', sector: 'Energy & Oil', basePrice: 392.8, nifty50: true, lotSize: 1500, marketCapCr: 380800, beta: 1.02, profile: 'vwap_surge', gapPct: 0.74 },
  { symbol: 'POWERGRID', name: 'Power Grid Corp', sector: 'Energy & Oil', basePrice: 326.4, nifty50: true, lotSize: 1800, marketCapCr: 303500, beta: 0.89, profile: 'steady_uptrend', gapPct: 0.31 },
  { symbol: 'ONGC', name: 'Oil & Natural Gas Corp', sector: 'Energy & Oil', basePrice: 264.8, nifty50: true, lotSize: 1925, marketCapCr: 333100, beta: 1.15, profile: 'bearish_breakdown', gapPct: -0.95 },
  { symbol: 'MARUTI', name: 'Maruti Suzuki India Ltd', sector: 'Automobiles', basePrice: 11840.0, nifty50: true, lotSize: 50, marketCapCr: 372200, beta: 0.91, profile: 'gap_momentum', gapPct: 1.48 },
  { symbol: 'BAJAJ-AUTO', name: 'Bajaj Auto Ltd', sector: 'Automobiles', basePrice: 9620.0, nifty50: true, lotSize: 75, marketCapCr: 268600, beta: 0.87, profile: 'range_bound', gapPct: -0.25 },
  { symbol: 'ITC', name: 'ITC Ltd', sector: 'FMCG & Retail', basePrice: 482.5, nifty50: true, lotSize: 1600, marketCapCr: 603400, beta: 0.62, profile: 'range_bound', gapPct: 0.19 },
  { symbol: 'TITAN', name: 'Titan Company Ltd', sector: 'FMCG & Retail', basePrice: 3348.0, nifty50: true, lotSize: 175, marketCapCr: 297200, beta: 0.98, profile: 'rsi_reversal', gapPct: -0.48 },
  { symbol: 'ADANIENT', name: 'Adani Enterprises Ltd', sector: 'Defence & Capital', basePrice: 2542.0, nifty50: true, lotSize: 300, marketCapCr: 293400, beta: 1.72, profile: 'false_breakout', gapPct: 1.76 },
  { symbol: 'INDIGO', name: 'InterGlobe Aviation', sector: 'Telecom & Digital', basePrice: 4412.0, nifty50: false, lotSize: 150, marketCapCr: 170400, beta: 1.16, profile: 'macd_mtf_breakout', gapPct: 1.38 },
  { symbol: 'DLF', name: 'DLF Ltd', sector: 'Defence & Capital', basePrice: 842.6, nifty50: false, lotSize: 825, marketCapCr: 208500, beta: 1.44, profile: 'vwap_surge', gapPct: 1.18 },
  { symbol: 'WIPRO', name: 'Wipro Ltd', sector: 'IT Services', basePrice: 584.2, nifty50: true, lotSize: 1500, marketCapCr: 305400, beta: 0.93, profile: 'bearish_breakdown', gapPct: -0.82 },
  { symbol: 'COALINDIA', name: 'Coal India Ltd', sector: 'Metals & Mining', basePrice: 438.5, nifty50: true, lotSize: 1050, marketCapCr: 270200, beta: 1.04, profile: 'steady_uptrend', gapPct: 0.51 },
];

// Deterministic PRNG so data is consistent across server/client renders
function mulberry32(seed: number): () => number {
  let a = seed;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSymbol(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function formatTimeLabel(tf: Timeframe, index: number, total: number): string {
  const baseMinutes = 9 * 60 + 15; // 09:15 IST market open
  const stepMinutes =
    tf === '2m' ? 2 : tf === '5m' ? 5 : tf === '15m' ? 15 : tf === '1h' ? 60 : 1440;
  if (tf === '1D') {
    const d = new Date(2026, 11, 11);
    d.setDate(d.getDate() - (total - 1 - index));
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  }
  const minsFromOpen = Math.max(0, 375 - (total - 1 - index) * stepMinutes);
  const clamped = minsFromOpen % 375;
  const totalMins = baseMinutes + clamped;
  const hh = Math.floor(totalMins / 60)
    .toString()
    .padStart(2, '0');
  const mm = (totalMins % 60).toString().padStart(2, '0');
  return `${hh}:${mm}`;
}

function generateCandlesForProfile(
  seed: StockSeed,
  tf: Timeframe,
  count = 80
): Candle[] {
  const rng = mulberry32(hashSymbol(seed.symbol + '_' + tf));
  const candles: Candle[] = [];
  const volScale =
    tf === '2m' ? 0.0018 : tf === '5m' ? 0.0026 : tf === '15m' ? 0.0042 : tf === '1h' ? 0.0075 : 0.014;
  const baseVol = Math.max(18000, Math.round((seed.marketCapCr / seed.basePrice) * 18));

  let price = seed.basePrice * (1 - 0.018 * (tf === '1D' ? 2.5 : 1));
  const now = Date.now();

  for (let i = 0; i < count; i++) {
    const progress = i / (count - 1);
    let drift = 0;
    let volMult = 0.8 + rng() * 0.55;
    let upperWickBoost = 0;
    let buyBias = 0.52;

    switch (seed.profile) {
      case 'macd_mtf_breakout':
        // Pullback / consolidation first 65%, then crisp MACD crossover + rising histogram + volume surge
        if (progress < 0.65) {
          drift = -0.0003 + Math.sin(i * 0.35) * 0.0007;
          buyBias = 0.48;
        } else {
          drift = 0.0018 + (progress - 0.65) * 0.003;
          volMult = i >= count - 6 ? 1.85 + rng() * 0.9 : 1.3 + rng() * 0.4;
          buyBias = 0.68;
        }
        break;

      case 'vwap_surge':
        drift = progress < 0.4 ? -0.0004 : 0.0015;
        volMult = i >= count - 5 ? 2.1 + rng() * 0.8 : 0.95 + rng() * 0.4;
        buyBias = progress > 0.4 ? 0.66 : 0.45;
        break;

      case 'rsi_reversal':
        // Oversold sell-off then sharp bounce in last 8 bars
        if (progress < 0.82) {
          drift = -0.0011;
          buyBias = 0.38;
        } else {
          drift = 0.0028;
          volMult = 1.65 + rng() * 0.6;
          buyBias = 0.71;
        }
        break;

      case 'false_breakout':
        // Rallies strongly to bar n-3, spikes above resistance on low volume with giant upper wick, then rejects
        if (progress < 0.85) {
          drift = 0.0008;
          buyBias = 0.55;
        } else if (i === count - 3 || i === count - 2) {
          drift = 0.0002;
          upperWickBoost = 0.011;
          volMult = 0.72; // weak volume breakout trap
          buyBias = 0.41;
        } else {
          drift = -0.0028;
          volMult = 1.35;
          buyBias = 0.31;
        }
        break;

      case 'bearish_breakdown':
        drift = progress < 0.5 ? -0.0003 : -0.0019;
        volMult = i >= count - 6 ? 1.7 + rng() * 0.6 : 1.0 + rng() * 0.35;
        buyBias = 0.32;
        break;

      case 'gap_momentum':
        drift = progress < 0.3 ? 0.0016 : 0.0011;
        volMult = i >= count - 8 ? 1.55 + rng() * 0.6 : 1.1 + rng() * 0.35;
        buyBias = 0.63;
        break;

      case 'steady_uptrend':
        drift = 0.0008 + Math.sin(i * 0.25) * 0.0004;
        volMult = 1.0 + rng() * 0.45;
        buyBias = 0.59;
        break;

      case 'range_bound':
      default:
        drift = Math.sin(i * 0.4) * 0.0009;
        volMult = 0.75 + rng() * 0.45;
        buyBias = 0.5;
        break;
    }

    const noise = (rng() - 0.49) * volScale;
    const open = Number(price.toFixed(2));
    const closeRaw = open * (1 + drift + noise);
    const close = Number(Math.max(10, closeRaw).toFixed(2));
    const bodyHigh = Math.max(open, close);
    const bodyLow = Math.min(open, close);
    const high = Number(
      (bodyHigh * (1 + rng() * volScale * 0.65 + upperWickBoost)).toFixed(2)
    );
    const low = Number((bodyLow * (1 - rng() * volScale * 0.6)).toFixed(2));

    const volume = Math.round(baseVol * volMult * (tf === '1D' ? 14 : tf === '1h' ? 4 : 1));
    const buyPct = Math.min(0.85, Math.max(0.18, buyBias + (close >= open ? 0.07 : -0.07)));
    const buyVolume = Math.round(volume * buyPct);
    const sellVolume = volume - buyVolume;

    candles.push({
      timestamp: now - (count - 1 - i) * 300_000,
      timeLabel: formatTimeLabel(tf, i, count),
      open,
      high,
      low,
      close,
      volume,
      buyVolume,
      sellVolume,
    });

    price = close;
  }

  return candles;
}

function buildTimeframeSignal(tf: Timeframe, s: ComputedSeries): TimeframeSignal {
  const n = s.candles.length - 1;
  const close = s.candles[n].close;
  const rsi = s.rsi14[n];
  const macdHist = s.macdHist[n];
  const aboveVwap = close >= s.vwap[n];
  const aboveEma20 = close >= s.ema20[n];
  const macdBull = s.macdLine[n] > s.macdSignal[n];

  let score = 0;
  if (aboveEma20) score++;
  if (aboveVwap) score++;
  if (macdBull) score++;
  if (rsi >= 52) score++;

  const trend: TimeframeSignal['trend'] =
    score >= 3 ? 'Bullish' : score <= 1 ? 'Bearish' : 'Neutral';

  return {
    timeframe: tf,
    trend,
    rsi,
    macdHist,
    aboveVwap,
    aboveEma20,
  };
}

function computeMomentumScore(
  seed: StockSeed,
  s5: ComputedSeries,
  mtf: Record<Timeframe, TimeframeSignal>
): number {
  const n = s5.candles.length - 1;
  const close = s5.candles[n].close;
  const prev = s5.candles[Math.max(0, n - 5)].close;
  const rv = s5.relVol[n] ?? 1;
  const rsi = s5.rsi14[n];
  const hist = s5.macdHist[n];
  const prevHist = s5.macdHist[Math.max(0, n - 1)];
  const vwap = s5.vwap[n];

  let score = 38;
  // Relative volume contribution (0-20)
  score += Math.min(20, Math.max(0, (rv - 0.8) * 14));
  // RSI sweet spot (0-14)
  if (rsi >= 54 && rsi <= 76) score += 14;
  else if (rsi >= 45 && rsi < 54) score += 8;
  else if (rsi > 76) score += 9;
  else score += 3;
  // MACD momentum & rising histogram (0-14)
  if (s5.macdLine[n] > s5.macdSignal[n]) score += 8;
  if (hist > prevHist && hist > 0) score += 6;
  // VWAP position (0-8)
  if (close > vwap) score += 8;
  // Price action (0-8)
  const paPct = ((close - prev) / prev) * 100;
  score += Math.min(8, Math.max(-6, paPct * 4));
  // Multi-TF alignment bonus (-10 to +12)
  const bullTfs = (['2m', '5m', '15m', '1h'] as Timeframe[]).filter(
    (tf) => mtf[tf].trend === 'Bullish'
  ).length;
  score += bullTfs * 3 - 3;

  if (seed.profile === 'false_breakout') score = Math.min(score, 54);
  return Math.round(Math.min(98, Math.max(12, score)));
}

let cachedUniverse: StockUniverseItem[] | null = null;

export function getNifty200Universe(): StockUniverseItem[] {
  if (cachedUniverse) return cachedUniverse;

  const tfs: Timeframe[] = ['2m', '5m', '15m', '1h', '1D'];
  cachedUniverse = STOCK_SEEDS.map((seed) => {
    const series = {} as Record<Timeframe, ComputedSeries>;
    const mtfSync = {} as Record<Timeframe, TimeframeSignal>;

    for (const tf of tfs) {
      const candles = generateCandlesForProfile(seed, tf, 80);
      series[tf] = computeSeries(candles);
      mtfSync[tf] = buildTimeframeSignal(tf, series[tf]);
    }

    const s5 = series['5m'];
    const s15 = series['15m'];
    const lastClose = s5.candles[s5.candles.length - 1].close;
    const prevClose = Number((lastClose / (1 + seed.gapPct / 100 + 0.004)).toFixed(2));
    const supportResistance = detectSupportResistance(s15.candles);
    const breakoutStats = calcBreakoutProbability(s5);
    const falseBreakout = detectFalseBreakout(s5, supportResistance);
    const volumeIntel = analyzeVolumeIntelligence(s5);
    const momentumScore = computeMomentumScore(seed, s5, mtfSync);

    const bullCount = (['2m', '5m', '15m', '1h'] as Timeframe[]).filter(
      (tf) => mtfSync[tf].trend === 'Bullish'
    ).length;
    const bearCount = (['2m', '5m', '15m', '1h'] as Timeframe[]).filter(
      (tf) => mtfSync[tf].trend === 'Bearish'
    ).length;

    const mtfAlignment: StockUniverseItem['mtfAlignment'] =
      bullCount === 4
        ? 'All Bullish'
        : bearCount === 4
        ? 'All Bearish'
        : bullCount >= 3
        ? 'Bullish Bias'
        : bearCount >= 3
        ? 'Bearish Bias'
        : 'Mixed';

    const outlook: StockUniverseItem['outlook'] =
      momentumScore >= 65 && bullCount >= 3
        ? 'Bullish'
        : momentumScore <= 38 || bearCount >= 3
        ? 'Bearish'
        : 'Neutral';

    const changePct = ((lastClose - prevClose) / prevClose) * 100;
    const niftyBenchmarkPct = 0.42;

    return {
      symbol: seed.symbol,
      name: seed.name,
      sector: seed.sector,
      indexMembership: seed.nifty50 ? ['NIFTY 50', 'NIFTY 200', 'F&O'] : ['NIFTY 200', 'F&O'],
      lotSize: seed.lotSize,
      marketCapCr: seed.marketCapCr,
      beta: seed.beta,
      prevClose,
      gapPct: seed.gapPct,
      series,
      supportResistance,
      breakoutStats,
      falseBreakout,
      volumeIntel,
      mtfSync,
      mtfAlignment,
      momentumScore,
      outlook,
      relativeStrengthVsNifty: Number((changePct - niftyBenchmarkPct).toFixed(2)),
    };
  });

  return cachedUniverse;
}

// Standard Normal CDF approximation for Black-Scholes Greeks
function normCDF(x: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.sqrt(2.0);
  const t = 1.0 / (1.0 + p * absX);
  const y = 1.0 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-absX * absX);
  return 0.5 * (1.0 + sign * y);
}

function normPDF(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

function blackScholesGreeks(
  spot: number,
  strike: number,
  timeYears: number,
  vol: number,
  rate: number,
  isCall: boolean
) {
  const sqrtT = Math.sqrt(timeYears);
  const d1 = (Math.log(spot / strike) + (rate + 0.5 * vol * vol) * timeYears) / (vol * sqrtT);
  const d2 = d1 - vol * sqrtT;
  const nd1 = normCDF(d1);
  const nd2 = normCDF(d2);

  const price = isCall
    ? spot * nd1 - strike * Math.exp(-rate * timeYears) * nd2
    : strike * Math.exp(-rate * timeYears) * normCDF(-d2) - spot * normCDF(-d1);

  const delta = isCall ? nd1 : nd1 - 1;
  const gamma = normPDF(d1) / (spot * vol * sqrtT);
  const theta =
    (-(spot * normPDF(d1) * vol) / (2 * sqrtT) -
      (isCall ? 1 : -1) * rate * strike * Math.exp(-rate * timeYears) * (isCall ? nd2 : normCDF(-d2))) /
    365;
  const vega = (spot * normPDF(d1) * sqrtT) / 100;

  return {
    ltp: Number(Math.max(1.2, price).toFixed(2)),
    delta: Number(delta.toFixed(3)),
    gamma: Number(gamma.toFixed(4)),
    theta: Number(theta.toFixed(2)),
    vega: Number(vega.toFixed(2)),
  };
}

export function generateOptionChain(underlying: string): OptionChainData {
  const universe = getNifty200Universe();
  let spot = 24485.4;
  let step = 50;
  let baseIV = 13.8;

  if (underlying === 'BANKNIFTY') {
    spot = 52640.0;
    step = 100;
    baseIV = 15.6;
  } else if (underlying !== 'NIFTY') {
    const stock = universe.find((s) => s.symbol === underlying);
    if (stock) {
      const s5 = stock.series['5m'];
      spot = s5.candles[s5.candles.length - 1].close;
      step = spot > 4000 ? 50 : spot > 1500 ? 20 : spot > 500 ? 10 : 5;
      baseIV = 22.5;
    }
  }

  const atmStrike = Math.round(spot / step) * step;
  const timeYears = 5 / 365; // 5 DTE weekly expiry
  const rate = 0.068;
  const rng = mulberry32(hashSymbol('OPT_' + underlying));

  const contracts: OptionContract[] = [];
  let totalCeOi = 0;
  let totalPeOi = 0;
  let totalCeOiChange = 0;
  let totalPeOiChange = 0;

  for (let offset = -6; offset <= 6; offset++) {
    const strike = atmStrike + offset * step;
    const isATM = offset === 0;
    const moneyness = Math.abs(strike - spot) / spot;

    const ceIV = Number((baseIV + moneyness * 42 + (offset < 0 ? 1.2 : 0.4) + rng() * 1.1).toFixed(2));
    const peIV = Number((baseIV + moneyness * 48 + (offset > 0 ? 0.5 : 1.8) + rng() * 1.1).toFixed(2));

    const ceGreeks = blackScholesGreeks(spot, strike, timeYears, ceIV / 100, rate, true);
    const peGreeks = blackScholesGreeks(spot, strike, timeYears, peIV / 100, rate, false);

    // Higher OI at round strikes and OTM walls
    const roundBoost = strike % (step * 2) === 0 ? 1.45 : 1.0;
    const ceOi = Math.round((1800000 + rng() * 2400000) * roundBoost * (offset >= 0 ? 1.35 : 0.6));
    const peOi = Math.round((2100000 + rng() * 2600000) * roundBoost * (offset <= 0 ? 1.35 : 0.6));

    const ceOiChange = Math.round(ceOi * ((offset >= 2 ? 0.14 : -0.06) + (rng() - 0.45) * 0.18));
    const peOiChange = Math.round(peOi * ((offset <= 0 ? 0.21 : -0.04) + (rng() - 0.35) * 0.2));

    const ceVol = Math.round(ceOi * (0.45 + rng() * 0.85) * (Math.abs(offset) <= 2 ? 1.6 : 0.7));
    const peVol = Math.round(peOi * (0.48 + rng() * 0.85) * (Math.abs(offset) <= 2 ? 1.6 : 0.7));

    totalCeOi += ceOi;
    totalPeOi += peOi;
    totalCeOiChange += ceOiChange;
    totalPeOiChange += peOiChange;

    const ceLiq = Math.min(99, Math.max(42, Math.round(96 - Math.abs(offset) * 7 + rng() * 5)));
    const peLiq = Math.min(99, Math.max(42, Math.round(96 - Math.abs(offset) * 7 + rng() * 5)));

    const ceChgPct = Number((12 - offset * 2.5 + (rng() - 0.4) * 14).toFixed(1));
    const peChgPct = Number((-8 + offset * 2.2 + (rng() - 0.5) * 12).toFixed(1));

    contracts.push({
      strike,
      isATM,
      ce: {
        ...ceGreeks,
        changePct: ceChgPct,
        oi: ceOi,
        oiChange: ceOiChange,
        volume: ceVol,
        iv: ceIV,
        liquidityScore: ceLiq,
        momentumTag:
          isATM ? 'ATM Balanced' : offset === 1 && ceChgPct > 12 ? 'High Gamma Surge' : offset === -1 ? 'ITM High Delta' : null,
      },
      pe: {
        ...peGreeks,
        changePct: peChgPct,
        oi: peOi,
        oiChange: peOiChange,
        volume: peVol,
        iv: peIV,
        liquidityScore: peLiq,
        momentumTag:
          isATM ? 'ATM Liquid' : offset === -1 && peChgPct > 8 ? 'OTM Hedge Spike' : offset === 1 ? 'ITM High Delta' : null,
      },
    });
  }

  const pcr = Number((totalPeOi / Math.max(1, totalCeOi)).toFixed(2));
  // Max pain approximation: strike minimizing combined OI distance
  let minPainScore = Infinity;
  let maxPain = atmStrike;
  for (const c of contracts) {
    const pain = contracts.reduce(
      (acc, row) =>
        acc +
        (row.strike < c.strike ? (c.strike - row.strike) * row.ce.oi : 0) +
        (row.strike > c.strike ? (row.strike - c.strike) * row.pe.oi : 0),
      0
    );
    if (pain < minPainScore) {
      minPainScore = pain;
      maxPain = c.strike;
    }
  }

  const atmRow = contracts.find((c) => c.isATM) ?? contracts[6];
  const ceMomentumScore = Math.min(95, Math.max(25, Math.round(64 + (pcr - 1) * 35)));
  const peMomentumScore = Math.min(95, Math.max(25, 100 - ceMomentumScore + 12));

  return {
    underlying,
    spotPrice: spot,
    expiry: '18 Dec 2026',
    pcr,
    maxPain,
    atmIV: Number(((atmRow.ce.iv + atmRow.pe.iv) / 2).toFixed(2)),
    totalCeOiChange,
    totalPeOiChange,
    ceMomentumScore,
    peMomentumScore,
    contracts,
  };
}

export const PRESET_SCREENERS: ScreenerDefinition[] = [
  {
    id: 'scr-macd-mtf',
    name: 'Multi-TF MACD Bullish Crossover + Volume',
    description:
      'Nifty 200 stocks with MACD above Signal on 2m, confirmed bullish on 5m & 15m charts, with relative volume above average.',
    category: 'Multi-TF',
    universe: 'NIFTY 200',
    matchMode: 'ALL',
    rules: [
      { id: 'r1', timeframe: '2m', left: 'macdLine', operator: '>', rightType: 'indicator', rightIndicator: 'macdSignal', rightMultiplier: 1 },
      { id: 'r2', timeframe: '5m', left: 'macdLine', operator: '>', rightType: 'indicator', rightIndicator: 'macdSignal', rightMultiplier: 1 },
      { id: 'r3', timeframe: '15m', left: 'macdHist', operator: '>', rightType: 'number', rightValue: 0 },
      { id: 'r4', timeframe: '5m', left: 'relVol', operator: '>', rightType: 'number', rightValue: 1.15 },
    ],
  },
  {
    id: 'scr-15m-breakout',
    name: '15-Minute VWAP Breakout with Volume Surge',
    description:
      'Classic Chartink intraday momentum scan: price above VWAP and EMA 20 on 15m with 1.4x+ volume spike and RSI > 58.',
    category: 'Intraday',
    universe: 'NIFTY 200',
    matchMode: 'ALL',
    rules: [
      { id: 'r1', timeframe: '15m', left: 'close', operator: '>', rightType: 'indicator', rightIndicator: 'vwap', rightMultiplier: 1 },
      { id: 'r2', timeframe: '15m', left: 'close', operator: '>', rightType: 'indicator', rightIndicator: 'ema20', rightMultiplier: 1 },
      { id: 'r3', timeframe: '5m', left: 'relVol', operator: '>=', rightType: 'number', rightValue: 1.4 },
      { id: 'r4', timeframe: '15m', left: 'rsi14', operator: '>', rightType: 'number', rightValue: 58 },
    ],
  },
  {
    id: 'scr-rsi-bounce',
    name: 'Short-Term RSI Reversal & Demand Bounce',
    description:
      'Stocks turning upward from intraday oversold zones with 2m MACD turning positive and price reclaiming EMA 20.',
    category: 'Bullish',
    universe: 'NIFTY 50',
    matchMode: 'ALL',
    rules: [
      { id: 'r1', timeframe: '15m', left: 'rsi14', operator: '<', rightType: 'number', rightValue: 52 },
      { id: 'r2', timeframe: '2m', left: 'close', operator: '>', rightType: 'indicator', rightIndicator: 'ema20', rightMultiplier: 1 },
      { id: 'r3', timeframe: '5m', left: 'relVol', operator: '>', rightType: 'number', rightValue: 1.1 },
    ],
  },
  {
    id: 'scr-bearish-breakdown',
    name: 'Intraday Bearish Breakdown (PE Candidates)',
    description:
      'Weak F&O stocks trading below VWAP and SuperTrend across 5m and 15m charts with selling volume pressure.',
    category: 'Bearish',
    universe: 'F&O',
    matchMode: 'ALL',
    rules: [
      { id: 'r1', timeframe: '5m', left: 'close', operator: '<', rightType: 'indicator', rightIndicator: 'vwap', rightMultiplier: 1 },
      { id: 'r2', timeframe: '15m', left: 'close', operator: '<', rightType: 'indicator', rightIndicator: 'supertrend', rightMultiplier: 1 },
      { id: 'r3', timeframe: '5m', left: 'rsi14', operator: '<', rightType: 'number', rightValue: 45 },
    ],
  },
  {
    id: 'scr-gap-up',
    name: 'Gap-Up Institutional Continuation',
    description:
      'Stocks opening > 0.8% gap up and holding above VWAP on 5m & 15m charts with strong relative volume.',
    category: 'Volume',
    universe: 'NIFTY 200',
    matchMode: 'ALL',
    rules: [
      { id: 'r1', timeframe: '5m', left: 'gapPct', operator: '>', rightType: 'number', rightValue: 0.8 },
      { id: 'r2', timeframe: '5m', left: 'close', operator: '>', rightType: 'indicator', rightIndicator: 'vwap', rightMultiplier: 1 },
      { id: 'r3', timeframe: '15m', left: 'relVol', operator: '>', rightType: 'number', rightValue: 1.1 },
    ],
  },
];

export const INITIAL_SMART_ALERTS: SmartAlert[] = [
  {
    id: 'alt-1',
    symbol: 'TRENT',
    title: 'Synchronized 4-Timeframe Bullish Breakout',
    summary:
      'Grouped 6 raw signals: 2m/5m/15m MACD crossover aligned with 2.1x volume spike above ₹6,385 supply zone.',
    severity: 'High',
    groupedSignals: ['2m MACD Cross', '5m VWAP Reclaim', '15m SuperTrend Bull', '2.1x Rel Volume'],
    timeLabel: '10:42 IST',
    setupType: 'Multi-TF Sync',
    acknowledged: false,
  },
  {
    id: 'alt-2',
    symbol: 'AXISBANK',
    title: 'False Breakout Trap Warning',
    summary:
      'Upper wick rejection above ₹1,182 resistance on 0.72x below-average volume. Avoid chasing CE entries.',
    severity: 'High',
    groupedSignals: ['Wick Rejection 46%', 'Low Volume 0.72x', 'Closed Below Resistance'],
    timeLabel: '10:36 IST',
    setupType: 'False Breakout Warning',
    acknowledged: false,
  },
  {
    id: 'alt-3',
    symbol: 'BEL',
    title: 'Institutional VWAP Accumulation Surge',
    summary:
      '68% buy-side volume pressure sustained over 5 consecutive 5m bars with rising MACD histogram.',
    severity: 'Medium',
    groupedSignals: ['Buy Pressure 68%', '1.9x Rel Volume', '5m/15m EMA20 Support'],
    timeLabel: '10:18 IST',
    setupType: 'Volume Surge',
    acknowledged: false,
  },
  {
    id: 'alt-4',
    symbol: 'TATASTEEL',
    title: 'Multi-TF Bearish Breakdown Confirmed',
    summary:
      'Lost 15m SuperTrend and VWAP support simultaneously with 1.7x selling volume expansion.',
    severity: 'Medium',
    groupedSignals: ['Below VWAP (5m/15m)', 'RSI < 40', 'Bearish MACD Cross'],
    timeLabel: '09:58 IST',
    setupType: 'Breakout',
    acknowledged: true,
  },
];

export const MARKETPLACE_STRATEGIES: MarketplaceStrategy[] = [
  {
    id: 'mkt-1',
    name: 'Nifty 200 Triple-TF MACD Momentum',
    author: 'Aarav Mehta',
    authorRole: 'Systematic Intraday Trader',
    description:
      'Trades only when 2m trigger aligns with 5m and 15m MACD histogram expansion above VWAP.',
    category: 'Multi-TF',
    timeframe: '5m',
    verifiedWinRate: 64.2,
    verifiedProfitFactor: 2.18,
    verifiedMaxDrawdown: 4.1,
    followers: 1840,
    matchMode: 'ALL',
    rules: PRESET_SCREENERS[0].rules,
  },
  {
    id: 'mkt-2',
    name: 'VWAP Opening Range Institutional Surge',
    author: 'Priya Nair',
    authorRole: 'F&O Desk Strategist',
    description:
      'Captures 15m breakout candles backed by >= 1.4x relative volume and positive RSI momentum.',
    category: 'Intraday',
    timeframe: '15m',
    verifiedWinRate: 61.5,
    verifiedProfitFactor: 1.94,
    verifiedMaxDrawdown: 5.3,
    followers: 1320,
    matchMode: 'ALL',
    rules: PRESET_SCREENERS[1].rules,
  },
  {
    id: 'mkt-3',
    name: 'Bearish Breakdown PE Momentum',
    author: 'Vikram Deshmukh',
    authorRole: 'Options Buyer',
    description:
      'Identifies liquid F&O names losing VWAP and SuperTrend simultaneously for OTM/ATM PE scalps.',
    category: 'Bearish',
    timeframe: '5m',
    verifiedWinRate: 58.8,
    verifiedProfitFactor: 1.79,
    verifiedMaxDrawdown: 6.2,
    followers: 965,
    matchMode: 'ALL',
    rules: PRESET_SCREENERS[3].rules,
  },
  {
    id: 'mkt-4',
    name: 'Gap-Up Continuation Filter',
    author: 'Rohan Kulkarni',
    authorRole: 'Swing & Gap Trader',
    description:
      'Filters >0.8% gap-ups holding above intraday VWAP with sustained institutional volume.',
    category: 'Volume',
    timeframe: '5m',
    verifiedWinRate: 62.0,
    verifiedProfitFactor: 1.88,
    verifiedMaxDrawdown: 4.8,
    followers: 780,
    matchMode: 'ALL',
    rules: PRESET_SCREENERS[4].rules,
  },
];

export function getSectorMetrics(universe: StockUniverseItem[]): SectorMetric[] {
  const sectors = Array.from(new Set(universe.map((u) => u.sector)));
  return sectors
    .map((sector) => {
      const items = universe.filter((u) => u.sector === sector);
      const avgRS =
        items.reduce((acc, s) => acc + s.relativeStrengthVsNifty, 0) / items.length;
      const avgMom = items.reduce((acc, s) => acc + s.momentumScore, 0) / items.length;
      const advances = items.filter((s) => s.relativeStrengthVsNifty > -0.2).length;
      const declines = items.length - advances;
      const changePct = Number((avgRS + 0.42).toFixed(2));
      const moneyFlowScore = Math.round((avgMom - 50) * 1.8);
      const rotationPhase: SectorMetric['rotationPhase'] =
        avgRS > 0.35 && moneyFlowScore > 15
          ? 'Leading'
          : avgRS <= 0.35 && moneyFlowScore > 0
          ? 'Improving'
          : avgRS > 0 && moneyFlowScore <= 0
          ? 'Weakening'
          : 'Lagging';

      return {
        sector,
        changePct,
        relStrengthVsNifty: Number(avgRS.toFixed(2)),
        advances,
        declines,
        moneyFlowScore,
        rotationPhase,
      };
    })
    .sort((a, b) => b.moneyFlowScore - a.moneyFlowScore);
}

export const EARNINGS_AND_NEWS: EarningsNewsItem[] = [
  {
    id: 'en-1',
    symbol: 'TRENT',
    date: '10 Dec 2026',
    type: 'Earnings',
    headline: 'Zudio store expansion drives 39% YoY consolidated revenue growth with steady EBITDA margin',
    sentiment: 'Positive',
    sentimentScore: 86,
    revenueGrowthYoY: '+39.2%',
    patGrowthYoY: '+44.5%',
    impactSummary: 'Institutional buying triggered multi-timeframe breakout above ₹6,385.',
  },
  {
    id: 'en-2',
    symbol: 'BEL',
    date: '09 Dec 2026',
    type: 'Corporate Event',
    headline: 'Secures ₹3,420 Cr defence avionics and radar order book expansion',
    sentiment: 'Positive',
    sentimentScore: 79,
    revenueGrowthYoY: '+21.4%',
    patGrowthYoY: '+26.1%',
    impactSummary: 'Order book visibility stretches to 3.4x annual revenue; strong accumulation.',
  },
  {
    id: 'en-3',
    symbol: 'TATASTEEL',
    date: '08 Dec 2026',
    type: 'News Catalyst',
    headline: 'European HRC steel spreads soften amid muted Q4 industrial demand',
    sentiment: 'Negative',
    sentimentScore: -64,
    revenueGrowthYoY: '-4.2%',
    patGrowthYoY: '-12.8%',
    impactSummary: 'Margin headwinds weigh on metals basket; price broke below 15m VWAP.',
  },
  {
    id: 'en-4',
    symbol: 'HCLTECH',
    date: '07 Dec 2026',
    type: 'Earnings',
    headline: 'Upgrades FY27 constant-currency revenue guidance on AI cloud modernization deals',
    sentiment: 'Positive',
    sentimentScore: 74,
    revenueGrowthYoY: '+11.6%',
    patGrowthYoY: '+14.2%',
    impactSummary: 'Gap-up hold above VWAP indicates institutional accumulation in large-cap IT.',
  },
  {
    id: 'en-5',
    symbol: 'ADANIENT',
    date: '11 Dec 2026',
    type: 'News Catalyst',
    headline: 'High intraday volatility near key supply zone ahead of green hydrogen capex update',
    sentiment: 'Neutral',
    sentimentScore: 8,
    impactSummary: 'Elevated false-breakout risk; wait for volume confirmation before directional trades.',
  },
];
