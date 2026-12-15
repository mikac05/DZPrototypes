import test from "node:test";
import assert from "node:assert/strict";
import {
  action,
  initial,
  clear,
  held,
  free,
  audit,
  price,
  totals,
  active,
} from "../../client/polymarket/market3.js";
const order = (left = 10, d = 0, limit = 600, sell = false, keep = false) => ({
  left,
  d,
  limit,
  sell,
  keep,
  epoch: 1,
});
const place = (s, o, u = "alpha", i = 0) =>
  action(s, i, u, "place", { ...o, epoch: s.markets[i].epoch });
const run = (s, cmd, v, i = 0) => action(s, i, "beta", cmd, v);
test("Depth exhaustion, bait and pure player cross beyond inventory range", () => {
  const m = initial().markets[0];
  for (const x of [0, 50]) {
    m.x = x;
    m.ref = 820;
    const r = clear(m, [
      { ...order(10, 0, 850), id: 1 },
      { ...order(10, 1, 200), id: 2 },
    ]);
    assert.equal(r.k, 0);
    assert.equal(r.volume, 20);
    assert.ok(r.p >= 800 && r.p <= 850);
  }
  m.ref = 500;
  m.x = 0;
  for (const d of [0, 1]) {
    const r = clear(m, [
      { ...order(100, d, 999), id: 1 },
      { ...order(1, 1 - d, 2), id: 2 },
    ]);
    assert.equal(r.p, d ? 475 : 525);
    assert.equal(r.volume, 10);
  }
});
test("Original wallet, partial hold, rotating priority and early exit", () => {
  const s = initial();
  place(s, order(100, 0, 600, false, true));
  assert.equal(held(s, "alpha"), 60000);
  assert.throws(() => place(s, order()), /DUP/);
  assert.throws(() => place(s, order(100), "alpha", 1), /CASH/);
  run(s, "batch");
  assert.equal(free(s, "alpha"), 40750);
  action(s, 0, "alpha", "cancel", 1);
  assert.equal(free(s, "alpha"), 94750);
  place(s, order(10, 0, 1, true));
  run(s, "batch");
  assert.equal(free(s, "alpha"), 99750);
  assert.throws(() => place(s, order(1, 0, 1, true)), /SHARES/);
  const x = initial();
  for (let k = 0; k < 2; k++) {
    run(x, "cap", 1);
    place(x, order(1));
    place(x, order(1), "beta");
    run(x, "batch");
  }
  assert.deepEqual(
    ["alpha", "beta"].map((u) => x.accounts[u].positions[0][0][0]),
    [1, 1],
  );
});
test("Halt cancels, stale epochs, recovery has one peer-only batch, leakage cannot resume", () => {
  const s = initial();
  place(s, order());
  run(s, "delay");
  assert.equal(held(s, "alpha"), 0);
  run(s, "health");
  assert.throws(() => run(s, "resume"));
  run(s, "advance", 60);
  run(s, "resume");
  assert.throws(() => run(s, "place", order()), /STALE/);
  place(s, order());
  run(s, "batch");
  assert.equal(s.markets[0].x, 0);
  place(s, order());
  run(s, "batch");
  place(s, order());
  run(s, "batch");
  assert.equal(s.markets[0].phase, "halt");
  const x = initial();
  run(x, "leak");
  assert.throws(() => run(x, "health"));
});
for (const result of [0, 1, 2])
  test("Dual funded, appeal, pay once " + result, () => {
    const s = initial();
    run(s, "pick", 80);
    assert.throws(() => run(s, "pick", 90));
    place(s, order());
    place(s, order(10, 1), "beta");
    run(s, "batch");
    assert.equal(s.markets[0].x, 0);
    run(s, "close");
    run(s, "propose", result);
    run(s, "approve");
    run(s, "appeal");
    assert.throws(() => run(s, "settle"));
    run(s, "uphold");
    assert.throws(() => run(s, "settle"));
    run(s, "advance", 86400);
    run(s, "settle");
    assert.throws(() => run(s, "settle"));
    assert.equal(s.accounts.alpha.cash, [105000, 95000, 100000][result]);
    assert.equal(s.markets[0].r, 0);
  });
test("8000 deterministic candidate books, limit guarantees, repeatability and net worst payout", () => {
  let seed = 1234;
  const rand = (n) =>
    ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) % n;
  for (const base of [400, 500, 600, 950]) {
    const m = initial().markets[0];
    m.base = base;
    let r = 0;
    for (let a = 0; a < 2000; a++) {
      m.ref = price(m);
      const orders = ["alpha", "beta", "crowd"].map((u, id) => ({
        ...order(rand(100) + 1, rand(2), rand(999) + 1, !!rand(2)),
        id,
        u,
      }));
      const b = clear(m, orders);
      assert.deepEqual(clear(m, orders), b);
      for (const o of orders)
        if (b.fills[o.id]) {
          const v = o.d ? 1000 - b.p : b.p;
          assert.ok(o.sell ? v >= o.limit : v <= o.limit);
          assert.ok(b.fills[o.id] <= o.left);
        }
      r += b.p * b.k;
      m.x += b.k;
      m.round++;
      assert.ok(Math.abs(m.x) <= 50);
      assert.ok(
        Math.max(0, m.x * 1000) - r <=
          Math.ceil(100000 * Math.log(1000 / Math.min(base, 1000 - base))),
      );
    }
  }
});
test("Cutoff releases remaining orders and preserves other markets", () => {
  const s = initial();
  place(s, order());
  place(s, order(1), "alpha", 1);
  run(s, "advance", 3600);
  assert.equal(held(s, "alpha"), 0);
  assert.equal(s.markets[0].phase, "closed");
  assert.equal(active(s, 1).length, 0);
  assert.equal(totals(s, 0).worst, 0);
  audit(s);
});
