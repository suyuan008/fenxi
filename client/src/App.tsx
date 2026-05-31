import { RefreshCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, getMarketState, getReports, refreshMarket } from "./api";
import { ChartPanel } from "./components/ChartPanel";
import { HistoryList } from "./components/HistoryList";
import { SignalSidebar } from "./components/SignalSidebar";
import { TopBar } from "./components/TopBar";
import { TraderBrief } from "./components/TraderBrief";
import type { Interval, MarketState, TraderBrief as TraderBriefType } from "./types";

type LoadOptions = {
  silent?: boolean;
};

const intervalOptions: Array<{ label: string; value: Interval }> = [
  { label: "M1", value: "1min" },
  { label: "M3", value: "3min" },
  { label: "M5", value: "5min" },
  { label: "M15", value: "15min" },
  { label: "M30", value: "30min" },
  { label: "H1", value: "1h" },
  { label: "H4", value: "4h" },
  { label: "D1", value: "1day" },
];

export default function App() {
  const [selectedInterval, setSelectedInterval] = useState<Interval>("5min");
  const [state, setState] = useState<MarketState | null>(null);
  const [reports, setReports] = useState<TraderBriefType[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const mountedRef = useRef(false);
  const loadSequenceRef = useRef(0);

  const load = useCallback(async (options?: LoadOptions) => {
    const requestId = ++loadSequenceRef.current;

    if (!options?.silent) {
      setLoading(true);
    }

    try {
      const [nextState, nextReports] = await Promise.all([getMarketState(selectedInterval), getReports()]);

      if (!mountedRef.current || requestId !== loadSequenceRef.current) {
        return;
      }

      setState(nextState);
      setReports(nextReports);
      setError(null);
    } catch (err) {
      if (!mountedRef.current || requestId !== loadSequenceRef.current) {
        return;
      }

      setError(err instanceof Error ? err.message : "加载行情失败");
    } finally {
      if (mountedRef.current && requestId === loadSequenceRef.current) {
        setLoading(false);
      }
    }
  }, [selectedInterval]);

  useEffect(() => {
    mountedRef.current = true;
    void load();
    const timer = window.setInterval(() => void load({ silent: true }), 5_000);

    return () => {
      mountedRef.current = false;
      loadSequenceRef.current += 1;
      window.clearInterval(timer);
    };
  }, [load]);

  const selectedReports = useMemo(
    () => reports.filter((report) => report.interval === selectedInterval),
    [reports, selectedInterval],
  );

  const latestReport = useMemo(() => {
    if (!state?.latestCandle) {
      return undefined;
    }

    return selectedReports.find(
      (report) =>
        report.symbol === state.symbol &&
        report.interval === selectedInterval &&
        report.candleTime === state.latestCandle?.time,
    );
  }, [selectedInterval, selectedReports, state]);
  const chartCandles = useMemo(
    () => state?.candles ?? (state?.latestCandle ? [state.latestCandle] : []),
    [state],
  );

  async function handleRefresh() {
    setRefreshing(true);
    setLoading(true);

    try {
      const result = await refreshMarket(selectedInterval);
      if (!mountedRef.current) {
        return;
      }

      setState(result.state);
      await load({ silent: true });
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }

      if (err instanceof ApiError && hasRefreshState(err.data)) {
        setState(err.data.state);
        setError(err.data.state.providerMessage ?? err.message);
      } else {
        setError(err instanceof Error ? err.message : "刷新失败");
      }

      setLoading(false);
    } finally {
      if (mountedRef.current) {
        setRefreshing(false);
      }
    }
  }

  return (
    <main className="app-shell">
      <TopBar state={state} />

      <section className="toolbar" aria-live="polite">
        <div className="period-switcher" role="group" aria-label="切换周期">
          {intervalOptions.map((option) => (
            <button
              className={option.value === selectedInterval ? "active" : ""}
              key={option.value}
              onClick={() => setSelectedInterval(option.value)}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>
        <button
          className="icon-button"
          disabled={refreshing}
          onClick={handleRefresh}
          title="手动刷新"
          type="button"
        >
          <RefreshCcw aria-hidden="true" size={18} />
          <span className="sr-only">手动刷新</span>
        </button>
        {loading && <span className="muted">加载行情中...</span>}
        {error && <span className="error-text">{error}</span>}
        <TradePlanStrip report={latestReport} />
      </section>

      <section className="intraday-workbench">
        <div className="workbench-chart">
          <ChartPanel candles={chartCandles} state={state} />
        </div>
        <SignalSidebar state={state} />
      </section>

      <section className="analysis-grid">
        <TraderBrief report={latestReport} />
        <HistoryList reports={selectedReports} />
      </section>
    </main>
  );
}

function TradePlanStrip({ report }: { report?: TraderBriefType }) {
  return (
    <div className="toolbar-trade-plan">
      <span>交易计划</span>
      {report?.tradePlan.length ? (
        report.tradePlan.slice(0, 3).map((item, index) => (
          <p key={`${index}-${item}`}>
            <strong>{index + 1}</strong>
            {item}
          </p>
        ))
      ) : (
        <p>
          <strong>--</strong>
          等待新K线生成交易计划。
        </p>
      )}
    </div>
  );
}

function hasRefreshState(data: unknown): data is { state: MarketState } {
  return (
    typeof data === "object" &&
    data !== null &&
    "state" in data &&
    typeof (data as { state?: unknown }).state === "object" &&
    (data as { state?: unknown }).state !== null
  );
}
