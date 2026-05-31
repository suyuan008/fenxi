import { Activity, AlertTriangle, Clock3, Gauge, ShieldCheck, TrendingDown, TrendingUp, Waves } from "lucide-react";
import type { MarketState, Signal } from "../types";

const SETUP_CODES = new Set<Signal["code"]>(["intraday_long_setup", "intraday_short_setup"]);
const FILTER_CODES = new Set<Signal["code"]>(["false_breakout_risk", "intraday_chop_zone", "high_volatility"]);

function severityLabel(signal: Signal): string {
  if (signal.severity === "high") return "高";
  if (signal.severity === "medium") return "中";
  return "低";
}

function formatNumber(value?: number): string {
  return typeof value === "number" ? value.toFixed(2) : "--";
}

function formatTime(value?: string): string {
  return value ? new Date(value).toLocaleTimeString("zh-CN") : "--";
}

function getTrendState(state: MarketState | null) {
  const close = state?.latestCandle?.close;
  const ma30 = state?.indicators?.ma30;
  const ma60 = state?.indicators?.ma60;

  if (typeof close !== "number" || typeof ma30 !== "number" || typeof ma60 !== "number") {
    return {
      className: "neutral",
      icon: Waves,
      label: "等待",
      meta: "均线结构生成中",
    };
  }

  if (close > ma30 && ma30 > ma60) {
    return {
      className: "positive",
      icon: TrendingUp,
      label: "多头",
      meta: `MA30 ${formatNumber(ma30)} / MA60 ${formatNumber(ma60)}`,
    };
  }

  if (close < ma30 && ma30 < ma60) {
    return {
      className: "negative",
      icon: TrendingDown,
      label: "空头",
      meta: `MA30 ${formatNumber(ma30)} / MA60 ${formatNumber(ma60)}`,
    };
  }

  return {
    className: "neutral",
    icon: Waves,
    label: "震荡",
    meta: `MA30 ${formatNumber(ma30)} / MA60 ${formatNumber(ma60)}`,
  };
}

function getExecutionQuality(signals: Signal[]) {
  const setupSignal = signals.find((signal) => SETUP_CODES.has(signal.code));
  const filterSignal = signals.find((signal) => FILTER_CODES.has(signal.code));

  if (filterSignal) {
    return {
      className: "negative",
      icon: AlertTriangle,
      label: "等待",
      meta: filterSignal.label,
    };
  }

  if (setupSignal) {
    return {
      className: setupSignal.code === "intraday_long_setup" ? "positive" : "negative",
      icon: ShieldCheck,
      label: setupSignal.code === "intraday_long_setup" ? "做多观察" : "做空观察",
      meta: setupSignal.label,
    };
  }

  return {
    className: "neutral",
    icon: Waves,
    label: "筛选中",
    meta: "等待多条件共振",
  };
}

function alignmentLabel(state: MarketState | null) {
  const alignment = state?.timeframeAlignment;

  if (!alignment) {
    return {
      className: "neutral",
      label: "等待",
      meta: "多周期数据同步中",
      score: "--",
    };
  }

  if (alignment.status === "blocked") {
    return {
      className: "negative",
      label: "被过滤",
      meta: alignment.blockers[0] ?? "风险过滤生效",
      score: String(alignment.score),
    };
  }

  if (alignment.status === "confirmed") {
    return {
      className: alignment.bias === "bullish" ? "positive" : "negative",
      label: alignment.bias === "bullish" ? "多头共振" : "空头共振",
      meta: alignment.confirmations.slice(0, 2).join(" / ") || "方向确认",
      score: String(alignment.score),
    };
  }

  return {
    className: "neutral",
    label: alignment.status === "waiting" ? "等待" : "混合",
    meta: alignment.confirmations[0] ?? "周期方向未统一",
    score: String(alignment.score),
  };
}

export function SignalSidebar({ state }: { state: MarketState | null }) {
  const signals = state?.signals ?? [];
  const contextSignals = signals.filter((signal) => !SETUP_CODES.has(signal.code) && !FILTER_CODES.has(signal.code));
  const trend = getTrendState(state);
  const TrendIcon = trend.icon;
  const executionQuality = getExecutionQuality(signals);
  const ExecutionIcon = executionQuality.icon;
  const alignment = alignmentLabel(state);
  const latestRange =
    typeof state?.latestCandle?.high === "number" && typeof state.latestCandle.low === "number"
      ? state.latestCandle.high - state.latestCandle.low
      : undefined;

  return (
    <aside className="sidebar">
      <section className="signal-console">
        <div className="panel-header compact">
          <div>
            <span className="panel-kicker">Market Console</span>
            <h2>盘面监控</h2>
          </div>
        </div>

        <div className="signal-stats">
          <div className={`signal-stat ${trend.className}`}>
            <TrendIcon aria-hidden="true" size={18} />
            <span>趋势结构</span>
            <strong>{trend.label}</strong>
            <small>{trend.meta}</small>
          </div>
          <div className="signal-stat neutral">
            <Gauge aria-hidden="true" size={18} />
            <span>波动强度</span>
            <strong>ATR {formatNumber(state?.indicators?.atr14)}</strong>
            <small>当前K振幅 {formatNumber(latestRange)}</small>
          </div>
          <div className={`signal-stat status-${state?.providerStatus ?? "limited"}`}>
            <Clock3 aria-hidden="true" size={18} />
            <span>数据状态</span>
            <strong>{state?.providerStatus === "ready" ? "实时" : "等待"}</strong>
            <small>K线 {formatTime(state?.latestCandle?.time)}</small>
          </div>
          <div className={`signal-stat ${executionQuality.className}`}>
            <ExecutionIcon aria-hidden="true" size={18} />
            <span>执行质量</span>
            <strong>{executionQuality.label}</strong>
            <small>{executionQuality.meta}</small>
          </div>
          <div className={`signal-stat ${alignment.className}`}>
            <ShieldCheck aria-hidden="true" size={18} />
            <span>多周期共振</span>
            <strong>{alignment.label}</strong>
            <small>评分 {alignment.score} / {alignment.meta}</small>
          </div>
        </div>
      </section>

      <section className="signal-panel">
        <div className="panel-header compact">
          <div>
            <span className="panel-kicker">Signal Quality</span>
            <h2>信号看板</h2>
          </div>
          <span>
            <Activity aria-hidden="true" size={13} /> {signals.length} ACTIVE
          </span>
        </div>

        {signals.length === 0 && <p className="muted">等待信号生成。</p>}

        <SignalGroup emptyText="暂无背景信号。" signals={contextSignals} title="背景信号" />
        <TimeframeFrames state={state} />
      </section>
    </aside>
  );
}

function SignalGroup({ emptyText, signals, title }: { emptyText: string; signals: Signal[]; title: string }) {
  return (
    <div className="signal-group">
      <div className="signal-group-title">
        <span>{title}</span>
        <strong>{signals.length}</strong>
      </div>
      <div className="signal-list">
        {signals.length === 0 && <p className="muted signal-empty">{emptyText}</p>}
        {signals.map((signal, index) => (
          <article className={`signal signal-${signal.severity}`} key={`${signal.code}-${index}`}>
            <div>
              <span>{signal.label}</span>
              <strong>{severityLabel(signal)}</strong>
            </div>
            <p>{signal.detail}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

function TimeframeFrames({ state }: { state: MarketState | null }) {
  const frames = state?.timeframeAlignment?.frames ?? [];

  if (frames.length === 0) {
    return null;
  }

  return (
    <div className="timeframe-strip" aria-label="多周期状态">
      {frames.map((frame) => (
        <div className={`timeframe-chip ${frame.direction}`} key={frame.interval}>
          <span>{frame.interval}</span>
          <strong>{frame.direction === "bullish" ? "多" : frame.direction === "bearish" ? "空" : "震荡"}</strong>
        </div>
      ))}
    </div>
  );
}
