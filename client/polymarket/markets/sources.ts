import type { Localized } from "./types.js";

export const officialSources = {
  directory: "https://docs.polymarket.com/llms.txt",
  activeEvents: "https://gamma-api.polymarket.com/events?active=true&closed=false&limit=100",
  sportsTypes: "https://gamma-api.polymarket.com/sports/market-types",
  orders: "https://docs.polymarket.com/trading/place-orders.md",
  negativeRisk: "https://docs.polymarket.com/concepts/negative-risk.md",
  positions: "https://docs.polymarket.com/trading/positions/manage.md",
  resolution: "https://docs.polymarket.com/concepts/resolution.md",
  combos: "https://docs.polymarket.com/trading/combos/overview.md",
} as const;

export const localized = (zh: string, en: string): Localized => ({ "zh-CN": zh, en });

export const fixtureSources = {
  reports: localized("合成公告记录", "Synthetic announcement log"),
  observations: localized("合成观测记录", "Synthetic observation log"),
  sports: localized("合成官方赛果台", "Synthetic official score desk"),
  ledger: localized("合成 USDT 账本", "Synthetic USDT ledger"),
  rfq: localized("合成组合报价方", "Synthetic Combo quoter"),
} as const;

