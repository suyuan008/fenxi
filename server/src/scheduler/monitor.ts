import { calculateIndicators } from "../indicators/indicatorEngine.js";
import type { MarketDataProvider } from "../providers/marketDataProvider.js";
import { generateTraderBrief } from "../reports/reportEngine.js";
import { detectSignals } from "../signals/signalEngine.js";
import { calculateTimeframeAlignment } from "../signals/timeframeAlignment.js";
import type { ReportStore } from "../storage/reportStore.js";
import type { Interval, MarketState, TraderBrief } from "../types.js";

type MonitorOptions = {
  provider: MarketDataProvider;
  reportStore: ReportStore;
  symbol: string;
  interval: Interval;
  pollMs: number;
};

const ALIGNMENT_INTERVALS: Interval[] = ["1min", "5min", "15min", "1h"];

export class MarketMonitor {
  private timer?: NodeJS.Timeout;
  private readonly lastCandleTimeByInterval = new Map<Interval, string>();
  private readonly tickingIntervals = new Set<Interval>();
  private readonly stateByInterval = new Map<Interval, MarketState>();

  constructor(private readonly options: MonitorOptions) {
    this.stateByInterval.set(options.interval, this.createInitialState(options.interval));
  }

  getState(interval = this.options.interval): MarketState {
    return this.getOrCreateState(interval);
  }

  start(): void {
    if (this.timer) {
      return;
    }

    void this.tick();
    this.timer = setInterval(() => {
      void this.tick(this.options.interval);
    }, this.options.pollMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  async tick(interval = this.options.interval): Promise<TraderBrief | undefined> {
    if (this.tickingIntervals.has(interval)) {
      return undefined;
    }

    this.tickingIntervals.add(interval);

    try {
      const candles = await this.options.provider.getCandles({
        symbol: this.options.symbol,
        interval,
        outputSize: 200,
      });
      const latestCandle = candles.at(-1);

      if (!latestCandle) {
        throw new Error("行情数据为空，无法生成监控状态。");
      }

      const indicators = calculateIndicators(candles);
      const previousCandles = candles.slice(-51, -1);
      const signals = detectSignals({ latestCandle, previousCandles, indicators });
      const isMockProvider = this.options.provider.name === "mock";
      const currentState = this.getOrCreateState(interval);

      this.stateByInterval.set(interval, {
        ...currentState,
        candles,
        latestCandle,
        indicators,
        signals,
        updatedAt: new Date().toISOString(),
        providerStatus: isMockProvider ? "mock" : "ready",
        providerMessage: isMockProvider ? "当前使用模拟行情数据。" : "行情数据已更新。",
      });
      await this.refreshAlignmentIntervals(interval);
      this.applyTimeframeAlignment();

      if (latestCandle.time === this.lastCandleTimeByInterval.get(interval)) {
        return undefined;
      }

      this.lastCandleTimeByInterval.set(interval, latestCandle.time);

      const report = generateTraderBrief({
        candle: latestCandle,
        indicators,
        signals,
        priorCandles: previousCandles,
      });

      await this.options.reportStore.add(report);
      return report;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "行情监控发生未知错误。";
      const isWaitingForMt5 =
        this.options.provider.name === "mt5" &&
        message === "MT5 has not pushed candle data yet";
      const currentState = this.getOrCreateState(interval);

      this.stateByInterval.set(interval, {
        ...currentState,
        updatedAt: new Date().toISOString(),
        providerStatus: isWaitingForMt5 ? "limited" : "error",
        providerMessage: isWaitingForMt5 ? "等待 MT5 推送 K 线数据。" : message,
      });

      return undefined;
    } finally {
      this.tickingIntervals.delete(interval);
    }
  }

  private createInitialState(interval: Interval): MarketState {
    const isMockProvider = this.options.provider.name === "mock";

    return {
      symbol: this.options.symbol,
      interval,
      signals: [],
      providerStatus: isMockProvider ? "mock" : "ready",
      providerMessage: isMockProvider
        ? "当前使用模拟行情数据。"
        : "行情数据提供方已就绪。",
    };
  }

  private getOrCreateState(interval: Interval): MarketState {
    const existingState = this.stateByInterval.get(interval);

    if (existingState) {
      return existingState;
    }

    const initialState = this.createInitialState(interval);
    this.stateByInterval.set(interval, initialState);
    return initialState;
  }

  private async refreshAlignmentIntervals(activeInterval: Interval): Promise<void> {
    await Promise.all(
      ALIGNMENT_INTERVALS.filter((interval) => interval !== activeInterval).map(async (interval) => {
        if (this.tickingIntervals.has(interval)) {
          return;
        }

        try {
          await this.tick(interval);
        } catch {
          // Individual alignment intervals are opportunistic; the active interval should still update.
        }
      }),
    );
  }

  private applyTimeframeAlignment(): void {
    const alignment = calculateTimeframeAlignment(ALIGNMENT_INTERVALS.map((interval) => this.getOrCreateState(interval)));

    for (const interval of ALIGNMENT_INTERVALS) {
      const state = this.getOrCreateState(interval);
      this.stateByInterval.set(interval, {
        ...state,
        timeframeAlignment: alignment,
      });
    }
  }
}
