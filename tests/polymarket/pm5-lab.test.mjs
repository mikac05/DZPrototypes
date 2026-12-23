import test from "node:test";
import assert from "node:assert/strict";
import { CASES } from "../../client/polymarket/pm5-lab-cases.js";
import { play, verify, checks, actual } from "../../client/polymarket/pm5-lab.js";
import { U, fee, initial, order, settle, setDisplay, retryPayout, audit } from "../../client/polymarket/pm5-book.js";
import { orderCheck, feeSeries, freezeJournal, correctionPlan, applyCorrection, voidPlan, applyVoid, recover, writeOff, claimLeft, retroTrace } from "../../client/polymarket/pm5-rules.js";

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
test("a stale plan is rejected and a superseded batch cannot pay again", () => {
  const L = last([...opened, ["close"], ["settle", "YES", { 0: "failed" }]]), { s } = L, m = s.ms[2];
  const plan = correctionPlan(s, m, 1, L.reserve);
  applyCorrection(s, m, plan, L.reserve);
  assert.throws(() => applyCorrection(s, m, plan, L.reserve), /過期/);
  const cash = [...s.cash];
  assert.equal(retryPayout(s, m, 0, "retry"), false);
  assert.deepEqual(s.cash, cash);
  assert.ok(audit(s));
  const V = last([...opened, ["close"]]), p = voidPlan(V.s, V.s.ms[2]);
  assert.throws(() => applyVoid(V.s, V.s.ms[2], p), /官方開獎時刻/);
  V.s.now = V.s.ms[2].source.officialEnd;
  applyVoid(V.s, V.s.ms[2], p);
  assert.throws(() => applyVoid(V.s, V.s.ms[2], p));
});
test("recovery is capped and negotiated cases go to manual", () => {
  const L = last([...opened, ["close"], ["settle", "YES"], ["correct", "NO"]]), { s } = L, m = s.ms[2];
  const ok = { basis: "case note", by: "ops" };
  assert.throws(() => recover(s, m, 0, 11 * U, 1000 * U, ok), /超過/);
  assert.throws(() => recover(s, m, 0, 5 * U, 1 * U, ok), /餘額不足/);
  assert.throws(() => recover(s, m, 0, 5 * U, 1000 * U), /依據/);
  m.adjust.cases[0].manual = true;
  assert.throws(() => correctionPlan(s, m, 0, L.reserve), /人工/);
});
test("claims: every return is its own entry, a write-off moves no money", () => {
  const L = last([...opened, ["close"], ["settle", "YES"], ["correct", "NO"]]), { s } = L, m = s.ms[2], cash = s.cash[0], ok = { basis: "case 1", by: "ops" };
  recover(s, m, 0, 3 * U, 1000 * U, ok); recover(s, m, 0, 2 * U, 1000 * U, ok);
  const back = s.ledger.filter((e) => e.type === "追回");
  assert.deepEqual(back.map((e) => [e.delta, e.why, e.caseId, e.basis, e.by]), [[-2 * U, "consent", "A-2-ADJ1-0", "case 1", "ops"], [-3 * U, "consent", "A-2-ADJ1-0", "case 1", "ops"]]);
  assert.equal(new Set(back.map((e) => e.ref)).size, 2);
  assert.ok(back[0].origin.some((r) => s.ledger.some((e) => e.ref === r && e.type === "派付")));
  assert.throws(() => writeOff(s, m, 0, " "), /原因/);
  const n = s.ledger.length;
  assert.equal(writeOff(s, m, 0, "cannot collect"), 5 * U);
  assert.deepEqual([claimLeft(m.adjust.cases[0]), s.cash[0], s.ledger.length], [0, cash - 5 * U, n]);
  assert.throws(() => recover(s, m, 0, U, 1000 * U, ok), /找不到/);
  assert.throws(() => correctionPlan(s, m, 0, L.reserve), /核銷/);
  assert.ok(audit(s));
});
test("freeze journal V10 and cumulative fee rounding", () => {
  const j = freezeJournal(60, 10, [{ ref: "x", p: 55, q: 4, f: 39600 }], 6);
  assert.deepEqual([j.hold, j.captures[0].amount, j.kept, j.released], [6100000, 2239600, 3600000, 260400]);
  const r = feeSeries(Array.from({ length: 100 }, () => ({ p: 60, q: 1 })), "curve", 0.04, 10000);
  assert.equal(r.at(-1).total, 960000);
});
const refused = (ops) => { const f = play(ops).at(-1); assert.ok(f.error, JSON.stringify(ops.at(-1))); return f; };
const case51 = CASES.find((c) => c.id === "51").setup.slice(0, 5), case40 = CASES.find((c) => c.id === "40").setup;
test("quarantined or unpermitted markets cannot be voided", () => {
  refused([...case51, ["void"]]);
  assert.ok(!play([...case51, ["retroValid"], ["void"]]).at(-1).error);
  const { s } = last([...opened, ["close"]]), m = s.ms[2];
  s.now = m.source.officialEnd;
  delete m.source.voidAllowed;
  assert.throws(() => applyVoid(s, m, voidPlan(s, m)), /原約/);
});
test("pausing or resolving something else never lifts an early-close quarantine", () => {
  const { s } = last([...opened, ["close"]]), m = s.ms[2];
  s.now = m.source.officialEnd;
  for (const status of ["pending", "adjusted"])
    for (const mode of ["paused", "normal"]) {
      s.ops.markets[2] = { ...s.ops.markets[2], mode, retroCloseInfo: { status } };
      assert.throws(() => settle(s, m, m.optionMap[0].id), /conflict/);
      assert.throws(() => applyVoid(s, m, voidPlan(s, m)), /隔離/);
    }
  s.ops.markets[2].retroCloseInfo.status = "validated";
  assert.ok(settle(s, m, m.optionMap[0].id));
});
test("a correction notice blocks the old batch at once", () => {
  assert.equal(refused([...case40, ["query", 0, "not_credited"], ["retry", 0]]).state.s.cash[0], 994 * U);
  const { s } = last([...opened, ["close"], ["settle", "YES", { 0: "failed" }]]), m = s.ms[2];
  m.notice = { d: 1, revision: 2 };
  assert.equal(retryPayout(s, m, 0, "retry"), false);
});
test("a newer notice makes the preview stale; settled commission goes to manual", () => {
  const L = last([...opened, ["close"], ["settle", "YES"]]), { s } = L, m = s.ms[2];
  m.notice = { d: 1, revision: 2 };
  const plan = correctionPlan(s, m, 1, L.reserve);
  m.notice = { d: -1, revision: 3 };
  assert.throws(() => applyCorrection(s, m, plan, L.reserve), /過期/);
  m.commissionSettled = { 0: true };
  assert.throws(() => correctionPlan(s, m, -1, L.reserve), /人工/);
});
test("recheck: superseded recovery, unlisted questions refuse orders, commission refunds", () => {
  const { s } = last([...opened, ["close"], ["settle", "YES"], ["correct", "NO"]]), m = s.ms[2];
  m.notice = { d: 0, revision: 9 };
  assert.throws(() => recover(s, m, 0, U, 1000 * U, { basis: "x" }), /重算/);
  for (const o of [["sell", 0, "YES", 60, 1], ["buy", 2, "YES", 60, 1]]) refused([...opened, ["hide"], o]);
  const L = last([...opened, ["close"], ["settle", "YES"]]), k = L.s.ms[2], plan = correctionPlan(L.s, k, 1, L.reserve);
  k.commissionSettled = { 1: true };
  assert.throws(() => applyCorrection(L.s, k, plan, L.reserve), /過期/);
  const X = last([...CASES.find((c) => c.id === "34").setup.slice(0, -1), ["settle", "YES"]]);
  X.s.ms[2].commissionSettled = { 0: true, 1: true };
  assert.throws(() => correctionPlan(X.s, X.s.ms[2], -1, X.reserve), /人工/);
});
test("fee terms lock at first listing; rounding follows the running total", () => {
  const s = initial("A"), m = s.ms[3];
  s.ops = { cfg: { feeModel: "fixed", feeK: 0.04, feeR: 0.03 } };
  setDisplay(s, m, true);
  assert.deepEqual(m.terms, { model: "fixed", k: 0.04, r: 0.03 });
  setDisplay(s, m, false);
  s.ops.cfg.feeModel = "curve";
  setDisplay(s, m, true);
  assert.equal(m.terms.model, "fixed");
  assert.equal(s.ms[0].terms, undefined); // already listed, keeps the default
  const z = initial("A"), n = z.ms[2];
  n.terms = { model: "curve", k: 0.00005, r: 0 };
  for (let j = 0; j < 4; j++) order(z, 2, 0, 0, false, 51, 1);
  assert.equal(order(z, 2, 1, 1, false, 49, 4).fees, fee(49, 4, n.terms));
  assert.ok(audit(z));
});
test("order limits use site defaults and lower market limits; IOC skips resting caps", () => {
  const s = initial("A"), m = s.ms[2];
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
test("retro trace follows resale", () => {
  const L = last([...opened, ["sell", 1, "NO", 40, 10], ["buy", 0, "NO", 40, 10]]), m = L.s.ms[2];
  const t = retroTrace(m, m.fills.at(-1).time);
  assert.equal(t.fills.length, 2);
  assert.ok(t.links.length && t.links.every((x) => x.kind === "resale"));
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
      // What the reserve advanced and has not got back is exactly what members still owe.
      const a = f.state.s.ms[2].adjust; if (a) assert.equal(a.fromReserve - a.recovered.reduce((x, v) => x + v, 0), a.cases.reduce((x, c) => x + claimLeft(c), 0), JSON.stringify(ops)); assert.ok(checks(f.state).every((c) => c[0]), JSON.stringify([f.op, ops])); }
  }
  assert.ok(done > 3000 && refused > 100, `${done}/${refused}`);
});
