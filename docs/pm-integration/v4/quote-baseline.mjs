// PM-V3 comparator only. No tenant routing, session scheduler or live feeds.
import assert from "node:assert/strict";
import { initial, clear, makerQuote, price } from "../../../client/polymarket/market3.js";

const buy = (d, left) => ({ id: d + 1, d, left, sell: false, limit: 600 });
const rows = [];
// One lot = 10 shares. Price ticks × lots give integer cents.
for (const [no, cap, expected] of [
  [0, 1, [1, 0, 1, 502, 502, 498]],
  [0, 10, [10, 0, 10, 513, 5130, 4870]],
  [9, 10, [10, 9, 1, 502, 9502, 498]],
  [10, 10, [10, 10, 0, 500, 10000, 0]],
]) {
  const m = initial().markets[0];
  m.cap = cap;
  const { b, a, k, p } = clear(m, no ? [buy(0, 10), buy(1, no)] : [buy(0, 10)]);
  const net = b * p + a * (1000 - p);
  const gap = Math.max(0, Math.max(b, a) * 1000 - net);
  assert.deepEqual([b, a, k, p, net, gap], expected);
  rows.push({ yes: 100, no: no * 10, cap: cap * 10, filledYes: b * 10,
    filledNo: a * 10, maker: k * 10, price: p / 1000, net: net / 100, gap: gap / 100 });
}
console.table(rows);
const m = initial().markets[0];
m.cap = 10;
assert.equal(clear(m, []).volume, 0);
assert.equal(price(m), 500);
m.x = 19;
assert.equal(makerQuote(m, 1), 549);
assert.equal(makerQuote(m, 2), null);
m.x = 20;
assert.equal(makerQuote(m, 1), null);
assert.ok(makerQuote(m, -1) > 0);
// An unrelated 70% reference would block this 50% book.
m.x = 0;
m.ref = 700;
assert.equal(makerQuote(m, 1), null);
console.log("PM-V3 baseline passed");
