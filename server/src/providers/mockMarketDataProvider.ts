import type { Candle, Interval } from "../types.js";
import type { MarketDataProvider } from "./marketDataProvider.js";

const INTERVAL_MS: Record<Interval, number> = {
  "1min": 60 * 1000,
  "3min": 3 * 60 * 1000,
  "5min": 5 * 60 * 1000,
  "15min": 15 * 60 * 1000,
  "30min": 30 * 60 * 1000,
  "1h": 60 * 60 * 1000,
  "4h": 4 * 60 * 60 * 1000,
  "1day": 24 * 60 * 60 * 1000,
};

function intervalMs(interval: Interval): number {
  return INTERVAL_MS[interval];
}

function roundPrice(value: number): number {
  return Math.round(value * 100) / 100;
}

function seededNoise(seed: number): number {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

function assertPositiveOutputSize(outputSize: number): void {
  if (!Number.isInteger(outputSize) || outputSize <= 0) {
    throw new Error("outputSize must be a positive integer");
  }
}

export class MockMarketDataProvider implements MarketDataProvider {
  name = "mock";

  async getCandles(input: {
    symbol: string;
    interval: Interval;
    outputSize: number;
  }): Promise<Candle[]> {
    assertPositiveOutputSize(input.outputSize);

    const stepMs = intervalMs(input.interval);
    const endTime = Math.floor(Date.now() / stepMs) * stepMs;
    let lastClose = 4542 + (seededNoise(Math.floor(endTime / stepMs)) - 0.5) * 6;

    return Array.from({ length: input.outputSize }, (_, index) => {
      const sequence = index - input.outputSize + 1;
      const time = new Date(endTime + sequence * stepMs).toISOString();
      const seed = Math.floor(endTime / stepMs) - input.outputSize + index;
      const open = roundPrice(lastClose + (seededNoise(seed + 11) - 0.5) * 0.8);
      const impulse = (seededNoise(seed + 23) - 0.48) * 1.7;
      const pullback = Math.sin(index / 17) * 0.32;
      const close = roundPrice(open + impulse + pullback);
      const wickTop = 0.35 + seededNoise(seed + 37) * 1.45;
      const wickBottom = 0.35 + seededNoise(seed + 41) * 1.45;
      const high = roundPrice(Math.max(open, close) + wickTop);
      const low = roundPrice(Math.min(open, close) - wickBottom);
      const volume = 80 + Math.round(seededNoise(seed + 53) * 95);

      lastClose = close;

      return {
        symbol: input.symbol,
        interval: input.interval,
        time,
        open,
        high,
        low,
        close,
        volume,
      };
    });
  }
}

export { intervalMs };
