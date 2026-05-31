import { describe, expect, it } from "vitest";

import { detectSignals } from "../src/signals/signalEngine.js";
import type { Candle, IndicatorSnapshot } from "../src/types.js";

const latestCandle: Candle = {
  symbol: "XAU/USD",
  interval: "5min",
  time: "2026-05-31T04:55:00.000Z",
  open: 4540,
  high: 4548,
  low: 4538,
  close: 4539,
  volume: 300,
};

const baseIndicators: IndicatorSnapshot = {
  symbol: "XAU/USD",
  interval: "5min",
  time: "2026-05-31T04:55:00.000Z",
  close: 4539,
  ma30: 4550,
  ma60: 4560,
  atr14: 5,
  volumeAverage20: 100,
  macd: { macd: -2, signal: -1, histogram: -1 },
};

function candleWithRange(low: number, high: number): Candle {
  return {
    symbol: "XAU/USD",
    interval: "5min",
    time: "2026-05-31T04:50:00.000Z",
    open: low + 1,
    high,
    low,
    close: low + 2,
    volume: 100,
  };
}

describe("detectSignals", () => {
  it("detects bearish trend, volume spike, downside breakout, and high volatility", () => {
    const previousCandles = [
      candleWithRange(4540, 4545),
      candleWithRange(4541, 4546),
      candleWithRange(4542, 4547),
    ];

    const signals = detectSignals({
      latestCandle,
      previousCandles,
      indicators: baseIndicators,
    });

    expect(signals.map((signal) => signal.code)).toEqual(
      expect.arrayContaining([
        "trend_bearish",
        "volume_spike",
        "breakout_down",
        "high_volatility",
      ]),
    );
  });

  it("reports unavailable volume when candle volume and average volume are missing", () => {
    const { volume: _volume, ...latestWithoutVolume } = latestCandle;
    const { volumeAverage20: _volumeAverage20, ...indicatorsWithoutVolume } =
      baseIndicators;

    const signals = detectSignals({
      latestCandle: latestWithoutVolume,
      previousCandles: [],
      indicators: indicatorsWithoutVolume,
    });

    expect(signals.map((signal) => signal.code)).toContain("volume_unavailable");
  });

  it("treats zero average volume as unavailable instead of a volume spike", () => {
    const signals = detectSignals({
      latestCandle,
      previousCandles: [],
      indicators: { ...baseIndicators, volumeAverage20: 0 },
    });

    const codes = signals.map((signal) => signal.code);
    expect(codes).not.toContain("volume_spike");
    expect(codes).toContain("volume_unavailable");
  });

  it("does not report high volatility when ATR is zero", () => {
    const signals = detectSignals({
      latestCandle,
      previousCandles: [],
      indicators: { ...baseIndicators, atr14: 0 },
    });

    expect(signals.map((signal) => signal.code)).not.toContain(
      "high_volatility",
    );
  });

  it("does not report MACD momentum when histogram is not finite", () => {
    const signals = detectSignals({
      latestCandle,
      previousCandles: [],
      indicators: {
        ...baseIndicators,
        macd: { macd: -2, signal: -1, histogram: Number.NaN },
      },
    });

    const codes = signals.map((signal) => signal.code);
    expect(codes).not.toContain("macd_momentum_up");
    expect(codes).not.toContain("macd_momentum_down");
  });

  it("adds a high-confidence intraday short setup when trend, MACD, volume, and candle close align", () => {
    const signals = detectSignals({
      latestCandle: {
        ...latestCandle,
        open: 4546,
        high: 4548,
        low: 4538,
        close: 4539,
        volume: 150,
      },
      previousCandles: [
        candleWithRange(4542, 4550),
        candleWithRange(4541, 4549),
        candleWithRange(4540, 4548),
      ],
      indicators: {
        ...baseIndicators,
        ma30: 4550,
        ma60: 4560,
        atr14: 8,
        volumeAverage20: 100,
        macd: { macd: -3, signal: -1, histogram: -2 },
      },
    });

    expect(signals.map((signal) => signal.code)).toContain(
      "intraday_short_setup",
    );
  });

  it("flags false breakout risk when gold sweeps a prior high but closes back below it", () => {
    const signals = detectSignals({
      latestCandle: {
        ...latestCandle,
        open: 4544,
        high: 4558,
        low: 4542,
        close: 4549,
        volume: 190,
      },
      previousCandles: [
        candleWithRange(4538, 4550),
        candleWithRange(4540, 4552),
        candleWithRange(4541, 4554),
      ],
      indicators: {
        ...baseIndicators,
        ma30: 4548,
        ma60: 4547,
        atr14: 8,
        volumeAverage20: 100,
        macd: { macd: 1, signal: 0.8, histogram: 0.2 },
      },
    });

    expect(signals.map((signal) => signal.code)).toContain(
      "false_breakout_risk",
    );
  });

  it("marks a no-trade chop zone when MA distance and MACD momentum are too weak for intraday gold", () => {
    const signals = detectSignals({
      latestCandle: {
        ...latestCandle,
        open: 4547.8,
        high: 4551,
        low: 4545,
        close: 4548,
        volume: 80,
      },
      previousCandles: [
        candleWithRange(4544, 4551),
        candleWithRange(4545, 4552),
        candleWithRange(4543, 4550),
      ],
      indicators: {
        ...baseIndicators,
        ma30: 4548.5,
        ma60: 4549,
        atr14: 8,
        volumeAverage20: 100,
        macd: { macd: 0.12, signal: 0.1, histogram: 0.02 },
      },
    });

    expect(signals.map((signal) => signal.code)).toContain(
      "intraday_chop_zone",
    );
  });
});
