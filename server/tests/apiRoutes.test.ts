import express from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

import { createApiRouter } from "../src/routes/api.js";
import { Mt5BridgeProvider } from "../src/providers/mt5BridgeProvider.js";
import type { MarketMonitor } from "../src/scheduler/monitor.js";
import type { ReportStore } from "../src/storage/reportStore.js";

let server: Server | undefined;

afterEach(() => {
  server?.close();
  server = undefined;
});

function candlePayload() {
  return {
    symbol: "XAUUSD",
    interval: "5min",
    candles: [
      {
        time: "2026-05-31T07:00:00.000Z",
        open: 4540,
        high: 4541,
        low: 4539,
        close: 4540.5,
        volume: 100,
      },
    ],
  };
}

async function startApi(pushToken?: string) {
  const app = express();
  const provider = new Mt5BridgeProvider();
  const monitor = {
    tick: vi.fn(async () => undefined),
    getState: vi.fn(() => ({
      symbol: "XAU/USD",
      interval: "5min",
      signals: [],
      providerStatus: "ready",
      providerMessage: "行情数据已更新。",
    })),
  } as unknown as MarketMonitor;
  const reportStore = { list: vi.fn(async () => []) } as unknown as ReportStore;

  app.use(express.json());
  app.use(
    "/api",
    createApiRouter({
      monitor,
      reportStore,
      mt5Provider: provider,
      mt5PushToken: pushToken,
    }),
  );

  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });

  const { port } = server!.address() as AddressInfo;
  return {
    monitor,
    url: `http://127.0.0.1:${port}`,
  };
}

describe("api routes", () => {
  it("rejects MT5 pushes when a token is configured and the request has no matching token", async () => {
    const { monitor, url } = await startApi("secret-token");

    const response = await fetch(`${url}/api/mt5/candles`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(candlePayload()),
    });

    expect(response.status).toBe(401);
    expect(monitor.tick).not.toHaveBeenCalled();
  });

  it("accepts MT5 pushes when the query token matches", async () => {
    const { monitor, url } = await startApi("secret-token");

    const response = await fetch(`${url}/api/mt5/candles?token=secret-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(candlePayload()),
    });

    expect(response.status).toBe(200);
    expect(monitor.tick).toHaveBeenCalledWith("5min");
  });
});
