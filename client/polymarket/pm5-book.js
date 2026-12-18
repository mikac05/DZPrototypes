// Synthetic accounts, integer micro-U, prices in cents. No remote calls.
export const U = 1000000,
  fee = (p, q) => 4 * p * (100 - p) * q;
export const catalog = [
  [
    "體育",
    "足球",
    "港灣盃決賽",
    "藍隊會贏得冠軍嗎？",
    "Will Blue win the cup?",
    "2027-01-01T22:00:00+08:00",
    0,
  ],
  [
    "體育",
    "足球",
    "港灣盃決賽",
    "全場會有至少三球嗎？",
    "At least three goals?",
    "2027-01-01T22:00:00+08:00",
    1,
  ],
  [
    "娛樂",
    "電影",
    "城市影展",
    "晨光會拿下最佳影片嗎？",
    "Will Daybreak win Best Picture?",
    "2027-01-02T00:30:00+08:00",
    1,
  ],
  [
    "科技",
    "應用",
    "年度榜單",
    "首週下載量會達百萬嗎？",
    "One million downloads in week one?",
    "2027-01-04T01:00:00Z",
    0,
  ],
  [
    "體育",
    "足球",
    "春季聯賽",
    "開幕戰會平手嗎？",
    "Opening game draw?",
    null,
    0,
  ],
  [
    "娛樂",
    "音樂",
    "年度單曲",
    "新歌會登頂嗎？",
    "Will the new single rank first?",
    "2027-01-04T15:00:00Z",
    1,
  ],
  [
    "體育",
    "足球",
    "冬季盃",
    "白隊會晉級嗎？",
    "Will White advance?",
    "2027-01-03T18:00:00+09:00",
    0,
  ],
].map(([group, sub, event, title, en, endDate, w], i) => ({
  eventId: i < 2 ? "cup" : "event-" + i,
  group,
  sub,
  event,
  title,
  en,
  endDate,
  options: ["YES", "NO"].map((outcome, d) => ({
    outcome,
    id: i + "-" + (i === 5 ? 0 : d),
  })),
  result: i + "-" + w,
  special: i === 6,
}));
export function block(c) {
  if (!c.endDate) return "缺結束時間";
  if (
    !/(Z|[+-]\d\d:\d\d)$/.test(c.endDate) ||
    !Number.isFinite(Date.parse(c.endDate))
  )
    return "時間格式待查";
  if (c.special) return "特殊事件另傳";
  if (
    c.options.length !== 2 ||
    new Set(c.options.map((x) => x.id)).size !== 2 ||
    c.options.some((x) => !x.id || !x.outcome)
  )
    return "選項待核對";
  return "";
}
export const now0 = Date.parse("2027-01-01T12:00:00Z");
export function initial(site = "A") {
  const s = {
    site,
    now: now0,
    zone: site === "A" ? "Asia/Taipei" : "America/New_York",
    seq: 0,
    cash: [1000 * U, 1000 * U, 1000 * U, 1000 * U],
    ledger: [],
    fees: 0,
    log: [],
    ms: catalog.map((c, i) => ({
      id: i,
      optionMap: structuredClone(c.options),
      question: c.title,
      on: !block(c) && (site === "A" ? i < 3 : i === 3),
      pos: Array.from({ length: 4 }, () => [0, 0]),
      pot: 0,
      orders: [],
      fills: [],
      stock: 0,
      net: 0,
      paid: null,
      sync: 0,
    })),
  };
  if (site === "A") {
    // A separate demo participant provides real, cancellable depth.
    order(s, 0, 2, 1, false, 40, 100);
    order(s, 0, 2, 0, false, 55, 80);
    order(s, 1, 2, 0, false, 63, 50);
    order(s, 1, 2, 1, false, 32, 90);
  }
  return s;
}
export const closed = (s, m) => s.now >= Date.parse(s.ops?.markets?.[m.id]?.tradeCloseOverride || catalog[m.id].endDate);
export const available = (s, u) =>
  s.cash[u] -
  s.ms
    .flatMap((m) => m.orders)
    .reduce((v, o) => v + (o.u === u && !o.sell ? o.p * 10000 * o.q : 0), 0);
export const free = (m, u, d) =>
  m.pos[u][d] -
  m.orders.reduce(
    (v, o) => v + (o.u === u && o.sell && o.d === d ? o.q : 0),
    0,
  );
export function depth(m, u, d, sell) {
  return m.orders
    .filter(
      (o) =>
        o.u !== u && o.q && (!m.transferOnly || o.d === d) && (o.d === d ? o.sell !== sell : !o.sell && !sell),
    )
    .map((o) => ({ o, p: o.d === d ? o.p : 100 - o.p }))
    .sort((a, b) => (sell ? b.p - a.p : a.p - b.p) || a.o.n - b.o.n);
}
export function post(s, m, u, type, delta, ref) {
  if (!delta) return;
  const before = s.cash[u];
  s.cash[u] += delta;
  s.ledger.unshift({ u, type, delta, before, after:s.cash[u], ref, time:s.now, market:m.id });
}
function validMap(m,c) {
  return m.question === c.title && m.optionMap.every(x =>
    c.options.some(o => o.id === x.id && o.outcome === x.outcome));
}
function transfer(s, m, o, q, p, cost, ref) {
  const sign = o.sell ? -1 : 1;
  m.pos[o.u][o.d] += q * sign;
  post(s,m,o.u,o.sell ? "賣出" : "買入",-sign * p * q * 10000,ref);
  post(s,m,o.u,"手續費",-cost,ref);
  o.q -= q;
}
export function order(s, i, u, d, sell, p, q, ioc = false) {
  const m = s.ms[i];
  if (
    !m.on || m.paused || !validMap(m,catalog[i]) ||
    closed(s, m) ||
    block(catalog[i]) ||
    ![0, 1, 2, 3].includes(u) ||
    ![0, 1].includes(d) ||
    ![q, p].every(Number.isInteger) ||
    q < 1 ||
    q > 10000 ||
    p < 1 ||
    p > 99
  )
    throw Error("invalid");
  if (sell ? free(m, u, d) < q : available(s, u) < q * 10000 * p)
    throw Error("balance");
  if (!sell) {
    let remain = q,
      required = 0;
    for (const { o, p: v } of depth(m, u, d, false)) {
      if (!remain || v > p) break;
      const n = Math.min(remain, o.q);
      required += n * v * 10000 + fee(v, n);
      remain -= n;
    }
    if (required + (ioc ? 0 : remain * p * 10000) > available(s, u))
      throw Error("balance");
  }
  const a = { n: ++s.seq, u, d, sell, p, q },
    r = { q: 0, cost: 0, fees: 0, left: 0 };
  for (const { o, p: v } of depth(m, u, d, sell)) {
    if (!a.q || (sell ? v < p : v > p)) break;
    const n = Math.min(o.q, a.q),
      f = fee(v, n);
    if (o.d !== d) m.pot += n * U;
    const ref = "F" + a.n + "-" + o.n;
    transfer(s, m, o, n, o.p, 0,ref);
    transfer(s, m, a, n, v, f,ref);
    s.fees += f;
    r.q += n;
    r.cost += n * v * 10000;
    r.fees += f;
    m.fills.unshift({
      ref, makerOrder:o.n,
      maker: o.u,
      makerSide: o.d,
      makerSell: o.sell,
      taker: u,
      d,
      sell,
      p: v,
      q: n,
      f,
      seq: a.n,
      time: s.now,
    });
  }
  m.orders = m.orders.filter((o) => o.q);
  if (a.q && !ioc && !(m.transferOnly && !sell)) {
    m.orders.push(a);
    r.left = a.q;
  }
  return r;
}
export function merge(s, m, u, q) {
  if (
    !Number.isInteger(q) ||
    q <= 0 ||
    q > Math.min(...[0, 1].map((d) => free(m, u, d, q))) ||
    closed(s, m)
  )
    throw Error("balance");
  m.merged ??= [0, 0, 0, 0];
  m.merged[u] += q;
  m.pos[u] = m.pos[u].map((x) => x - q);
  m.pot -= q * U;
  post(s,m,u,"合併",q*U,"P"+m.id);
}
export function publish(s, i, on, budget = 0) {
  const m = s.ms[i];
  if (
    block(catalog[i]) ||
    closed(s, m) ||
    (!on && (m.pot || m.orders.length)) ||
    ![0, 10, 50].includes(budget)
  )
    throw Error("blocked");
  if (on && !m.on && budget) {
    if (m.fills.length || available(s, 3) < budget * U) throw Error("blocked");
    m.stock = budget;
    m.pos[3] = [budget, budget];
    m.pot += budget * U;
    s.cash[3] -= budget * U;
  }
  m.on = on;
}
// Optional inventory. Precommit before listing. Execute only against existing bids.
// Demo risk gate: at least 50 cents net per side. Never publish tenant quotes.
export function supply(s, m) {
  if (!m.stock || closed(s, m)) return;
  for (const d of [0, 1]) {
    const q = free(m, 3, d);
    if (q) {
      const r = order(s, m.id, 3, d, true, 51, q, true);
      m.net += r.cost - r.fees;
    }
  }
}
export function advance(s, time) {
  if (time < s.now || !Number.isFinite(time)) throw Error("time");
  s.now = time;
  for (const m of s.ms) if (closed(s, m)) m.orders = [];
}
export function settle(s, m, id) {
  if (s.now < Date.parse(s.ops?.markets?.[m.id]?.officialEndOverride || catalog[m.id].endDate) || !closed(s, m) || !m.on || block(catalog[m.id])) throw Error("blocked");
  if (!id) return false;
  if (m.paid) {
    if (m.paid.id !== id) throw Error("conflict");
    return false;
  }
  if (!validMap(m,catalog[m.id])) throw Error("conflict");
  const d = m.optionMap.findIndex((o) => o.id === id);
  if (d < 0) throw Error("conflict");
  const amounts = m.pos.map((pos) => pos[d] * U);
  if (amounts.reduce((a, b) => a + b, 0) !== m.pot) throw Error("audit");
  amounts.forEach((v,u) => post(s,m,u,"結算",v,"P"+m.id));
  m.pot = 0;
  m.paid = { id, d, amounts };
  return true;
}
export function audit(s) {
  return (
    s.cash.every((v, u) => available(s, u) >= 0) &&
    s.ms.every(
      (m) =>
        m.pos.every((pos, u) => pos.every((_, d) => free(m, u, d) >= 0)) &&
        [0, 1].every(
          (d) => m.paid || m.pos.reduce((a, x) => a + x[d] * U, 0) === m.pot,
        ),
    ) &&
    s.cash.reduce((a, v) => a + v, s.fees) +
      s.ms.reduce((a, m) => a + m.pot, 0) ===
      4000 * U
  );
}
