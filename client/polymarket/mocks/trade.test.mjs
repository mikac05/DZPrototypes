import assert from "node:assert/strict";
import test from "node:test";
import { createMockPolymarketService, PmServiceError } from "./index.js";

const marketId = "mkt_football_total";
const side = "YES";
const buy = (value, kind = "AMOUNT") => ({ action: "BUY", marketId, side, input: { kind, value } });
const sell = (positionId, input = { kind: "ALL" }) => ({ action: "SELL", positionId, input });
const command = (quote, idempotencyKey) => ({ quoteId: quote.quoteId, idempotencyKey });
const code = expected => error => error instanceof PmServiceError && error.code === expected;
const approximate = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

function fixture(options = {}) {
  let now = Date.parse("2026-12-11T08:00:00Z");
  const service = createMockPolymarketService({ now: () => now, tickIntervalMs: 0, ...options });
  return { service, advance: milliseconds => { now += milliseconds; } };
}

function depth(service, asks, bids) {
  const levels = input => input.map(([price, size]) => ({ price, size }));
  service.setOrderBook(marketId, side, { asks: levels(asks), bids: levels(bids), lastTradePrice: 0.6 });
}

test("buy quote is read-only and execution reproduces the 17 USDT full round trip", async () => {
  const { service } = fixture();
  const before = service.getEvent("football-final-over-two-goals");
  const positions = service.getPositions();
  const q = service.quoteTrade(buy(17));
  assert.equal(q.positionId, null);
  assert.equal(q.grossAmount, 16.66);
  assert.equal(q.feeAmount, 0.34);
  assert.equal(q.netAmount, 17);
  assert.equal(q.averagePrice, 0.62);
  assert.equal(q.executable, true);
  assert.equal(q.errorCode, null);
  assert.equal(service.getWallet().balance, 2500);
  assert.deepEqual(service.getPositions(), positions);
  assert.deepEqual(service.getEvent(before.slug), before);
  assert.deepEqual(service.getTransactions(), []);

  const placed = await service.executeTrade(command(q, "buy"));
  assert.equal(placed.wallet.balance, 2483);
  assert.equal(placed.realizedPnl, null);
  assert.equal(placed.position.costBasis, 17);
  assert.equal(placed.position.heldShares, q.shares);
  assert.deepEqual(placed.quote, q);
  approximate(service.getEvent(before.slug).markets[0].orderBookYes.asks[0].size, 1200 - q.shares);
  const cash = service.quoteTrade(sell(placed.position.positionId));
  const settled = await service.executeTrade(command(cash, "sell"));
  assert.equal(settled.wallet.balance, 2498.96);
  assert.equal(settled.realizedPnl, -1.04);
  assert.equal(settled.position, null);
  assert.deepEqual(service.getPositions().map(p=>p.positionId), positions.map(p=>p.positionId));
  assert.deepEqual(service.getTransactions(), [settled, placed]);
});

test("share-sized buy and multiple sales walk levels and allocate final cost exactly", async () => {
  const { service } = fixture();
  depth(service, [[0.6, 10], [0.8, 100]], [[0.52, 12], [0.4, 100]]);
  const q = service.quoteTrade(buy(20, "SHARES"));
  assert.equal(q.shares, 20);
  assert.equal(q.grossAmount, 14);
  assert.equal(q.netAmount, 14.29);
  assert.equal(q.feeAmount, 0.29);
  approximate(q.averagePrice, 0.7);
  assert.equal(q.impactLevel, "RED");
  const bought = await service.executeTrade(command(q, "buy"));
  const { positionId } = bought.position;
  const first = service.quoteTrade(sell(positionId, { kind: "SHARES", value: 7.5 }));
  const p1 = await service.executeTrade(command(first, "p1"));
  assert.equal(p1.quote.allocatedCost, 5.36);
  assert.equal(p1.position.costBasis, 8.93);
  assert.equal(p1.position.heldShares, 12.5);
  assert.equal(p1.quote.netAmount, 3.86);
  const second = service.quoteTrade(sell(positionId, { kind: "AMOUNT", value: 3 }));
  assert.equal(second.netAmount, 3);
  assert.ok(second.shares > 4.5);
  assert.ok(second.averagePrice < 0.52);
  const p2 = await service.executeTrade(command(second, "p2"));
  const final = service.quoteTrade(sell(positionId));
  assert.equal(final.allocatedCost, p2.position.costBasis);
  const p3 = await service.executeTrade(command(final, "p3"));
  assert.equal(p3.position, null);
  approximate(p1.quote.allocatedCost + p2.quote.allocatedCost + p3.quote.allocatedCost, bought.position.costBasis);
  approximate(p1.realizedPnl + p2.realizedPnl + p3.realizedPnl, p3.wallet.balance - 2500);
});

test("sell depth limits shown in shares and cents; no overfilling or automatic partial execution", async () => {
  const { service } = fixture();
  const position = service.getPositions().find(item => item.marketId === marketId && item.side === side);
  depth(service, [[0.65, 10]], [[0.6, 2], [0.5, 3]]);
  const wallet = service.getWallet();
  const before = service.getPositions();
  for (const [input, errorCode] of [
    [{ kind: "ALL" }, "INSUFFICIENT_LIQUIDITY"],
    [{ kind: "AMOUNT", value: 2.68 }, "INSUFFICIENT_LIQUIDITY"],
    [{ kind: "SHARES", value: 6 }, "INSUFFICIENT_LIQUIDITY"],
    [{ kind: "SHARES", value: position.heldShares + 1 }, "INVALID_STAKE"],
  ]) {
    const quote = service.quoteTrade(sell(position.positionId, input));
    assert.equal(quote.executable, false);
    assert.equal(quote.errorCode, errorCode);
    assert.equal(quote.maxShares, 5);
    assert.equal(quote.maxAmount, 2.67);
    await assert.rejects(service.executeTrade(command(quote, "thin")), code(errorCode));
  }
  assert.deepEqual(service.getWallet(), wallet);
  assert.deepEqual(service.getPositions(), before);
  const amountCap = service.quoteTrade(sell(position.positionId, { kind: "AMOUNT", value: 2.67 }));
  assert.equal(amountCap.executable, true);
  const shareCap = service.quoteTrade(sell(position.positionId, { kind: "SHARES", value: 5 }));
  const part = await service.executeTrade(command(shareCap, "part"));
  assert.equal(part.position.heldShares, position.heldShares - 5);
  assert.equal(part.wallet.balance, 2502.67);
});

test("invalid inputs and zero-credit dust are rejected with no wallet changes", async () => {
  const { service } = fixture({ initialBalance: 7 });
  for (const input of [buy(0), buy(0.001), buy(4.99), buy(10_001), buy(1e308)]) {
    const quote = service.quoteTrade(input);
    assert.equal(quote.errorCode, "INVALID_STAKE");
    assert.ok(Number.isFinite(quote.netAmount));
  }
  assert.throws(() => service.quoteTrade(buy("10")), code("INVALID_STAKE"));
  assert.throws(() => service.quoteTrade({ ...buy(10), input: { kind: "ALL" } }), code("INVALID_REQUEST"));
  assert.throws(() => service.quoteTrade(sell("unknown")), code("NOT_FOUND"));
  assert.equal(service.quoteTrade(buy(10)).errorCode, "INSUFFICIENT_BALANCE");
  depth(service, [[0.65, 1]], [[0.01, 1]]);
  assert.equal(service.quoteTrade(buy(5)).errorCode, "INSUFFICIENT_LIQUIDITY");
  const holding = service.getPositions().find(item => item.marketId === marketId && item.side === side);
  const dust = service.quoteTrade(sell(holding.positionId, { kind: "SHARES", value: 0.1 }));
  assert.equal(dust.errorCode, "INVALID_STAKE");
  await assert.rejects(service.executeTrade(command(dust, "dust")), code("INVALID_STAKE"));
  assert.equal(service.getWallet().balance, 7);
});

test("TTL, book version, holdings and event cutoff guard confirmation", async () => {
  const { service, advance } = fixture({ quoteTtlMs: 100 });
  const expired = service.quoteTrade(buy(17));
  advance(100);
  await assert.rejects(service.executeTrade(command(expired, "expired")), code("STALE_QUOTE"));
  const stale = service.quoteTrade(buy(17));
  depth(service, [[0.65, 100]], [[0.51, 100]]);
  await assert.rejects(service.executeTrade(command(stale, "stale-book")), code("STALE_QUOTE"));
  const position = service.getPositions().find(item => item.marketId === marketId && item.side === side);
  const before = service.quoteTrade(sell(position.positionId));
  const partial = service.quoteTrade(sell(position.positionId, { kind: "SHARES", value: 5 }));
  await service.executeTrade(command(partial, "partial"));
  await assert.rejects(service.executeTrade(command(before, "stale-position")), code("STALE_QUOTE"));
  const closing = service.quoteTrade(buy(17));
  advance(12 * 3600_000);
  await assert.rejects(service.executeTrade(command(closing, "closed")), code("EVENT_CLOSED"));
  assert.equal(service.quoteTrade(buy(17)).errorCode, "EVENT_CLOSED");
});

test("same-key retries replay immutable receipts, while competing executions cannot double debit", async () => {
  const { service } = fixture();
  const quote = service.quoteTrade(buy(17));
  const [first, duplicate] = await Promise.all([
    service.executeTrade(command(quote, "same")), service.executeTrade(command(quote, "same")),
  ]);
  assert.deepEqual(first, duplicate);
  first.wallet.balance = 1;
  first.quote.input.value = 1;
  await assert.rejects(service.executeTrade(command(quote, "different")), code("STALE_QUOTE"));
  const second = service.quoteTrade(buy(18));
  await assert.rejects(service.executeTrade(command(second, "same")), code("IDEMPOTENCY_CONFLICT"));
  const followup = await service.executeTrade(command(second, "second"));
  assert.equal(followup.wallet.balance, 2465);
  const reread = service.getTransactions();
  reread[1].wallet.balance = 31;
  assert.deepEqual(await service.executeTrade(command(quote, "same")), duplicate);
  assert.deepEqual(service.getTransactions(), [followup, duplicate]);
});
