import type { Interval, MarketState, TraderBrief } from "./types";

export type RefreshMarketResponse = {
  refreshed: boolean;
  reportCreated: boolean;
  state: MarketState;
};

export class ApiError<TData = unknown> extends Error {
  readonly status: number;
  readonly data?: TData;

  constructor(message: string, status: number, data?: TData) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  let data: unknown;

  try {
    data = await response.json();
  } catch {
    data = undefined;
  }

  if (!response.ok) {
    throw new ApiError(errorMessage(data, response.status), response.status, data);
  }

  return data as T;
}

function errorMessage(data: unknown, status: number): string {
  if (isObject(data)) {
    const message = data.error ?? data.message;

    if (typeof message === "string" && message.trim()) {
      return message;
    }
  }

  return `请求失败：${status}`;
}

function isObject(value: unknown): value is { error?: unknown; message?: unknown } {
  return typeof value === "object" && value !== null;
}

function intervalQuery(interval?: Interval): string {
  return interval ? `?interval=${encodeURIComponent(interval)}` : "";
}

export function getMarketState(interval?: Interval): Promise<MarketState> {
  return request<MarketState>(`/api/state${intervalQuery(interval)}`);
}

export function getReports(): Promise<TraderBrief[]> {
  return request<TraderBrief[]>("/api/reports");
}

export function refreshMarket(interval?: Interval): Promise<RefreshMarketResponse> {
  return request(`/api/refresh${intervalQuery(interval)}`, { method: "POST" });
}
