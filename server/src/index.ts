import path from "node:path";

import cors from "cors";
import express from "express";
import { ZodError } from "zod";

import { config } from "./config.js";
import { MockMarketDataProvider } from "./providers/mockMarketDataProvider.js";
import { Mt5BridgeProvider } from "./providers/mt5BridgeProvider.js";
import type { MarketDataProvider } from "./providers/marketDataProvider.js";
import { TwelveDataProvider } from "./providers/twelveDataProvider.js";
import { createApiRouter } from "./routes/api.js";
import { MarketMonitor } from "./scheduler/monitor.js";
import { ReportStore } from "./storage/reportStore.js";

const mt5Provider = new Mt5BridgeProvider();
const provider: MarketDataProvider =
  config.marketDataProvider === "mt5"
    ? mt5Provider
    : config.marketDataProvider === "twelvedata" && config.twelveDataApiKey
    ? new TwelveDataProvider(config.twelveDataApiKey)
    : new MockMarketDataProvider();

const reportStore = new ReportStore(path.resolve("data/reports.json"));
const monitor = new MarketMonitor({
  provider,
  reportStore,
  symbol: config.symbol,
  interval: config.primaryInterval,
  pollMs: 30_000,
});

const app = express();

app.use(cors({ origin: config.clientOrigin }));
app.use(express.json());
app.use(
  "/api",
  createApiRouter({
    monitor,
    reportStore,
    mt5Provider: config.marketDataProvider === "mt5" ? mt5Provider : undefined,
    mt5PushToken: config.mt5PushToken,
  })
);

if (config.clientDistDir) {
  app.use(express.static(config.clientDistDir));
  app.get("*", (_req, res, next) => {
    if (_req.path.startsWith("/api")) {
      next();
      return;
    }

    res.sendFile(path.join(config.clientDistDir, "index.html"), (error) => {
      if (error) {
        next(error);
      }
    });
  });
}

app.use(
  (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    if (error instanceof ZodError) {
      res.status(400).json({ error: "请求参数不合法。", issues: error.issues });
      return;
    }

    const message = error instanceof Error ? error.message : "Internal server error";
    res.status(500).json({ error: message });
  }
);

app.listen(config.port, "0.0.0.0", () => {
  monitor.start();
  console.log(
    `Gold auto analysis server listening on http://0.0.0.0:${config.port}`
  );
});
