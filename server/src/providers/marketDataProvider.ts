import type { Candle, Interval } from "../types.js";

export type MarketDataProvider = {
  name: string;
  getCandles(input: {
    symbol: string;
    interval: Interval;
    outputSize: number;
  }): Promise<Candle[]>;
};
