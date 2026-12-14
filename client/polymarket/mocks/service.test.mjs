import { createDevXRayMetadata } from "../../../tests/polymarket/contract-metadata.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { createMockPolymarketService, PmServiceError } from "./index.js";

const start = Date.parse("2026-12-11T07:00:00Z");
const setup = options => {
  let now = start;
  const service = createMockPolymarketService({ now: () => now, tickIntervalMs: 0, ...options });
  return { service, advance: ms => { now += ms; } };
};
const sports = "football-final-over-two-goals";
const macro = "fed-interest-rate-decision-next-meeting";
const failure = code => error => error instanceof PmServiceError && error.code === code;
const order = (marketId, stakeAmount = 10, side = "YES") => ({ marketId, stakeAmount, side });

test("six events across five categories have two positions, two-sided depth and dense history", () => {
  const { service } = setup();
  const { categories, popularTags } = service.getCategories();
  const events = service.listEvents();
  const positions = service.getPositions();
  assert.equal(categories.length, 5);
  assert.equal(events.length, 6);
  assert.equal(positions.length, 12);
  for (const card of events) {
    const event = service.getEvent(card.slug);
    assert.equal(positions.filter(position => position.eventSlug === card.slug).length, 2);
    assert.ok(event.priceHistory.filter(point => point.t >= start / 1000 - 3600).length >= 30);
    assert.ok(event.priceHistory.filter(point => point.t >= start / 1000 - 86_400).length >= 30);
    assert.ok(event.priceHistory.filter(point => point.t >= start / 1000 - 7 * 86_400).length >= 30);
    assert.ok(event.priceHistory.every((p, i, items) => !i || p.t > items[i - 1].t));
    assert.ok(card.tags.every(tag => popularTags.some(item => item.slug === tag)));
    assert.ok(event.resolutionCard.summaryBullets.length);
    for (const market of event.markets) {
      for (const book of [market.orderBookYes, market.orderBookNo]) {
        assert.equal(book.asks.length, 5);
        assert.equal(book.bids.length, 5);
        assert.ok(book.asks.every((level, i) => !i || level.price > book.asks[i - 1].price));
        assert.ok(book.bids.every((level, i) => !i || level.price < book.bids[i - 1].price));
      }
      assert.ok(event.priceHistory.every(point => Number.isFinite(point.series[market.marketId])));
    }
  }
  assert.ok(events.some(event => event.marketType === "BINARY"));
  assert.ok(events.some(event => event.marketType === "MULTI_OUTCOME"));
  assert.equal(service.listEvents({ sort: "volume_24h" })[0].slug, "bitcoin-above-100000");
  assert.equal(service.listEvents({ sort: "ending_soon" })[0].slug, sports);
  assert.equal(service.listEvents({ sort: "trending" })[0].slug, sports);
  assert.deepEqual(service.listEvents({ category: "crypto", search: "  BITCOIN " }).map(event => event.slug), ["bitcoin-above-100000"]);
  assert.ok(service.listEvents({ tag: "featured" }).every(event => event.tags.includes("featured")));
  assert.throws(() => service.listEvents({ tag: "custom" }), failure("INVALID_REQUEST"));
  assert.throws(() => service.getEvent("missing"), failure("NOT_FOUND"));
});

test("buy and cash-out consume depth and update wallet and positions once across retries", () => {
  const { service, advance } = setup();
  const market = service.getEvent(sports).markets[0];
  const messages = [];
  const ws = service.connectQuotes(message => messages.push(message));
  ws.send({ type: "subscribe", marketIds: [market.marketId], wallet: true });
  const quote = service.quoteOrder(order(market.marketId, 10, "NO"));
  assert.equal(quote.avgExecPrice, market.noQuote.bestAsk);
  const request = { quoteId: quote.quoteId, idempotencyKey: "buy" };
  const receipt = service.placeOrder(request);
  assert.equal(receipt.wallet.balance, 2490);
  assert.equal(service.getPositions().length, 13);
  assert.equal(service.getEvent(sports).markets[0].orderBookYes.asks[0].size, market.orderBookYes.asks[0].size);
  assert.ok(service.getEvent(sports).markets[0].orderBookNo.asks[0].size < market.orderBookNo.asks[0].size);
  const position = service.getPositions().find(item => item.positionId === receipt.position.positionId);
  const requestOut = { bookVersion: position.bookVersion, idempotencyKey: "sell" };
  const cash = service.cashOut(position.positionId, requestOut);
  assert.equal(cash.wallet.balance, Math.round((2490 + cash.creditedAmount) * 100) / 100);
  assert.equal(service.getPositions().length, 12);
  assert.ok(service.getEvent(sports).markets[0].orderBookNo.bids[0].size < market.orderBookNo.bids[0].size);
  advance(20_000);
  assert.deepEqual(service.placeOrder(request), receipt);
  assert.deepEqual(service.cashOut(position.positionId, requestOut), cash);
  assert.throws(() => service.placeOrder({ ...request, idempotencyKey: "new" }), failure("STALE_QUOTE"));
  assert.throws(() => service.placeOrder({ ...request, quoteId: "different" }), failure("IDEMPOTENCY_CONFLICT"));
  assert.throws(() => service.cashOut(position.positionId, { ...requestOut, bookVersion: position.bookVersion + 1 }), failure("IDEMPOTENCY_CONFLICT"));
  assert.deepEqual(messages.filter(msg => msg.type === "wallet").map(msg => msg.wallet.sequence), [1, 2, 3]);
  assert.deepEqual(messages.filter(msg => msg.type === "quote").map(msg => msg.sequence), [1, 2, 3]);
  ws.close();
});

test("stale quotes, closed events, insufficient funds and empty or partial depth leave funds intact", () => {
  const { service, advance } = setup({ initialBalance: 200 });
  const [market] = service.getEvent(sports).markets;
  const place = (quote, idempotencyKey = quote.quoteId) => service.placeOrder({ quoteId: quote.quoteId, idempotencyKey });
  assert.throws(() => service.quoteOrder(order(market.marketId, 4.99)), failure("INVALID_STAKE"));
  assert.throws(() => service.quoteOrder(order(market.marketId, 5.001)), failure("INVALID_STAKE"));
  assert.throws(() => service.quoteOrder(order(market.marketId, "10")), failure("INVALID_STAKE"));
  const expires = service.quoteOrder(order(market.marketId));
  advance(15_000);
  assert.throws(() => place(expires), failure("STALE_QUOTE"));
  const stale = service.quoteOrder(order(market.marketId));
  service.simulateWhaleTrade(market.marketId);
  assert.throws(() => place(stale), failure("STALE_QUOTE"));
  assert.throws(() => place(service.quoteOrder(order(market.marketId, 201))), failure("INSUFFICIENT_BALANCE"));
  const position = service.getPositions().find(item => item.marketId === market.marketId && item.side === "YES");
  service.setOrderBook(market.marketId, "YES", { asks: [], bids: [], lastTradePrice: null });
  assert.equal(service.getEvent(sports).markets[0].yesQuote.referencePrice, null);
  assert.throws(() => place(service.quoteOrder(order(market.marketId))), failure("INSUFFICIENT_LIQUIDITY"));
  assert.throws(() => service.cashOut(position.positionId, { bookVersion: position.bookVersion, idempotencyKey: "stale" }), failure("STALE_QUOTE"));
  const current = service.getPositions().find(item => item.positionId === position.positionId);
  assert.equal(current.canCashOut, false);
  assert.throws(() => service.cashOut(current.positionId, { bookVersion: current.bookVersion, idempotencyKey: "empty" }), failure("INSUFFICIENT_LIQUIDITY"));
  const shallow = service.getEvent("ether-above-4000").markets[0];
  const partial = service.quoteOrder(order(shallow.marketId, 300));
  assert.equal(partial.isLiquidityInsufficient, true);
  assert.equal(service.quoteOrder(order(shallow.marketId, partial.maxExecutableStake)).isLiquidityInsufficient, false);
  assert.equal(service.quoteOrder(order(shallow.marketId, partial.maxExecutableStake + 0.01)).isLiquidityInsufficient, true);
  advance(12 * 3_600_000);
  assert.throws(() => service.quoteOrder(order(market.marketId)), failure("EVENT_CLOSED"));
  assert.throws(() => service.cashOut(current.positionId, { bookVersion: current.bookVersion, idempotencyKey: "closed" }), failure("EVENT_CLOSED"));
  assert.equal(service.getWallet().balance, 200);
  assert.equal(service.getPositions().length, 12);
});

test("market switching, reconnect, and X-Ray use current snapshots", () => {
  const { service, advance } = setup();
  const [a] = service.getEvent(sports).markets;
  const [b, c] = service.getEvent(macro).markets;
  const messages = [];
  const socket = service.connectQuotes(msg => messages.push(msg));
  socket.send({ type: "subscribe", marketIds: [a.marketId] });
  socket.send({ type: "subscribe", marketIds: [b.marketId], wallet: true });
  socket.send({ type: "subscribe", marketIds: ["missing"] });
  socket.send({ type: "bad", marketIds: [] });
  assert.deepEqual(messages.slice(-2).map(item => item.error.code), ["NOT_FOUND", "INVALID_REQUEST"]);
  const before = messages.length;
  service.simulateWhaleTrade(a.marketId);
  assert.equal(messages.length, before);
  advance(1000);
  const latest = service.simulateWhaleTrade(b.marketId);
  assert.deepEqual(messages.at(-1), latest);
  assert.deepEqual(latest.market, service.getEvent(macro).markets[0]);
  assert.equal(service.listEvents({ category: "macro-finance" })[0].sparkline.at(-1).t, latest.historyPoint.t);
  assert.ok(latest.whaleTrade);
  assert.equal(createDevXRayMetadata("quotes", { marketId: b.marketId }, latest).response.sequence, latest.sequence);
  socket.send({ type: "unsubscribe", marketIds: [b.marketId], wallet: true });
  assert.deepEqual(messages.at(-1), { type: "subscriptions", marketIds: [], wallet: false });
  socket.close();
  socket.send({ type: "subscribe", marketIds: [b.marketId] });
  advance(1000);
  const otherMarketUpdate = service.simulateWhaleTrade(c.marketId);
  const reconnected = [];
  const ws = service.connectQuotes(msg => reconnected.push(msg));
  ws.send({ type: "subscribe", marketIds: [b.marketId], wallet: true });
  assert.equal(reconnected[1].sequence, latest.sequence);
  assert.equal(reconnected[1].whaleTrade, null);
  assert.deepEqual(reconnected[1].historyPoint, otherMarketUpdate.historyPoint);
  assert.deepEqual(reconnected[2].wallet, service.getWallet());
  service.close();
});

test("subscriber reentrancy sees a committed receipt and cannot double debit", () => {
  const { service } = setup();
  const [market] = service.getEvent(sports).markets;
  const quote = service.quoteOrder(order(market.marketId));
  const request = { quoteId: quote.quoteId, idempotencyKey: "reentrant" };
  let replay;
  const ws = service.connectQuotes(msg => {
    if (msg.type === "quote" && msg.sequence > 1) replay = service.placeOrder(request);
  });
  ws.send({ type: "subscribe", marketIds: [market.marketId] });
  assert.deepEqual(service.placeOrder(request), replay);
  assert.equal(service.getWallet().balance, 2490);
  ws.close();
});
