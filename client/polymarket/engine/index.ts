import type {
  CashOutQuoteResult, DisplayQuote, ImpactLevel, NormalizedOrderBook,
  OutcomeTokenIds, PriceLevel, VwapQuoteResult,
} from "../types/index.js";

export { evaluateObservableAt, evaluateObservation } from "./observations.js";
export { buildQuoteBasis, hasDeadlineSkew } from "./quote-basis.js";
export { evaluateSyntheticSports } from "./sports.js";
export type { SyntheticSportsObservation, SyntheticSportsRule } from "./sports.js";

export const DEFAULT_MARGIN_RATE = 0.02;
export const DEFAULT_CASH_OUT_FEE_RATE = 0.01;
export const MAX_MIDPOINT_SPREAD = 0.10;

const round = (value: number, digits: number): number => {
  const scale = 10 ** digits;
  return Math.round((value + Number.EPSILON) * scale) / scale;
};
const tolerance = (value: number): number => Math.abs(value) * Number.EPSILON * 16;

function nonNegative(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`Invalid ${label}`);
}

function validateRate(rate: number): void {
  if (!Number.isFinite(rate) || rate < 0 || rate >= 1) throw new RangeError("Invalid fee or margin rate");
}

function probability(value: unknown): number {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) {
    throw new RangeError("Invalid probability");
  }
  const price = Number(value);
  if (!Number.isFinite(price) || price < 0 || price > 1) throw new RangeError("Invalid probability");
  return price;
}

interface UpstreamLevel {
  price: number | string;
  size: number | string;
}

export function normalizeOrderBook(book: {
  asks: readonly UpstreamLevel[];
  bids: readonly UpstreamLevel[];
  lastTradePrice?: number | string | null;
}): NormalizedOrderBook {
  const normalize = (levels: readonly UpstreamLevel[], direction: number): PriceLevel[] => levels.map(level => {
    const price = probability(level.price);
    const size = typeof level.size === "string" && !level.size.trim() ? NaN : Number(level.size);
    if (price === 0 || !Number.isFinite(size) || size <= 0 || !Number.isFinite(price * size)) {
      throw new RangeError("Invalid order book level");
    }
    return { price, size };
  }).sort((a, b) => direction * (a.price - b.price));
  const asks = normalize(book.asks, 1);
  const bids = normalize(book.bids, -1);
  if (asks[0] && bids[0] && asks[0].price < bids[0].price) throw new RangeError("Crossed order book");
  return {
    asks, bids,
    lastTradePrice: book.lastTradePrice == null ? null : probability(book.lastTradePrice),
  };
}

type GammaPair = string | readonly unknown[];

function pair(value: GammaPair): [unknown, unknown] {
  const parsed: unknown = typeof value === "string" ? JSON.parse(value) : value;
  if (!Array.isArray(parsed) || parsed.length !== 2) throw new RangeError("Expected exactly two outcomes");
  return [parsed[0], parsed[1]];
}

function tokenPair(value: GammaPair): OutcomeTokenIds {
  const [yes, no] = pair(value);
  if (typeof yes !== "string" || typeof no !== "string" || !/^\d+$/.test(yes) || !/^\d+$/.test(no)) {
    throw new RangeError("Expected outcome IDs as decimal strings");
  }
  return { yes, no };
}

export function normalizeGammaOutcomes(input: {
  outcomes: GammaPair;
  outcomePrices: GammaPair;
  clobTokenIds?: GammaPair;
  positionIds?: GammaPair;
}): MarketIdentifiers & {
  outcomes: { yes: string; no: string };
  outcomePrices: { yes: number; no: number };
} {
  const [yes, no] = pair(input.outcomes);
  if (typeof yes !== "string" || typeof no !== "string" ||
      yes.trim().toLowerCase() !== "yes" || no.trim().toLowerCase() !== "no") {
    throw new RangeError("Expected YES followed by NO");
  }
  const [yesPrice, noPrice] = pair(input.outcomePrices);
  const clobTokenIds = input.clobTokenIds === undefined ? undefined : tokenPair(input.clobTokenIds);
  const positionIds = input.positionIds === undefined ? undefined : tokenPair(input.positionIds);
  const tokenIds = positionIds ?? clobTokenIds;
  if (!tokenIds) throw new RangeError("Missing outcome IDs");
  return {
    outcomes: { yes, no }, outcomePrices: { yes: probability(yesPrice), no: probability(noPrice) },
    tokenIds, ...(clobTokenIds && { clobTokenIds }), ...(positionIds && { positionIds }),
  };
}

interface MarketIdentifiers {
  tokenIds: OutcomeTokenIds;
  clobTokenIds?: OutcomeTokenIds;
  positionIds?: OutcomeTokenIds;
}

export function calculateDisplayQuote(book: NormalizedOrderBook, margin = DEFAULT_MARGIN_RATE): DisplayQuote {
  validateRate(margin);
  const bestAsk = book.asks[0]?.price ?? null;
  const bestBid = book.bids[0]?.price ?? null;
  const spread = bestAsk !== null && bestBid !== null ? round(bestAsk - bestBid, 12) : null;
  const isWideSpread = spread !== null && spread > MAX_MIDPOINT_SPREAD;
  const midpoint = bestAsk !== null && bestBid !== null && !isWideSpread ? (bestAsk + bestBid) / 2 : null;
  const referencePrice = midpoint ?? book.lastTradePrice;
  return {
    referencePrice,
    referenceSource: midpoint !== null ? "MIDPOINT" : referencePrice !== null ? "LAST_TRADE" : "UNAVAILABLE",
    probPct: referencePrice === null ? null : round(referencePrice * 100, 1),
    bestAsk, bestBid, spread,
    decimalOdds: bestAsk === null ? null : Math.max(1.01, round((1 - margin) / bestAsk, 2)),
    isWideSpread,
  };
}

export function getImpactLevel(priceImpactPct: number | null): ImpactLevel {
  const impact = round(priceImpactPct ?? 0, 10);
  return impact > 5 ? "RED" : impact > 2 ? "YELLOW" : "NONE";
}

// A fill consumes the same levels for both the quote and its eventual execution.
export function sweepLevels(
  levels: readonly PriceLevel[], target: number, unit: "BUDGET" | "SHARES",
): { shares: number; value: number; remaining: number; levels: PriceLevel[]; lastPrice: number | null } {
  let remaining = target;
  let shares = 0;
  let value = 0;
  let lastPrice: number | null = null;
  const rest: PriceLevel[] = [];
  for (const level of levels) {
    const perShare = unit === "BUDGET" ? level.price : 1;
    const amount = Math.min(level.size, remaining / perShare);
    shares += amount;
    value += amount * level.price;
    if (amount > 0) lastPrice = level.price;
    remaining = Math.max(0, remaining - amount * perShare);
    if (level.size > amount) rest.push({ price: level.price, size: level.size - amount });
  }
  return { shares, value, remaining: remaining <= tolerance(target) && shares > 0 ? 0 : remaining, levels: rest, lastPrice };
}

export function calculateVwapQuote(
  stakeAmount: number, book: NormalizedOrderBook, margin = DEFAULT_MARGIN_RATE,
): VwapQuoteResult {
  nonNegative(stakeAmount, "stake");
  validateRate(margin);
  const netBudget = stakeAmount * (1 - margin);
  const fill = sweepLevels(book.asks, netBudget, "BUDGET");
  const bestAsk = book.asks[0]?.price;
  const avgExecPrice = fill.shares > 0 ? fill.value / fill.shares : null;
  const priceImpactPct = avgExecPrice !== null && bestAsk !== undefined
    ? Math.max(0, ((avgExecPrice - bestAsk) / bestAsk) * 100) : null;
  return {
    stakeAmount, netBudget, spentBudget: fill.value, unfilledBudget: fill.remaining,
    totalShares: fill.shares, avgExecPrice, priceImpactPct, impactLevel: getImpactLevel(priceImpactPct),
    maxStakeAmount: book.asks.reduce((total, level) => total + level.price * level.size, 0) / (1 - margin),
    isLiquidityInsufficient: fill.remaining > 0, estimatedPayout: fill.shares,
    estimatedProfit: fill.shares - stakeAmount,
    effectiveDecimalOdds: stakeAmount > 0 ? fill.shares / stakeAmount : null,
  };
}

export function calculateCashOutQuote(
  heldShares: number, costBasis: number, book: NormalizedOrderBook, fee = DEFAULT_CASH_OUT_FEE_RATE,
): CashOutQuoteResult {
  nonNegative(heldShares, "held shares");
  nonNegative(costBasis, "cost basis");
  validateRate(fee);
  const fill = sweepLevels(book.bids, heldShares, "SHARES");
  const cashOutAmount = fill.value * (1 - fee);
  const pnlAmount = cashOutAmount - costBasis;
  return {
    heldShares, filledShares: fill.shares, unfilledShares: fill.remaining, costBasis,
    grossProceeds: fill.value, cashOutAmount, pnlAmount,
    roiPct: costBasis > 0 ? pnlAmount / costBasis * 100 : null,
    isLiquidityInsufficient: fill.remaining > 0,
  };
}
