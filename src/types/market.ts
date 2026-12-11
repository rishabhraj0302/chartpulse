export type Timeframe = '2m' | '5m' | '15m' | '1h' | '1D';

export type Sector =
  | 'Banking & Finance'
  | 'IT Services'
  | 'Energy & Oil'
  | 'Automobiles'
  | 'Pharma'
  | 'Defence & Capital'
  | 'Metals & Mining'
  | 'FMCG & Retail'
  | 'Telecom & Digital';

export interface Candle {
  timestamp: number;
  timeLabel: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  buyVolume: number;
  sellVolume: number;
}

export interface ComputedSeries {
  candles: Candle[];
  ema20: number[];
  ema50: number[];
  vwap: number[];
  rsi14: number[];
  macdLine: number[];
  macdSignal: number[];
  macdHist: number[];
  atr14: number[];
  avgVol20: number[];
  relVol: number[];
  supertrend: number[];
  supertrendDir: ('bull' | 'bear')[];
}

export interface SupportResistanceZone {
  price: number;
  type: 'support' | 'resistance';
  strength: number; // 1-5 touches
  label: string;
}

export interface BreakoutProbabilityStats {
  sampleSize: number;
  successRate: number; // %
  avgMovePct: number;
  maxAdversePct: number;
  falseBreakoutFreq: number; // %
  setupLabel: string;
}

export interface FalseBreakoutSignal {
  detected: boolean;
  riskLevel: 'Low' | 'Moderate' | 'High';
  reason: string;
  candleIndex: number;
  levelBroken: number;
}

export interface VolumeIntelligence {
  relVolume: number;
  buyPressurePct: number;
  sellPressurePct: number;
  volumeSpike: boolean;
  divergence: 'Bullish Accumulation' | 'Bearish Distribution' | 'Aligned' | 'Neutral';
  breakoutConfirmed: boolean;
}

export interface TimeframeSignal {
  timeframe: Timeframe;
  trend: 'Bullish' | 'Bearish' | 'Neutral';
  rsi: number;
  macdHist: number;
  aboveVwap: boolean;
  aboveEma20: boolean;
}

export interface StockUniverseItem {
  symbol: string;
  name: string;
  sector: Sector;
  indexMembership: ('NIFTY 50' | 'NIFTY 200' | 'F&O')[];
  lotSize: number;
  marketCapCr: number;
  beta: number;
  prevClose: number;
  gapPct: number;
  series: Record<Timeframe, ComputedSeries>;
  supportResistance: SupportResistanceZone[];
  breakoutStats: BreakoutProbabilityStats;
  falseBreakout: FalseBreakoutSignal;
  volumeIntel: VolumeIntelligence;
  mtfSync: Record<Timeframe, TimeframeSignal>;
  mtfAlignment: 'All Bullish' | 'All Bearish' | 'Bullish Bias' | 'Bearish Bias' | 'Mixed';
  momentumScore: number; // 0-100
  outlook: 'Bullish' | 'Bearish' | 'Neutral';
  relativeStrengthVsNifty: number; // % outperformance
}

export type ScreenerOperand =
  | 'close'
  | 'open'
  | 'high'
  | 'low'
  | 'rsi14'
  | 'macdLine'
  | 'macdSignal'
  | 'macdHist'
  | 'ema20'
  | 'ema50'
  | 'vwap'
  | 'supertrend'
  | 'volume'
  | 'avgVol20'
  | 'relVol'
  | 'gapPct'
  | 'changePct';

export type ScreenerOperator =
  | '>'
  | '<'
  | '>='
  | '<='
  | 'crosses_above'
  | 'crosses_below';

export interface ScreenerRule {
  id: string;
  timeframe: Timeframe;
  left: ScreenerOperand;
  operator: ScreenerOperator;
  rightType: 'indicator' | 'number';
  rightIndicator?: ScreenerOperand;
  rightMultiplier?: number;
  rightValue?: number;
}

export interface ScreenerDefinition {
  id: string;
  name: string;
  description: string;
  category: 'Bullish' | 'Bearish' | 'Intraday' | 'Multi-TF' | 'Volume' | 'AI Custom';
  universe: 'NIFTY 50' | 'NIFTY 200' | 'F&O';
  matchMode: 'ALL' | 'ANY';
  rules: ScreenerRule[];
  isSaved?: boolean;
  author?: string;
  createdAt?: string;
}

export interface AIStockAnalysis {
  symbol: string;
  outlook: 'Bullish' | 'Bearish' | 'Neutral';
  confidenceLabel: string;
  momentumSummary: string;
  trendDirection: string;
  keySupport: number;
  keyResistance: number;
  breakoutAssessment: string;
  falseBreakoutRisk: string;
  suggestedEntry: number;
  suggestedStopLoss: number;
  suggestedTarget: number;
  riskNote: string;
}

export interface OptionContract {
  strike: number;
  isATM: boolean;
  ce: {
    ltp: number;
    changePct: number;
    oi: number;
    oiChange: number;
    volume: number;
    iv: number;
    delta: number;
    gamma: number;
    theta: number;
    vega: number;
    liquidityScore: number;
    momentumTag: string | null;
  };
  pe: {
    ltp: number;
    changePct: number;
    oi: number;
    oiChange: number;
    volume: number;
    iv: number;
    delta: number;
    gamma: number;
    theta: number;
    vega: number;
    liquidityScore: number;
    momentumTag: string | null;
  };
}

export interface OptionChainData {
  underlying: string;
  spotPrice: number;
  expiry: string;
  pcr: number;
  maxPain: number;
  atmIV: number;
  totalCeOiChange: number;
  totalPeOiChange: number;
  ceMomentumScore: number;
  peMomentumScore: number;
  contracts: OptionContract[];
}

export interface BacktestConfig {
  screenerId: string;
  universe: 'NIFTY 50' | 'NIFTY 200' | 'F&O';
  timeframe: Timeframe;
  stopLossPct: number;
  targetPct: number;
  trailingSl: boolean;
  capitalPerTrade: number;
  brokeragePerOrder: number;
  slippagePct: number;
}

export interface BacktestTrade {
  id: string;
  symbol: string;
  side: 'LONG' | 'SHORT';
  entryTime: string;
  exitTime: string;
  entryPrice: number;
  exitPrice: number;
  qty: number;
  grossPnl: number;
  costs: number;
  netPnl: number;
  returnPct: number;
  exitReason: 'Target Hit' | 'Stop-Loss' | 'Trailing SL' | 'Session Close';
}

export interface BacktestResult {
  totalTrades: number;
  winRate: number;
  profitFactor: number;
  maxDrawdownPct: number;
  expectancy: number;
  netPnl: number;
  totalReturnPct: number;
  avgWinPct: number;
  avgLossPct: number;
  equityCurve: { step: number; label: string; equity: number }[];
  trades: BacktestTrade[];
}

export interface PaperTrade {
  id: string;
  symbol: string;
  side: 'LONG' | 'SHORT';
  sourceScanner: string;
  qty: number;
  entryPrice: number;
  currentPrice: number;
  stopLoss: number;
  target: number;
  status: 'OPEN' | 'CLOSED';
  exitPrice?: number;
  exitReason?: string;
  realizedPnl?: number;
  openedAt: string;
  closedAt?: string;
}

export interface JournalEntry {
  id: string;
  date: string;
  symbol: string;
  side: 'LONG' | 'SHORT';
  setup: string;
  entryPrice: number;
  exitPrice: number;
  stopLoss: number;
  qty: number;
  pnl: number;
  rMultiple: number;
  rating: 1 | 2 | 3 | 4 | 5;
  notes: string;
}

export interface SmartAlert {
  id: string;
  symbol: string;
  title: string;
  summary: string;
  severity: 'High' | 'Medium' | 'Low';
  groupedSignals: string[];
  timeLabel: string;
  setupType: 'Breakout' | 'Multi-TF Sync' | 'False Breakout Warning' | 'Volume Surge';
  acknowledged: boolean;
}

export interface MarketplaceStrategy {
  id: string;
  name: string;
  author: string;
  authorRole: string;
  description: string;
  category: ScreenerDefinition['category'];
  timeframe: Timeframe;
  verifiedWinRate: number;
  verifiedProfitFactor: number;
  verifiedMaxDrawdown: number;
  followers: number;
  rules: ScreenerRule[];
  matchMode: 'ALL' | 'ANY';
}

export interface SectorMetric {
  sector: Sector;
  changePct: number;
  relStrengthVsNifty: number;
  advances: number;
  declines: number;
  moneyFlowScore: number; // -100 to +100
  rotationPhase: 'Leading' | 'Improving' | 'Weakening' | 'Lagging';
}

export interface EarningsNewsItem {
  id: string;
  symbol: string;
  date: string;
  type: 'Earnings' | 'Corporate Event' | 'News Catalyst';
  headline: string;
  sentiment: 'Positive' | 'Negative' | 'Neutral';
  sentimentScore: number; // -100 to +100
  revenueGrowthYoY?: string;
  patGrowthYoY?: string;
  impactSummary: string;
}
