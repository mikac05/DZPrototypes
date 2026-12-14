import { calculateDisplayQuote, sweepLevels } from "./index.js";
import type { QuoteBasisSnapshot, SettlementRelationSpec } from "../types/demo.js";
import type { Market, Outcome } from "../types/index.js";

export function hasDeadlineSkew(relation: SettlementRelationSpec, prices: Record<string, number | null>): boolean {
  if (relation.kind !== "CUMULATIVE_DEADLINE") return false;
  let previous: number | null = null;
  for (const id of relation.orderedMarketIds ?? relation.marketIds) {
    const current = prices[id];
    if (current == null) continue;
    if (previous !== null && previous - current > 1e-12) return true;
    previous = current;
  }
  return false;
}

export function buildQuoteBasis(market: Market, side: Outcome, shares = 0, monotonicitySkew = false): QuoteBasisSnapshot {
  const book = side === "YES" ? market.orderBookYes : market.orderBookNo;
  const display = calculateDisplayQuote(book);
  const avg = (levels: typeof book.asks) => {
    if (!Number.isFinite(shares) || shares <= 0) return null;
    const fill = sweepLevels(levels, shares, "SHARES");
    return fill.remaining === 0 && fill.shares > 0 ? fill.value / fill.shares : null;
  };
  return {
    marketId: market.marketId, side, bookVersion: market.bookVersion, referencePrice: display.referencePrice,
    referenceSource: display.referenceSource, midpoint: display.bestAsk !== null && display.bestBid !== null
      ? (display.bestAsk + display.bestBid) / 2 : null,
    lastTradePrice: book.lastTradePrice, bestAsk: display.bestAsk, bestBid: display.bestBid, spread: display.spread,
    wideSpread: display.isWideSpread, monotonicitySkew, buyVwap: avg(book.asks), sellVwap: avg(book.bids), book: structuredClone(book),
  };
}
