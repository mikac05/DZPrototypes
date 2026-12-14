import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateCashOutQuote, calculateDisplayQuote, calculateVwapQuote, getImpactLevel,
  normalizeGammaOutcomes, normalizeOrderBook,
} from "./index.js";

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} ≈ ${expected}`);
const book = (asks = [], bids = [], lastTradePrice = null) => normalizeOrderBook({ asks, bids, lastTradePrice });

test("Gamma JSON pairs preserve both long identifier namespaces and outcome direction", () => {
  const ids = ["12345678901234567890123456789012345678901234567890", "22345678901234567890123456789012345678901234567890"];
  const input = { outcomes: '["Yes","No"]', outcomePrices: '["0.65","0.35"]', clobTokenIds: JSON.stringify(ids) };
  const legacy = normalizeGammaOutcomes(input);
  assert.deepEqual(legacy.outcomePrices, { yes: 0.65, no: 0.35 });
  assert.deepEqual(legacy.tokenIds, { yes: ids[0], no: ids[1] });
  const both = normalizeGammaOutcomes({ ...input, positionIds: ["300", "400"] });
  assert.deepEqual(both.clobTokenIds, legacy.tokenIds);
  assert.deepEqual(both.tokenIds, { yes: "300", no: "400" });
  assert.deepEqual(normalizeGammaOutcomes({ ...input, clobTokenIds: undefined, positionIds: ["300", "400"] }).tokenIds, both.tokenIds);
  assert.throws(() => normalizeGammaOutcomes({ ...input, outcomes: '["No","Yes"]' }), RangeError);
  assert.throws(() => normalizeGammaOutcomes({ ...input, positionIds: [300, 400] }), RangeError);
});

test("normalized books sort, preserve input, and validate levels and crossed prices", () => {
  const asks = [{ price: "0.75", size: "10" }, { price: "0.65", size: "15" }];
  const bids = [{ price: "0.50", size: "11" }, { price: "0.55", size: "12" }];
  const normalized = book(asks, bids, "0.62");
  assert.deepEqual(normalized.asks.map(level => level.price), [0.65, 0.75]);
  assert.deepEqual(normalized.bids.map(level => level.price), [0.55, 0.50]);
  assert.equal(asks[0].price, "0.75");
  assert.equal(normalized.lastTradePrice, 0.62);
  assert.throws(() => book([{ price: 0, size: 1 }]), RangeError);
  assert.throws(() => book([{ price: 0.5, size: -1 }]), RangeError);
  assert.throws(() => book([{ price: 0.5, size: 1 }], [{ price: 0.6, size: 1 }]), RangeError);
});

test("display quote handles exact spread, wide spread, odds floor, and missing levels", () => {
  const exact = calculateDisplayQuote(book([{ price: 0.65, size: 1 }], [{ price: 0.55, size: 1 }], 0.61));
  assert.equal(exact.referenceSource, "MIDPOINT");
  assert.equal(exact.probPct, 60);
  assert.equal(exact.decimalOdds, 1.51);
  const wide = calculateDisplayQuote(book([{ price: 0.68, size: 1 }], [{ price: 0.55, size: 1 }], 0.61));
  assert.equal(wide.referenceSource, "LAST_TRADE");
  assert.equal(wide.isWideSpread, true);
  assert.equal(wide.probPct, 61);
  assert.equal(calculateDisplayQuote(book([{ price: 0.99, size: 1 }])).decimalOdds, 1.01);
  assert.equal(calculateDisplayQuote(book([], [], 0)).probPct, 0);
  assert.deepEqual(calculateDisplayQuote(book()), {
    referencePrice: null, referenceSource: "UNAVAILABLE", probPct: null, bestAsk: null,
    bestBid: null, spread: null, decimalOdds: null, isWideSpread: false,
  });
});

test("VWAP uses spent budget, returns a re-quotable cap, and applies exact impact thresholds", () => {
  const depth = book([{ price: 0.5, size: 10 }, { price: 0.6, size: 5 }]);
  const quote = calculateVwapQuote(8, depth);
  near(quote.totalShares, 10 + 2.84 / 0.6);
  near(quote.avgExecPrice, 7.84 / quote.totalShares);
  near(quote.estimatedProfit, quote.totalShares - 8);
  near(quote.effectiveDecimalOdds, quote.totalShares / 8);
  const tooLarge = calculateVwapQuote(10, depth);
  assert.equal(tooLarge.isLiquidityInsufficient, true);
  near(tooLarge.avgExecPrice, 8 / 15);
  near(tooLarge.maxStakeAmount, 8 / 0.98);
  assert.equal(calculateVwapQuote(tooLarge.maxStakeAmount, depth).isLiquidityInsufficient, false);
  const exactImpact = price => calculateVwapQuote((0.5 + price) / 0.98, book([{ price: 0.5, size: 1 }, { price, size: 1 }])).impactLevel;
  assert.equal(exactImpact(0.52), "NONE");
  assert.equal(exactImpact(0.55), "YELLOW");
  assert.equal(getImpactLevel(5.01), "RED");
  assert.equal(calculateVwapQuote(5, book()).avgExecPrice, null);
  assert.equal(calculateVwapQuote(0, book()).effectiveDecimalOdds, null);
  assert.throws(() => calculateVwapQuote(NaN, depth), RangeError);
});

test("cash-out matches the 20-share acceptance example and accounts for partial depth", () => {
  const depth = book([], [{ price: 0.6, size: 20 }, { price: 0.5, size: 5 }]);
  const result = calculateCashOutQuote(20, 10, depth);
  near(result.grossProceeds, 12);
  near(result.cashOutAmount, 11.88);
  near(result.pnlAmount, 1.88);
  near(result.roiPct, 18.8);
  const partial = calculateCashOutQuote(30, 10, depth);
  near(partial.grossProceeds, 14.5);
  assert.equal(partial.unfilledShares, 5);
  assert.equal(partial.isLiquidityInsufficient, true);
  assert.equal(calculateCashOutQuote(1, 0, book()).roiPct, null);
});
