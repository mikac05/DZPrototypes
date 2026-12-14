import assert from "node:assert/strict";
import test from "node:test";
import { evaluateSyntheticSports } from "../../client/polymarket/engine/index.js";
import {
  createBrowserDemoService, createMockPolymarketService, DEMO_LEDGER_AUTHORITY_KEY,
  DEMO_LEDGER_KEY, LEGACY_DEMO_LEDGER_KEY, MockPolymarketService, getSportsMarketMapping,
} from "../../client/polymarket/mocks/index.js";
import { fixtureDocument, sportsRegistryDocument } from "../../client/polymarket/mocks/fixture-data.js";

const legs = ["leg-a", "leg-b", "leg-c"].map(marketId => ({ marketId, side: "YES" }));
const caseHalf = { id: "fx-12-combo-half-leg", caseId: "half", confirmReset: true };
const clock = () => Date.parse("2027-01-01T00:00:00Z");

test("a one-use Combo quote races once and rolls back availability on failed persistence", async () => {
  let raw = null;
  let rejectWrite = false;
  const port = {
    read: () => raw,
    write(data) {
      if (rejectWrite) throw new Error("simulated storage failure");
      raw = data;
    },
    subscribe: () => () => undefined,
  };
  const service = new MockPolymarketService({ now: clock, tickIntervalMs: 0 }, port);
  await service.loadDemoFixture(caseHalf);
  const q = service.quoteCombo({ action: "BUY", legs, shares: 10 });
  const before = raw;
  const args = { quoteId: q.quoteId, idempotencyKey: "one" };
  rejectWrite = true;
  await assert.rejects(service.executeCombo(args), { code: "INVALID_REQUEST" });
  assert.equal(raw, before);
  assert.equal(service.getWallet().balance, 100);
  assert.deepEqual(service.getCombos(), []);
  assert.deepEqual(service.getComboTransactions(), []);
  assert.deepEqual(service.getLedgerJournal(), []);
  rejectWrite = false;
  const race = await Promise.allSettled([service.executeCombo(args), service.executeCombo({ ...args, idempotencyKey: "different" })]);
  assert.equal(race.filter(item => item.status === "fulfilled").length, 1);
  assert.equal(race.find(item => item.status === "rejected").reason.code, "STALE_QUOTE");
  const first = race.find(item => item.status === "fulfilled").value;
  assert.deepEqual(await service.executeCombo(args), first);
  assert.equal(service.getWallet().balance, 98.16);
  assert.equal(service.getCombos().length, 1);
  assert.deepEqual(service.getComboTransactions(), [first]);
  assert.equal(service.getLedgerJournal().length, 1);
});

test("HALF allocates the cent of a 0.01 complete set across complementary claims in either order", async () => {
  for (const reverse of [false, true]) {
    const service = createMockPolymarketService({ now: clock, initialBalance: 100, tickIntervalMs: 0 });
    await service.loadDemoFixture({ id: "fx-16-positions-claim", caseId: "dispute-half", confirmReset: true });
    const split = await service.splitPosition({ marketId: "book", shares: 0.01, idempotencyKey: "split" });
    assert.equal(split.wallet.balance, 99.99);
    for (const status of ["PROPOSED", "DISPUTED", "RESOLVED"]) {
      await service.setMarketLifecycle({ marketId: "book", status, resolution: "HALF", idempotencyKey: status });
    }
    const order = reverse ? [...split.positions].reverse() : split.positions;
    const claims = [];
    for (const lot of order) {
      const cmd = { positionId: lot.positionId, idempotencyKey: lot.side };
      const receipt = await service.claimPosition(cmd);
      claims.push(receipt);
      assert.deepEqual(await service.claimPosition(cmd), receipt);
      await assert.rejects(service.claimPosition({ ...cmd, idempotencyKey: `other-${lot.side}` }), { code: "NOT_FOUND" });
    }
    assert.equal(claims.reduce((total, receipt) => total + receipt.creditedAmount, 0), 0.01);
    const ledger = service.getLedgerReconciliation();
    assert.equal(ledger.wallet, 100);
    assert.equal(ledger.netRealizedPnl, 0);
    assert.equal(ledger.cumulativeFees, 0);
    assert.equal(ledger.conservationDifferenceCents, 0);
  }
});

test("BUY shares use the same 6.33 debit, 6.21 gross and 0.12 fee across v2 and lifecycle", async () => {
  const service = createMockPolymarketService({ now: clock, initialBalance: 100, tickIntervalMs: 0 });
  const marketId = "mkt_football_total";
  const price = service.quoteTrade({ action: "BUY", marketId, side: "YES", input: { kind: "SHARES", value: 10.01 } });
  assert.deepEqual([price.netAmount, price.grossAmount, price.feeAmount], [6.33, 6.21, 0.12]);
  const order = await service.submitDemoOrder({ action: "BUY", marketId, side: "YES", type: "FOK", shares: 10.01,
    limitPrice: 0.62, idempotencyKey: "fok" });
  assert.deepEqual([order.fills[0].netAmount, order.fills[0].grossAmount, order.fills[0].allocatedCost], [6.33, 6.21, 6.33]);
  assert.equal(service.getLedgerJournal().at(-1).feeAmount, 0.12);
  assert.equal(service.getWallet().balance, 93.67);
});

test("a fee-bearing partial auto exit follows executable bids and safely completes on later depth", async () => {
  const service = createMockPolymarketService({ now: clock, tickIntervalMs: 0 });
  await service.loadDemoFixture({ id: "fx-17-auto-tp-sl", caseId: "take-profit", confirmReset: true });
  const buy = await service.submitDemoOrder({ action: "BUY", marketId: "book", side: "YES", type: "FOK",
    shares: 10, limitPrice: 0.41, idempotencyKey: "buy" });
  const id = buy.fills[0].positionId;
  const rule = await service.setAutoExit({ positionId: id, takeProfit: 0.70, stopLoss: 0.3, shares: 10, idempotencyKey: "rule" });
  const book = (price, size, lastTradePrice) => ({
    bids: [{ price, size }], asks: [{ price: 0.97, size: 10 }], lastTradePrice,
  });
  service.setOrderBook("book", "YES", book(0.5, 20, 0.90));
  assert.deepEqual(await service.advanceAutoExits({ idempotencyKey: "last-price-is-not-the-bid" }), []);
  service.setOrderBook("book", "YES", book(0.72, 4, 0.20));
  const [partial] = await service.advanceAutoExits({ idempotencyKey: "partial" });
  assert.equal(partial.ruleId, rule.ruleId);
  assert.equal(partial.remainingShares, 6);
  assert.equal(partial.status, "PARTIAL");
  assert.equal(partial.trigger, "TP");
  assert.deepEqual(await service.advanceAutoExits({ idempotencyKey: "no-depth" }), []);
  service.setOrderBook("book", "YES", book(0.72, 6, 0.3));
  const [filled] = await service.advanceAutoExits({ idempotencyKey: "rest" });
  assert.equal(filled.status, "FILLED");
  assert.equal(filled.remainingShares, 0);
  assert.equal(filled.orderIds.length, 2);
  assert.deepEqual(await service.advanceAutoExits({ idempotencyKey: "already-filled" }), []);
  assert.equal(service.getPositions().length, 0);
  assert.equal(service.getLedgerReconciliation().conservationDifferenceCents, 0);
});

test("cold authority marker survives missing v3 with no fence; invalid v3 journals reject before read or write", async () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const oldIndexed = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  const oldLocks = Object.getOwnPropertyDescriptor(navigator, "locks");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: undefined });
  Object.defineProperty(navigator, "locks", { configurable: true, value: { request: (_name, _options, callback) => callback() } });
  const restore = (target, name, descriptor) => descriptor ? Object.defineProperty(target, name, descriptor) : delete target[name];
  try {
    const first = createBrowserDemoService({ now: clock });
    await first.migrateDemoLedger();
    const v3 = JSON.parse(storage.getItem(DEMO_LEDGER_KEY));
    const legacy = { ...v3, version: 2, balanceMinor: 248300 };
    delete legacy.journal;
    storage.setItem(LEGACY_DEMO_LEDGER_KEY, JSON.stringify(legacy));
    assert.equal(storage.getItem(DEMO_LEDGER_AUTHORITY_KEY), "V3");
    first.close();
    for (const mutate of [
      value => { value.journal.openingAssetsCents++; },
      value => { value.balanceMinor++; },
      value => { delete value.journal; },
    ]) {
      const invalid = structuredClone(v3);
      mutate(invalid);
      storage.setItem(DEMO_LEDGER_KEY, JSON.stringify(invalid));
      const fresh = createBrowserDemoService({ now: clock });
      assert.equal(fresh.getDemoLedgerStatus(), "BLOCKED");
      assert.throws(() => fresh.getWallet(), { code: "INVALID_REQUEST" });
      await assert.rejects(fresh.resetDemoLedger(), { code: "INVALID_REQUEST" });
      assert.deepEqual(JSON.parse(storage.getItem(DEMO_LEDGER_KEY)), invalid);
      fresh.close();
    }
    storage.removeItem(DEMO_LEDGER_KEY);
    const cold = createBrowserDemoService({ now: clock });
    assert.equal(cold.getDemoLedgerStatus(), "BLOCKED");
    assert.throws(() => cold.getWallet(), { code: "INVALID_REQUEST" });
    await assert.rejects(cold.migrateDemoLedger(), { code: "INVALID_REQUEST" });
    assert.equal(storage.getItem(DEMO_LEDGER_KEY), null);
    assert.deepEqual(JSON.parse(storage.getItem(LEGACY_DEMO_LEDGER_KEY)), legacy);
    cold.close();
  } finally {
    restore(globalThis, "localStorage", oldStorage);
    restore(globalThis, "indexedDB", oldIndexed);
    restore(navigator, "locks", oldLocks);
  }
});

test("eight explicit synthetic sports judges leave all 309 provider types OPEN", () => {
  const score = { home: 2, away: 1 };
  const source = { source: "SYNTHETIC_DEMO", isSynthetic: true, settlementInput: true, state: "FINAL" };
  const decisions = [
    ["MONEYLINE_2WAY", { selected: "HOME" }, { score }, "YES"],
    ["RESULT_3WAY", { selected: "DRAW" }, { score: { home: 1, away: 1 } }, "YES"],
    ["HANDICAP_SPREAD", { selected: "HOME", line: -1 }, { score, allowHalf: true }, "HALF"],
    ["TOTAL_OVER_UNDER", { selected: "OVER", line: 3 }, { score, allowHalf: true }, "HALF"],
    ["EXACT_SCORE_MATRIX", { result: score }, { score }, "YES"],
    ["PLAYER_PROP_PROGRESS", { selected: "AT_LEAST", line: 20 }, { playerValue: 22 }, "YES"],
    ["PERIOD_OR_SERIES", { selected: "HOME" }, { winner: "HOME" }, "YES"],
    ["OUTRIGHT_WINNER", { candidate: "syn-out-b" }, { winner: "syn-out-b" }, "YES"],
  ];
  assert.deepEqual(decisions.map(([name]) => name), fixtureDocument.sportsEvaluators.map(item => item.family));
  for (const [family, params, sample, expected] of decisions) {
    assert.equal(evaluateSyntheticSports({ family, ...params }, { ...source, ...sample }), expected);
    assert.equal(evaluateSyntheticSports({ family, ...params }, { ...source, ...sample, state: "SUSPENDED" }), null);
    assert.equal(evaluateSyntheticSports({ family, ...params }, { ...source, ...sample, settlementInput: false }), null);
  }
  const ids = new Set(sportsRegistryDocument.map(item => item.id));
  assert.equal(ids.size, 309);
  assert.ok([...ids].every(id => getSportsMarketMapping(id)?.status === "OPEN" && getSportsMarketMapping(id)?.family === null));
  assert.equal([...ids].filter(id => getSportsMarketMapping(id)?.degradation === "BASIC_BINARY_QUOTE").length, 3);
});
