import { describe, expect, it } from "vitest";
import { Mt5BridgeProvider } from "../src/providers/mt5BridgeProvider.js";
import type { Candle } from "../src/types.js";

function candle(time: string, close: number): Candle {
  return {
    symbol: "XAUUSD",
    interval: "5min",
    time,
    open: close - 0.1,
    high: close + 0.2,
    low: close - 0.2,
    close,
    volume: 100,
  };
}

describe("Mt5BridgeProvider", () => {
  it("stores normalized candles and returns the requested latest slice", async () => {
    const provider = new Mt5BridgeProvider();
    const candles = [
      candle("2026-05-31T07:00:00.000Z", 4540),
      candle("2026-05-31T07:05:00.000Z", 4541),
      candle("2026-05-31T07:10:00.000Z", 4542),
    ];

    provider.replaceCandles({ symbol: "XAUUSD", interval: "5min", candles });

    const latest = await provider.getCandles({ symbol: "XAUUSD", interval: "5min", outputSize: 2 });

    expect(latest.map((item) => item.close)).toEqual([4541, 4542]);
    expect(latest.every((item) => item.symbol === "XAUUSD")).toBe(true);
  });

  it("rejects invalid OHLC values before storing candles", () => {
    const provider = new Mt5BridgeProvider();
    const invalid = { ...candle("2026-05-31T07:00:00.000Z", 4540), high: Number.NaN };

    expect(() =>
      provider.replaceCandles({ symbol: "XAUUSD", interval: "5min", candles: [invalid] }),
    ).toThrow("Invalid MT5 candle high");
  });

  it("throws a useful error when MT5 has not pushed candles yet", async () => {
    const provider = new Mt5BridgeProvider();

    await expect(provider.getCandles({ symbol: "XAUUSD", interval: "5min", outputSize: 90 })).rejects.toThrow(
      "MT5 has not pushed candle data yet",
    );
  });

  it("matches broker symbol suffixes against the configured gold symbol", async () => {
    const provider = new Mt5BridgeProvider();
    const candles = [
      candle("2026-05-31T07:00:00.000Z", 4540),
      candle("2026-05-31T07:05:00.000Z", 4541),
    ].map((item) => ({ ...item, symbol: "XAUUSDc" }));

    provider.replaceCandles({ symbol: "XAUUSDc", interval: "5min", candles });

    const latest = await provider.getCandles({ symbol: "XAU/USD", interval: "5min", outputSize: 1 });

    expect(latest).toHaveLength(1);
    expect(latest[0].close).toBe(4541);
    expect(latest[0].symbol).toBe("XAU/USD");
  });
});
