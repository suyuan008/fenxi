import type { Candle, IndicatorSnapshot, Signal } from "../types.js";

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

export type DetectSignalsInput = {
  latestCandle: Candle;
  previousCandles: Candle[];
  indicators: IndicatorSnapshot;
};

function maxHigh(candles: Candle[]): number | undefined {
  if (candles.length === 0) {
    return undefined;
  }

  return Math.max(...candles.map((candle) => candle.high));
}

function minLow(candles: Candle[]): number | undefined {
  if (candles.length === 0) {
    return undefined;
  }

  return Math.min(...candles.map((candle) => candle.low));
}

function closeLocation(candle: Candle): number | undefined {
  const range = candle.high - candle.low;

  if (range <= 0) {
    return undefined;
  }

  return (candle.close - candle.low) / range;
}

function signal(
  code: Signal["code"],
  label: string,
  severity: Signal["severity"],
  detail: string,
): Signal {
  return { code, label, severity, detail };
}

export function detectSignals(input: DetectSignalsInput): Signal[] {
  const { latestCandle, previousCandles, indicators } = input;
  const signals: Signal[] = [];
  const { close } = latestCandle;
  const trueRange = latestCandle.high - latestCandle.low;
  const location = closeLocation(latestCandle);

  if (isFiniteNumber(indicators.ma30) && isFiniteNumber(indicators.ma60)) {
    if (close < indicators.ma30 && indicators.ma30 < indicators.ma60) {
      signals.push(
        signal(
          "trend_bearish",
          "均线空头",
          "medium",
          "收盘价低于MA30，且MA30低于MA60，短线趋势偏空。",
        ),
      );
    } else if (close > indicators.ma30 && indicators.ma30 > indicators.ma60) {
      signals.push(
        signal(
          "trend_bullish",
          "均线多头",
          "medium",
          "收盘价高于MA30，且MA30高于MA60，短线趋势偏多。",
        ),
      );
    } else {
      signals.push(
        signal(
          "trend_range",
          "均线震荡",
          "low",
          "价格与均线排列不一致，趋势信号偏震荡。",
        ),
      );
    }
  }

  const volume = latestCandle.volume;
  const averageVolume = indicators.volumeAverage20;
  const hasVolume = isFiniteNumber(volume);
  const hasActionableAverageVolume =
    isFiniteNumber(averageVolume) && averageVolume > 0;

  if (
    hasVolume &&
    hasActionableAverageVolume &&
    volume > averageVolume * 1.5
  ) {
    signals.push(
      signal(
        "volume_spike",
        "成交量放大",
        "medium",
        "当前成交量显著高于20周期均量。",
      ),
    );
  } else if (!hasVolume || !hasActionableAverageVolume) {
    signals.push(
      signal(
        "volume_unavailable",
        "成交量不可用",
        "low",
        "当前成交量或20周期均量缺失，无法判断量能变化。",
      ),
    );
  }

  const priorHigh = maxHigh(previousCandles);
  const priorLow = minLow(previousCandles);

  const upperWick = latestCandle.high - Math.max(latestCandle.open, latestCandle.close);
  const lowerWick = Math.min(latestCandle.open, latestCandle.close) - latestCandle.low;
  const body = Math.abs(latestCandle.close - latestCandle.open);

  if (isFiniteNumber(priorHigh) && close > priorHigh) {
    signals.push(
      signal(
        "breakout_up",
        "向上突破",
        "high",
        "收盘价突破前序K线高点。",
      ),
    );
  }

  if (isFiniteNumber(priorLow) && close < priorLow) {
    signals.push(
      signal(
        "breakout_down",
        "向下突破",
        "high",
        "收盘价跌破前序K线低点。",
      ),
    );
  }

  if (
    (isFiniteNumber(priorHigh) &&
      latestCandle.high > priorHigh &&
      close < priorHigh &&
      upperWick > Math.max(body, trueRange * 0.28)) ||
    (isFiniteNumber(priorLow) &&
      latestCandle.low < priorLow &&
      close > priorLow &&
      lowerWick > Math.max(body, trueRange * 0.28))
  ) {
    signals.push(
      signal(
        "false_breakout_risk",
        "假突破风险",
        "high",
        "价格扫过前高/前低后收回，日内黄金容易出现诱多诱空，追单需降权。",
      ),
    );
  }

  if (indicators.macd && isFiniteNumber(indicators.macd.histogram)) {
    signals.push(
      indicators.macd.histogram >= 0
        ? signal(
            "macd_momentum_up",
            "MACD动能向上",
            "medium",
            "MACD柱线非负，动能偏向上。",
          )
        : signal(
            "macd_momentum_down",
            "MACD动能向下",
            "medium",
            "MACD柱线为负，动能偏向下。",
          ),
    );
  }

  if (
    isFiniteNumber(indicators.atr14) &&
    indicators.atr14 > 0 &&
    trueRange > indicators.atr14 * 1.5
  ) {
    signals.push(
      signal(
        "high_volatility",
        "高波动",
        "high",
        "当前K线真实波幅显著高于ATR14。",
      ),
    );
  }

  const macdHistogram = indicators.macd?.histogram;
  const hasAtr = isFiniteNumber(indicators.atr14) && indicators.atr14 > 0;
  const trendSpread =
    isFiniteNumber(indicators.ma30) && isFiniteNumber(indicators.ma60)
      ? Math.abs(indicators.ma30 - indicators.ma60)
      : undefined;
  const closeDistanceToMaCluster =
    isFiniteNumber(indicators.ma30) && isFiniteNumber(indicators.ma60)
      ? Math.min(Math.abs(close - indicators.ma30), Math.abs(close - indicators.ma60))
      : undefined;
  const volumeConfirms =
    !hasActionableAverageVolume ||
    (hasVolume && isFiniteNumber(volume) && volume >= averageVolume * 1.1);
  const rangeIsTradable =
    hasAtr && trueRange >= indicators.atr14! * 0.45 && trueRange <= indicators.atr14! * 2.2;

  if (
    hasAtr &&
    isFiniteNumber(trendSpread) &&
    isFiniteNumber(closeDistanceToMaCluster) &&
    indicators.macd &&
    isFiniteNumber(macdHistogram) &&
    trendSpread < indicators.atr14! * 0.2 &&
    closeDistanceToMaCluster < indicators.atr14! * 0.25 &&
    Math.abs(macdHistogram) < indicators.atr14! * 0.04
  ) {
    signals.push(
      signal(
        "intraday_chop_zone",
        "日内震荡降噪",
        "low",
        "均线距离和MACD动能都偏弱，黄金日内容易来回扫损，优先等待突破确认。",
      ),
    );
  }

  if (
    isFiniteNumber(indicators.ma30) &&
    isFiniteNumber(indicators.ma60) &&
    indicators.macd &&
    isFiniteNumber(macdHistogram) &&
    isFiniteNumber(location) &&
    rangeIsTradable &&
    volumeConfirms
  ) {
    if (close > indicators.ma30 && indicators.ma30 > indicators.ma60 && macdHistogram > 0 && location >= 0.62) {
      signals.push(
        signal(
          "intraday_long_setup",
          "日内顺势做多准备",
          "high",
          "均线多头、MACD动能向上，且K线收在区间上方，日内做多信号质量较高。",
        ),
      );
    }

    if (close < indicators.ma30 && indicators.ma30 < indicators.ma60 && macdHistogram < 0 && location <= 0.38) {
      signals.push(
        signal(
          "intraday_short_setup",
          "日内顺势做空准备",
          "high",
          "均线空头、MACD动能向下，且K线收在区间下方，日内做空信号质量较高。",
        ),
      );
    }
  }

  return signals;
}
