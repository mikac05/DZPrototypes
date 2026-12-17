import test from "node:test";
import assert from "node:assert/strict";
import {
  action,
  initial as fresh,
  clear,
  held,
  free,
  audit,
  price,
  totals,
  active,
} from "../../client/polymarket/market3.js";
const initial = () => fresh({maker:true});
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
    assert.equal(r.p, d ? 487 : 513);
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
  assert.equal(free(s, "alpha"), 40870);
  action(s, 0, "alpha", "cancel", 1);
  assert.equal(free(s, "alpha"), 94870);
  place(s, order(10, 0, 1, true));
  run(s, "batch");
  assert.equal(free(s, "alpha"), 99990);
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
  assert.equal(s.markets[0].phase, "open");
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
test("Resale, partial remainder repricing, alert and settlement review", () => {
  const s = initial(),
    a = s.accounts.alpha;
  place(s, order());
  run(s, "batch");
  action(s, 0, "alpha", "alert", { d: 0, limit: 550 });
  place(s, order(10, 0, 550, true, true));
  place(s, order(4), "beta");
  run(s, "batch");
  assert.equal(a.alerts[0].hit, 2);
  assert.deepEqual(a.positions[0][0], [6, 3078]);
  assert.equal(a.exits[0].net, 2200);
  assert.equal(a.exits[0].cost, 2052);
  const o = active(s, 0)[0],
    change = { id: o.id, left: 6, limit: 500, epoch: 1 };
  const edit = (v) => action(s, 0, "alpha", "replace", v);
  assert.throws(() => edit({ ...change, left: 10 }), /STALE/);
  assert.throws(() => edit({ ...change, limit: 0 }));
  assert.equal(active(s, 0)[0].limit, 550);
  edit(change);
  assert.equal(active(s, 0)[0].expiry, o.expiry);
  assert.throws(() => edit(change), /STALE/);
  run(s, "close");
  run(s, "propose", 2);
  run(s, "approve");
  run(s, "advance", 86400);
  run(s, "settle");
  assert.equal(s.accounts.alpha.cash, 100070);
  assert.equal(s.accounts.alpha.exits[0].net - 500 * 4, 200);
});
test("Merge conserves maker exposure; locked shares and stale attempts rejected", () => {
  const s = initial();
  place(s, order());
  run(s, "batch");
  place(s, order(4, 1));
  run(s, "batch");
  const before = totals(s, 0),
    m = s.markets[0],
    inv = m.x;
  const merge = (q) => action(s, 0, "alpha", "merge", { q, epoch: 1 });
  place(s, order(2, 1, 900, true, true));
  assert.throws(() => merge(4), /SHARES/);
  assert.throws(() => merge(0.1));
  merge(1);
  assert.throws(() => merge(1), /COOL/);
  assert.equal(m.x, inv);
  assert.equal(totals(s, 0).worst, before.worst);
  assert.deepEqual(s.accounts.alpha.positions[0], [
    [9, 4617],
    [3, 1443],
  ]);
  run(s, "halt");
  assert.throws(() => merge(1), /STALE/);
});
test("Practice only uses remaining depth; never debits, moves time or mutates history alone", () => {
  for (const [used, limit, expected] of [
    [0, 1, 10],
    [4, 1, 6],
    [10, 1, 0],
    [0, 999, 0],
  ]) {
    const s = initial();
    run(s, "pick", 0);
    assert.throws(() => run(s, "pick", 20));
    if (used) place(s, order(used));
    const control = structuredClone(s);
    run(s, "practice", { limit, d: 1 });
    assert.throws(() => run(s, "practice", { limit, d: 1 }));
    run(s, "batch");
    if (used) run(control, "batch");
    assert.equal(s.accounts.beta.drills[0].q, expected);
    assert.equal(s.accounts.beta.cash, 100000);
    assert.equal(s.now, control.now);
    assert.deepEqual(s.markets, control.markets);
    assert.deepEqual(s.log, control.log);
  }
});
test("Hold and interrupted rehearsal retain all virtual shares", () => {
  for (const hold of [true, false]) {
    const s = initial();
    run(s, "pick", 80);
    run(s, "practice", { d: 0, limit: 1, hold });
    run(s, "halt");
    const x = s.accounts.beta.drills[0];
    assert.equal(x.pending, false);
    assert.equal(x.q, 0);
    assert.equal(x.reason, hold ? "hold" : "halt");
  }
});

test("Cost difference covers every allowed inventory step without extra round-trip spread", () => {
  for (const base of [400, 500, 600]) {
    const f = (x) => 100000 * Math.log1p((base / 1000) * Math.expm1(x / 100));
    for (let x = -50; x <= 50; x++)
      for (let k = -10; k <= 10; k++) {
        if (!k || Math.abs(x + k) > 50) continue;
        const p = price({ base, x }, k),
          gain = k * p - (f(x + k) - f(x));
        assert.ok(gain >= -1e-8 && gain < Math.abs(k) - 1e-8);
        assert.ok(Math.abs(price({ base, x: x + k }, -k) - p) <= 1);
      }
  }
});
test("Two full batches block added inventory, preserve transfers and unwind", () => {
  const s = initial(),
    m = s.markets[0];
  for (let j = 0; j < 2; j++) {
    place(s, order());
    run(s, "batch");
  }
  assert.equal(m.x, 20);
  assert.equal(m.r, 10510);
  assert.equal(m.phase, "open");
  place(s, order(2));
  run(s, "batch");
  assert.equal(m.x, 20);
  place(s, order(1, 0, 500, true));
  place(s, order(1), "beta");
  run(s, "batch");
  assert.equal(m.x, 20);
  assert.equal(m.history.at(-1).p, 550);
  place(s, order(10, 0, 1, true));
  run(s, "batch");
  assert.equal(m.x, 10);
});
test("New policy respects sealed batch, retained remainder, epoch and hard halt", () => {
  const s = initial(),
    m = s.markets[0];
  place(s, order(30, 0, 600, false, true));
  run(s, "cap", 1);
  assert.equal(m.cap, 10);
  assert.equal(m.nextMode, 1);
  run(s, "batch");
  assert.equal(m.x, 10);
  assert.equal(m.cap, 1);
  assert.equal(active(s, 0)[0].expiry, 300);
  assert.throws(() => run(s, "place", order()), /STALE/);
  run(s, "batch");
  assert.equal(m.x, 11);
  run(s, "cap", 0);
  run(s, "delay");
  assert.equal(active(s, 0).length, 0);
  assert.equal(m.nextMode, undefined);
});
test("Reduce only never crosses zero, expiry and reprice retain the correct policy", () => {
  const s = initial(),
    m = s.markets[0];
  place(s, order(4));
  run(s, "batch");
  run(s, "cap", 0);
  const before = totals(s, 0).worst;
  place(s, order(10, 1));
  run(s, "batch");
  assert.equal(m.x, 0);
  assert.ok(totals(s, 0).worst < before);
  place(s, order());
  run(s, "batch");
  assert.equal(m.x, 0);
  run(s, "cap", 5);
  place(s, order(10, 0, 600, false, true));
  run(s, "cap", 1);
  const old = active(s, 0)[0];
  action(s, 0, "alpha", "replace", {
    id: old.id,
    left: old.left,
    epoch: old.epoch,
    limit: 590,
  });
  run(s, "batch");
  assert.equal(m.id, 0);
  assert.equal(s.markets[0].x, 5);
  assert.equal(s.markets[0].cap, 1);
});

test("A verified price jump permanently closes maker supply even after later pauses", () => {
  const s = initial(),
    m = s.markets[0];
  for (const cause of ["jump", "delay"]) {
    run(s, cause);
    run(s, "health");
    run(s, "advance", 60);
    run(s, "resume");
    assert.throws(() => run(s, "cap", 1));
    for (let j = 0; j < 2; j++) {
      place(s, order(10, 0, 690));
      run(s, "batch");
      assert.equal(m.x, 0);
    }
    place(s, order(10, 0, 610));
    place(s, order(10, 1, 410), "beta");
    run(s, "batch");
    assert.equal(m.history.at(-1).p, 590);
    assert.equal(m.x, 0);
    assert.equal(m.ref, 600);
  }
});
test("Far prices never halt a healthy market; pure transfers use center instead of stale mark", () => {
  const s = initial(),
    m = s.markets[0];
  place(s, order());
  run(s, "batch");
  place(s, order(1, 0, 900, true));
  place(s, order(1, 0, 950), "beta");
  run(s, "batch");
  assert.equal(m.phase, "open");
  const book = [
    { ...order(1, 0, 510, true), u: "alpha", id: 1 },
    { ...order(1, 0, 550), u: "beta", id: 2 },
  ];
  const trade = clear({ ...m, x: 10, history: [{ p: 513 }] }, book);
  assert.equal(trade.k, 0);
  assert.equal(trade.p, 525);
});

test("Symmetric moves clear at exactly 0.500 on both sides of zero", () => {
  for (let x = -5; x <= 5; x++)
    assert.equal(price({ x, base: 500 }, -2 * x), 500);
});
test("Only the latest scheduled setting applies when the last order cancels", () => {
  const s = initial(),
    m = s.markets[0];
  place(s, order());
  run(s, "cap", 1);
  run(s, "cap", 5);
  action(s, 0, "alpha", "cancel", active(s, 0)[0].id);
  assert.equal(m.cap, 5);
  assert.equal(m.epoch, 2);
  assert.equal(s.log[0].from, 10);
  assert.equal(s.log[0].v, 5);
});

test("Default peer-only: no counterparty, partial match, two sites and session boundaries",()=>{
 const a=fresh(), b=fresh(), m=a.markets[0];
 const place=(s,u,d,n=10)=>action(s,0,u,"place",{...order(n,d,500),epoch:s.markets[0].epoch});
 assert.equal(m.reserve,0);
 place(a,"alpha",0);place(b,"beta",1);
 for(const s of [a,b]){action(s,0,"alpha","batch");assert.equal(s.markets[0].history.length,0)}
 place(a,"alpha",0);place(a,"beta",1,7);action(a,0,"alpha","batch");
 assert.equal(m.r,7000);assert.equal(m.x,0);assert.equal(held(a,"alpha"),0);
 a.now=m.pause-3;place(a,"alpha",0);action(a,0,"alpha","batch");
 assert.equal(m.phase,"break");assert.equal(held(a,"alpha"),0);
 assert.throws(()=>place(a,"beta",1));action(a,0,"alpha","session");
 assert.equal(m.phase,"open");assert.equal(m.r,7000);assert.equal(active(a,0).length,0);
 assert.equal(audit(a),true)
})
test("Turning off supply preserves existing obligations and prevents new supply",()=>{
 const s=fresh(),m=s.markets[0],run=(cmd,v)=>action(s,0,"alpha",cmd,v);
 run("cap",1);assert.equal(m.reserve,69315);
 run("place",{...order(),epoch:m.epoch});run("cap",-1);run("batch");
 assert.equal(m.x,1);assert.equal(m.cap,0);assert.equal(m.reserve,69315);
 run("place",{...order(),epoch:m.epoch});run("batch");assert.equal(m.x,1);
 run("close");run("propose",0);run("approve");run("advance",86400);run("settle");
 assert.throws(()=>run("settle"));assert.equal(audit(s),true)
})
