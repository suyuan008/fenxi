import fs from "node:fs";
import path from "node:path";

import dotenv from "dotenv";
import { z } from "zod";
import type { Interval } from "./types.js";

for (const envPath of [
  path.resolve(process.cwd(), "../.env"),
  path.resolve(process.cwd(), ".env"),
]) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: true });
  }
}

const ConfigSchema = z.object({
  PORT: z.coerce.number().default(8787),
  CLIENT_ORIGIN: z.string().default("http://localhost:5173"),
  CLIENT_DIST_DIR: z.string().optional(),
  TWELVE_DATA_API_KEY: z.string().optional(),
  MT5_PUSH_TOKEN: z.string().optional(),
  MARKET_DATA_PROVIDER: z.enum(["mock", "twelvedata", "mt5"]).default("mock"),
  SYMBOL: z.string().default("XAU/USD"),
  PRIMARY_INTERVAL: z.enum(["1min", "3min", "5min", "15min", "30min", "1h", "4h", "1day"]).default("5min")
});

const parsed = ConfigSchema.parse(process.env);
const twelveDataApiKey = parsed.TWELVE_DATA_API_KEY?.trim() || undefined;
const mt5PushToken = parsed.MT5_PUSH_TOKEN?.trim() || undefined;

export const config = {
  port: parsed.PORT,
  clientOrigin: parsed.CLIENT_ORIGIN,
  clientDistDir: parsed.CLIENT_DIST_DIR?.trim() || path.resolve(process.cwd(), "../client/dist"),
  twelveDataApiKey,
  mt5PushToken,
  marketDataProvider:
    parsed.MARKET_DATA_PROVIDER === "mt5"
      ? "mt5"
      : parsed.MARKET_DATA_PROVIDER === "twelvedata" && twelveDataApiKey
        ? "twelvedata"
        : "mock",
  symbol: parsed.SYMBOL,
  primaryInterval: parsed.PRIMARY_INTERVAL as Interval
};
