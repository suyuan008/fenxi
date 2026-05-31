import type { MarketState } from "../types";

const providerLabels: Record<MarketState["providerStatus"], string> = {
  ready: "实时",
  mock: "模拟",
  limited: "等待",
  error: "异常",
};

function formatTime(value?: string): string {
  return value ? new Date(value).toLocaleTimeString("zh-CN") : "--";
}

function formatPrice(value?: number): string {
  return typeof value === "number" ? value.toFixed(2) : "--";
}

export function TopBar({ state }: { state: MarketState | null }) {
  const price = state?.latestCandle?.close;
  const providerStatus = state?.providerStatus ?? "mock";

  return (
    <header className="topbar">
      <div className="brand-lockup">
        <div className="brand-mark">AU</div>
        <div>
          <span className="eyebrow">机构级黄金交易驾驶舱</span>
          <h1>{state?.symbol ?? "XAU/USD"}</h1>
          <p>MT5 LIVE · 5 MINUTE STRATEGY VIEW</p>
        </div>
      </div>

      <div className="topbar-metrics">
        <div>
          <span className="label">最新价</span>
          <strong>{formatPrice(price)}</strong>
        </div>
        <div>
          <span className="label">周期</span>
          <strong>{state?.interval ?? "5min"}</strong>
        </div>
        <div>
          <span className="label">数据源</span>
          <strong className={`status-${providerStatus}`}>{providerLabels[providerStatus]}</strong>
        </div>
        <div>
          <span className="label">更新时间</span>
          <strong>{formatTime(state?.updatedAt)}</strong>
        </div>
      </div>
    </header>
  );
}
