import { describe, expect, it } from "vitest";

import { generateTraderBrief } from "../src/reports/reportEngine.js";
import type { Candle, IndicatorSnapshot, Signal } from "../src/types.js";

const candle: Candle = {
  symbol: "XAU/USD",
  interval: "5min",
  time: "2026-05-31T04:55:00.000Z",
  open: 4542,
  high: 4548,
  low: 4538,
  close: 4539,
  volume: 300,
};

const indicators: IndicatorSnapshot = {
  symbol: "XAU/USD",
  interval: "5min",
  time: "2026-05-31T04:55:00.000Z",
  close: 4539,
  ma30: 4560,
  ma60: 4550,
  atr14: 5,
  volumeAverage20: 100,
  macd: { macd: -2, signal: -1, histogram: -1 },
};

const signals: Signal[] = [
  {
    code: "trend_bearish",
    label: "趋势偏空",
    severity: "medium",
    detail: "价格位于均线下方。",
  },
  {
    code: "breakout_down",
    label: "向下突破",
    severity: "high",
    detail: "跌破近期低点。",
  },
];

function makeBrief(overrides = {}) {
  return generateTraderBrief({
    candle,
    indicators,
    signals,
    priorCandles: [candle],
    generatedAt: "2026-05-31T05:00:00.000Z",
    ...overrides,
  });
}

function traderFacingText(brief: ReturnType<typeof generateTraderBrief>): string {
  return [
    brief.conclusion,
    ...brief.indicatorSummary,
    ...brief.tradePlan,
    ...brief.scenarios,
    ...brief.risk.notes,
  ].join("\n");
}

describe("generateTraderBrief", () => {
  it("generates a readable bearish trader brief from candle indicators and signals", () => {
    const brief = makeBrief();
    const reportText = traderFacingText(brief);

    expect(brief.symbol).toBe("XAU/USD");
    expect(brief.generatedAt).toBe("2026-05-31T05:00:00.000Z");
    expect(brief.conclusion).toContain("短线偏空");
    expect(brief.tradePlan.length).toBeGreaterThanOrEqual(3);
    expect(brief.scenarios).toHaveLength(3);
    expect(brief.risk.notes).toContain(
      "本报告由行情和技术指标自动生成，不是投资建议。",
    );
    expect(brief.risk.notes.join(" ")).toContain("不是投资建议");
    expect(reportText).not.toContain("{");
    expect(reportText).not.toContain("}");
    expect(brief.sourceSnapshot.candle.close).toBe(4539);
  });

  it("ignores non-finite key level inputs", () => {
    const invalidCandle: Candle = {
      ...candle,
      high: Number.NaN,
      low: Number.NaN,
    };

    const brief = makeBrief({
      candle: invalidCandle,
      priorCandles: [
        { ...candle, high: Number.POSITIVE_INFINITY, low: 4530 },
        { ...candle, high: 4555, low: Number.NEGATIVE_INFINITY },
      ],
    });

    expect(brief.keyLevels.support).toEqual([4530]);
    expect(brief.keyLevels.resistance).toEqual([4555]);
    expect(brief.keyLevels.support.every(Number.isFinite)).toBe(true);
    expect(brief.keyLevels.resistance.every(Number.isFinite)).toBe(true);
  });

  it("uses fallback MACD text for invalid histogram without leaking NaN", () => {
    const brief = makeBrief({
      indicators: {
        ...indicators,
        macd: { macd: -2, signal: -1, histogram: Number.NaN },
      },
    });

    expect(brief.indicatorSummary).toContain(
      "MACD 数据不足，暂不判断动能变化。",
    );
    expect(JSON.stringify(brief)).not.toContain("NaN");
  });

  it("prioritizes intraday chop and false-breakout warnings in the trader brief", () => {
    const brief = makeBrief({
      signals: [
        {
          code: "trend_bullish",
          label: "均线多头",
          severity: "medium",
          detail: "均线仍偏多。",
        },
        {
          code: "false_breakout_risk",
          label: "假突破风险",
          severity: "high",
          detail: "扫高后回落。",
        },
        {
          code: "intraday_chop_zone",
          label: "日内震荡降噪",
          severity: "low",
          detail: "动能不足。",
        },
      ],
    });

    const reportText = traderFacingText(brief);

    expect(brief.conclusion).toContain("假突破");
    expect(reportText).toContain("等待");
    expect(reportText).toContain("追单");
  });
});
