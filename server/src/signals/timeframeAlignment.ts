import type { Interval, MarketState, Signal, TimeframeAlignment, TrendDirection } from "../types.js";

const FRAME_WEIGHTS = new Map<Interval, number>([
  ["1min", 1],
  ["5min", 2],
  ["15min", 3],
  ["1h", 4],
]);

function hasSignal(state: MarketState, code: Signal["code"]): boolean {
  return state.signals.some((signal) => signal.code === code);
}

function directionFor(state: MarketState): TrendDirection {
  if (hasSignal(state, "intraday_long_setup") || hasSignal(state, "trend_bullish") || hasSignal(state, "breakout_up")) {
    return "bullish";
  }

  if (hasSignal(state, "intraday_short_setup") || hasSignal(state, "trend_bearish") || hasSignal(state, "breakout_down")) {
    return "bearish";
  }

  return "range";
}

function labelFor(state: MarketState): string {
  const setup = state.signals.find((signal) => signal.code === "intraday_long_setup" || signal.code === "intraday_short_setup");
  const trend = state.signals.find((signal) => signal.code === "trend_bullish" || signal.code === "trend_bearish");

  return setup?.label ?? trend?.label ?? "方向未确认";
}

function blockerLabel(state: MarketState): string | undefined {
  if (hasSignal(state, "false_breakout_risk")) {
    return `${state.interval} 假突破风险`;
  }

  if (hasSignal(state, "intraday_chop_zone")) {
    return `${state.interval} 震荡降噪`;
  }

  return undefined;
}

export function calculateTimeframeAlignment(states: MarketState[]): TimeframeAlignment {
  const trackedStates = states
    .filter((state) => FRAME_WEIGHTS.has(state.interval) && state.providerStatus !== "error")
    .sort((left, right) => (FRAME_WEIGHTS.get(left.interval) ?? 0) - (FRAME_WEIGHTS.get(right.interval) ?? 0));

  if (trackedStates.length === 0) {
    return {
      bias: "range",
      status: "waiting",
      score: 0,
      blockers: ["等待多周期行情数据"],
      confirmations: [],
      frames: [],
    };
  }

  const frames = trackedStates.map((state) => ({
    interval: state.interval,
    direction: directionFor(state),
    weight: FRAME_WEIGHTS.get(state.interval) ?? 1,
    label: labelFor(state),
  }));
  const blockers = trackedStates.map(blockerLabel).filter((value): value is string => Boolean(value));
  const bullishScore = frames.reduce((sum, frame) => sum + (frame.direction === "bullish" ? frame.weight : 0), 0);
  const bearishScore = frames.reduce((sum, frame) => sum + (frame.direction === "bearish" ? frame.weight : 0), 0);
  const directionalTotal = frames.reduce((sum, frame) => sum + (frame.direction === "range" ? 0 : frame.weight), 0);
  const totalWeight = frames.reduce((sum, frame) => sum + frame.weight, 0);
  const bias = bullishScore > bearishScore ? "bullish" : bearishScore > bullishScore ? "bearish" : "range";
  const dominantScore = Math.max(bullishScore, bearishScore);
  const rawScore = totalWeight === 0 ? 0 : Math.round((dominantScore / totalWeight) * 100);
  const score = blockers.length > 0 ? Math.min(rawScore, 55) : rawScore;
  const confirmations = frames
    .filter((frame) => frame.direction === bias && bias !== "range")
    .map((frame) => `${frame.interval} ${frame.label}`);

  return {
    bias,
    status:
      blockers.length > 0
        ? "blocked"
        : directionalTotal === 0
          ? "waiting"
          : score >= 75 && confirmations.length >= 2
            ? "confirmed"
            : "mixed",
    score,
    blockers,
    confirmations,
    frames,
  };
}
