import { describe, expect, it } from "vitest";

import { calculateTimeframeAlignment } from "../src/signals/timeframeAlignment.js";
import type { Interval, MarketState, Signal } from "../src/types.js";

function signal(code: Signal["code"], label = code): Signal {
  return {
    code,
    label,
    severity: code.includes("risk") || code.includes("setup") ? "high" : "medium",
    detail: label,
  };
}

function state(interval: Interval, signals: Signal[], close = 4540): MarketState {
  return {
    symbol: "XAU/USD",
    interval,
    latestCandle: {
      symbol: "XAU/USD",
      interval,
      time: `2026-05-31T0${interval.length}:00:00.000Z`,
      open: close - 1,
      high: close + 2,
      low: close - 2,
      close,
      volume: 100,
    },
    indicators: {
      symbol: "XAU/USD",
      interval,
      time: `2026-05-31T0${interval.length}:00:00.000Z`,
      close,
      ma30: close - 3,
      ma60: close - 6,
      atr14: 8,
      volumeAverage20: 100,
      macd: { macd: 2, signal: 1, histogram: 1 },
    },
    providerStatus: "ready",
    providerMessage: "行情数据已更新。",
    signals,
    updatedAt: "2026-05-31T05:00:00.000Z",
  };
}

describe("calculateTimeframeAlignment", () => {
  it("scores bullish resonance when entry and direction timeframes agree", () => {
    const alignment = calculateTimeframeAlignment([
      state("1min", [signal("intraday_long_setup")]),
      state("5min", [signal("trend_bullish"), signal("macd_momentum_up")]),
      state("15min", [signal("trend_bullish")]),
      state("1h", [signal("trend_bullish")]),
    ]);

    expect(alignment.bias).toBe("bullish");
    expect(alignment.status).toBe("confirmed");
    expect(alignment.score).toBeGreaterThanOrEqual(80);
  });

  it("downgrades to blocked when any tracked timeframe has false-breakout or chop risk", () => {
    const alignment = calculateTimeframeAlignment([
      state("1min", [signal("intraday_long_setup")]),
      state("5min", [signal("false_breakout_risk")]),
      state("15min", [signal("trend_bullish")]),
      state("1h", [signal("trend_bullish")]),
    ]);

    expect(alignment.status).toBe("blocked");
    expect(alignment.score).toBeLessThan(60);
    expect(alignment.blockers).toContain("5min 假突破风险");
  });
});
