import { Router, type Request } from "express";
import { z } from "zod";

import type { Mt5BridgeProvider } from "../providers/mt5BridgeProvider.js";
import type { MarketMonitor } from "../scheduler/monitor.js";
import type { ReportStore } from "../storage/reportStore.js";
import type { Interval } from "../types.js";

const IntervalSchema = z.enum(["1min", "3min", "5min", "15min", "30min", "1h", "4h", "1day"]);

const Mt5CandleSchema = z.object({
  time: z.union([z.string(), z.number()]).transform(String),
  open: z.coerce.number(),
  high: z.coerce.number(),
  low: z.coerce.number(),
  close: z.coerce.number(),
  volume: z.coerce.number().optional(),
});

const Mt5PushSchema = z.object({
  symbol: z.string().min(1),
  interval: IntervalSchema,
  candles: z.array(Mt5CandleSchema).min(1),
});

function parseIntervalQuery(value: unknown): Interval | undefined {
  if (value === undefined) {
    return undefined;
  }

  return IntervalSchema.parse(value);
}

export function createApiRouter(input: {
  monitor: MarketMonitor;
  reportStore: ReportStore;
  mt5Provider?: Mt5BridgeProvider;
  mt5PushToken?: string;
}) {
  const router = Router();

  router.get("/health", (_req, res) =>
    res.json({ ok: true, service: "gold-auto-analysis" })
  );

  router.get("/state", async (req, res, next) => {
    try {
      const interval = parseIntervalQuery(req.query.interval);
      await input.monitor.tick(interval);
      res.json(input.monitor.getState(interval));
    } catch (error) {
      next(error);
    }
  });

  router.get("/reports", async (_req, res, next) => {
    try {
      res.json(await input.reportStore.list());
    } catch (error) {
      next(error);
    }
  });

  router.post("/refresh", async (req, res, next) => {
    try {
      const interval = parseIntervalQuery(req.query.interval);
      const report = await input.monitor.tick(interval);
      const state = input.monitor.getState(interval);

      res.status(state.providerStatus === "error" ? 503 : 200).json({
        refreshed: state.providerStatus !== "error",
        reportCreated: Boolean(report),
        state,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/mt5/candles", async (req, res, next) => {
    try {
      if (input.mt5PushToken && !isAuthorizedMt5Push(req, input.mt5PushToken)) {
        res.status(401).json({ error: "MT5 push token is invalid or missing." });
        return;
      }

      if (!input.mt5Provider) {
        res.status(409).json({
          error: "MT5 provider is not enabled. Set MARKET_DATA_PROVIDER=mt5 and restart the server.",
        });
        return;
      }

      const payload = Mt5PushSchema.parse(req.body);
      input.mt5Provider.replaceCandles(payload);

      const report = await input.monitor.tick(payload.interval);
      const state = input.monitor.getState(payload.interval);

      res.json({
        accepted: true,
        candleCount: payload.candles.length,
        latestTime: payload.candles.at(-1)?.time,
        reportCreated: Boolean(report),
        state,
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

function isAuthorizedMt5Push(req: Request, token: string): boolean {
  const queryToken = typeof req.query.token === "string" ? req.query.token : undefined;
  const headerToken = req.header("x-mt5-push-token");

  return queryToken === token || headerToken === token;
}
