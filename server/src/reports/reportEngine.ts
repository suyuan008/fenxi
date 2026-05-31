import type {
  Candle,
  IndicatorSnapshot,
  RiskLevel,
  Signal,
  TraderBrief,
} from "../types.js";

type GenerateTraderBriefInput = {
  candle: Candle;
  indicators: IndicatorSnapshot;
  signals: Signal[];
  priorCandles: Candle[];
  generatedAt?: string;
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function roundPrice(value: number): number {
  if (!isFiniteNumber(value)) {
    throw new Error("Cannot round a non-finite price.");
  }

  return Number(value.toFixed(2));
}

function formatPrice(value: unknown): string | undefined {
  return isFiniteNumber(value) ? String(roundPrice(value)) : undefined;
}

function hasSignal(signals: Signal[], code: Signal["code"]): boolean {
  return signals.some((signal) => signal.code === code);
}

function highestSeverity(signals: Signal[]): RiskLevel {
  if (signals.some((signal) => signal.severity === "high")) {
    return "high";
  }

  if (signals.some((signal) => signal.severity === "medium")) {
    return "medium";
  }

  return "low";
}

function uniquePrices(values: unknown[]): number[] {
  return Array.from(
    new Set(values.filter(isFiniteNumber).map((value) => roundPrice(value))),
  );
}

function keyLevels(candle: Candle, priorCandles: Candle[]): TraderBrief["keyLevels"] {
  const sample = [...priorCandles.slice(-50), candle];
  const support = uniquePrices(sample.map((item) => item.low))
    .sort((a, b) => a - b)
    .slice(0, 3);
  const resistance = uniquePrices(sample.map((item) => item.high))
    .sort((a, b) => b - a)
    .slice(0, 3);

  return {
    support,
    resistance,
    invalidation: resistance[0],
    confirmation: support[0],
  };
}

function indicatorSummary(indicators: IndicatorSnapshot): string[] {
  const summary: string[] = [];
  const close = formatPrice(indicators.close);

  summary.push(close ? `收盘价 ${close}` : "收盘价数据不足，价格判断降低置信度。");

  const ma30 = formatPrice(indicators.ma30);
  const ma60 = formatPrice(indicators.ma60);
  if (ma30 && ma60) {
    summary.push(`MA30 ${ma30}，MA60 ${ma60}`);
  } else {
    summary.push("均线数据不足，趋势判断降低置信度。");
  }

  const atr14 = formatPrice(indicators.atr14);
  if (atr14) {
    summary.push(`ATR14 ${atr14}`);
  }

  const volumeAverage20 = formatPrice(indicators.volumeAverage20);
  if (volumeAverage20) {
    summary.push(`20周期均量 ${volumeAverage20}`);
  }

  if (
    indicators.macd &&
    isFiniteNumber(indicators.macd.macd) &&
    isFiniteNumber(indicators.macd.signal) &&
    isFiniteNumber(indicators.macd.histogram)
  ) {
    summary.push(
      `MACD ${roundPrice(indicators.macd.macd)} / ${roundPrice(
        indicators.macd.signal,
      )} / ${roundPrice(indicators.macd.histogram)}`,
    );
  } else {
    summary.push("MACD 数据不足，暂不判断动能变化。");
  }

  return summary;
}

function levelText(value: number | undefined, fallback: unknown): string {
  return formatPrice(value) ?? formatPrice(fallback) ?? "暂无有效价位";
}

export function generateTraderBrief(input: GenerateTraderBriefInput): TraderBrief {
  const { candle, indicators, signals, priorCandles, generatedAt } = input;
  const levels = keyLevels(candle, priorCandles);
  const falseBreakout = hasSignal(signals, "false_breakout_risk");
  const chopZone = hasSignal(signals, "intraday_chop_zone");
  const bearish =
    hasSignal(signals, "intraday_short_setup") ||
    hasSignal(signals, "trend_bearish") ||
    hasSignal(signals, "breakout_down");
  const bullish =
    hasSignal(signals, "intraday_long_setup") ||
    hasSignal(signals, "trend_bullish") ||
    hasSignal(signals, "breakout_up");
  const bias = falseBreakout
    ? "假突破风险"
    : chopZone
      ? "日内震荡"
      : bearish
        ? "短线偏空"
        : bullish
          ? "短线偏多"
          : "区间震荡";
  const closeText = levelText(undefined, candle.close);
  const confirmationText = levelText(levels.confirmation, candle.low);
  const invalidationText = levelText(levels.invalidation, candle.high);
  const conclusion =
    bias === "假突破风险"
      ? `当前 ${candle.symbol} ${candle.interval} 出现假突破风险，价格收于 ${closeText}，不建议追单，等待重新站稳关键位后再判断。`
      : bias === "日内震荡"
        ? `当前 ${candle.symbol} ${candle.interval} 处于日内震荡降噪区，价格收于 ${closeText}，等待支撑与阻力外的有效确认。`
        : bias === "短线偏空"
      ? `当前 ${candle.symbol} ${candle.interval} 结构短线偏空，价格收于 ${closeText}，下方确认位关注 ${confirmationText}。`
      : bias === "短线偏多"
        ? `当前 ${candle.symbol} ${candle.interval} 结构短线偏多，价格收于 ${closeText}，上方突破延续关注 ${invalidationText}。`
        : `当前 ${candle.symbol} ${candle.interval} 结构区间震荡，价格收于 ${closeText}，等待支撑与阻力之间的方向确认。`;

  const tradePlan =
    bias === "假突破风险"
      ? [
          "先降低追单权重，等待下一根K线确认是否重新回到突破方向。",
          `若重新站上/跌破关键位 ${invalidationText} / ${confirmationText}，再评估顺势计划。`,
          "若价格继续回到区间内部，以震荡处理，控制仓位和止损距离。",
        ]
      : bias === "日内震荡"
        ? [
            "区间内不追价，等待放量突破或MACD动能重新扩张。",
            `上方关注 ${invalidationText}，下方关注 ${confirmationText}。`,
            "没有明确方向前，以轻仓或观望为主。",
          ]
        : bias === "短线偏空"
      ? [
          `反弹接近阻力 ${invalidationText} 时观察空头延续。`,
          `跌破确认位 ${confirmationText} 后再考虑顺势跟进。`,
          "若价格重新站上失效位，暂停偏空计划。",
        ]
      : bias === "短线偏多"
        ? [
            `回踩接近支撑 ${confirmationText} 时观察多头承接。`,
            `突破阻力 ${invalidationText} 后再考虑顺势跟进。`,
            "若价格跌破确认位，暂停偏多计划。",
          ]
        : [
            "区间内不追价，等待方向信号增强。",
            `靠近支撑 ${confirmationText} 时观察反弹力度。`,
            `靠近阻力 ${invalidationText} 时观察回落压力。`,
          ];

  return {
    id: `${candle.symbol}-${candle.interval}-${candle.time}`,
    symbol: candle.symbol,
    interval: candle.interval,
    generatedAt: generatedAt ?? new Date().toISOString(),
    candleTime: candle.time,
    conclusion,
    keyLevels: levels,
    indicatorSummary: indicatorSummary(indicators),
    tradePlan,
    scenarios: [
      `延续情景：价格沿${bias}方向运行，并得到信号确认。`,
      "修正情景：价格回到关键价位附近整理，等待下一根K线确认。",
      "失效情景：价格突破相反关键位，原计划需要停止执行。",
    ],
    risk: {
      level: highestSeverity(signals),
      notes: [
        "本报告由行情和技术指标自动生成，不是投资建议。",
        "请结合账户风险承受能力控制仓位。",
      ],
    },
    signals,
    sourceSnapshot: {
      candle,
      indicators,
    },
  };
}
