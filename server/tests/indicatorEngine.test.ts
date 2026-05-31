import { describe, expect, it } from "vitest";

import { calculateIndicators } from "../src/indicators/indicatorEngine.js";
import type { Candle } from "../src/types.js";

function makeCandles(count: number): Candle[] {
  return Array.from({ length: count }, (_, index) => {
    const close = 100 + index;

    return {
      symbol: "XAU/USD",
      interval: "5min",
      time: new Date(Date.UTC(2026, 0, 1, 0, index * 5)).toISOString(),
      open: close - 0.5,
      high: close + 1,
      low: close - 1,
      close,
      volume: 100 + index,
    };
  });
}

describe("calculateIndicators", () => {
  it("calculates indicator snapshot from enough candles", () => {
    const snapshot = calculateIndicators(makeCandles(80));

    expect(snapshot.symbol).toBe("XAU/USD");
    expect(snapshot.interval).toBe("5min");
    expect(snapshot.ma30).toBeCloseTo(164.5);
    expect(snapshot.ma60).toBeCloseTo(149.5);
    expect(snapshot.atr14).toBeGreaterThan(0);
    expect(snapshot.volumeAverage20).toBeCloseTo(169.5);
    expect(snapshot.macd).toBeDefined();
    expect(typeof snapshot.macd?.histogram).toBe("number");
  });

  it("leaves long-period indicators undefined for short candle lists", () => {
    const snapshot = calculateIndicators(makeCandles(10));

    expect(snapshot.ma30).toBeUndefined();
    expect(snapshot.ma60).toBeUndefined();
    expect(snapshot.volumeAverage20).toBeUndefined();
    expect(snapshot.macd).toBeUndefined();
  });

  it("leaves volume average undefined when recent candles are missing volume", () => {
    const candles = makeCandles(80);
    candles[70].volume = undefined;

    const snapshot = calculateIndicators(candles);

    expect(snapshot.volumeAverage20).toBeUndefined();
  });
});
