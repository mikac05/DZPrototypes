import test from "node:test";
import assert from "node:assert/strict";
import { CASES } from "../../client/polymarket/pm5-lab-cases.js";
import { play, verify, checks, actual } from "../../client/polymarket/pm5-lab.js";
import { U, siteId, siteUnit, withSymbol, quickAmounts, depth, fee, initial, advance, chargedOpen, positionSummary, order, settle, setDisplay, openCase, reserveUsed, retryPayout, audit } from "../../client/polymarket/pm5-book.js";
import { orderCheck, feeSeries, freezeJournal, autoCase, raiseCase, noteCase, releaseCase, closeCase, adoptResult, adjust, reference } from "../../client/polymarket/pm5-rules.js";

for (const c of CASES) test(`${c.id} ${c.title}`, () => {
  const r = verify(c);
  assert.deepEqual(r.rows.filter((x) => !x.ok), []);
  assert.ok(r.ok);
});
const last = (ops) => play(ops).at(-1).state;
const opened = [["buy", 0, "YES", 60, 10], ["buy", 1, "NO", 45, 10]];

test("winner follows the outcome, not the option order", () => {
  const { s } = last([...opened, ["close"]]), m = s.ms[2];
  m.optionMap.reverse();
  s.now = m.source.officialEnd;
  settle(s, m, m.optionMap.find((o) => o.outcome === "NO").id);
  assert.deepEqual(m.paid.amounts, [0, 10 * U, 0, 0]);
});
const who = { by: "ops", reason: "case note" }, R = 500 * U;
const notice = (s, m, ...results) => raiseCase(s, m, "result", "官方結果", { results });
test("a received result only: staff cannot adopt one that never arrived, too early, or with an unknown credit", () => {
  const { s } = last([...opened, ["close"]]), m = s.ms[2];
  assert.throws(() => adoptResult(s, m, 0, R, who), /已結案或不存在/);
  notice(s, m, 0, 1);
  assert.throws(() => adoptResult(s, m, -1, R, who), /已收到/);
  assert.throws(() => adoptResult(s, m, 1, R, who), /官方開獎時刻/);
  s.now = m.source.officialEnd;
  assert.throws(() => adoptResult(s, m, 1, R, { by: "ops", reason: " " }), /原因/);
  assert.throws(() => releaseCase(s, m, who), /採用/, "two results: a person must pick one");
  assert.equal(adoptResult(s, m, 1, R, who), R);
  assert.deepEqual(m.paid.amounts, [0, 10 * U, 0, 0]);
  assert.throws(() => adoptResult(s, m, 1, R, who), /相同/);
  const X = last([...opened, ["close"], ["settle", "YES", { 0: "unknown" }]]), k = X.s.ms[2];
  notice(X.s, k, 1);
  assert.throws(() => adoptResult(X.s, k, 1, R, who), /待查/);
  assert.ok(retryPayout(X.s, k, 0, "not_credited"), "an open case never blocks checking the original transfer");
});
test("a void needs terms that allow it and returns each fee once", () => {
  const { s } = last([...opened, ["close"]]), m = s.ms[2];
  s.now = m.source.officialEnd;
  notice(s, m, -1);
  m.source.voidAllowed = false;
  assert.throws(() => adoptResult(s, m, -1, R, who), /原約/);
  m.source.voidAllowed = true;
  adoptResult(s, m, -1, R, who);
  notice(s, m, 0); adoptResult(s, m, 0, R, who);
  notice(s, m, -1); adoptResult(s, m, -1, R, who);
  assert.equal(s.ledger.filter((e) => e.why === "fee").length, 1);
  assert.equal(s.fees, 0);
  assert.ok(audit(s));
});
test("a new result after payout moves no wallet; the unpaid rest goes to the reserve and the old batch ends", () => {
  const { s } = last([...opened, ["close"], ["settle", "YES", { 0: "failed" }]]), m = s.ms[2], cash = [...s.cash];
  notice(s, m, 1);
  assert.equal(retryPayout(s, m, 0, "retry"), false, "held while the case is open");
  assert.throws(() => adjust(s, m, [{ u: 1, amount: U }], R, who), /沒入帳/);
  assert.equal(adoptResult(s, m, 1, R, who), R + 10 * U);
  assert.deepEqual([s.cash, m.pot], [cash, 0]);
  assert.equal(retryPayout(s, m, 0, "retry"), false);
  assert.deepEqual([0, 1].map((u) => reference(m, u)), [0, 10 * U]);
  assert.equal(adjust(s, m, [{ u: 1, amount: 10 * U }], R + 10 * U, who), R);
  assert.equal(s.cash[1], cash[1] + 10 * U);
  assert.ok(audit(s));
});
test("adjustments: consent, balance, reserve and overpaid caps; every entry names its case", () => {
  const { s } = last([...opened, ["close"], ["settle", "YES"], ["correct", "NO"]]), m = s.ms[2], cash = s.cash[0];
  assert.throws(() => adjust(s, m, [{ u: 0, amount: -U }], R, who), /同意/);
  assert.throws(() => adjust(s, m, [{ u: 0, amount: -11 * U, basis: "x" }], R, who), /多領/);
  assert.throws(() => adjust(s, m, [{ u: 0, amount: 0 }], R, who), /至少/);
  assert.throws(() => adjust(s, m, [{ u: 1, amount: R + U }], R, who), /不足/);
  assert.equal(adjust(s, m, [{ u: 0, amount: -3 * U, basis: "consent 1" }], R, who), R + 3 * U);
  adjust(s, m, [{ u: 0, amount: -2 * U, basis: "consent 2" }], R, who);
  const back = s.ledger.filter((e) => e.type === "追回");
  assert.deepEqual(back.map((e) => [e.delta, e.why, e.caseId, e.basis, e.by]), [[-2 * U, "consent", openCase(s, m).id, "consent 2", "ops"], [-3 * U, "consent", openCase(s, m).id, "consent 1", "ops"]]);
  assert.equal(new Set(s.ledger.map((e) => e.ref + e.type + e.u)).size, s.ledger.length);
  assert.equal(s.cash[0], cash - 5 * U);
  s.cash[0] = U; // spent elsewhere
  assert.throws(() => adjust(s, m, [{ u: 0, amount: -2 * U, basis: "x" }], R, who), /餘額不足/);
});
test("one open case per market: later notices join it, closing ends it, the log keeps every step", () => {
  const { s } = last(opened), m = s.ms[2];
  order(s, 2, 0, 0, false, 30, 5);
  const c = raiseCase(s, m, "close", "交易截止", { newClose: s.now });
  assert.deepEqual([m.orders.length, m.paused, c.hold], [0, true, true]);
  assert.equal(raiseCase(s, m, "question", "題目"), c);
  assert.equal(s.cases.length, 1);
  noteCase(s, m, who);
  assert.throws(() => closeCase(s, m, who), /解除隔離/);
  releaseCase(s, m, who); closeCase(s, m, who);
  assert.deepEqual(c.log.map((e) => e.act), ["notice", "notice", "note", "release", "close"]);
  assert.ok(c.log.slice(2).every((e) => e.by === "ops" && e.reason && e.at));
  assert.throws(() => noteCase(s, m, who), /已結案/);
  assert.notEqual(raiseCase(s, m, "manual", "", { who }).id, c.id);
});
test("only changes that need a person open a case by themselves", () => {
  const m = last(opened).s.ms[2], empty = { ...m, fills: [] }, at = m.fills[0].time;
  const result = (was, d) => autoCase(m, { was, result: d });
  assert.deepEqual([result(null, 0), result(0, 0), result(-1, -1)], [null, null, null], "a first normal result and a repeat settle as usual");
  assert.deepEqual([result(null, -1), result(0, 1), result(-1, 0), result(null, null)], Array(4).fill("result"));
  assert.deepEqual([autoCase(m, { newClose: at }), autoCase(m, { newClose: at + 1 })], ["close", null]);
  assert.deepEqual([autoCase(m, { question: true }), autoCase(empty, { question: true })], ["question", null]);
});
test("only a person lifts a hold, whatever else changes", () => {
  const { s } = last([...opened, ["close"]]), m = s.ms[2];
  s.now = m.source.officialEnd;
  raiseCase(s, m, "close", "交易截止");
  s.ops.markets[2].mode = "normal"; m.paused = m.hold = false;
  assert.throws(() => settle(s, m, m.optionMap[0].id), /conflict/);
  releaseCase(s, m, who);
  assert.ok(settle(s, m, m.optionMap[0].id));
  notice(s, m, 1);
  assert.equal(openCase(s, m).hold, false, "nothing left to hold once everyone is paid");
  closeCase(s, m, who); // the old result stands
  assert.ok(audit(s));
});
test("freeze journal V10 and cumulative fee rounding", () => {
  const j = freezeJournal(60, 10, [{ ref: "x", p: 55, q: 4, f: 39600 }], 6);
  assert.deepEqual([j.hold, j.captures[0].amount, j.kept, j.released], [6100000, 2239600, 3600000, 260400]);
  // 7 x 0.0425 x 0.37 x 0.63 = 0.06934725 U a fill; ten fills charge 0.6935, not 10 x 0.0693.
  const r = feeSeries(Array.from({ length: 10 }, () => ({ p: 37, q: 7 })), "curve", 0.0425);
  assert.deepEqual([r[0].raw, r[0].charged, r[1].charged, r.at(-1).exact, r.at(-1).total], [69347.25, 69300, 69400, 693472.5, 693500]);
});
test("the rupee site: 10 INR a share, prices stay whole percents", () => {
  const s = initial("C"), m = s.ms[0], best = (x) => depth(m, -1, x, false)[0].p;
  assert.deepEqual([s.currency, s.zone, m.terms.face, siteUnit(s).face], ["INR", "Asia/Kolkata", 10, 10]);
  assert.deepEqual([best(0), best(1)], [60, 45]); // two separate offers; they need not add up to 100
  // 16 YES at 60% = 96, fee 16 x 10 x 0.04 x 0.24 = 1.536; the 100 INR preset covers it.
  const r = order(s, 0, 1, 0, false, 60, 16, true, 100 * U);
  assert.deepEqual([r.q, r.cost, r.fees], [16, 96 * U, 1536000]);
  settle(s, (advance(s, m.source.officialEnd), m), m.optionMap.find((o) => o.outcome === "YES").id);
  assert.equal(m.paid.amounts[1], 160 * U);
  assert.ok(audit(s));
  assert.deepEqual(["A", "B", "C", "RULE", "Z", "toString", null].map(siteId), ["A", "B", "C", "A", "A", "A", "A"]);
});
test("amounts carry the site's symbol after the sign, and quick amounts follow the face value", () => {
  const by = (site) => ["6.00", "+6.00", "−6.00", "-6.00", "< 0.01"].map((x) => withSymbol(x, { site }));
  assert.deepEqual(by("A"), ["₹6.00", "+₹6.00", "−₹6.00", "-₹6.00", "< ₹0.01"]);
  assert.deepEqual([by("B")[0], by("C")[0], by("RULE")[2]], ["Rp6.00", "₹6.00", "−6.00 U"]);
  assert.deepEqual([siteUnit({ site: "A" }).face, quickAmounts(10)], [10, [100, 500, 1000, 2000]]);
  // Listing a question before the back office has ever opened still uses the site's own face value.
  const s = initial("A"); setDisplay(s, s.ms[3], true);
  assert.equal(s.ms[3].terms.face, 10);
});
test("a site with a face value of 1000 trades, charges and pays in its own currency", () => {
  const s = initial("B"), m = s.ms[3];
  assert.deepEqual([s.currency, s.cash[0], m.terms.face], ["IDR", 1000000 * U, 1000]);
  advance(s, m.source.start);
  // 10 YES at 60% = 6000, peak fee 10 x 1000 x 0.04 x 0.25 = 100
  assert.equal(order(s, 3, 0, 0, false, 60, 10).charge, 6100 * U);
  assert.equal(chargedOpen(s, 0), 6000 * U);
  // The taker pays 4000 plus 10 x 1000 x 0.04 x 0.24 = 96
  const r = order(s, 3, 1, 1, false, 40, 10);
  assert.deepEqual([r.cost, r.fees, m.pot], [4000 * U, 96 * U, 10000 * U]);
  assert.ok(audit(s));
  // Limits follow the currency: 500 x 1000 per order.
  assert.equal(orderCheck(s, m, 2, 0, false, 60, 833, false), null);
  assert.equal(orderCheck(s, m, 2, 0, false, 60, 834, false).code, "ORDER_LIMIT");
  const v = structuredClone(s);
  advance(s, m.source.officialEnd);
  settle(s, m, m.optionMap.find((o) => o.outcome === "YES").id);
  assert.deepEqual([s.cash[0], s.cash[1]], [1004000 * U, 995904 * U]);
  assert.ok(audit(s));
  const n = v.ms[3];
  advance(v, n.source.officialEnd);
  raiseCase(v, n, "result", "void", { results: [-1] });
  adoptResult(v, n, -1, 0, who);
  assert.deepEqual([v.cash[0], v.cash[1]], [999000 * U, 1001000 * U]); // 5000 each, fee back
  assert.ok(audit(v));
  // 7 x 1000 x 0.0425 x 0.37 x 0.63 = 69.34725, charged 69.3473
  assert.equal(fee(37, 7, { model: "curve", k: 0.0425, r: 0, face: 1000 }), 69347300);
});
test("a new face value applies only to questions listed later", () => {
  const s = initial("RULE");
  s.ops = { cfg: { feeModel: "curve", feeK: 0.04, feeR: 0.02, faceValue: 10 } };
  advance(s, s.ms[3].source.start);
  setDisplay(s, s.ms[3], true);
  setDisplay(s, s.ms[0], false);
  setDisplay(s, s.ms[0], true);
  assert.deepEqual([s.ms[3].terms.face, s.ms[0].terms], [10, undefined]);
  order(s, 3, 0, 0, false, 60, 1);
  assert.equal(chargedOpen(s, 0), 6 * U);
  assert.ok(audit(s));
});
test("position cost keeps 8 decimals", () => {
  const s = initial("RULE"), m = s.ms[2];
  order(s, 2, 2, 1, false, 63, 3);
  order(s, 2, 0, 0, false, 37, 3); // 1.11 + fee 0.0280 = 1.138
  order(s, 2, 1, 0, false, 37, 1);
  order(s, 2, 0, 0, true, 37, 1);  // fee 0.0093, so 0.3607 - 1.138 / 3
  assert.equal(positionSummary(m, 0).resale, -18633.33);
  assert.equal(positionSummary(m, 0).cost, 758666.67);
});
const refused = (ops) => { const f = play(ops).at(-1); assert.ok(f.error, JSON.stringify(ops.at(-1))); return f; };
const case40 = CASES.find((c) => c.id === "40").setup;
test("a correction that cannot run yet still holds the old batch", () => {
  assert.equal(refused([...case40, ["query", 0, "not_credited"], ["retry", 0]]).state.s.cash[0], 994 * U);
});
test("unlisted questions refuse orders", () => {
  for (const o of [["sell", 0, "YES", 60, 1], ["buy", 2, "YES", 60, 1]]) refused([...opened, ["hide"], o]);
});
test("fee terms lock at first listing; rounding follows the running total", () => {
  const s = initial("RULE"), m = s.ms[3];
  s.ops = { cfg: { feeModel: "fixed", feeK: 0.04, feeR: 0.03 } };
  setDisplay(s, m, true);
  assert.deepEqual(m.terms, { model: "fixed", k: 0.04, r: 0.03, face: 1 });
  setDisplay(s, m, false);
  s.ops.cfg.feeModel = "curve";
  setDisplay(s, m, true);
  assert.equal(m.terms.model, "fixed");
  assert.equal(s.ms[0].terms, undefined); // already listed, keeps the default
  const z = initial("RULE"), n = z.ms[2];
  n.terms = { model: "curve", k: 0.0425, r: 0 };
  for (let j = 0; j < 4; j++) order(z, 2, 0, 0, false, 51, 1);
  const split = order(z, 2, 1, 1, false, 49, 4); // 4 x 0.01062075 = 0.042483
  assert.equal(split.fees, 42500);
  assert.equal(split.fees, fee(49, 4, n.terms));
  assert.ok(z.ledger.every((e) => e.delta % 100 === 0), "every wallet entry fits 0.0001 U");
  assert.ok(audit(z));
});
test("order limits use site defaults and lower market limits; IOC skips resting caps", () => {
  const s = initial("RULE"), m = s.ms[2];
  assert.equal(orderCheck(s, m, 0, 0, false, 60, 1001, false).code, "ORDER_LIMIT");
  s.ops = { cfg: { limits: { maxOpenBuy: 50 }, marketLimits: { 2: { maxOrderAmount: 20 } } } };
  assert.equal(orderCheck(s, m, 0, 0, false, 60, 40, false).code, "ORDER_LIMIT");
  assert.equal(orderCheck(s, s.ms[0], 0, 0, false, 60, 100, false).code, "OPEN_BUY_LIMIT");
  assert.equal(orderCheck(s, s.ms[0], 0, 0, false, 60, 100, true), null);
});
test("limits: IOC peak freeze, holding cap, resting sells, no negative quota, exact tick", () => {
  refused([["buy", 1, "NO", 40, 1], ["buy", 0, "YES", 60, 2000, true]]);
  refused([...opened, ["buy", 0, "YES", 30, 2], ["limits", { maxPosition: 11 }], ["buy", 0, "YES", 30, 2]]);
  assert.equal(last([...opened, ["buy", 0, "YES", 30, 2], ["limits", { maxPosition: 10 }]]).s.ms[2].orders.length, 0);
  assert.equal(last([...opened, ["sell", 0, "YES", 80, 3], ["sell", 0, "YES", 81, 3], ["limits", { maxOpenOrders: 1 }]]).s.ms[2].orders.length, 1);
  const frames = play([...opened, ["limits", { dailyBuyLimit: 5 }]]);
  assert.equal(actual(frames.at(-1).state, frames).dailyLeft[0], 0);
  refused([["buy", 0, "YES", 60.4, 10]]);
});
test("random operations keep every equation true", () => {
  let x = 7;
  const r = (n) => (x = (x * 48271) % 2147483647) % n;
  let done = 0, refused = 0;
  for (let i = 0; i < 250; i++) {
    const ops = [];
    for (let j = 0; j < 25; j++) ops.push([["buy", r(3), ["YES", "NO"][r(2)], 1 + r(99), 1 + r(60), r(4) === 0], ["sell", r(3), ["YES", "NO"][r(2)], 1 + r(99), 1 + r(20), r(4) === 0],
      ["buy", r(3), ["YES", "NO"][r(2)], 45 + r(20), 1 + r(60)], ["sell", r(3), ["YES", "NO"][r(2)], 40 + r(20), 1 + r(5)], ["cancelAll", r(3)], ["hide"], ["show"]][[0, 2, 2, 1, 1, 3, 4, 0, 2, 5 + r(2)][r(10)]]);
    ops.push(["close"], r(4) ? ["settle", ["YES", "NO"][r(2)], [{}, { 0: "failed" }, { 1: "unknown" }][r(3)]] : ["void"], ["query", 1, r(2) ? "credited" : "not_credited"]);
    for (let j = 0; j < 5; j++) ops.push(r(3) ? ["correct", ["YES", "NO", "VOID"][r(3)]] : ["recover", r(3), 1 + r(5)]);
    for (const f of play(ops)) { f.error ? refused++ : done++;
      // What the reserve is short of is exactly what members hold beyond their due.
      const m = f.state.s.ms[2]; if (m.final) assert.equal(reserveUsed(m) + [0, 1, 2, 3].reduce((x, u) => x + reference(m, u), 0), 0, JSON.stringify(ops)); assert.ok(checks(f.state).every((c) => c[0]), JSON.stringify([f.op, ops])); }
  }
  assert.ok(done > 3000 && refused > 100, `${done}/${refused}`);
});
