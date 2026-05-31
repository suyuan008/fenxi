import type { Candle, Interval } from "../types.js";
import type { MarketDataProvider } from "./marketDataProvider.js";

type ReplaceCandlesInput = {
  symbol: string;
  interval: Interval;
  candles: Mt5CandleInput[];
};

const INTERVALS: Interval[] = ["1min", "3min", "5min", "15min", "30min", "1h", "4h", "1day"];

type Mt5CandleInput = {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
};

function canonicalSymbol(symbol: string): string {
  return symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function keyFor(symbol: string, interval: Interval): string {
  return `${canonicalSymbol(symbol)}:${interval}`;
}

function assertPositiveOutputSize(outputSize: number): void {
  if (!Number.isInteger(outputSize) || outputSize <= 0) {
    throw new Error("outputSize must be a positive integer");
  }
}

function assertFiniteNumber(value: number, field: string): void {
  if (!Number.isFinite(value)) {
    throw new Error(`Invalid MT5 candle ${field}`);
  }
}

function normalizeTime(value: string): string {
  const trimmed = value.trim();
  const metaTraderDate = /^(\d{4})\.(\d{2})\.(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/.exec(trimmed);

  if (metaTraderDate) {
    const [, yearText, monthText, dayText, hourText, minuteText, secondText] = metaTraderDate;
    return new Date(
      Date.UTC(
        Number(yearText),
        Number(monthText) - 1,
        Number(dayText),
        Number(hourText),
        Number(minuteText),
        Number(secondText),
      ),
    ).toISOString();
  }

  const timestamp = Number(trimmed);
  if (Number.isFinite(timestamp) && timestamp > 0) {
    const milliseconds = timestamp < 10_000_000_000 ? timestamp * 1000 : timestamp;
    return new Date(milliseconds).toISOString();
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid MT5 candle time: ${value}`);
  }

  return parsed.toISOString();
}

function normalizeCandle(candle: Mt5CandleInput, symbol: string, interval: Interval): Candle {
  assertFiniteNumber(candle.open, "open");
  assertFiniteNumber(candle.high, "high");
  assertFiniteNumber(candle.low, "low");
  assertFiniteNumber(candle.close, "close");

  if (candle.volume !== undefined) {
    assertFiniteNumber(candle.volume, "volume");
  }

  if (candle.high < Math.max(candle.open, candle.close) || candle.low > Math.min(candle.open, candle.close)) {
    throw new Error("Invalid MT5 candle OHLC range");
  }

  return {
    symbol,
    interval,
    time: normalizeTime(candle.time),
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
    volume: candle.volume,
  };
}

export class Mt5BridgeProvider implements MarketDataProvider {
  name = "mt5";
  private readonly candlesByKey = new Map<string, Candle[]>();

  replaceCandles(input: ReplaceCandlesInput): void {
    if (!input.symbol.trim()) {
      throw new Error("MT5 symbol is required");
    }

    if (!INTERVALS.includes(input.interval)) {
      throw new Error(`Unsupported MT5 interval: ${input.interval}`);
    }

    if (!Array.isArray(input.candles) || input.candles.length === 0) {
      throw new Error("MT5 candle payload is empty");
    }

    const normalized = input.candles
      .map((candle) => normalizeCandle(candle, input.symbol, input.interval))
      .sort((left, right) => new Date(left.time).getTime() - new Date(right.time).getTime());

    this.candlesByKey.set(keyFor(input.symbol, input.interval), normalized);
  }

  async getCandles(input: {
    symbol: string;
    interval: Interval;
    outputSize: number;
  }): Promise<Candle[]> {
    assertPositiveOutputSize(input.outputSize);

    const candles = this.findCandles(input.symbol, input.interval);

    if (!candles?.length) {
      throw new Error("MT5 has not pushed candle data yet");
    }

    return candles.slice(-input.outputSize).map((candle) => ({
      ...candle,
      symbol: input.symbol,
      interval: input.interval,
    }));
  }

  private findCandles(symbol: string, interval: Interval): Candle[] | undefined {
    const exact = this.candlesByKey.get(keyFor(symbol, interval));

    if (exact) {
      return exact;
    }

    const requestedSymbol = canonicalSymbol(symbol);
    const suffix = `:${interval}`;
    const matchingKeys = [...this.candlesByKey.keys()].filter((key) => {
      if (!key.endsWith(suffix)) {
        return false;
      }

      const storedSymbol = key.slice(0, -suffix.length);
      return storedSymbol.startsWith(requestedSymbol) || requestedSymbol.startsWith(storedSymbol);
    });

    return this.candlesByKey.get(matchingKeys.at(-1) ?? "");
  }
}
