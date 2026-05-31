import type { Candle } from "../types.js";
import type { MarketDataProvider } from "./marketDataProvider.js";

type TwelveDataValue = {
  datetime: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume?: string;
};

type TwelveDataResponse = {
  values?: TwelveDataValue[];
  status?: string;
  message?: string;
};

function assertPositiveOutputSize(outputSize: number): void {
  if (!Number.isInteger(outputSize) || outputSize <= 0) {
    throw new Error("outputSize must be a positive integer");
  }
}

function parseFiniteNumber(value: string | undefined, field: string): number {
  if (value === undefined || value.trim() === "") {
    throw new Error(`Invalid candle ${field}`);
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Invalid candle ${field}`);
  }

  return parsed;
}

function parseOptionalFiniteNumber(value: string | undefined, field: string): number | undefined {
  if (value === undefined || value.trim() === "") {
    return undefined;
  }

  return parseFiniteNumber(value, field);
}

function parseDateTime(datetime: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(datetime);
  if (!match) {
    throw new Error(`Invalid candle datetime: ${datetime}`);
  }

  const [, yearText, monthText, dayText, hourText, minuteText, secondText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  const time = Date.UTC(year, month - 1, day, hour, minute, second);
  const parsed = new Date(time);

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day ||
    parsed.getUTCHours() !== hour ||
    parsed.getUTCMinutes() !== minute ||
    parsed.getUTCSeconds() !== second
  ) {
    throw new Error(`Invalid candle datetime: ${datetime}`);
  }

  return parsed.toISOString();
}

export class TwelveDataProvider implements MarketDataProvider {
  name = "twelvedata";

  constructor(private readonly apiKey: string) {}

  async getCandles(input: Parameters<MarketDataProvider["getCandles"]>[0]): Promise<Candle[]> {
    assertPositiveOutputSize(input.outputSize);

    const url = new URL("https://api.twelvedata.com/time_series");
    url.searchParams.set("symbol", input.symbol);
    url.searchParams.set("interval", input.interval);
    url.searchParams.set("outputsize", String(input.outputSize));
    url.searchParams.set("apikey", this.apiKey);
    url.searchParams.set("timezone", "UTC");

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Twelve Data HTTP error: ${response.status} ${response.statusText}`);
    }

    const body = (await response.json()) as TwelveDataResponse;

    if (!body.values) {
      throw new Error(body.message || "Twelve Data response did not include candle values");
    }

    return [...body.values].reverse().map((value) => ({
      symbol: input.symbol,
      interval: input.interval,
      time: parseDateTime(value.datetime),
      open: parseFiniteNumber(value.open, "open"),
      high: parseFiniteNumber(value.high, "high"),
      low: parseFiniteNumber(value.low, "low"),
      close: parseFiniteNumber(value.close, "close"),
      volume: parseOptionalFiniteNumber(value.volume, "volume"),
    }));
  }
}
