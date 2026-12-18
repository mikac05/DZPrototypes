import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  order,
  audit,
  advance,
  catalog,
  settle,
  available,
  publish,
  supply,
  merge,
  U,
} from "../../client/polymarket/pm5-book.js";
test("partial fill, taker fee and retained maker, pair merge", () => {
  const s = initial(),
    m = s.ms[2];
  order(s, 2, 0, 0, false, 60, 70);
  const a = order(s, 2, 1, 1, false, 42, 100);
  assert.deepEqual(a, { q: 70, fees: 672000, left: 30, cost: 28 * U });
  assert.equal(available(s, 1), 958728000);
  order(s, 2, 0, 0, false, 58, 30);
  order(s, 2, 1, 1, true, 45, 10);
  order(s, 2, 0, 1, false, 50, 10);
  merge(s, m, 0, 10);
  assert(audit(s));
  assert.equal(m.pot, 90 * U);
});
test("no self fill, no synthetic liquidity, bad fields fail closed", () => {
  const s = initial();
  for (const i of [4, 5, 6]) assert.throws(() => publish(s, i, true));
  order(s, 2, 0, 0, false, 60, 10);
  assert.equal(order(s, 2, 0, 1, false, 40, 10, true).q, 0);
  assert.equal(order(s, 2, 1, 1, false, 39, 10, true).q, 0);
  assert.equal(s.fees, 0);
});
test("cutoff, missing result, conflict and repeated payout", () => {
  const s = initial(),
    m = s.ms[0];
  order(s, 0, 0, 0, false, 60, 100);
  advance(s, Date.parse(catalog[0].endDate));
  assert.equal(s.ms[1].orders.length, 0);
  assert.throws(() => order(s, 0, 0, 0, true, 60, 100));
  assert(!settle(s, m, null));
  assert(settle(s, m, catalog[0].result));
  assert(!settle(s, m, catalog[0].result));
  assert.throws(() => settle(s, m, "0-1"));
  assert.equal(s.cash[0], 1039040000);
  assert(audit(s));
});
test("optional inventory takes only resting bids at member price", () => {
  const s = initial(),
    m = s.ms[3];
  publish(s, 3, true, 10);
  order(s, 3, 0, 0, false, 60, 10);
  supply(s, m);
  assert.equal(m.net, 5904000);
  assert.equal(s.fees, 96000);
  assert.equal(m.fills[0].taker, 3);
  advance(s, Date.parse(catalog[3].endDate));
  settle(s, m, catalog[3].result);
  assert.equal(s.cash[3], 995904000);
  assert(audit(s));
});

test("S01 settlement follows immutable option mapping, reject changed meaning", () => {
  const s = initial(), m = s.ms[2], c = catalog[2];
  order(s,2,0,0,false,60,10);
  order(s,2,1,1,false,40,10);
  advance(s,Date.parse(c.endDate));
  const original=c.options;
  try {
    c.options=structuredClone(original).reverse();
    c.options[0].outcome="changed";
    assert.throws(()=>settle(s,m,original[0].id));
    c.options[0].outcome=original[1].outcome;
    settle(s,m,original[0].id);
    assert.deepEqual(m.paid.amounts,[10*U,0,0,0]);
    assert(audit(s));
    for(let u=0;u<4;u++)assert.equal(s.ledger.filter(e=>e.u===u).reduce((v,e)=>v+e.delta,1000*U),s.cash[u]);
  } finally { c.options=original; }
});
test("D1 transfer only, no new pairs or resting buys",()=>{
  const s=initial(), m=s.ms[0];
  order(s,0,0,0,false,60,10);
  m.orders=[];m.transferOnly=true;
  assert.equal(order(s,0,1,1,false,60,10).left,0);
  order(s,0,0,0,true,56,5);
  const r=order(s,0,1,0,false,60,10);
  assert.equal(r.q,5);assert.equal(r.left,0);
  assert.equal(m.pot,10*U);assert(audit(s));
});
