import {
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  createChart,
  type CandlestickData,
  type HistogramData,
  type IChartApi,
  type ISeriesApi,
  type LineData,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Candle, MarketState } from "../types";

const VISIBLE_CANDLE_COUNT = 200;
const intervalLabels: Record<MarketState["interval"], string> = {
  "1min": "1 分钟",
  "3min": "3 分钟",
  "5min": "5 分钟",
  "15min": "15 分钟",
  "30min": "30 分钟",
  "1h": "1 小时",
  "4h": "4 小时",
  "1day": "日线",
};

type IndicatorKey = "macd" | "rsi" | "kdj" | "boll" | "sar" | "adx";

type IndicatorSettings = {
  macd: { enabled: boolean; fast: number; slow: number; signal: number; color: string; signalColor: string; width: number };
  rsi: { enabled: boolean; period: number; overbought: number; oversold: number; color: string; width: number };
  kdj: { enabled: boolean; period: number; k: number; d: number; kColor: string; dColor: string; jColor: string; width: number };
  boll: { enabled: boolean; period: number; multiplier: number; color: string; width: number };
  sar: { enabled: boolean; step: number; max: number; color: string; size: number };
  adx: { enabled: boolean; period: number; adxColor: string; plusColor: string; minusColor: string; width: number };
};

type SeriesRefs = {
  bollUpper?: ISeriesApi<"Line">;
  bollMiddle?: ISeriesApi<"Line">;
  bollLower?: ISeriesApi<"Line">;
  sarDots?: ISeriesApi<"Line">;
  macdLine?: ISeriesApi<"Line">;
  macdSignal?: ISeriesApi<"Line">;
  macdHist?: ISeriesApi<"Histogram">;
  rsi?: ISeriesApi<"Line">;
  rsiUpper?: ISeriesApi<"Line">;
  rsiLower?: ISeriesApi<"Line">;
  kdjK?: ISeriesApi<"Line">;
  kdjD?: ISeriesApi<"Line">;
  kdjJ?: ISeriesApi<"Line">;
  adx?: ISeriesApi<"Line">;
  plusDi?: ISeriesApi<"Line">;
  minusDi?: ISeriesApi<"Line">;
};

const defaultIndicators: IndicatorSettings = {
  macd: { enabled: true, fast: 12, slow: 26, signal: 9, color: "#37b7b0", signalColor: "#d8a84e", width: 1 },
  rsi: { enabled: false, period: 14, overbought: 70, oversold: 30, color: "#c5d0dc", width: 1 },
  kdj: { enabled: false, period: 9, k: 3, d: 3, kColor: "#37b7b0", dColor: "#d8a84e", jColor: "#ef6b73", width: 1 },
  boll: { enabled: false, period: 20, multiplier: 2, color: "#d8a84e", width: 1 },
  sar: { enabled: false, step: 0.02, max: 0.2, color: "#e6b450", size: 1.2 },
  adx: { enabled: false, period: 14, adxColor: "#c5d0dc", plusColor: "#39c98a", minusColor: "#ef6b73", width: 1 },
};

const indicatorLabels: Record<IndicatorKey, string> = {
  macd: "MACD",
  rsi: "RSI",
  kdj: "KDJ",
  boll: "BOLL",
  sar: "SAR",
  adx: "ADX",
};

type CrosshairInfo = {
  adx?: number;
  bollLower?: number;
  bollMiddle?: number;
  bollUpper?: number;
  close?: number;
  high?: number;
  kdjD?: number;
  kdjJ?: number;
  kdjK?: number;
  locked?: boolean;
  low?: number;
  ma30?: number;
  ma60?: number;
  macd?: number;
  macdHist?: number;
  macdSignal?: number;
  minusDi?: number;
  open?: number;
  plusDi?: number;
  rsi?: number;
  sar?: number;
  time?: string;
  volume?: number;
};

type CrosshairValues = Omit<CrosshairInfo, "close" | "high" | "locked" | "low" | "open" | "time">;

const INDICATOR_SETTINGS_STORAGE_KEY = "gold-auto-analysis.indicator-settings.v2";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};

function formatNumber(value?: number): string {
  return typeof value === "number" ? value.toFixed(2) : "--";
}

function roundPrice(value: number): number {
  return Number(value.toFixed(2));
}

function hexToRgba(hex: string, alpha: number): string {
  const normalized = hex.replace("#", "");

  if (!/^[0-9a-f]{6}$/i.test(normalized)) {
    return `rgba(216, 168, 78, ${alpha})`;
  }

  const red = parseInt(normalized.slice(0, 2), 16);
  const green = parseInt(normalized.slice(2, 4), 16);
  const blue = parseInt(normalized.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function toChartTime(value: string): UTCTimestamp {
  return Math.floor(new Date(value).getTime() / 1000) as UTCTimestamp;
}

function toCandlestickData(candle: Candle): CandlestickData {
  return {
    time: toChartTime(candle.time),
    open: roundPrice(candle.open),
    high: roundPrice(candle.high),
    low: roundPrice(candle.low),
    close: roundPrice(candle.close),
  };
}

function movingAverageData(candles: Candle[], period: number): LineData[] {
  const values: LineData[] = [];
  let sum = 0;

  candles.forEach((candle, index) => {
    sum += candle.close;

    if (index >= period) {
      sum -= candles[index - period].close;
    }

    if (index >= period - 1) {
      values.push({
        time: toChartTime(candle.time),
        value: roundPrice(sum / period),
      });
    }
  });

  return values;
}

function toVolumeData(candles: Candle[]): HistogramData[] {
  return candles
    .filter((candle) => Number.isFinite(candle.volume))
    .map((candle) => ({
      time: toChartTime(candle.time),
      value: candle.volume ?? 0,
      color: candle.close >= candle.open ? "rgba(57, 201, 138, 0.32)" : "rgba(239, 107, 115, 0.32)",
    }));
}

function showLatestCandles(chart: IChartApi, dataLength: number): void {
  if (dataLength === 0) return;

  const visibleCount = Math.min(VISIBLE_CANDLE_COUNT, dataLength);
  chart.timeScale().setVisibleLogicalRange({
    from: dataLength - visibleCount - 0.5,
    to: dataLength + 1.5,
  });
}

function constantLine(candles: Candle[], value: number): LineData[] {
  return candles.map((candle) => ({ time: toChartTime(candle.time), value }));
}

function ema(values: number[], period: number): Array<number | undefined> {
  const result: Array<number | undefined> = [];
  const multiplier = 2 / (period + 1);
  let previous: number | undefined;

  values.forEach((value, index) => {
    if (index < period - 1) {
      result.push(undefined);
      return;
    }

    if (index === period - 1) {
      previous = values.slice(0, period).reduce((sum, item) => sum + item, 0) / period;
    } else if (previous !== undefined) {
      previous = (value - previous) * multiplier + previous;
    }

    result.push(previous);
  });

  return result;
}

function emaOptional(values: Array<number | undefined>, period: number): Array<number | undefined> {
  const result: Array<number | undefined> = [];
  const buffer: number[] = [];
  const multiplier = 2 / (period + 1);
  let previous: number | undefined;

  values.forEach((value) => {
    if (value === undefined) {
      result.push(undefined);
      return;
    }

    buffer.push(value);

    if (buffer.length < period) {
      result.push(undefined);
      return;
    }

    if (buffer.length === period) {
      previous = buffer.reduce((sum, item) => sum + item, 0) / period;
    } else if (previous !== undefined) {
      previous = (value - previous) * multiplier + previous;
    }

    result.push(previous);
  });

  return result;
}

function calculateMacd(candles: Candle[], fast: number, slow: number, signalPeriod: number) {
  const closes = candles.map((candle) => candle.close);
  const fastEma = ema(closes, fast);
  const slowEma = ema(closes, slow);
  const macdValues = closes.map((_close, index) =>
    fastEma[index] !== undefined && slowEma[index] !== undefined ? fastEma[index]! - slowEma[index]! : undefined,
  );
  const signalValues = emaOptional(macdValues, signalPeriod);

  const macdLine: LineData[] = [];
  const signalLine: LineData[] = [];
  const histogram: HistogramData[] = [];

  candles.forEach((candle, index) => {
    const macd = macdValues[index];
    const signal = signalValues[index];
    const time = toChartTime(candle.time);

    if (macd !== undefined) {
      macdLine.push({ time, value: Number(macd.toFixed(4)) });
    }

    if (macd !== undefined && signal !== undefined) {
      const hist = macd - signal;
      signalLine.push({ time, value: Number(signal.toFixed(4)) });
      histogram.push({
        time,
        value: Number(hist.toFixed(4)),
        color: hist >= 0 ? "rgba(57, 201, 138, 0.48)" : "rgba(239, 107, 115, 0.48)",
      });
    }
  });

  return { macdLine, signalLine, histogram };
}

function calculateRsi(candles: Candle[], period: number): LineData[] {
  if (candles.length <= period) return [];

  const values: LineData[] = [];
  let gain = 0;
  let loss = 0;

  for (let index = 1; index <= period; index += 1) {
    const change = candles[index].close - candles[index - 1].close;
    gain += Math.max(change, 0);
    loss += Math.max(-change, 0);
  }

  let averageGain = gain / period;
  let averageLoss = loss / period;

  for (let index = period; index < candles.length; index += 1) {
    if (index > period) {
      const change = candles[index].close - candles[index - 1].close;
      averageGain = (averageGain * (period - 1) + Math.max(change, 0)) / period;
      averageLoss = (averageLoss * (period - 1) + Math.max(-change, 0)) / period;
    }

    const rsi = averageLoss === 0 ? 100 : 100 - 100 / (1 + averageGain / averageLoss);
    values.push({ time: toChartTime(candles[index].time), value: Number(rsi.toFixed(2)) });
  }

  return values;
}

function calculateKdj(candles: Candle[], period: number, kPeriod: number, dPeriod: number) {
  const kLine: LineData[] = [];
  const dLine: LineData[] = [];
  const jLine: LineData[] = [];
  let k = 50;
  let d = 50;

  candles.forEach((candle, index) => {
    if (index < period - 1) return;

    const window = candles.slice(index - period + 1, index + 1);
    const high = Math.max(...window.map((item) => item.high));
    const low = Math.min(...window.map((item) => item.low));
    const rsv = high === low ? 50 : ((candle.close - low) / (high - low)) * 100;
    k = ((kPeriod - 1) * k + rsv) / kPeriod;
    d = ((dPeriod - 1) * d + k) / dPeriod;
    const j = 3 * k - 2 * d;
    const time = toChartTime(candle.time);

    kLine.push({ time, value: Number(k.toFixed(2)) });
    dLine.push({ time, value: Number(d.toFixed(2)) });
    jLine.push({ time, value: Number(j.toFixed(2)) });
  });

  return { kLine, dLine, jLine };
}

function calculateBoll(candles: Candle[], period: number, multiplier: number) {
  const upper: LineData[] = [];
  const middle: LineData[] = [];
  const lower: LineData[] = [];

  candles.forEach((candle, index) => {
    if (index < period - 1) return;

    const closes = candles.slice(index - period + 1, index + 1).map((item) => item.close);
    const mean = closes.reduce((sum, value) => sum + value, 0) / period;
    const variance = closes.reduce((sum, value) => sum + (value - mean) ** 2, 0) / period;
    const deviation = Math.sqrt(variance) * multiplier;
    const time = toChartTime(candle.time);

    upper.push({ time, value: roundPrice(mean + deviation) });
    middle.push({ time, value: roundPrice(mean) });
    lower.push({ time, value: roundPrice(mean - deviation) });
  });

  return { upper, middle, lower };
}

function calculateSar(candles: Candle[], step: number, maxStep: number): LineData[] {
  if (candles.length < 2) return [];

  const values: LineData[] = [];
  let rising = candles[1].close >= candles[0].close;
  let acceleration = step;
  let extremePoint = rising ? candles[1].high : candles[1].low;
  let sar = rising ? candles[0].low : candles[0].high;

  for (let index = 2; index < candles.length; index += 1) {
    const candle = candles[index];
    sar = sar + acceleration * (extremePoint - sar);

    if (rising) {
      sar = Math.min(sar, candles[index - 1].low, candles[index - 2].low);
      if (candle.low < sar) {
        rising = false;
        sar = extremePoint;
        extremePoint = candle.low;
        acceleration = step;
      } else if (candle.high > extremePoint) {
        extremePoint = candle.high;
        acceleration = Math.min(acceleration + step, maxStep);
      }
    } else {
      sar = Math.max(sar, candles[index - 1].high, candles[index - 2].high);
      if (candle.high > sar) {
        rising = true;
        sar = extremePoint;
        extremePoint = candle.high;
        acceleration = step;
      } else if (candle.low < extremePoint) {
        extremePoint = candle.low;
        acceleration = Math.min(acceleration + step, maxStep);
      }
    }

    values.push({ time: toChartTime(candle.time), value: roundPrice(sar) });
  }

  return values;
}

function calculateAdx(candles: Candle[], period: number) {
  const adxLine: LineData[] = [];
  const plusLine: LineData[] = [];
  const minusLine: LineData[] = [];

  if (candles.length <= period * 2) {
    return { adxLine, plusLine, minusLine };
  }

  const trueRanges: number[] = [];
  const plusDm: number[] = [];
  const minusDm: number[] = [];

  for (let index = 1; index < candles.length; index += 1) {
    const current = candles[index];
    const previous = candles[index - 1];
    const upMove = current.high - previous.high;
    const downMove = previous.low - current.low;

    trueRanges.push(
      Math.max(current.high - current.low, Math.abs(current.high - previous.close), Math.abs(current.low - previous.close)),
    );
    plusDm.push(upMove > downMove && upMove > 0 ? upMove : 0);
    minusDm.push(downMove > upMove && downMove > 0 ? downMove : 0);
  }

  let smoothedTr = trueRanges.slice(0, period).reduce((sum, value) => sum + value, 0);
  let smoothedPlus = plusDm.slice(0, period).reduce((sum, value) => sum + value, 0);
  let smoothedMinus = minusDm.slice(0, period).reduce((sum, value) => sum + value, 0);
  const dxValues: Array<number | undefined> = Array(period).fill(undefined);

  for (let index = period; index < trueRanges.length; index += 1) {
    smoothedTr = smoothedTr - smoothedTr / period + trueRanges[index];
    smoothedPlus = smoothedPlus - smoothedPlus / period + plusDm[index];
    smoothedMinus = smoothedMinus - smoothedMinus / period + minusDm[index];

    const plusDi = smoothedTr === 0 ? 0 : (100 * smoothedPlus) / smoothedTr;
    const minusDi = smoothedTr === 0 ? 0 : (100 * smoothedMinus) / smoothedTr;
    const dx = plusDi + minusDi === 0 ? 0 : (100 * Math.abs(plusDi - minusDi)) / (plusDi + minusDi);
    const candle = candles[index + 1];

    plusLine.push({ time: toChartTime(candle.time), value: Number(plusDi.toFixed(2)) });
    minusLine.push({ time: toChartTime(candle.time), value: Number(minusDi.toFixed(2)) });
    dxValues.push(dx);
  }

  const adxValues = emaOptional(dxValues, period);
  candles.forEach((candle, index) => {
    const adx = adxValues[index - 1];

    if (adx !== undefined) {
      adxLine.push({ time: toChartTime(candle.time), value: Number(adx.toFixed(2)) });
    }
  });

  return { adxLine, plusLine, minusLine };
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function lineWidth(value: number): 1 | 2 | 3 | 4 {
  const rounded = Math.round(value);
  if (rounded <= 1) return 1;
  if (rounded === 2) return 2;
  if (rounded === 3) return 3;
  return 4;
}

function mergeIndicatorSettings(value: unknown): IndicatorSettings {
  const source = isRecord(value) ? value : {};
  const settings: IndicatorSettings = {
    macd: { ...defaultIndicators.macd, ...(isRecord(source.macd) ? source.macd : {}) },
    rsi: { ...defaultIndicators.rsi, ...(isRecord(source.rsi) ? source.rsi : {}) },
    kdj: { ...defaultIndicators.kdj, ...(isRecord(source.kdj) ? source.kdj : {}) },
    boll: { ...defaultIndicators.boll, ...(isRecord(source.boll) ? source.boll : {}) },
    sar: { ...defaultIndicators.sar, ...(isRecord(source.sar) ? source.sar : {}) },
    adx: { ...defaultIndicators.adx, ...(isRecord(source.adx) ? source.adx : {}) },
  };

  if (typeof settings.sar.size !== "number" || settings.sar.size < 0.5) {
    settings.sar.size = defaultIndicators.sar.size;
  }

  return settings;
}

function readInitialIndicatorSettings(): IndicatorSettings {
  if (typeof window === "undefined") return defaultIndicators;

  try {
    return mergeIndicatorSettings(JSON.parse(window.localStorage.getItem(INDICATOR_SETTINGS_STORAGE_KEY) ?? "{}"));
  } catch {
    return defaultIndicators;
  }
}

function addLineValues(
  lookup: Map<number, CrosshairValues>,
  items: LineData[],
  key: keyof CrosshairValues,
): void {
  items.forEach((item) => {
    const time = Number(item.time);
    lookup.set(time, { ...lookup.get(time), [key]: item.value });
  });
}

function addHistogramValues(
  lookup: Map<number, CrosshairValues>,
  items: HistogramData[],
  key: keyof CrosshairValues,
): void {
  items.forEach((item) => {
    const time = Number(item.time);
    lookup.set(time, { ...lookup.get(time), [key]: item.value });
  });
}

export function ChartPanel({ candles, state }: { candles: Candle[]; state: MarketState | null }) {
  const [crosshairInfo, setCrosshairInfo] = useState<CrosshairInfo | null>(null);
  const [indicatorSettings, setIndicatorSettings] = useState<IndicatorSettings>(readInitialIndicatorSettings);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const ma30Ref = useRef<ISeriesApi<"Line"> | null>(null);
  const ma60Ref = useRef<ISeriesApi<"Line"> | null>(null);
  const volumeRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const indicatorSeriesRef = useRef<SeriesRefs>({});
  const candlesRef = useRef<Candle[]>([]);
  const chartDataLengthRef = useRef(0);
  const fittedIntervalRef = useRef<MarketState["interval"] | null>(null);
  const indicatorValuesRef = useRef<Map<number, CrosshairValues>>(new Map());
  const lockedCrosshairRef = useRef(false);
  const latestCandle = candles.at(-1);
  const indicators = state?.indicators;
  const intervalLabel = intervalLabels[state?.interval ?? "5min"];

  const chartData = useMemo(
    () =>
      candles
        .filter((candle) =>
          [candle.open, candle.high, candle.low, candle.close].every((value) => Number.isFinite(value)),
        )
        .map(toCandlestickData),
    [candles],
  );

  useEffect(() => {
    candlesRef.current = candles;
    chartDataLengthRef.current = chartData.length;
  }, [candles, chartData.length]);

  useEffect(() => {
    try {
      window.localStorage.setItem(INDICATOR_SETTINGS_STORAGE_KEY, JSON.stringify(indicatorSettings));
    } catch {
      // Ignore storage failures so chart controls keep working in restricted browser modes.
    }
  }, [indicatorSettings]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { color: "#0a1118" },
        textColor: "#9fb0c1",
      },
      grid: {
        vertLines: { color: "rgba(143, 161, 179, 0.13)" },
        horzLines: { color: "rgba(143, 161, 179, 0.13)" },
      },
      rightPriceScale: {
        borderColor: "rgba(143, 161, 179, 0.22)",
        scaleMargins: {
          top: 0.05,
          bottom: 0.43,
        },
      },
      timeScale: {
        borderColor: "rgba(143, 161, 179, 0.22)",
        barSpacing: 4,
        minBarSpacing: 2,
        rightOffset: 8,
        timeVisible: true,
        secondsVisible: false,
      },
      crosshair: {
        mode: 1,
      },
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#39c98a",
      downColor: "#ef6b73",
      borderUpColor: "#39c98a",
      borderDownColor: "#ef6b73",
      wickUpColor: "#39c98a",
      wickDownColor: "#ef6b73",
      borderVisible: false,
      priceFormat: {
        type: "price",
        precision: 2,
        minMove: 0.01,
      },
    });
    const ma30Series = chart.addSeries(LineSeries, {
      color: "#d8a84e",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const ma60Series = chart.addSeries(LineSeries, {
      color: "#37b7b0",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceLineVisible: false,
      lastValueVisible: false,
      priceScaleId: "volume",
    });
    const bollUpper = chart.addSeries(LineSeries, {
      color: "rgba(216, 168, 78, 0.72)",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const bollMiddle = chart.addSeries(LineSeries, {
      color: "rgba(143, 161, 179, 0.64)",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const bollLower = chart.addSeries(LineSeries, {
      color: "rgba(216, 168, 78, 0.72)",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const sarDots = chart.addSeries(LineSeries, {
      color: defaultIndicators.sar.color,
      lineVisible: false,
      pointMarkersVisible: true,
      pointMarkersRadius: defaultIndicators.sar.size,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const macdHist = chart.addSeries(HistogramSeries, {
      priceScaleId: "macd",
      priceFormat: { type: "price", precision: 4, minMove: 0.0001 },
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const macdLine = chart.addSeries(LineSeries, {
      color: defaultIndicators.macd.color,
      lineWidth: 1,
      priceScaleId: "macd",
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const macdSignal = chart.addSeries(LineSeries, {
      color: defaultIndicators.macd.signalColor,
      lineWidth: 1,
      priceScaleId: "macd",
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const rsi = chart.addSeries(LineSeries, {
      color: defaultIndicators.rsi.color,
      lineWidth: 1,
      priceScaleId: "rsi",
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const rsiUpper = chart.addSeries(LineSeries, {
      color: "rgba(239, 107, 115, 0.52)",
      lineWidth: 1,
      priceScaleId: "rsi",
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const rsiLower = chart.addSeries(LineSeries, {
      color: "rgba(57, 201, 138, 0.52)",
      lineWidth: 1,
      priceScaleId: "rsi",
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const kdjK = chart.addSeries(LineSeries, {
      color: defaultIndicators.kdj.kColor,
      lineWidth: 1,
      priceScaleId: "kdj",
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const kdjD = chart.addSeries(LineSeries, {
      color: defaultIndicators.kdj.dColor,
      lineWidth: 1,
      priceScaleId: "kdj",
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const kdjJ = chart.addSeries(LineSeries, {
      color: defaultIndicators.kdj.jColor,
      lineWidth: 1,
      priceScaleId: "kdj",
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const adx = chart.addSeries(LineSeries, {
      color: defaultIndicators.adx.adxColor,
      lineWidth: 1,
      priceScaleId: "adx",
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const plusDi = chart.addSeries(LineSeries, {
      color: defaultIndicators.adx.plusColor,
      lineWidth: 1,
      priceScaleId: "adx",
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const minusDi = chart.addSeries(LineSeries, {
      color: defaultIndicators.adx.minusColor,
      lineWidth: 1,
      priceScaleId: "adx",
      priceLineVisible: false,
      lastValueVisible: false,
    });

    chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.86, bottom: 0 } });
    chart.priceScale("macd").applyOptions({ scaleMargins: { top: 0.71, bottom: 0.14 } });
    chart.priceScale("rsi").applyOptions({ scaleMargins: { top: 0.58, bottom: 0.29 } });
    chart.priceScale("kdj").applyOptions({ scaleMargins: { top: 0.45, bottom: 0.42 } });
    chart.priceScale("adx").applyOptions({ scaleMargins: { top: 0.32, bottom: 0.55 } });

    const resolveCandleIndex = (
      param: Parameters<typeof chart.subscribeCrosshairMove>[0] extends (arg: infer P) => void ? P : never,
    ) => {
      const logical =
        typeof param.logical === "number"
          ? param.logical
          : param.point
            ? chart.timeScale().coordinateToLogical(param.point.x)
            : undefined;

      if (typeof logical !== "number" || !Number.isFinite(logical)) return undefined;

      const index = Math.round(logical);
      return index >= 0 && index < candlesRef.current.length ? index : undefined;
    };

    const updateCrosshairInfo = (
      param: Parameters<typeof chart.subscribeCrosshairMove>[0] extends (arg: infer P) => void ? P : never,
      locked: boolean,
    ) => {
      const candleIndex = resolveCandleIndex(param);

      if (candleIndex === undefined) {
        if (!lockedCrosshairRef.current) {
          setCrosshairInfo(null);
        }
        return;
      }

      const sourceCandle = candlesRef.current[candleIndex];
      const candleSeries = seriesRef.current;

      if (!sourceCandle || !candleSeries) {
        setCrosshairInfo(null);
        return;
      }

      const time = toChartTime(sourceCandle.time);
      const indicatorValues = indicatorValuesRef.current.get(Number(time));
      const candle = param.seriesData.get(candleSeries) as CandlestickData | undefined;
      lockedCrosshairRef.current = locked;

      setCrosshairInfo({
        ...indicatorValues,
        close: candle?.close ?? sourceCandle.close,
        high: candle?.high ?? sourceCandle.high,
        locked,
        low: candle?.low ?? sourceCandle.low,
        open: candle?.open ?? sourceCandle.open,
        time: new Date(sourceCandle.time).toLocaleString("zh-CN"),
      });
    };

    chartRef.current = chart;
    seriesRef.current = series;
    ma30Ref.current = ma30Series;
    ma60Ref.current = ma60Series;
    volumeRef.current = volumeSeries;
    indicatorSeriesRef.current = {
      bollUpper,
      bollMiddle,
      bollLower,
      sarDots,
      macdLine,
      macdSignal,
      macdHist,
      rsi,
      rsiUpper,
      rsiLower,
      kdjK,
      kdjD,
      kdjJ,
      adx,
      plusDi,
      minusDi,
    };
    const handleCrosshairMove = (
      param: Parameters<typeof chart.subscribeCrosshairMove>[0] extends (arg: infer P) => void ? P : never,
    ) => {
      if (!lockedCrosshairRef.current) {
        updateCrosshairInfo(param, false);
      }
    };
    const handleClick = (
      param: Parameters<typeof chart.subscribeClick>[0] extends (arg: infer P) => void ? P : never,
    ) => updateCrosshairInfo(param, true);

    chart.subscribeCrosshairMove(handleCrosshairMove);
    chart.subscribeClick(handleClick);

    const resizeObserver = new ResizeObserver(() => {
      if (fittedIntervalRef.current === null) {
        showLatestCandles(chart, chartDataLengthRef.current);
      }
    });
    resizeObserver.observe(container);

    return () => {
      chart.unsubscribeCrosshairMove(handleCrosshairMove);
      chart.unsubscribeClick(handleClick);
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      ma30Ref.current = null;
      ma60Ref.current = null;
      volumeRef.current = null;
      indicatorSeriesRef.current = {};
    };
  }, []);

  useEffect(() => {
    if (!seriesRef.current || !chartRef.current) return;

    const series = indicatorSeriesRef.current;
    const ma30Data = movingAverageData(candles, 30);
    const ma60Data = movingAverageData(candles, 60);
    const volumeData = toVolumeData(candles);
    const boll = calculateBoll(candles, indicatorSettings.boll.period, indicatorSettings.boll.multiplier);
    const sarData = calculateSar(candles, indicatorSettings.sar.step, indicatorSettings.sar.max);
    const macd = calculateMacd(
      candles,
      indicatorSettings.macd.fast,
      indicatorSettings.macd.slow,
      indicatorSettings.macd.signal,
    );
    const rsiData = calculateRsi(candles, indicatorSettings.rsi.period);
    const kdj = calculateKdj(candles, indicatorSettings.kdj.period, indicatorSettings.kdj.k, indicatorSettings.kdj.d);
    const adx = calculateAdx(candles, indicatorSettings.adx.period);
    const lookup = new Map<number, CrosshairValues>();

    addLineValues(lookup, ma30Data, "ma30");
    addLineValues(lookup, ma60Data, "ma60");
    addHistogramValues(lookup, volumeData, "volume");
    addLineValues(lookup, boll.upper, "bollUpper");
    addLineValues(lookup, boll.middle, "bollMiddle");
    addLineValues(lookup, boll.lower, "bollLower");
    addLineValues(lookup, sarData, "sar");
    addLineValues(lookup, macd.macdLine, "macd");
    addLineValues(lookup, macd.signalLine, "macdSignal");
    addHistogramValues(lookup, macd.histogram, "macdHist");
    addLineValues(lookup, rsiData, "rsi");
    addLineValues(lookup, kdj.kLine, "kdjK");
    addLineValues(lookup, kdj.dLine, "kdjD");
    addLineValues(lookup, kdj.jLine, "kdjJ");
    addLineValues(lookup, adx.adxLine, "adx");
    addLineValues(lookup, adx.plusLine, "plusDi");
    addLineValues(lookup, adx.minusLine, "minusDi");
    indicatorValuesRef.current = lookup;

    seriesRef.current.setData(chartData);
    ma30Ref.current?.setData(ma30Data);
    ma60Ref.current?.setData(ma60Data);
    volumeRef.current?.setData(volumeData);

    if (indicatorSettings.boll.enabled) {
      const bollColor = indicatorSettings.boll.color;
      const bollWidth = lineWidth(indicatorSettings.boll.width);
      series.bollUpper?.applyOptions({ color: bollColor, lineWidth: bollWidth });
      series.bollMiddle?.applyOptions({ color: hexToRgba(bollColor, 0.58), lineWidth: bollWidth });
      series.bollLower?.applyOptions({ color: bollColor, lineWidth: bollWidth });
      series.bollUpper?.setData(boll.upper);
      series.bollMiddle?.setData(boll.middle);
      series.bollLower?.setData(boll.lower);
    } else {
      series.bollUpper?.setData([]);
      series.bollMiddle?.setData([]);
      series.bollLower?.setData([]);
    }

    if (indicatorSettings.sar.enabled) {
      series.sarDots?.applyOptions({
        color: indicatorSettings.sar.color,
        pointMarkersRadius: clampNumber(indicatorSettings.sar.size, 0.5, 6),
      });
      series.sarDots?.setData(sarData);
    } else {
      series.sarDots?.setData([]);
    }

    if (indicatorSettings.macd.enabled) {
      const macdWidth = lineWidth(indicatorSettings.macd.width);
      series.macdLine?.applyOptions({ color: indicatorSettings.macd.color, lineWidth: macdWidth });
      series.macdSignal?.applyOptions({ color: indicatorSettings.macd.signalColor, lineWidth: macdWidth });
      series.macdLine?.setData(macd.macdLine);
      series.macdSignal?.setData(macd.signalLine);
      series.macdHist?.setData(macd.histogram);
    } else {
      series.macdLine?.setData([]);
      series.macdSignal?.setData([]);
      series.macdHist?.setData([]);
    }

    if (indicatorSettings.rsi.enabled) {
      series.rsi?.applyOptions({
        color: indicatorSettings.rsi.color,
        lineWidth: lineWidth(indicatorSettings.rsi.width),
      });
      series.rsi?.setData(rsiData);
      series.rsiUpper?.setData(constantLine(candles, indicatorSettings.rsi.overbought));
      series.rsiLower?.setData(constantLine(candles, indicatorSettings.rsi.oversold));
    } else {
      series.rsi?.setData([]);
      series.rsiUpper?.setData([]);
      series.rsiLower?.setData([]);
    }

    if (indicatorSettings.kdj.enabled) {
      const kdjWidth = lineWidth(indicatorSettings.kdj.width);
      series.kdjK?.applyOptions({ color: indicatorSettings.kdj.kColor, lineWidth: kdjWidth });
      series.kdjD?.applyOptions({ color: indicatorSettings.kdj.dColor, lineWidth: kdjWidth });
      series.kdjJ?.applyOptions({ color: indicatorSettings.kdj.jColor, lineWidth: kdjWidth });
      series.kdjK?.setData(kdj.kLine);
      series.kdjD?.setData(kdj.dLine);
      series.kdjJ?.setData(kdj.jLine);
    } else {
      series.kdjK?.setData([]);
      series.kdjD?.setData([]);
      series.kdjJ?.setData([]);
    }

    if (indicatorSettings.adx.enabled) {
      const adxWidth = lineWidth(indicatorSettings.adx.width);
      series.adx?.applyOptions({ color: indicatorSettings.adx.adxColor, lineWidth: adxWidth });
      series.plusDi?.applyOptions({ color: indicatorSettings.adx.plusColor, lineWidth: adxWidth });
      series.minusDi?.applyOptions({ color: indicatorSettings.adx.minusColor, lineWidth: adxWidth });
      series.adx?.setData(adx.adxLine);
      series.plusDi?.setData(adx.plusLine);
      series.minusDi?.setData(adx.minusLine);
    } else {
      series.adx?.setData([]);
      series.plusDi?.setData([]);
      series.minusDi?.setData([]);
    }

    if (chartData.length > 0 && fittedIntervalRef.current !== (state?.interval ?? "5min")) {
      showLatestCandles(chartRef.current, chartData.length);
      fittedIntervalRef.current = state?.interval ?? "5min";
    }
  }, [candles, chartData, indicatorSettings, state?.interval]);

  function toggleIndicator(key: IndicatorKey) {
    setIndicatorSettings((current) => ({
      ...current,
      [key]: {
        ...current[key],
        enabled: !current[key].enabled,
      },
    }));
  }

  function updateIndicator<T extends IndicatorKey, K extends keyof IndicatorSettings[T]>(
    key: T,
    field: K,
    value: number,
    min: number,
    max: number,
  ) {
    setIndicatorSettings((current) => ({
      ...current,
      [key]: {
        ...current[key],
        [field]: clampNumber(value, min, max),
      },
    }));
  }

  function updateIndicatorColor<T extends IndicatorKey, K extends keyof IndicatorSettings[T]>(
    key: T,
    field: K,
    value: string,
  ) {
    setIndicatorSettings((current) => ({
      ...current,
      [key]: {
        ...current[key],
        [field]: value,
      },
    }));
  }

  function unlockCrosshair() {
    lockedCrosshairRef.current = false;
    setCrosshairInfo(null);
  }

  function resetIndicatorSettings() {
    setIndicatorSettings(defaultIndicators);
  }

  return (
    <section className="panel chart-panel">
      <div className="panel-header">
        <div>
          <span className="panel-kicker">实时行情结构</span>
          <h2>黄金 {intervalLabel}图</h2>
        </div>
        <span>{state?.providerMessage ?? "等待行情数据"}</span>
      </div>

      <div className="price-board">
        <div>
          <span className="label">Open</span>
          <strong>{formatNumber(latestCandle?.open)}</strong>
        </div>
        <div>
          <span className="label">High</span>
          <strong>{formatNumber(latestCandle?.high)}</strong>
        </div>
        <div>
          <span className="label">Low</span>
          <strong>{formatNumber(latestCandle?.low)}</strong>
        </div>
        <div>
          <span className="label">Close</span>
          <strong>{formatNumber(latestCandle?.close)}</strong>
        </div>
      </div>

      <div className="chart-shell">
        <div className={`chart-readout${crosshairInfo?.locked ? " locked" : ""}`}>
          {crosshairInfo ? (
            <>
              {crosshairInfo.locked && <span className="readout-badge">已锁定</span>}
              <strong>{crosshairInfo.time}</strong>
              <span>O {formatNumber(crosshairInfo.open)}</span>
              <span>H {formatNumber(crosshairInfo.high)}</span>
              <span>L {formatNumber(crosshairInfo.low)}</span>
              <span>C {formatNumber(crosshairInfo.close)}</span>
              <span>MA30 {formatNumber(crosshairInfo.ma30)}</span>
              <span>MA60 {formatNumber(crosshairInfo.ma60)}</span>
              <span>VOL {formatNumber(crosshairInfo.volume)}</span>
              {indicatorSettings.macd.enabled && (
                <span>
                  MACD {formatNumber(crosshairInfo.macd)} / {formatNumber(crosshairInfo.macdSignal)} /{" "}
                  {formatNumber(crosshairInfo.macdHist)}
                </span>
              )}
              {indicatorSettings.rsi.enabled && <span>RSI {formatNumber(crosshairInfo.rsi)}</span>}
              {indicatorSettings.kdj.enabled && (
                <span>
                  KDJ {formatNumber(crosshairInfo.kdjK)} / {formatNumber(crosshairInfo.kdjD)} /{" "}
                  {formatNumber(crosshairInfo.kdjJ)}
                </span>
              )}
              {indicatorSettings.boll.enabled && (
                <span>
                  BOLL {formatNumber(crosshairInfo.bollUpper)} / {formatNumber(crosshairInfo.bollMiddle)} /{" "}
                  {formatNumber(crosshairInfo.bollLower)}
                </span>
              )}
              {indicatorSettings.sar.enabled && <span>SAR {formatNumber(crosshairInfo.sar)}</span>}
              {indicatorSettings.adx.enabled && (
                <span>
                  ADX {formatNumber(crosshairInfo.adx)} / +DI {formatNumber(crosshairInfo.plusDi)} / -DI{" "}
                  {formatNumber(crosshairInfo.minusDi)}
                </span>
              )}
              {crosshairInfo.locked && (
                <button onClick={unlockCrosshair} type="button">
                  取消锁定
                </button>
              )}
            </>
          ) : (
            <span>移动鼠标查看当前位置数据，点击任意位置可锁定读数</span>
          )}
        </div>
        <div ref={containerRef} className="candlestick-chart" />
        {chartData.length === 0 && <p className="chart-empty muted">暂无 K 线数据</p>}
      </div>

      <div className="indicator-dock">
        <div className="indicator-tabs" role="group" aria-label="技术指标">
          {(Object.keys(indicatorLabels) as IndicatorKey[]).map((key) => (
            <button
              className={indicatorSettings[key].enabled ? "active" : ""}
              key={key}
              onClick={() => toggleIndicator(key)}
              type="button"
            >
              {indicatorLabels[key]}
            </button>
          ))}
          <button className="indicator-reset" onClick={resetIndicatorSettings} type="button">
            重置
          </button>
        </div>

        <div className="indicator-settings">
          {indicatorSettings.macd.enabled && (
            <div className="indicator-config">
              <strong>MACD</strong>
              <NumberField label="快线" value={indicatorSettings.macd.fast} onChange={(value) => updateIndicator("macd", "fast", value, 2, 60)} />
              <NumberField label="慢线" value={indicatorSettings.macd.slow} onChange={(value) => updateIndicator("macd", "slow", value, 3, 120)} />
              <NumberField label="信号" value={indicatorSettings.macd.signal} onChange={(value) => updateIndicator("macd", "signal", value, 2, 60)} />
              <ColorField label="线色" value={indicatorSettings.macd.color} onChange={(value) => updateIndicatorColor("macd", "color", value)} />
              <ColorField label="信号色" value={indicatorSettings.macd.signalColor} onChange={(value) => updateIndicatorColor("macd", "signalColor", value)} />
              <NumberField label="粗细" value={indicatorSettings.macd.width} onChange={(value) => updateIndicator("macd", "width", value, 1, 5)} />
            </div>
          )}
          {indicatorSettings.rsi.enabled && (
            <div className="indicator-config">
              <strong>RSI</strong>
              <NumberField label="周期" value={indicatorSettings.rsi.period} onChange={(value) => updateIndicator("rsi", "period", value, 2, 80)} />
              <NumberField label="超买" value={indicatorSettings.rsi.overbought} onChange={(value) => updateIndicator("rsi", "overbought", value, 50, 100)} />
              <NumberField label="超卖" value={indicatorSettings.rsi.oversold} onChange={(value) => updateIndicator("rsi", "oversold", value, 0, 50)} />
              <ColorField label="颜色" value={indicatorSettings.rsi.color} onChange={(value) => updateIndicatorColor("rsi", "color", value)} />
              <NumberField label="粗细" value={indicatorSettings.rsi.width} onChange={(value) => updateIndicator("rsi", "width", value, 1, 5)} />
            </div>
          )}
          {indicatorSettings.kdj.enabled && (
            <div className="indicator-config">
              <strong>KDJ</strong>
              <NumberField label="周期" value={indicatorSettings.kdj.period} onChange={(value) => updateIndicator("kdj", "period", value, 2, 80)} />
              <NumberField label="K" value={indicatorSettings.kdj.k} onChange={(value) => updateIndicator("kdj", "k", value, 1, 20)} />
              <NumberField label="D" value={indicatorSettings.kdj.d} onChange={(value) => updateIndicator("kdj", "d", value, 1, 20)} />
              <ColorField label="K色" value={indicatorSettings.kdj.kColor} onChange={(value) => updateIndicatorColor("kdj", "kColor", value)} />
              <ColorField label="D色" value={indicatorSettings.kdj.dColor} onChange={(value) => updateIndicatorColor("kdj", "dColor", value)} />
              <ColorField label="J色" value={indicatorSettings.kdj.jColor} onChange={(value) => updateIndicatorColor("kdj", "jColor", value)} />
              <NumberField label="粗细" value={indicatorSettings.kdj.width} onChange={(value) => updateIndicator("kdj", "width", value, 1, 5)} />
            </div>
          )}
          {indicatorSettings.boll.enabled && (
            <div className="indicator-config">
              <strong>BOLL</strong>
              <NumberField label="周期" value={indicatorSettings.boll.period} onChange={(value) => updateIndicator("boll", "period", value, 2, 120)} />
              <NumberField label="倍数" step={0.1} value={indicatorSettings.boll.multiplier} onChange={(value) => updateIndicator("boll", "multiplier", value, 0.5, 5)} />
              <ColorField label="颜色" value={indicatorSettings.boll.color} onChange={(value) => updateIndicatorColor("boll", "color", value)} />
              <NumberField label="粗细" value={indicatorSettings.boll.width} onChange={(value) => updateIndicator("boll", "width", value, 1, 5)} />
            </div>
          )}
          {indicatorSettings.sar.enabled && (
            <div className="indicator-config">
              <strong>SAR</strong>
              <NumberField label="步长" step={0.01} value={indicatorSettings.sar.step} onChange={(value) => updateIndicator("sar", "step", value, 0.01, 0.2)} />
              <NumberField label="上限" step={0.01} value={indicatorSettings.sar.max} onChange={(value) => updateIndicator("sar", "max", value, 0.02, 1)} />
              <ColorField label="颜色" value={indicatorSettings.sar.color} onChange={(value) => updateIndicatorColor("sar", "color", value)} />
              <NumberField label="点径" step={0.1} value={indicatorSettings.sar.size} onChange={(value) => updateIndicator("sar", "size", value, 0.5, 6)} />
            </div>
          )}
          {indicatorSettings.adx.enabled && (
            <div className="indicator-config">
              <strong>ADX</strong>
              <NumberField label="周期" value={indicatorSettings.adx.period} onChange={(value) => updateIndicator("adx", "period", value, 2, 80)} />
              <ColorField label="ADX色" value={indicatorSettings.adx.adxColor} onChange={(value) => updateIndicatorColor("adx", "adxColor", value)} />
              <ColorField label="+DI色" value={indicatorSettings.adx.plusColor} onChange={(value) => updateIndicatorColor("adx", "plusColor", value)} />
              <ColorField label="-DI色" value={indicatorSettings.adx.minusColor} onChange={(value) => updateIndicatorColor("adx", "minusColor", value)} />
              <NumberField label="粗细" value={indicatorSettings.adx.width} onChange={(value) => updateIndicator("adx", "width", value, 1, 5)} />
            </div>
          )}
        </div>
      </div>

      <div className="chart-footer">
        <strong>{latestCandle ? new Date(latestCandle.time).toLocaleString("zh-CN") : "--"}</strong>
        <span>
          显示 {Math.min(VISIBLE_CANDLE_COUNT, chartData.length)} 根 / MA30 {formatNumber(indicators?.ma30)} / MA60{" "}
          {formatNumber(indicators?.ma60)} / ATR14 {formatNumber(indicators?.atr14)}
        </span>
      </div>
    </section>
  );
}

function NumberField({
  label,
  onChange,
  step = 1,
  value,
}: {
  label: string;
  onChange: (value: number) => void;
  step?: number;
  value: number;
}) {
  return (
    <label>
      <span>{label}</span>
      <input
        onChange={(event) => onChange(Number(event.target.value))}
        step={step}
        type="number"
        value={value}
      />
    </label>
  );
}

function ColorField({
  label,
  onChange,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  value: string;
}) {
  return (
    <label className="color-field">
      <span>{label}</span>
      <input
        onChange={(event) => onChange(event.target.value)}
        type="color"
        value={value}
      />
    </label>
  );
}
