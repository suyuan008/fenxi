export type Interval = "1min" | "3min" | "5min" | "15min" | "30min" | "1h" | "4h" | "1day";

export type TrendDirection = "bullish" | "bearish" | "range";
export type RiskLevel = "low" | "medium" | "high";

export type Candle = {
  symbol: string;
  interval: Interval;
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
};

export type IndicatorSnapshot = {
  symbol: string;
  interval: Interval;
  time: string;
  close: number;
  ma30?: number;
  ma60?: number;
  atr14?: number;
  volumeAverage20?: number;
  macd?: {
    macd: number;
    signal: number;
    histogram: number;
  };
};

export type Signal = {
  code:
    | "trend_bullish"
    | "trend_bearish"
    | "trend_range"
    | "volume_spike"
    | "volume_unavailable"
    | "breakout_up"
    | "breakout_down"
    | "macd_momentum_up"
    | "macd_momentum_down"
    | "high_volatility"
    | "intraday_long_setup"
    | "intraday_short_setup"
    | "intraday_chop_zone"
    | "false_breakout_risk";
  label: string;
  severity: RiskLevel;
  detail: string;
};

export type TimeframeAlignment = {
  bias: TrendDirection;
  status: "confirmed" | "mixed" | "blocked" | "waiting";
  score: number;
  blockers: string[];
  confirmations: string[];
  frames: Array<{
    interval: Interval;
    direction: TrendDirection;
    weight: number;
    label: string;
  }>;
};

export type MarketState = {
  symbol: string;
  interval: Interval;
  candles?: Candle[];
  latestCandle?: Candle;
  indicators?: IndicatorSnapshot;
  signals: Signal[];
  timeframeAlignment?: TimeframeAlignment;
  updatedAt?: string;
  providerStatus: "ready" | "mock" | "limited" | "error";
  providerMessage?: string;
};

export type TraderBrief = {
  id: string;
  symbol: string;
  interval: Interval;
  generatedAt: string;
  candleTime: string;
  conclusion: string;
  keyLevels: {
    support: number[];
    resistance: number[];
    invalidation?: number;
    confirmation?: number;
  };
  indicatorSummary: string[];
  tradePlan: string[];
  scenarios: string[];
  risk: {
    level: RiskLevel;
    notes: string[];
  };
  signals: Signal[];
  sourceSnapshot: {
    candle: Candle;
    indicators: IndicatorSnapshot;
  };
};
