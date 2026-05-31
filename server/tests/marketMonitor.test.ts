import { describe, expect, it, vi } from "vitest";

import { MarketMonitor } from "../src/scheduler/monitor.js";
import type { MarketDataProvider } from "../src/providers/marketDataProvider.js";
import type { ReportStore } from "../src/storage/reportStore.js";
import type { Candle, Interval } from "../src/types.js";

function candlesFor(interval: Interval, baseClose: number): Candle[] {
  return Array.from({ length: 65 }, (_, index) => {
    const close = baseClose + index * 0.1;

    return {
      symbol: "XAU/USD",
      interval,
      time: new Date(Date.UTC(2026, 4, 31, 1, index * 5)).toISOString(),
      open: close - 0.2,
      high: close + 0.4,
      low: close - 0.4,
      close,
      volume: 100 + index,
    };
  });
}

describe("MarketMonitor", () => {
  it("keeps independent market states for different intervals", async () => {
    const dataByInterval = new Map<Interval, Candle[]>([
      ["5min", candlesFor("5min", 4500)],
      ["15min", candlesFor("15min", 4550)],
    ]);
    const provider: MarketDataProvider = {
      name: "mt5",
      async getCandles({ interval }) {
        const candles = dataByInterval.get(interval);
        if (!candles) {
          throw new Error("MT5 has not pushed candle data yet");
        }

        return candles;
      },
    };
    const reportStore = {
      add: vi.fn(async () => undefined),
    } as unknown as ReportStore;

    const monitor = new MarketMonitor({
      provider,
      reportStore,
      symbol: "XAU/USD",
      interval: "5min",
      pollMs: 30_000,
    });

    await monitor.tick("5min");
    await monitor.tick("15min");

    expect(monitor.getState("5min").interval).toBe("5min");
    expect(monitor.getState("15min").interval).toBe("15min");
    expect(monitor.getState("5min").latestCandle?.close).toBeCloseTo(4506.4);
    expect(monitor.getState("15min").latestCandle?.close).toBeCloseTo(4556.4);
    expect(reportStore.add).toHaveBeenCalledTimes(2);
  });
});
