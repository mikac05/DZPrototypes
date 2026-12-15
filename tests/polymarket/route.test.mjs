import test from "node:test";
import assert from "node:assert/strict";
import { seed, fees, evolve, once, ref, pick, events } from "../../client/polymarket/mocks/route-v2.js";
test("D0 two sites, six events, references differ from executable prices", () => {
  const a = seed("A"),
    b = seed("B");
  assert.equal(events.length, 6);
  assert.equal(a.books.length, 10);
  assert.notEqual(a.featured, b.featured);
  assert.equal(ref(a, 1), 61);
  assert.equal(a.books[0].ask, 62);
  assert.equal(fees(62, 100, 50).total, 6349);
  assert.equal(ref(a, 10), 0);
  assert.throws(() => evolve(a, 1, () => {}), /409/);
  const apply = () => a.income++;
  once(a, "o1", 1, apply);
  once(a, "o1", 1, apply);
  assert.equal(a.income, 1);
  assert.throws(() => once(a, "o1", 2, apply), /409/);
  assert.equal(b.income, 0);
});
test("T04 free revisions lock at deadline", () => {
  const s = seed("A");
  pick(s, "alpha", 1, "Y");
  s.now++;
  pick(s, "alpha", 1, "N");
  s.now = 3600;
  assert.throws(() => pick(s, "alpha", 1, "Y"));
  assert.equal(s.accounts.alpha.picks.length, 2);
  assert.equal(s.accounts.alpha.cash, 10000);
  assert.equal(s.accounts.alpha.orders.length, 0);
});
import { quote, sign, settle, transfer, receipt, redeem } from "../../client/polymarket/ledger/route.js";
test("T05 T08 T09 T12 debit, depth, quote invalidation and sell", () => {
  const s = seed("A"),
    a = s.accounts.beta,
    q = quote(s, "beta", 1, "Y", 6349);
  assert.equal(q.qty, 100);
  assert.equal(q.total, 6349);
  assert.throws(() => quote(s, "beta", 10, "Y", 100));
  assert.throws(() => quote(s, "beta", 1, "Y", 15000));
  s.now = 5;
  assert.throws(() => sign(s, q, "expired"));
  s.now = 0;
  s.books[0].mode = "pause";
  assert.throws(() => sign(s, q, "paused"));
  quote(s, "beta", 2, "Y", 500);
  s.books[0].mode = "open";
  sign(s, q, "buy");
  sign(s, q, "buy");
  assert.equal(a.available, 8651);
  assert.equal(a.cash, 10000);
  s.books[0].bid = 70;
  s.books[0].ask = 72;
  const sell = quote(s, "beta", 1, "Y", 40, true);
  assert.equal(sell.total, 2744);
  sign(s, sell, "sell");
  assert.equal(a.lots["1Y"].cost, 3809);
  assert.equal(a.available, 11395);
  s.books[0].bid = 0;
  assert.throws(() => quote(s, "beta", 1, "Y", 60, true));
});
test("T06 T07 explicit evidence and replay", () => {
  const s = seed("A"),
    a = s.accounts.alpha;
  assert.throws(() => transfer(s, "alpha", 5000, false, "x"));
  a.linked = true;
  transfer(s, "alpha", 5000, false, "x");
  s.now = 121;
  assert.equal(a.cash, 5000);
  assert.equal(a.transit, 5000);
  receipt(s, "alpha", "x");
  receipt(s, "alpha", "x");
  assert.equal(a.available, 4970);
  transfer(s, "alpha", 4000, true, "y");
  assert.equal(a.cash, 5000);
  assert.throws(() => receipt(s, "alpha", "x", true));
  receipt(s, "alpha", "y", true);
  assert.equal(a.available, 4970);
});
test("T10 T11 T13 fill replay, cancel race, unknown and redemption", () => {
  const s = seed("B"),
    a = s.accounts.beta,
    q = quote(s, "beta", 1, "Y", 100, false, 60);
  sign(s, q, "o");
  settle(s, "beta", "o", "t1", 40);
  settle(s, "beta", "o", "t2", 10, true);
  settle(s, "beta", "o", "t2", 10, true);
  assert.equal(a.orders[0].filled, 50);
  assert.equal(a.orders[0].fills.length, 2);
  assert.equal(a.held, 0);
  const q2 = quote(s, "beta", 9, "N", 1000);
  sign(s, q2, "unknown", true);
  sign(s, q2, "unknown", true);
  assert.throws(() => sign(s, q, "unknown"), /409/);
  assert.equal(a.orders.length, 2);
  settle(s, "beta", "unknown", "t3", q2.qty);
  s.books[8].result = "DISPUTED";
  assert.throws(() => redeem(s, "beta", 9, "N"));
  s.books[8].result = "SPLIT";
  const before = a.available;
  redeem(s, "beta", 9, "N");
  assert.throws(() => redeem(s, "beta", 9, "N"));
  assert.equal(a.available, before + 50 * q2.qty);
});
import { advance } from "../../client/polymarket/ledger/route.js";
import { operate } from "../../client/polymarket/ledger/operations.js";
const run = (s, role, act, v = 1, id = "one") => operate(s, { role, id }, act, v, "verified evidence");
test("T10 cumulative cents, price improvement, split versus one fill and GTD", () => {
  const s = seed("A"),
    a = s.accounts.beta,
    q = quote(s, "beta", 1, "Y", 100, false, 62);
  assert.throws(() => sign(s, { ...q, qty: 101 }, "bad"));
  sign(s, q, "o");
  for (let i = 0; i < 100; i++) settle(s, "beta", "o", "t" + i, 1);
  assert.equal(a.available, 8651);
  assert.equal(a.held, 0);
  assert.equal(s.income, 31);
  sign(s, quote(s, "beta", 1, "Y", 10, false, 62), "o2");
  settle(s, "beta", "o2", "t1", 10, false, 60);
  assert.equal(a.available, 8651 - fees(60, 10, 50).total);
  sign(s, quote(s, "beta", 1, "Y", 10, false, 56, 8), "o3");
  advance(s, 8);
  assert.equal(a.held, 0);
});
test("T14 T15 mapping, rule version, resync, permissions and dual approval", () => {
  const s = seed("A");
  assert.throws(() => quote(s, "alpha", 8, "Y", 500));
  assert.throws(() => quote(s, "beta", 8, "Y", 500));
  pick(s, "beta", 1, "Y");
  const q = quote(s, "beta", 1, "Y", 500);
  run(s, "ops", "gap");
  assert.throws(() => sign(s, q, "gap"));
  run(s, "ops", "snapshot");
  assert.throws(() => sign(s, q, "stale"));
  run(s, "editor", "rule");
  assert.throws(() => run(s, "reviewer", "approve"));
  run(s, "reviewer", "approve", 1, "two");
  assert.notEqual(s.books[0].rule, s.accounts.beta.picks[0].rule);
  assert.throws(() => run(s, "support", "fee"), /403/);
  assert.ok(s.audit.length);
});
test("T16 fee evidence, dual close and correction", () => {
  const s = seed("A");
  sign(s, quote(s, "beta", 1, "Y", 6349), "o");
  run(s, "finance", "missing", 0);
  assert.equal(s.income, 0);
  run(s, "finance", "restore", 0);
  assert.equal(s.income, 31);
  for (const op of ["close", "statement", "reverse"]) {
    run(s, "finance", op, 0);
    run(s, "reviewer", "approve", 0, "two");
  }
  assert.equal(s.adjustment, -31);
  assert.equal(s.cases.at(-1).status, "重開");
});
test("T17 free picks, withdrawn replacement, badge replay and opt-out", () => {
  const s = seed("A"),
    a = s.accounts.alpha;
  for (const i of [1, 3, 6]) pick(s, "alpha", i, "Y");
  pick(s, "alpha", 6, "-");
  run(s, "admin", "award");
  assert.equal(a.badges.length, 0);
  pick(s, "alpha", 7, "N");
  run(s, "admin", "award");
  run(s, "admin", "award");
  assert.equal(a.badges.length, 1);
  a.alerts = true;
  s.books[0].result = "Y";
  run(s, "admin", "message");
  a.alerts = false;
  s.books[2].result = "Y";
  run(s, "admin", "message");
  assert.equal(a.notifications.length, 1);
});
