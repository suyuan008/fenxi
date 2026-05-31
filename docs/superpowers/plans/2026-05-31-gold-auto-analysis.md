# Gold Auto Analysis Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local MVP web app that monitors XAUUSD through Twelve Data, computes MA/MACD/ATR/volume signals, and displays a Chinese trader brief with a signal sidebar.

**Architecture:** Use a TypeScript monorepo with an Express backend and a Vite React frontend. The backend owns market data fetching, indicator calculations, signal detection, report generation, and JSON-file persistence; the frontend polls backend APIs and renders a trading-terminal dashboard.

**Tech Stack:** Node.js 24, npm.cmd on Windows, TypeScript, Express, Vite, React, Vitest, technicalindicators, lightweight-charts, Zod.

---

## Environment Notes

- PowerShell blocks `npm.ps1` in this environment. Use `npm.cmd` in all commands.
- `git` is not installed in this environment. Commit steps are documented but cannot run until Git is installed or available in PATH.
- The first version uses local JSON persistence in `server/data/reports.json` instead of a database.
- The first version supports a mock data provider when `TWELVE_DATA_API_KEY` is missing, so development and tests are not blocked by API credentials.

## File Structure

Create these files:

```text
package.json
tsconfig.base.json
.gitignore
.env.example
server/package.json
server/tsconfig.json
server/vitest.config.ts
server/src/index.ts
server/src/config.ts
server/src/types.ts
server/src/providers/marketDataProvider.ts
server/src/providers/twelveDataProvider.ts
server/src/providers/mockMarketDataProvider.ts
server/src/indicators/indicatorEngine.ts
server/src/signals/signalEngine.ts
server/src/reports/reportEngine.ts
server/src/storage/reportStore.ts
server/src/scheduler/monitor.ts
server/src/routes/api.ts
server/tests/indicatorEngine.test.ts
server/tests/signalEngine.test.ts
server/tests/reportEngine.test.ts
client/package.json
client/tsconfig.json
client/vite.config.ts
client/index.html
client/src/main.tsx
client/src/App.tsx
client/src/api.ts
client/src/types.ts
client/src/styles.css
client/src/components/TopBar.tsx
client/src/components/ChartPanel.tsx
client/src/components/TraderBrief.tsx
client/src/components/SignalSidebar.tsx
client/src/components/HistoryList.tsx
```

Responsibilities:

- `server/src/providers/*`: Fetch or simulate market candles behind one interface.
- `server/src/indicators/indicatorEngine.ts`: Convert candles into indicator snapshots.
- `server/src/signals/signalEngine.ts`: Convert indicator snapshots into structured trading signals.
- `server/src/reports/reportEngine.ts`: Convert structured signals into a Chinese trader brief.
- `server/src/scheduler/monitor.ts`: Poll market data, detect closed 5-minute candles, and create reports.
- `server/src/storage/reportStore.ts`: Persist report history as JSON.
- `server/src/routes/api.ts`: Serve dashboard state and report history.
- `client/src/components/*`: Render the working dashboard.

---

### Task 1: Scaffold Workspace

**Files:**
- Create: `package.json`
- Create: `tsconfig.base.json`
- Create: `.gitignore`
- Create: `.env.example`
- Create: `server/package.json`
- Create: `server/tsconfig.json`
- Create: `server/vitest.config.ts`
- Create: `client/package.json`
- Create: `client/tsconfig.json`
- Create: `client/vite.config.ts`
- Create: `client/index.html`

- [ ] **Step 1: Create root package files**

Create `package.json`:

```json
{
  "name": "gold-auto-analysis",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "workspaces": [
    "server",
    "client"
  ],
  "scripts": {
    "dev": "npm.cmd run dev --workspace server",
    "dev:client": "npm.cmd run dev --workspace client",
    "dev:all": "concurrently \"npm.cmd run dev --workspace server\" \"npm.cmd run dev --workspace client\"",
    "test": "npm.cmd test --workspace server",
    "build": "npm.cmd run build --workspace server && npm.cmd run build --workspace client"
  },
  "devDependencies": {
    "concurrently": "^9.1.2",
    "typescript": "^5.8.3"
  }
}
```

Create `tsconfig.base.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  }
}
```

Create `.gitignore`:

```gitignore
node_modules/
dist/
.env
.superpowers/
server/data/*.json
```

Create `.env.example`:

```env
PORT=8787
CLIENT_ORIGIN=http://localhost:5173
TWELVE_DATA_API_KEY=
MARKET_DATA_PROVIDER=mock
SYMBOL=XAU/USD
PRIMARY_INTERVAL=5min
```

- [ ] **Step 2: Create server package files**

Create `server/package.json`:

```json
{
  "name": "@gold-auto-analysis/server",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc -p tsconfig.json",
    "start": "node dist/index.js",
    "test": "vitest run"
  },
  "dependencies": {
    "cors": "^2.8.5",
    "dotenv": "^16.5.0",
    "express": "^4.21.2",
    "technicalindicators": "^3.1.0",
    "zod": "^3.25.48"
  },
  "devDependencies": {
    "@types/cors": "^2.8.18",
    "@types/express": "^4.17.22",
    "@types/node": "^22.15.29",
    "tsx": "^4.19.4",
    "typescript": "^5.8.3",
    "vitest": "^3.1.4"
  }
}
```

Create `server/tsconfig.json`:

```json
{
  "extends": "../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "types": ["node"]
  },
  "include": ["src/**/*.ts"],
  "exclude": ["tests/**/*.ts", "dist"]
}
```

Create `server/vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"]
  }
});
```

- [ ] **Step 3: Create client package files**

Create `client/package.json`:

```json
{
  "name": "@gold-auto-analysis/client",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite --host 127.0.0.1",
    "build": "tsc -b && vite build",
    "preview": "vite preview --host 127.0.0.1"
  },
  "dependencies": {
    "@vitejs/plugin-react": "^4.5.0",
    "lightweight-charts": "^5.0.7",
    "lucide-react": "^0.511.0",
    "react": "^19.1.0",
    "react-dom": "^19.1.0"
  },
  "devDependencies": {
    "@types/react": "^19.1.6",
    "@types/react-dom": "^19.1.5",
    "typescript": "^5.8.3",
    "vite": "^6.3.5"
  }
}
```

Create `client/tsconfig.json`:

```json
{
  "extends": "../tsconfig.base.json",
  "compilerOptions": {
    "jsx": "react-jsx",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "types": ["vite/client"],
    "noEmit": true
  },
  "include": ["src"]
}
```

Create `client/vite.config.ts`:

```ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:8787"
    }
  }
});
```

Create `client/index.html`:

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>黄金自动分析</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 4: Install dependencies**

Run:

```powershell
npm.cmd install
```

Expected: dependencies install and `package-lock.json` is created.

- [ ] **Step 5: Verify scaffold**

Run:

```powershell
npm.cmd run build --workspace server
```

Expected: TypeScript reports no input files until source files are added, or succeeds after later tasks add source files. If it fails because no source files exist, continue to Task 2.

- [ ] **Step 6: Commit**

When Git is available:

```bash
git add package.json package-lock.json tsconfig.base.json .gitignore .env.example server client
git commit -m "chore: scaffold gold analysis workspace"
```

---

### Task 2: Define Domain Types and Configuration

**Files:**
- Create: `server/src/types.ts`
- Create: `server/src/config.ts`
- Test: no test needed; covered by later imports

- [ ] **Step 1: Create shared server types**

Create `server/src/types.ts`:

```ts
export type Interval = "5min" | "15min" | "1h";

export type TrendDirection = "bullish" | "bearish" | "range";
export type RiskLevel = "low" | "medium" | "high";

export type Candle = {
  symbol: string;
  interval: Interval;
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
};

export type IndicatorSnapshot = {
  symbol: string;
  interval: Interval;
  time: string;
  close: number;
  ma30?: number;
  ma60?: number;
  atr14?: number;
  volumeAverage20?: number;
  macd?: {
    macd: number;
    signal: number;
    histogram: number;
  };
};

export type Signal = {
  code:
    | "trend_bullish"
    | "trend_bearish"
    | "trend_range"
    | "volume_spike"
    | "volume_unavailable"
    | "breakout_up"
    | "breakout_down"
    | "macd_momentum_up"
    | "macd_momentum_down"
    | "high_volatility";
  label: string;
  severity: RiskLevel;
  detail: string;
};

export type MarketState = {
  symbol: string;
  interval: Interval;
  latestCandle?: Candle;
  indicators?: IndicatorSnapshot;
  signals: Signal[];
  updatedAt?: string;
  providerStatus: "ready" | "mock" | "limited" | "error";
  providerMessage?: string;
};

export type TraderBrief = {
  id: string;
  symbol: string;
  interval: Interval;
  generatedAt: string;
  candleTime: string;
  conclusion: string;
  keyLevels: {
    support: number[];
    resistance: number[];
    invalidation?: number;
    confirmation?: number;
  };
  indicatorSummary: string[];
  tradePlan: string[];
  scenarios: string[];
  risk: {
    level: RiskLevel;
    notes: string[];
  };
  signals: Signal[];
  sourceSnapshot: {
    candle: Candle;
    indicators: IndicatorSnapshot;
  };
};
```

- [ ] **Step 2: Create config loader**

Create `server/src/config.ts`:

```ts
import "dotenv/config";
import { z } from "zod";
import type { Interval } from "./types.js";

const ConfigSchema = z.object({
  PORT: z.coerce.number().default(8787),
  CLIENT_ORIGIN: z.string().default("http://localhost:5173"),
  TWELVE_DATA_API_KEY: z.string().optional(),
  MARKET_DATA_PROVIDER: z.enum(["mock", "twelvedata"]).default("mock"),
  SYMBOL: z.string().default("XAU/USD"),
  PRIMARY_INTERVAL: z.enum(["5min", "15min", "1h"]).default("5min")
});

const parsed = ConfigSchema.parse(process.env);

export const config = {
  port: parsed.PORT,
  clientOrigin: parsed.CLIENT_ORIGIN,
  twelveDataApiKey: parsed.TWELVE_DATA_API_KEY,
  marketDataProvider:
    parsed.MARKET_DATA_PROVIDER === "twelvedata" && parsed.TWELVE_DATA_API_KEY
      ? "twelvedata"
      : "mock",
  symbol: parsed.SYMBOL,
  primaryInterval: parsed.PRIMARY_INTERVAL as Interval
};
```

- [ ] **Step 3: Run type check**

Run:

```powershell
npm.cmd run build --workspace server
```

Expected: PASS.

---

### Task 3: Implement Indicator Engine with Tests

**Files:**
- Create: `server/src/indicators/indicatorEngine.ts`
- Create: `server/tests/indicatorEngine.test.ts`

- [ ] **Step 1: Write failing indicator tests**

Create `server/tests/indicatorEngine.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { calculateIndicators } from "../src/indicators/indicatorEngine.js";
import type { Candle } from "../src/types.js";

function makeCandles(count: number): Candle[] {
  return Array.from({ length: count }, (_, index) => {
    const close = 100 + index;
    return {
      symbol: "XAU/USD",
      interval: "5min",
      time: new Date(Date.UTC(2026, 4, 31, 0, index * 5)).toISOString(),
      open: close - 0.5,
      high: close + 1,
      low: close - 1,
      close,
      volume: 100 + index
    };
  });
}

describe("calculateIndicators", () => {
  it("calculates MA30, MA60, ATR, MACD, and volume average when enough candles exist", () => {
    const snapshot = calculateIndicators(makeCandles(80));

    expect(snapshot.symbol).toBe("XAU/USD");
    expect(snapshot.interval).toBe("5min");
    expect(snapshot.ma30).toBeCloseTo(164.5, 5);
    expect(snapshot.ma60).toBeCloseTo(149.5, 5);
    expect(snapshot.atr14).toBeGreaterThan(0);
    expect(snapshot.volumeAverage20).toBeCloseTo(169.5, 5);
    expect(snapshot.macd).toBeDefined();
    expect(snapshot.macd?.histogram).toBeTypeOf("number");
  });

  it("returns partial indicators when the candle list is short", () => {
    const snapshot = calculateIndicators(makeCandles(10));

    expect(snapshot.ma30).toBeUndefined();
    expect(snapshot.ma60).toBeUndefined();
    expect(snapshot.volumeAverage20).toBeUndefined();
    expect(snapshot.macd).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```powershell
npm.cmd test --workspace server -- indicatorEngine.test.ts
```

Expected: FAIL because `indicatorEngine.ts` does not exist.

- [ ] **Step 3: Implement indicator engine**

Create `server/src/indicators/indicatorEngine.ts`:

```ts
import { ATR, MACD, SMA } from "technicalindicators";
import type { Candle, IndicatorSnapshot } from "../types.js";

function last<T>(values: T[]): T | undefined {
  return values.length > 0 ? values[values.length - 1] : undefined;
}

export function calculateIndicators(candles: Candle[]): IndicatorSnapshot {
  if (candles.length === 0) {
    throw new Error("Cannot calculate indicators without candles");
  }

  const latest = candles[candles.length - 1];
  const closes = candles.map((candle) => candle.close);
  const highs = candles.map((candle) => candle.high);
  const lows = candles.map((candle) => candle.low);
  const volumes = candles
    .map((candle) => candle.volume)
    .filter((volume): volume is number => typeof volume === "number");

  const ma30 = closes.length >= 30 ? last(SMA.calculate({ period: 30, values: closes })) : undefined;
  const ma60 = closes.length >= 60 ? last(SMA.calculate({ period: 60, values: closes })) : undefined;
  const atr14 =
    closes.length >= 15
      ? last(ATR.calculate({ period: 14, high: highs, low: lows, close: closes }))
      : undefined;
  const volumeAverage20 =
    volumes.length >= 20 ? last(SMA.calculate({ period: 20, values: volumes })) : undefined;
  const macdRaw =
    closes.length >= 35
      ? last(
          MACD.calculate({
            values: closes,
            fastPeriod: 12,
            slowPeriod: 26,
            signalPeriod: 9,
            SimpleMAOscillator: false,
            SimpleMASignal: false
          })
        )
      : undefined;

  return {
    symbol: latest.symbol,
    interval: latest.interval,
    time: latest.time,
    close: latest.close,
    ma30,
    ma60,
    atr14,
    volumeAverage20,
    macd: macdRaw
      ? {
          macd: macdRaw.MACD,
          signal: macdRaw.signal,
          histogram: macdRaw.histogram
        }
      : undefined
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run:

```powershell
npm.cmd test --workspace server -- indicatorEngine.test.ts
```

Expected: PASS.

---

### Task 4: Implement Signal Engine with Tests

**Files:**
- Create: `server/src/signals/signalEngine.ts`
- Create: `server/tests/signalEngine.test.ts`

- [ ] **Step 1: Write failing signal tests**

Create `server/tests/signalEngine.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { detectSignals } from "../src/signals/signalEngine.js";
import type { Candle, IndicatorSnapshot } from "../src/types.js";

const latest: Candle = {
  symbol: "XAU/USD",
  interval: "5min",
  time: "2026-05-31T04:55:00.000Z",
  open: 4540,
  high: 4548,
  low: 4538,
  close: 4539,
  volume: 300
};

const baseIndicators: IndicatorSnapshot = {
  symbol: "XAU/USD",
  interval: "5min",
  time: latest.time,
  close: latest.close,
  ma30: 4560,
  ma60: 4550,
  atr14: 5,
  volumeAverage20: 100,
  macd: { macd: -2, signal: -1, histogram: -1 }
};

describe("detectSignals", () => {
  it("detects bearish trend, volume spike, downside breakout, and high volatility", () => {
    const previousCandles: Candle[] = [
      { ...latest, time: "a", high: 4545, low: 4540, close: 4542, volume: 100 },
      { ...latest, time: "b", high: 4546, low: 4541, close: 4544, volume: 100 },
      { ...latest, time: "c", high: 4547, low: 4542, close: 4545, volume: 100 }
    ];

    const signals = detectSignals({
      latestCandle: latest,
      previousCandles,
      indicators: baseIndicators
    });

    expect(signals.map((signal) => signal.code)).toContain("trend_bearish");
    expect(signals.map((signal) => signal.code)).toContain("volume_spike");
    expect(signals.map((signal) => signal.code)).toContain("breakout_down");
    expect(signals.map((signal) => signal.code)).toContain("high_volatility");
  });

  it("marks volume unavailable when no volume average exists", () => {
    const signals = detectSignals({
      latestCandle: { ...latest, volume: undefined },
      previousCandles: [],
      indicators: { ...baseIndicators, volumeAverage20: undefined }
    });

    expect(signals.map((signal) => signal.code)).toContain("volume_unavailable");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```powershell
npm.cmd test --workspace server -- signalEngine.test.ts
```

Expected: FAIL because `signalEngine.ts` does not exist.

- [ ] **Step 3: Implement signal engine**

Create `server/src/signals/signalEngine.ts`:

```ts
import type { Candle, IndicatorSnapshot, Signal } from "../types.js";

type DetectSignalsInput = {
  latestCandle: Candle;
  previousCandles: Candle[];
  indicators: IndicatorSnapshot;
};

function maxHigh(candles: Candle[]): number | undefined {
  return candles.length ? Math.max(...candles.map((candle) => candle.high)) : undefined;
}

function minLow(candles: Candle[]): number | undefined {
  return candles.length ? Math.min(...candles.map((candle) => candle.low)) : undefined;
}

export function detectSignals(input: DetectSignalsInput): Signal[] {
  const { latestCandle, previousCandles, indicators } = input;
  const signals: Signal[] = [];

  if (indicators.ma30 && indicators.ma60) {
    if (latestCandle.close < indicators.ma30 && indicators.ma30 < indicators.ma60) {
      signals.push({
        code: "trend_bearish",
        label: "空头趋势",
        severity: "medium",
        detail: "价格位于 MA30 与 MA60 下方，且 MA30 低于 MA60。"
      });
    } else if (latestCandle.close > indicators.ma30 && indicators.ma30 > indicators.ma60) {
      signals.push({
        code: "trend_bullish",
        label: "多头趋势",
        severity: "medium",
        detail: "价格位于 MA30 与 MA60 上方，且 MA30 高于 MA60。"
      });
    } else {
      signals.push({
        code: "trend_range",
        label: "震荡结构",
        severity: "low",
        detail: "价格与均线结构未形成清晰单边趋势。"
      });
    }
  }

  if (latestCandle.volume && indicators.volumeAverage20) {
    if (latestCandle.volume > indicators.volumeAverage20 * 1.5) {
      signals.push({
        code: "volume_spike",
        label: "成交量放大",
        severity: "medium",
        detail: "当前成交量高于近 20 根均量的 1.5 倍。"
      });
    }
  } else {
    signals.push({
      code: "volume_unavailable",
      label: "成交量低可信",
      severity: "low",
      detail: "当前数据源未提供可用成交量，成交量信号不参与核心判断。"
    });
  }

  const priorHigh = maxHigh(previousCandles);
  const priorLow = minLow(previousCandles);
  if (priorHigh && latestCandle.close > priorHigh) {
    signals.push({
      code: "breakout_up",
      label: "向上突破",
      severity: "high",
      detail: `收盘价 ${latestCandle.close.toFixed(2)} 突破近期高点 ${priorHigh.toFixed(2)}。`
    });
  }
  if (priorLow && latestCandle.close < priorLow) {
    signals.push({
      code: "breakout_down",
      label: "向下跌破",
      severity: "high",
      detail: `收盘价 ${latestCandle.close.toFixed(2)} 跌破近期低点 ${priorLow.toFixed(2)}。`
    });
  }

  if (indicators.macd) {
    signals.push({
      code: indicators.macd.histogram >= 0 ? "macd_momentum_up" : "macd_momentum_down",
      label: indicators.macd.histogram >= 0 ? "MACD 动能转强" : "MACD 动能转弱",
      severity: "medium",
      detail:
        indicators.macd.histogram >= 0
          ? "MACD 柱体为正，短线动能偏强。"
          : "MACD 柱体为负，短线动能偏弱。"
    });
  }

  const trueRange = latestCandle.high - latestCandle.low;
  if (indicators.atr14 && trueRange > indicators.atr14 * 1.5) {
    signals.push({
      code: "high_volatility",
      label: "异常波动",
      severity: "high",
      detail: "当前 K 线真实波幅超过近 14 根 ATR 的 1.5 倍。"
    });
  }

  return signals;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run:

```powershell
npm.cmd test --workspace server -- signalEngine.test.ts
```

Expected: PASS.

---

### Task 5: Implement Report Engine with Tests

**Files:**
- Create: `server/src/reports/reportEngine.ts`
- Create: `server/tests/reportEngine.test.ts`

- [ ] **Step 1: Write failing report test**

Create `server/tests/reportEngine.test.ts`:

```ts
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
  volume: 300
};

const indicators: IndicatorSnapshot = {
  symbol: "XAU/USD",
  interval: "5min",
  time: candle.time,
  close: candle.close,
  ma30: 4560,
  ma60: 4550,
  atr14: 5,
  volumeAverage20: 100,
  macd: { macd: -2, signal: -1, histogram: -1 }
};

const signals: Signal[] = [
  { code: "trend_bearish", label: "空头趋势", severity: "medium", detail: "价格位于均线下方。" },
  { code: "breakout_down", label: "向下跌破", severity: "high", detail: "跌破近期低点。" }
];

describe("generateTraderBrief", () => {
  it("generates a Chinese trader brief with key sections and source snapshot", () => {
    const brief = generateTraderBrief({ candle, indicators, signals, priorCandles: [candle] });

    expect(brief.symbol).toBe("XAU/USD");
    expect(brief.conclusion).toContain("偏空");
    expect(brief.tradePlan.length).toBeGreaterThanOrEqual(3);
    expect(brief.scenarios.length).toBe(3);
    expect(brief.risk.notes.join("")).toContain("不是投资建议");
    expect(brief.sourceSnapshot.candle.close).toBe(4539);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```powershell
npm.cmd test --workspace server -- reportEngine.test.ts
```

Expected: FAIL because `reportEngine.ts` does not exist.

- [ ] **Step 3: Implement report engine**

Create `server/src/reports/reportEngine.ts`:

```ts
import type { Candle, IndicatorSnapshot, RiskLevel, Signal, TraderBrief } from "../types.js";

type GenerateTraderBriefInput = {
  candle: Candle;
  indicators: IndicatorSnapshot;
  signals: Signal[];
  priorCandles: Candle[];
};

function roundPrice(value: number): number {
  return Number(value.toFixed(2));
}

function hasSignal(signals: Signal[], code: Signal["code"]): boolean {
  return signals.some((signal) => signal.code === code);
}

function highestSeverity(signals: Signal[]): RiskLevel {
  if (signals.some((signal) => signal.severity === "high")) return "high";
  if (signals.some((signal) => signal.severity === "medium")) return "medium";
  return "low";
}

function keyLevels(candle: Candle, priorCandles: Candle[]) {
  const sample = [...priorCandles.slice(-50), candle];
  const support = sample
    .map((item) => item.low)
    .sort((a, b) => a - b)
    .slice(0, 3)
    .map(roundPrice);
  const resistance = sample
    .map((item) => item.high)
    .sort((a, b) => b - a)
    .slice(0, 3)
    .map(roundPrice);

  return {
    support,
    resistance,
    invalidation: resistance[0],
    confirmation: support[0]
  };
}

export function generateTraderBrief(input: GenerateTraderBriefInput): TraderBrief {
  const { candle, indicators, signals, priorCandles } = input;
  const bearish = hasSignal(signals, "trend_bearish") || hasSignal(signals, "breakout_down");
  const bullish = hasSignal(signals, "trend_bullish") || hasSignal(signals, "breakout_up");
  const conclusion = bearish
    ? "短线偏空，优先观察反抽压力后的延续下行。"
    : bullish
      ? "短线偏多，优先观察回踩支撑后的延续上行。"
      : "短线震荡，等待价格脱离关键区间后再提高交易主动性。";

  const levels = keyLevels(candle, priorCandles);
  const riskLevel = highestSeverity(signals);

  return {
    id: `${candle.symbol}-${candle.interval}-${candle.time}`,
    symbol: candle.symbol,
    interval: candle.interval,
    generatedAt: new Date().toISOString(),
    candleTime: candle.time,
    conclusion,
    keyLevels: levels,
    indicatorSummary: [
      indicators.ma30 && indicators.ma60
        ? `MA30 ${roundPrice(indicators.ma30)}，MA60 ${roundPrice(indicators.ma60)}。`
        : "均线数据不足，趋势判断降低置信度。",
      indicators.macd
        ? `MACD 柱体 ${indicators.macd.histogram.toFixed(4)}，动能${indicators.macd.histogram >= 0 ? "偏强" : "偏弱"}。`
        : "MACD 数据不足，暂不判断动能变化。",
      indicators.volumeAverage20
        ? `成交量均值 ${roundPrice(indicators.volumeAverage20)}，当前成交量 ${candle.volume ?? "不可用"}。`
        : "成交量数据不可用或低可信，成交量信号不参与核心判断。",
      indicators.atr14 ? `ATR14 ${roundPrice(indicators.atr14)}，用于评估止损和异常波动。` : "ATR 数据不足。"
    ],
    tradePlan: [
      bearish
        ? `若反抽 ${levels.resistance[0] ?? roundPrice(candle.high)} 附近承压，可继续观察空头延续。`
        : bullish
          ? `若回踩 ${levels.support[0] ?? roundPrice(candle.low)} 附近企稳，可继续观察多头延续。`
          : "价格未脱离区间前，减少追单，等待突破或跌破确认。",
      `失效参考位：${levels.invalidation ?? roundPrice(candle.high)}。`,
      "单笔风险建议控制在账户权益的 0.5%-1%，避免在重大数据公布前后追单。"
    ],
    scenarios: [
      `突破延续：若价格有效站上 ${levels.resistance[0] ?? roundPrice(candle.high)}，短线偏向继续上探。`,
      `反抽失败：若价格反抽压力后重新转弱，优先观察 ${levels.support[0] ?? roundPrice(candle.low)} 是否被跌破。`,
      "重新站回关键位：若价格重新站回短期均线并伴随动能改善，原有空头判断需要降级。"
    ],
    risk: {
      level: riskLevel,
      notes: [
        "本报告由行情和技术指标自动生成，不是投资建议。",
        "遇到非农、CPI、FOMC 或流动性异常时，应降低技术信号可信度。",
        "若数据源延迟或成交量不可用，应优先参考价格结构和风控。"
      ]
    },
    signals,
    sourceSnapshot: {
      candle,
      indicators
    }
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run:

```powershell
npm.cmd test --workspace server -- reportEngine.test.ts
```

Expected: PASS.

---

### Task 6: Implement Market Data Providers

**Files:**
- Create: `server/src/providers/marketDataProvider.ts`
- Create: `server/src/providers/mockMarketDataProvider.ts`
- Create: `server/src/providers/twelveDataProvider.ts`

- [ ] **Step 1: Create provider interface**

Create `server/src/providers/marketDataProvider.ts`:

```ts
import type { Candle, Interval } from "../types.js";

export type MarketDataProvider = {
  name: string;
  getCandles(input: {
    symbol: string;
    interval: Interval;
    outputSize: number;
  }): Promise<Candle[]>;
};
```

- [ ] **Step 2: Create mock provider**

Create `server/src/providers/mockMarketDataProvider.ts`:

```ts
import type { MarketDataProvider } from "./marketDataProvider.js";
import type { Candle } from "../types.js";

function intervalMs(interval: Candle["interval"]): number {
  if (interval === "1h") return 60 * 60 * 1000;
  if (interval === "15min") return 15 * 60 * 1000;
  return 5 * 60 * 1000;
}

export class MockMarketDataProvider implements MarketDataProvider {
  name = "mock";

  async getCandles(input: {
    symbol: string;
    interval: Candle["interval"];
    outputSize: number;
  }): Promise<Candle[]> {
    const step = intervalMs(input.interval);
    const end = Math.floor(Date.now() / step) * step;

    return Array.from({ length: input.outputSize }, (_, index) => {
      const sequence = index - input.outputSize + 1;
      const base = 4540 + sequence * 0.4;
      const wave = Math.sin(index / 5) * 8;
      const close = base + wave;
      const open = close - Math.sin(index / 3);
      const high = Math.max(open, close) + 2.5;
      const low = Math.min(open, close) - 2.5;

      return {
        symbol: input.symbol,
        interval: input.interval,
        time: new Date(end - (input.outputSize - 1 - index) * step).toISOString(),
        open: Number(open.toFixed(2)),
        high: Number(high.toFixed(2)),
        low: Number(low.toFixed(2)),
        close: Number(close.toFixed(2)),
        volume: 100 + Math.round(Math.abs(Math.sin(index / 4)) * 80)
      };
    });
  }
}
```

- [ ] **Step 3: Create Twelve Data provider**

Create `server/src/providers/twelveDataProvider.ts`:

```ts
import type { MarketDataProvider } from "./marketDataProvider.js";
import type { Candle, Interval } from "../types.js";

type TwelveDataValue = {
  datetime: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume?: string;
};

type TwelveDataResponse = {
  values?: TwelveDataValue[];
  status?: string;
  message?: string;
};

function parseNumber(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export class TwelveDataProvider implements MarketDataProvider {
  name = "twelvedata";

  constructor(private readonly apiKey: string) {}

  async getCandles(input: {
    symbol: string;
    interval: Interval;
    outputSize: number;
  }): Promise<Candle[]> {
    const url = new URL("https://api.twelvedata.com/time_series");
    url.searchParams.set("symbol", input.symbol);
    url.searchParams.set("interval", input.interval);
    url.searchParams.set("outputsize", String(input.outputSize));
    url.searchParams.set("apikey", this.apiKey);

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Twelve Data HTTP ${response.status}`);
    }

    const body = (await response.json()) as TwelveDataResponse;
    if (!body.values) {
      throw new Error(body.message || "Twelve Data response did not include values");
    }

    return body.values
      .slice()
      .reverse()
      .map((value) => {
        const open = parseNumber(value.open);
        const high = parseNumber(value.high);
        const low = parseNumber(value.low);
        const close = parseNumber(value.close);
        if (open === undefined || high === undefined || low === undefined || close === undefined) {
          throw new Error("Twelve Data returned an invalid candle");
        }

        return {
          symbol: input.symbol,
          interval: input.interval,
          time: new Date(value.datetime.replace(" ", "T") + "Z").toISOString(),
          open,
          high,
          low,
          close,
          volume: parseNumber(value.volume)
        };
      });
  }
}
```

- [ ] **Step 4: Run server build**

Run:

```powershell
npm.cmd run build --workspace server
```

Expected: PASS.

---

### Task 7: Implement Report Store and Monitor

**Files:**
- Create: `server/src/storage/reportStore.ts`
- Create: `server/src/scheduler/monitor.ts`

- [ ] **Step 1: Create report store**

Create `server/src/storage/reportStore.ts`:

```ts
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { TraderBrief } from "../types.js";

export class ReportStore {
  constructor(private readonly filePath: string) {}

  async list(): Promise<TraderBrief[]> {
    try {
      const raw = await readFile(this.filePath, "utf-8");
      return JSON.parse(raw) as TraderBrief[];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  }

  async add(report: TraderBrief): Promise<void> {
    const reports = await this.list();
    const next = [report, ...reports.filter((item) => item.id !== report.id)].slice(0, 100);
    await mkdir(dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, JSON.stringify(next, null, 2), "utf-8");
  }
}
```

- [ ] **Step 2: Create monitor**

Create `server/src/scheduler/monitor.ts`:

```ts
import { calculateIndicators } from "../indicators/indicatorEngine.js";
import type { MarketDataProvider } from "../providers/marketDataProvider.js";
import { generateTraderBrief } from "../reports/reportEngine.js";
import { detectSignals } from "../signals/signalEngine.js";
import type { Interval, MarketState, TraderBrief } from "../types.js";
import type { ReportStore } from "../storage/reportStore.js";

type MonitorOptions = {
  provider: MarketDataProvider;
  reportStore: ReportStore;
  symbol: string;
  interval: Interval;
  pollMs: number;
};

export class MarketMonitor {
  private timer?: NodeJS.Timeout;
  private lastCandleTime?: string;
  private state: MarketState;

  constructor(private readonly options: MonitorOptions) {
    this.state = {
      symbol: options.symbol,
      interval: options.interval,
      signals: [],
      providerStatus: options.provider.name === "mock" ? "mock" : "ready",
      providerMessage:
        options.provider.name === "mock"
          ? "正在使用模拟行情。配置 TWELVE_DATA_API_KEY 后可启用 Twelve Data。"
          : "Twelve Data 已启用。"
    };
  }

  getState(): MarketState {
    return this.state;
  }

  start(): void {
    void this.tick();
    this.timer = setInterval(() => {
      void this.tick();
    }, this.options.pollMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(): Promise<TraderBrief | undefined> {
    try {
      const candles = await this.options.provider.getCandles({
        symbol: this.options.symbol,
        interval: this.options.interval,
        outputSize: 90
      });
      const latestCandle = candles[candles.length - 1];
      const indicators = calculateIndicators(candles);
      const previousCandles = candles.slice(-51, -1);
      const signals = detectSignals({ latestCandle, previousCandles, indicators });

      this.state = {
        symbol: this.options.symbol,
        interval: this.options.interval,
        latestCandle,
        indicators,
        signals,
        updatedAt: new Date().toISOString(),
        providerStatus: this.options.provider.name === "mock" ? "mock" : "ready",
        providerMessage:
          this.options.provider.name === "mock"
            ? "正在使用模拟行情。配置 TWELVE_DATA_API_KEY 后可启用 Twelve Data。"
            : "Twelve Data 已启用。"
      };

      if (latestCandle.time === this.lastCandleTime) return undefined;
      this.lastCandleTime = latestCandle.time;

      const report = generateTraderBrief({ candle: latestCandle, indicators, signals, priorCandles: previousCandles });
      await this.options.reportStore.add(report);
      return report;
    } catch (error) {
      this.state = {
        ...this.state,
        providerStatus: "error",
        providerMessage: error instanceof Error ? error.message : "Unknown market data error",
        updatedAt: new Date().toISOString()
      };
      return undefined;
    }
  }
}
```

- [ ] **Step 3: Run server build**

Run:

```powershell
npm.cmd run build --workspace server
```

Expected: PASS.

---

### Task 8: Implement API Server

**Files:**
- Create: `server/src/routes/api.ts`
- Create: `server/src/index.ts`

- [ ] **Step 1: Create API routes**

Create `server/src/routes/api.ts`:

```ts
import { Router } from "express";
import type { MarketMonitor } from "../scheduler/monitor.js";
import type { ReportStore } from "../storage/reportStore.js";

export function createApiRouter(input: { monitor: MarketMonitor; reportStore: ReportStore }) {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({ ok: true, service: "gold-auto-analysis" });
  });

  router.get("/state", (_req, res) => {
    res.json(input.monitor.getState());
  });

  router.get("/reports", async (_req, res, next) => {
    try {
      res.json(await input.reportStore.list());
    } catch (error) {
      next(error);
    }
  });

  router.post("/refresh", async (_req, res) => {
    const report = await input.monitor.tick();
    res.json({ refreshed: true, reportCreated: Boolean(report), state: input.monitor.getState() });
  });

  return router;
}
```

- [ ] **Step 2: Create server entrypoint**

Create `server/src/index.ts`:

```ts
import path from "node:path";
import cors from "cors";
import express from "express";
import { config } from "./config.js";
import { MockMarketDataProvider } from "./providers/mockMarketDataProvider.js";
import { TwelveDataProvider } from "./providers/twelveDataProvider.js";
import type { MarketDataProvider } from "./providers/marketDataProvider.js";
import { createApiRouter } from "./routes/api.js";
import { MarketMonitor } from "./scheduler/monitor.js";
import { ReportStore } from "./storage/reportStore.js";

const provider: MarketDataProvider =
  config.marketDataProvider === "twelvedata" && config.twelveDataApiKey
    ? new TwelveDataProvider(config.twelveDataApiKey)
    : new MockMarketDataProvider();

const reportStore = new ReportStore(path.resolve("server/data/reports.json"));
const monitor = new MarketMonitor({
  provider,
  reportStore,
  symbol: config.symbol,
  interval: config.primaryInterval,
  pollMs: 30_000
});

const app = express();
app.use(cors({ origin: config.clientOrigin }));
app.use(express.json());
app.use("/api", createApiRouter({ monitor, reportStore }));

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const message = error instanceof Error ? error.message : "Unknown server error";
  res.status(500).json({ error: message });
});

app.listen(config.port, "127.0.0.1", () => {
  monitor.start();
  console.log(`Gold auto analysis server listening on http://127.0.0.1:${config.port}`);
});
```

- [ ] **Step 3: Build and smoke test server**

Run:

```powershell
npm.cmd run build --workspace server
npm.cmd run dev --workspace server
```

Expected: server logs `Gold auto analysis server listening on http://127.0.0.1:8787`.

In another terminal:

```powershell
Invoke-RestMethod http://127.0.0.1:8787/api/health
Invoke-RestMethod http://127.0.0.1:8787/api/state
Invoke-RestMethod -Method Post http://127.0.0.1:8787/api/refresh
```

Expected: health returns `{ ok: true }`, state returns `providerStatus`, refresh returns `refreshed: true`.

---

### Task 9: Build Frontend API Layer and Dashboard Components

**Files:**
- Create: `client/src/types.ts`
- Create: `client/src/api.ts`
- Create: `client/src/main.tsx`
- Create: `client/src/App.tsx`
- Create: `client/src/components/TopBar.tsx`
- Create: `client/src/components/ChartPanel.tsx`
- Create: `client/src/components/TraderBrief.tsx`
- Create: `client/src/components/SignalSidebar.tsx`
- Create: `client/src/components/HistoryList.tsx`

- [ ] **Step 1: Create client types**

Create `client/src/types.ts`:

```ts
export type Interval = "5min" | "15min" | "1h";
export type RiskLevel = "low" | "medium" | "high";

export type Candle = {
  symbol: string;
  interval: Interval;
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
};

export type IndicatorSnapshot = {
  symbol: string;
  interval: Interval;
  time: string;
  close: number;
  ma30?: number;
  ma60?: number;
  atr14?: number;
  volumeAverage20?: number;
  macd?: { macd: number; signal: number; histogram: number };
};

export type Signal = {
  code: string;
  label: string;
  severity: RiskLevel;
  detail: string;
};

export type MarketState = {
  symbol: string;
  interval: Interval;
  latestCandle?: Candle;
  indicators?: IndicatorSnapshot;
  signals: Signal[];
  updatedAt?: string;
  providerStatus: "ready" | "mock" | "limited" | "error";
  providerMessage?: string;
};

export type TraderBrief = {
  id: string;
  symbol: string;
  interval: Interval;
  generatedAt: string;
  candleTime: string;
  conclusion: string;
  keyLevels: {
    support: number[];
    resistance: number[];
    invalidation?: number;
    confirmation?: number;
  };
  indicatorSummary: string[];
  tradePlan: string[];
  scenarios: string[];
  risk: {
    level: RiskLevel;
    notes: string[];
  };
  signals: Signal[];
};
```

- [ ] **Step 2: Create API client**

Create `client/src/api.ts`:

```ts
import type { MarketState, TraderBrief } from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  return (await response.json()) as T;
}

export function getMarketState(): Promise<MarketState> {
  return request<MarketState>("/api/state");
}

export function getReports(): Promise<TraderBrief[]> {
  return request<TraderBrief[]>("/api/reports");
}

export function refreshMarket(): Promise<{ refreshed: boolean; reportCreated: boolean; state: MarketState }> {
  return request("/api/refresh", { method: "POST" });
}
```

- [ ] **Step 3: Create React entrypoint**

Create `client/src/main.tsx`:

```tsx
import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

- [ ] **Step 4: Create dashboard app**

Create `client/src/App.tsx`:

```tsx
import { RefreshCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { getMarketState, getReports, refreshMarket } from "./api";
import { ChartPanel } from "./components/ChartPanel";
import { HistoryList } from "./components/HistoryList";
import { SignalSidebar } from "./components/SignalSidebar";
import { TopBar } from "./components/TopBar";
import { TraderBrief } from "./components/TraderBrief";
import type { MarketState, TraderBrief as TraderBriefType } from "./types";

export default function App() {
  const [state, setState] = useState<MarketState | null>(null);
  const [reports, setReports] = useState<TraderBriefType[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      const [nextState, nextReports] = await Promise.all([getMarketState(), getReports()]);
      setState(nextState);
      setReports(nextReports);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const latestReport = reports[0];
  const chartCandles = useMemo(() => (state?.latestCandle ? [state.latestCandle] : []), [state]);

  async function handleRefresh() {
    setLoading(true);
    try {
      await refreshMarket();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "刷新失败");
      setLoading(false);
    }
  }

  return (
    <main className="app-shell">
      <TopBar state={state} />
      <section className="toolbar">
        <button className="icon-button" onClick={handleRefresh} title="手动刷新" type="button">
          <RefreshCcw size={18} />
        </button>
        {loading && <span className="muted">加载行情中...</span>}
        {error && <span className="error-text">{error}</span>}
      </section>
      <section className="dashboard-grid">
        <div className="main-column">
          <ChartPanel candles={chartCandles} state={state} />
          <TraderBrief report={latestReport} />
          <HistoryList reports={reports} />
        </div>
        <SignalSidebar state={state} />
      </section>
    </main>
  );
}
```

- [ ] **Step 5: Create TopBar**

Create `client/src/components/TopBar.tsx`:

```tsx
import type { MarketState } from "../types";

export function TopBar({ state }: { state: MarketState | null }) {
  const price = state?.latestCandle?.close;

  return (
    <header className="topbar">
      <div>
        <div className="label">现货黄金自动分析</div>
        <h1>{state?.symbol ?? "XAU/USD"}</h1>
      </div>
      <div className="topbar-metrics">
        <div>
          <span className="label">最新价</span>
          <strong>{price ? price.toFixed(2) : "--"}</strong>
        </div>
        <div>
          <span className="label">周期</span>
          <strong>{state?.interval ?? "5min"}</strong>
        </div>
        <div>
          <span className="label">数据源</span>
          <strong className={`status-${state?.providerStatus ?? "mock"}`}>{state?.providerStatus ?? "mock"}</strong>
        </div>
        <div>
          <span className="label">更新时间</span>
          <strong>{state?.updatedAt ? new Date(state.updatedAt).toLocaleTimeString() : "--"}</strong>
        </div>
      </div>
    </header>
  );
}
```

- [ ] **Step 6: Create remaining components**

Create `client/src/components/ChartPanel.tsx`:

```tsx
import type { Candle, MarketState } from "../types";

export function ChartPanel({ candles, state }: { candles: Candle[]; state: MarketState | null }) {
  const candle = candles[0];

  return (
    <section className="panel chart-panel">
      <div className="panel-header">
        <h2>实时图表</h2>
        <span>{state?.providerMessage ?? "等待行情数据"}</span>
      </div>
      <div className="price-board">
        <div>
          <span className="label">Open</span>
          <strong>{candle ? candle.open.toFixed(2) : "--"}</strong>
        </div>
        <div>
          <span className="label">High</span>
          <strong>{candle ? candle.high.toFixed(2) : "--"}</strong>
        </div>
        <div>
          <span className="label">Low</span>
          <strong>{candle ? candle.low.toFixed(2) : "--"}</strong>
        </div>
        <div>
          <span className="label">Close</span>
          <strong>{candle ? candle.close.toFixed(2) : "--"}</strong>
        </div>
      </div>
      <div className="chart-placeholder">第一版显示最新 K 线摘要；后续接入 lightweight-charts 绘制完整 K 线。</div>
    </section>
  );
}
```

Create `client/src/components/TraderBrief.tsx`:

```tsx
import type { TraderBrief as TraderBriefType } from "../types";

export function TraderBrief({ report }: { report?: TraderBriefType }) {
  if (!report) {
    return (
      <section className="panel">
        <h2>交易员简报</h2>
        <p className="muted">暂无报告。等待下一次行情刷新或点击手动刷新。</p>
      </section>
    );
  }

  return (
    <section className="panel">
      <div className="panel-header">
        <h2>交易员简报</h2>
        <span>{new Date(report.generatedAt).toLocaleString()}</span>
      </div>
      <p className="conclusion">{report.conclusion}</p>
      <div className="brief-grid">
        <div>
          <h3>关键价位</h3>
          <p>支撑：{report.keyLevels.support.join(" / ") || "--"}</p>
          <p>压力：{report.keyLevels.resistance.join(" / ") || "--"}</p>
        </div>
        <div>
          <h3>指标状态</h3>
          {report.indicatorSummary.map((item) => (
            <p key={item}>{item}</p>
          ))}
        </div>
        <div>
          <h3>交易计划</h3>
          {report.tradePlan.map((item) => (
            <p key={item}>{item}</p>
          ))}
        </div>
        <div>
          <h3>情景推演</h3>
          {report.scenarios.map((item) => (
            <p key={item}>{item}</p>
          ))}
        </div>
      </div>
      <div className={`risk risk-${report.risk.level}`}>
        <strong>风险等级：{report.risk.level}</strong>
        {report.risk.notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
      </div>
    </section>
  );
}
```

Create `client/src/components/SignalSidebar.tsx`:

```tsx
import type { MarketState, Signal } from "../types";

function severityLabel(signal: Signal) {
  if (signal.severity === "high") return "强";
  if (signal.severity === "medium") return "中";
  return "低";
}

export function SignalSidebar({ state }: { state: MarketState | null }) {
  return (
    <aside className="sidebar">
      <section className="panel">
        <h2>信号看板</h2>
        {!state?.signals.length && <p className="muted">等待信号生成。</p>}
        <div className="signal-list">
          {state?.signals.map((signal) => (
            <article className={`signal signal-${signal.severity}`} key={`${signal.code}-${signal.label}`}>
              <div>
                <span>{signal.label}</span>
                <strong>{severityLabel(signal)}</strong>
              </div>
              <p>{signal.detail}</p>
            </article>
          ))}
        </div>
      </section>
    </aside>
  );
}
```

Create `client/src/components/HistoryList.tsx`:

```tsx
import type { TraderBrief } from "../types";

export function HistoryList({ reports }: { reports: TraderBrief[] }) {
  return (
    <section className="panel">
      <h2>历史报告</h2>
      <div className="history-list">
        {reports.slice(0, 8).map((report) => (
          <article key={report.id}>
            <strong>{report.conclusion}</strong>
            <span>{new Date(report.generatedAt).toLocaleString()}</span>
          </article>
        ))}
        {reports.length === 0 && <p className="muted">暂无历史报告。</p>}
      </div>
    </section>
  );
}
```

- [ ] **Step 7: Build client**

Run:

```powershell
npm.cmd run build --workspace client
```

Expected: PASS.

---

### Task 10: Style Dashboard and Verify End-to-End

**Files:**
- Create: `client/src/styles.css`
- Modify: `client/src/components/ChartPanel.tsx` after full chart integration if desired

- [ ] **Step 1: Create dashboard CSS**

Create `client/src/styles.css`:

```css
:root {
  color-scheme: dark;
  font-family: Arial, "Microsoft YaHei", sans-serif;
  background: #10141c;
  color: #e7edf6;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  min-width: 320px;
  background: #10141c;
}

button {
  font: inherit;
}

.app-shell {
  min-height: 100dvh;
  padding: 20px;
}

.topbar,
.toolbar,
.panel {
  border: 1px solid #283346;
  background: #151b26;
  border-radius: 8px;
}

.topbar {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  padding: 18px 20px;
}

.topbar h1 {
  margin: 4px 0 0;
  font-size: 28px;
}

.topbar-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(110px, 1fr));
  gap: 14px;
}

.topbar-metrics div,
.price-board div {
  display: grid;
  gap: 5px;
}

.label {
  color: #8d9aae;
  font-size: 12px;
}

.status-ready {
  color: #24c29f;
}

.status-mock {
  color: #e7b84a;
}

.status-error {
  color: #ee6b76;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
  padding: 10px;
}

.icon-button {
  display: inline-grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border: 1px solid #36445a;
  border-radius: 6px;
  background: #1d2634;
  color: #e7edf6;
  cursor: pointer;
}

.dashboard-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: 16px;
  margin-top: 16px;
}

.main-column {
  display: grid;
  gap: 16px;
}

.sidebar {
  min-width: 0;
}

.panel {
  padding: 16px;
}

.panel h2,
.panel h3 {
  margin: 0 0 10px;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  color: #8d9aae;
}

.price-board {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  margin: 12px 0;
}

.price-board div {
  border: 1px solid #283346;
  border-radius: 6px;
  padding: 12px;
  background: #101722;
}

.chart-placeholder {
  display: grid;
  place-items: center;
  min-height: 260px;
  border: 1px dashed #36445a;
  border-radius: 6px;
  color: #8d9aae;
}

.conclusion {
  margin: 0 0 14px;
  font-size: 20px;
  color: #f1c866;
}

.brief-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.brief-grid div,
.risk,
.signal,
.history-list article {
  border: 1px solid #283346;
  border-radius: 6px;
  padding: 12px;
  background: #101722;
}

.brief-grid p,
.risk p,
.signal p {
  margin: 6px 0 0;
  color: #b8c3d4;
  line-height: 1.55;
}

.risk {
  margin-top: 14px;
}

.risk-high {
  border-color: #a74750;
}

.risk-medium {
  border-color: #8d7430;
}

.signal-list,
.history-list {
  display: grid;
  gap: 10px;
}

.signal div,
.history-list article {
  display: flex;
  justify-content: space-between;
  gap: 10px;
}

.signal-high {
  border-color: #a74750;
}

.signal-medium {
  border-color: #8d7430;
}

.muted {
  color: #8d9aae;
}

.error-text {
  color: #ee6b76;
}

@media (max-width: 960px) {
  .topbar,
  .dashboard-grid {
    grid-template-columns: 1fr;
    display: grid;
  }

  .topbar-metrics,
  .price-board,
  .brief-grid {
    grid-template-columns: 1fr 1fr;
  }
}

@media (max-width: 560px) {
  .app-shell {
    padding: 12px;
  }

  .topbar-metrics,
  .price-board,
  .brief-grid {
    grid-template-columns: 1fr;
  }
}
```

- [ ] **Step 2: Run all tests**

Run:

```powershell
npm.cmd test
```

Expected: all server tests PASS.

- [ ] **Step 3: Build all packages**

Run:

```powershell
npm.cmd run build
```

Expected: server and client builds PASS.

- [ ] **Step 4: Run local app**

Open two terminals:

```powershell
npm.cmd run dev --workspace server
```

```powershell
npm.cmd run dev --workspace client
```

Expected:

- Server: `http://127.0.0.1:8787`
- Client: `http://127.0.0.1:5173`
- Browser shows XAU/USD, mock provider status, latest price, signal sidebar, and generated report after refresh.

- [ ] **Step 5: Verify browser layout**

Use browser to open:

```text
http://127.0.0.1:5173
```

Check:

- Desktop layout has chart/report left and signal sidebar right.
- Mobile width stacks sections without overlapping text.
- Empty, loading, error, and mock-provider states are readable.

---

## Self-Review

Spec coverage:

- XAUUSD-only MVP: covered by config defaults and dashboard labels.
- Twelve Data default with provider adapter: covered by provider interface and Twelve Data provider.
- Mock fallback: added to keep development unblocked without API key.
- MA, MACD, ATR, volume: covered by indicator engine.
- Trend, breakout, volume spike, volatility, MACD signals: covered by signal engine.
- Trader brief plus signal sidebar: covered by report engine and client components.
- Report history: covered by JSON report store and history list.
- Error handling: API/provider errors surface through monitor state and frontend error state.
- No automatic trading: no order execution or account integration exists.

Known scope intentionally deferred:

- Full K-line chart with `lightweight-charts` data history is deferred until after the first API/dashboard loop works.
- WebSocket streaming is deferred; first version uses 30-second polling and 5-minute candle detection.
- AI model integration is deferred; first version uses deterministic structured Chinese reports to avoid hallucinating market data.

Placeholder scan:

- No TBD/TODO placeholders.
- No vague “handle errors later” steps.
- Every code step includes exact file content.

Type consistency:

- `Candle`, `IndicatorSnapshot`, `Signal`, `MarketState`, and `TraderBrief` are defined once on the server and mirrored on the client.
- Provider interface names match monitor imports.
- API response shapes match client calls.
