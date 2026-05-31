import { ATR, MACD, SMA } from "technicalindicators";

import type { Candle, IndicatorSnapshot } from "../types.js";

function last<T>(values: T[]): T | undefined {
  return values.at(-1);
}

export function calculateIndicators(candles: Candle[]): IndicatorSnapshot {
  const latestCandle = last(candles);

  if (!latestCandle) {
    throw new Error("Cannot calculate indicators without candles.");
  }

  const closes = candles.map((candle) => candle.close);
  const highs = candles.map((candle) => candle.high);
  const lows = candles.map((candle) => candle.low);
  const latestVolumeCandles = candles.slice(-20);
  const latestVolumes = latestVolumeCandles.map((candle) => candle.volume);

  const ma30 = closes.length >= 30 ? last(SMA.calculate({ period: 30, values: closes })) : undefined;
  const ma60 = closes.length >= 60 ? last(SMA.calculate({ period: 60, values: closes })) : undefined;
  const atr14 =
    closes.length >= 15
      ? last(ATR.calculate({ period: 14, high: highs, low: lows, close: closes }))
      : undefined;
  const volumeAverage20 =
    latestVolumes.length === 20 && latestVolumes.every((volume): volume is number => typeof volume === "number")
      ? last(SMA.calculate({ period: 20, values: latestVolumes }))
      : undefined;
  const macdRaw = closes.length >= 35
    ? last(
        MACD.calculate({
          values: closes,
          fastPeriod: 12,
          slowPeriod: 26,
          signalPeriod: 9,
          SimpleMAOscillator: false,
          SimpleMASignal: false,
        }),
      )
    : undefined;

  const macd =
    macdRaw?.MACD !== undefined && macdRaw.signal !== undefined && macdRaw.histogram !== undefined
      ? {
          macd: macdRaw.MACD,
          signal: macdRaw.signal,
          histogram: macdRaw.histogram,
        }
      : undefined;

  return {
    symbol: latestCandle.symbol,
    interval: latestCandle.interval,
    time: latestCandle.time,
    close: latestCandle.close,
    ma30,
    ma60,
    atr14,
    volumeAverage20,
    macd,
  };
}
