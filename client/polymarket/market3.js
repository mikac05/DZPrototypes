// Synthetic sandbox. One lot = 10 shares. A price tick per lot is exactly one cent.
export const list = [
  [
    "央行本次會維持利率嗎？",
    "Will the policy rate stay unchanged?",
    "央行本次会维持利率吗？",
    "rates",
    500,
    "央行決議公報 • 與前次政策利率相同",
    "Policy bulletin • unchanged from last decision",
    "央行决议公报 • 与前次政策利率相同",
  ],
  [
    "晨光會拿下最佳影片嗎？",
    "Will Daybreak win Best Picture?",
    "晨光会拿下最佳影片吗？",
    "entertainment",
    600,
    "影展得獎名單 • 共同獲獎也算",
    "Festival winners • joint awards count",
    "影展获奖名单 • 共同获奖也算",
  ],
  [
    "首週下載量會達百萬嗎？",
    "One million downloads in week one?",
    "首周下载量会达百万吗？",
    "crypto",
    400,
    "發行商首週報告 • 含 100 萬",
    "Publisher week-one report • at least 1M",
    "发行商首周报告 • 含 100 万",
  ],
];
export const users = ["alpha", "beta", "crowd"];
export const wallet = () => ({
  cash: 100000,
  realized: 0,
  positions: list.map(() => [
    [0, 0],
    [0, 0],
  ]),
  picks: {},
});
export const reserveFor = base => Math.ceil(100000 * Math.log(1000 / Math.min(base, 1000 - base)));
export const initial = ({ maker = false } = {}) => ({
  version: 0,
  seq: 0,
  now: 0,
  auto: true,
  featured: 0,
  missions: true,
  accounts: Object.fromEntries(users.map((u) => [u, wallet()])),
  orders: [],
  log: [],
  cases: [],
  markets: list.map((l, i) => ({
    ref: l[4],
    base: l[4],
    id: i,
    phase: "open",
    deadline: (i + 1) * 3600,
    pause: (i + 1) * 3600 - 1800,
    restart: (i + 1) * 3600 - 1200,
    reserve: maker ? reserveFor(l[4]) : 0,
    x: 0,
    r: 0,
    history: [],
    reduce: false,
    round: 0,
    cap: maker ? 10 : 0,
    epoch: 1,
  })),
});
export const key = (site) => "ngss3.pm.self.v3.peer." + site;
export const load = (site) =>
  JSON.parse(localStorage.getItem(key(site)) || "null") || initial();
export const active = (s, i) =>
  s.orders.filter((o) => o.i === i && o.state === "live");
export const held = (s, u) =>
  s.orders.reduce(
    (n, o) =>
      n + (o.u === u && o.state === "live" && !o.sell ? o.left * o.limit : 0),
    0,
  );
export const free = (s, u) => s.accounts[u].cash - held(s, u);
export const sellable = (s, u, i, d) =>
  s.accounts[u].positions[i][d][0] -
  active(s, i).reduce(
    (n, o) => n + (o.u === u && o.sell && o.d === d ? o.left : 0),
    0,
  );
export const marginal = (m, k = 0) =>
  1000 / (1 + (1000 / m.base - 1) * Math.exp(-(m.x + k) * 0.01));
// x and k are lots (10 shares), b = 1,000 shares. Work on the YES axis.
export function price(m, k = 0) {
  if (!k) return Math.round(marginal(m));
  // A symmetric interval around the 50% origin has exact average 0.5.
  // Avoid a one-tick floating point bias before directional rounding.
  if (m.base === 500 && 2 * m.x + k === 0) return 500;
  const avg =
    Math.log1p((marginal(m) / 1000) * Math.expm1(k / 100)) / (k / 100);
  return (k > 0 ? Math.ceil : Math.floor)(1000 * avg);
}
export const reducing = (m) => m.reduce || Math.abs(m.x) >= 20;
export function makerQuote(m, k) {
  if (
    !k ||
    m.phase !== "open" ||
    m.peerOnly ||
    m.reopening ||
    Math.abs(k) > m.cap
  )
    return null;
  const x = m.x,
    next = x + k,
    p = price(m, k);
  if (
    Math.abs(next) > 50 ||
    p < 1 ||
    p > 999 ||
    Math.abs(p - m.ref) > 80 ||
    Math.abs(price(m) - m.ref) > 80 ||
    Math.abs(p - price(m)) > 30
  )
    return null;
  const delta = (Math.max(0, next) - Math.max(0, x)) * 1000 - k * p;
  if (reducing(m)) {
    if (x * next < 0 || delta >= 0) return null;
  } else if (Math.abs(next) > 20) return null;
  return p;
}
export function mode(m) {
  return !m.cap ? -1 : m.reduce ? 0 : m.cap;
}
function applyPolicy(s, m) {
  const v = m.nextMode;
  if (v == null) return;
  const from = mode(m);
  delete m.nextMode;
  m.reduce = v === 0;
  // -1 disables all supply. Zero remains the legacy reduce-only policy.
  m.cap = v === -1 ? 0 : v || 10;
  // A switch cannot release collateral backing existing inventory.
  m.reserve = m.cap || m.x || m.r < 0 ? reserveFor(m.base) : 0;
  m.epoch++;
  for (const o of active(s, m.id)) o.epoch = m.epoch;
  record(s, m.id, "cap", { from, v, epoch: m.epoch, round: m.round });
}
export const bid = (o) => Boolean(o.d) === o.sell;
const lim = (o) => (o.d ? 1000 - o.limit : o.limit);
function check(ok, code = "INVALID") {
  if (!ok) throw Error(code);
}
export function totals(s, i) {
  const m = s.markets[i],
    [y, n] = [0, 1].map((d) =>
      users.reduce((a, u) => a + s.accounts[u].positions[i][d][0] * 1000, 0),
    );
  return {
    y,
    n,
    worst: Math.max(y, n) - m.r,
    edge: m.r - [y, n, (y + n) / 2][m.result ?? 2],
  };
}
export function audit(s) {
  let total = 0,
    locked = 0;
  for (const u of users) {
    const a = s.accounts[u];
    total += a.cash;
    check(
      a.cash + a.positions.flat().reduce((n, p) => n + p[1], 0) ===
        100000 + a.realized,
      "BASIS",
    );
    check(Number.isSafeInteger(a.cash) && free(s, u) >= 0, "CASH");
    s.markets.forEach((m, i) =>
      [0, 1].forEach((d) => check(sellable(s, u, i, d) >= 0, "SHARES")),
    );
  }
  for (const m of s.markets) {
    const { y, n, worst } = totals(s, m.id);
    check(
      y - n === 1000 * m.x && Math.abs(m.x) <= 50 && worst <= m.reserve,
      "RESERVE",
    );
    if (m.phase !== "final") locked += m.reserve;
    total += m.r;
  }
  check(total === users.length * 100000 && locked <= 500000, "LEDGER");
  return true;
}
export function clear(m, orders) {
  const mark = price(m);
  let best = { k: 0, p: mark, b: 0, a: 0, volume: 0 };
  // Limit breakpoints and clamped center are sufficient for the peer interval.
  const quoting = !reducing(m) && !!(makerQuote(m, 1) || makerQuote(m, -1));
  const low = Math.max(1, m.ref - 80, quoting ? mark - 30 : 1);
  const high = Math.min(999, m.ref + 80, quoting ? mark + 30 : 999);
  const candidates = [
    ...new Set([Math.max(low, Math.min(high, mark)), ...orders.map(lim)]),
  ]
    .filter((p) => p >= low && p <= high)
    .map((p) => [0, p]);
  for (let k = -m.cap; k <= m.cap; k++) {
    const p = makerQuote(m, k);
    if (p != null) candidates.push([k, p]);
  }
  for (const [k, p] of candidates) {
    let B = 0,
      A = 0;
    for (const o of orders) {
      if (bid(o)) {
        if (lim(o) >= p) B += o.left;
      } else if (lim(o) <= p) A += o.left;
    }
    const b = Math.min(B, A + k),
      a = b - k;
    if (a < 0 || b < 0) continue;
    const volume = b + a;
    if (
      volume > best.volume ||
      (volume === best.volume &&
        (Math.abs(k) < Math.abs(best.k) ||
          (volume &&
            Math.abs(k) === Math.abs(best.k) &&
            (Math.abs(p - mark) < Math.abs(best.p - mark) ||
              (Math.abs(p - mark) === Math.abs(best.p - mark) &&
                (m.round % 2 ? p > best.p : p < best.p))))))
    )
      best = { k, p, b, a, volume };
  }
  const fills = {};
  for (const side of [true, false]) {
    let need = side ? best.b : best.a;
    const book = orders.filter(
      (o) => bid(o) === side && (side ? lim(o) >= best.p : lim(o) <= best.p),
    );
    const levels = [...new Set(book.map(lim))].sort((a, b) =>
      side ? b - a : a - b,
    );
    for (const l of levels) {
      if (!need) break;
      const group = book.filter((o) => lim(o) === l),
        sum = group.reduce((n, o) => n + o.left, 0),
        take = Math.min(need, sum);
      let rest = take;
      for (const o of group) {
        fills[o.id] = Math.floor((take * o.left) / sum);
        rest -= fills[o.id];
      }
      const ids = group.map((o) => o.u).sort();
      const rank = (o) => (ids.indexOf(o.u) + m.round) % group.length;
      group.sort(
        (a, b) =>
          ((take * b.left) % sum) - ((take * a.left) % sum) ||
          rank(a) - rank(b),
      );
      for (const o of group.slice(0, rest)) fills[o.id]++;
      need -= take;
    }
    check(!need);
  }
  return { ...best, fills };
}
function record(s, i, kind, data = {}) {
  s.log.unshift({ seq: ++s.seq, i, kind, time: s.now, ...data });
}
function changePhase(s, m, phase, reason) {
  for (const acc of Object.values(s.accounts)) {
    const drill = acc.drills?.[m.id];
    if (drill?.pending) Object.assign(drill, { pending: false, reason: phase });
  }
  delete m.nextMode;
  m.phase = phase;
  m.reason = reason;
  m.epoch++;
  delete m.due;
  delete m.resume;
  for (const o of active(s, m.id)) {
    o.state = "cancel";
    o.reason = reason;
    record(s, m.id, "cancel", {
      u: o.u,
      id: o.id,
      release: o.sell ? 0 : o.left * o.limit,
    });
  }
  record(s, m.id, phase, { reason });
}
export function submit(s, i, u, o) {
  const m = s.markets[i];
  check(
    m.phase === "open" && s.now < m.deadline && o.epoch === m.epoch,
    "STALE",
  );
  check(
    Number.isInteger(o.left) &&
      o.left >= 1 &&
      o.left <= 100 &&
      Number.isInteger(o.limit) &&
      o.limit >= 1 &&
      o.limit <= 999 &&
      [0, 1].includes(o.d) &&
      typeof o.sell === "boolean",
  );
  check(!active(s, i).some((t) => t.u === u), "DUP");
  if (o.sell) check(sellable(s, u, i, o.d) >= o.left, "SHARES");
  else check(o.limit * o.left <= free(s, u), "CASH");
  const id = s.seq + 1;
  s.orders.unshift({
    ...o,
    i,
    u,
    id,
    size: o.left,
    state: "live",
    spent: 0,
    fills: [],
    expiry: s.now + 300,
  });
  record(s, i, "live", { u, id, hold: o.sell ? 0 : o.limit * o.left });
  if (active(s, i).length === 1 && !m.due) m.due = Date.now() + 3000;
}
export function batch(s, i) {
  const m = s.markets[i],
    orders = active(s, i);
  check(m.phase === "open" && orders.length, "STALE");
  const { k, p, volume, fills } = clear(m, orders);
  if (volume && Math.abs(p - m.ref) > 80) {
    changePhase(s, m, "halt", "risk");
    return;
  }
  m.round++;
  m.x += k;
  m.reopening = false;
  for (const o of orders) {
    const q = fills[o.id] || 0,
      unit = o.d ? 1000 - p : p;
    if (q) {
      check(o.sell ? unit >= o.limit : unit <= o.limit);
      const a = s.accounts[o.u],
        pos = a.positions[i][o.d],
        value = unit * q * (o.sell ? -1 : 1);
      const cost = o.sell ? Math.round((pos[1] * q) / pos[0]) : 0;
      if (o.sell) a.realized += -value - cost;
      pos[1] += o.sell ? -cost : value;
      pos[0] += o.sell ? -q : q;
      a.cash -= value;
      m.r += value;
      o.left -= q;
      o.spent += value;
      o.fills.push({ round: m.round, q, unit, cost, time: s.now });
      if (o.sell)
        (a.exits ??= []).unshift({
          i,
          d: o.d,
          q,
          cost,
          net: -value,
          round: m.round,
          id: o.id,
        });
      record(s, i, "fill", {
        u: o.u,
        id: o.id,
        delta: -value,
        unit,
        q,
        balance: a.cash,
      });
    }
    o.reason = !o.left
      ? null
      : volume && (bid(o) ? lim(o) < p : lim(o) > p)
        ? "missLimit"
        : "thin";
    if (!o.left) o.state = "filled";
    else if (!o.keep || o.expiry <= s.now) {
      o.state = "expired";
      record(s, i, "expired", {
        u: o.u,
        id: o.id,
        release: o.sell ? 0 : o.left * o.limit,
      });
    }
  }
  if (volume) m.history.push({ p, k, volume, round: m.round, time: s.now });
  if (volume)
    for (const acc of Object.values(s.accounts)) {
      const alert = acc.alerts?.[i];
      if (alert && !alert.hit && (alert.d ? 1000 - p : p) >= alert.limit)
        alert.hit = m.round;
    }
  m.due = Date.now() + 3000;
  if (!active(s, i).length) delete s.markets[i].due;
}
export function tick(s, seconds) {
  s.now += seconds;
  for (const m of s.markets) {
    if (["open", "halt", "break"].includes(m.phase) && s.now >= m.deadline)
      changePhase(s, m, "closed", "deadline");
    else if (m.phase === "break" && s.now >= m.restart)
      changePhase(s, m, "open", "session");
    else if (m.phase === "open" && m.restart && s.now >= m.pause && s.now < m.restart)
      changePhase(s, m, "break", "session");
    else if (m.phase === "open" && m.restart && s.now - seconds < m.pause && s.now >= m.restart) {
      changePhase(s, m, "break", "session");
      changePhase(s, m, "open", "session");
    }
    for (const o of active(s, m.id))
      if (o.expiry <= s.now) {
        o.state = "expired";
        record(s, m.id, "expired", {
          u: o.u,
          id: o.id,
          release: o.sell ? 0 : o.left * o.limit,
        });
      }
  }
}
// Shadow exits consume no inventory and never examine unsealed orders.
export function pendingDrills(s, i) {
  return Object.values(s.accounts)
    .map((a) => a.drills?.[i])
    .filter((x) => x?.pending);
}
function finishPractice(s, m, used, reopening) {
  for (const x of pendingDrills(s, m.id)) {
    const r = clear({ ...m, cap: Math.max(0, m.cap - used), reopening }, [
      { id: 0, u: "demo", sell: true, d: x.d, left: 10, limit: x.limit },
    ]);
    x.pending = false;
    x.time = s.now;
    x.round = m.round;
    x.q = Math.abs(r.p - m.ref) > 80 ? 0 : r.volume;
    x.net = x.q * (x.d ? 1000 - r.p : r.p);
    x.reason = x.q ? "fill" : "expired";
  }
}
function cancel(s, i, u, v) {
  const o = active(s, i).find((o) => o.u === u && o.id === v);
  check(o, "STALE");
  o.state = "cancel";
  delete o.reason;
  if (!active(s, i).length) delete s.markets[i].due;
  record(s, i, "cancel", { id: v, u, release: o.sell ? 0 : o.left * o.limit });
}
export function action(s, i, u, cmd, v) {
  const m = s.markets[i],
    a = s.accounts[u];
  switch (cmd) {
    case "place":
      submit(s, i, u, v);
      break;
    case "merge": {
      check(
        m.phase === "open" && s.now < m.deadline && m.epoch === v.epoch,
        "STALE",
      );
      const q = v.q;
      check(
        Number.isSafeInteger(q) &&
          q > 0 &&
          [0, 1].every((d) => sellable(s, u, i, d) >= q),
        "SHARES",
      );
      const now = Date.now();
      check(now >= (a.mergeAfter?.[i] ?? 0), "COOL");
      (a.mergeAfter ??= {})[i] = now + 3000;
      let cost = 0;
      for (const pos of a.positions[i]) {
        const part = Math.round((pos[1] * q) / pos[0]);
        cost += part;
        pos[1] -= part;
        pos[0] -= q;
      }
      const delta = q * 1000;
      a.cash += delta;
      a.realized += delta - cost;
      m.r -= delta;
      record(s, i, cmd, { u, q, cost, delta, balance: a.cash });
      break;
    }
    case "replace": {
      const old = active(s, i).find((o) => o.id === v.id && o.u === u);
      check(
        old &&
          old.left === v.left &&
          old.epoch === v.epoch &&
          old.expiry > s.now,
        "STALE",
      );
      const draft = structuredClone(s);
      cancel(draft, i, u, old.id);
      submit(draft, i, u, {
        left: old.left,
        d: old.d,
        sell: old.sell,
        keep: old.keep,
        epoch: v.epoch,
        limit: v.limit,
      });
      draft.orders[0].expiry = old.expiry;
      draft.markets[i].due = m.due;
      draft.orders[0].replaces = old.id;
      Object.assign(s, draft);
      break;
    }
    case "alert":
    case "practice": {
      check(
        m.phase === "open" &&
          s.now < m.deadline &&
          [0, 1].includes(v.d) &&
          Number.isInteger(v.limit) &&
          v.limit > 0 &&
          v.limit < 1000,
      );
      if (cmd === "alert") (a.alerts ??= {})[i] = { d: v.d, limit: v.limit };
      else {
        check(s.missions && a.picks[i] != null && !a.drills?.[i], "DUP");
        check(v.d === Number(a.picks[i] < 50));
        (a.drills ??= {})[i] = {
          d: v.d,
          limit: v.limit,
          pending: !v.hold,
          reason: v.hold ? "hold" : "live",
          q: 0,
          net: 0,
          due: Date.now() + 3000,
        };
      }
      break;
    }
    case "crowd":
      submit(s, i, "crowd", {
        left: 100,
        d: v,
        sell: false,
        limit: 999,
        keep: false,
        epoch: m.epoch,
      });
      break;
    case "batch": {
      const real = active(s, i).length,
        before = m.x,
        reopening = m.reopening;
      if (real || !pendingDrills(s, i).length) tick(s, 3);
      if (active(s, i).length) batch(s, i);
      if (m.phase === "open")
        finishPractice(s, m, Math.abs(m.x - before), reopening);
      break;
    }
    case "cancel":
      cancel(s, i, u, v);
      break;
    case "pick":
      check(
        s.missions &&
          m.phase === "open" &&
          a.picks[i] == null &&
          Number.isInteger(v) &&
          v >= 0 &&
          v <= 100,
      );
      a.picks[i] = v;
      record(s, i, cmd, { u });
      break;
    case "halt":
    case "delay":
    case "jump":
    case "leak":
      check(m.phase === "open");
      if (cmd === "jump") {
        m.ref = Math.min(999, m.base + 100);
        m.peerOnly = true;
      }
      changePhase(s, m, "halt", cmd);
      break;
    case "health":
      check(m.phase === "halt" && m.reason !== "leak");
      if (!m.peerOnly) m.ref = m.base;
      m.resume = s.now + 60;
      record(s, i, cmd);
      break;
    case "resume":
      check(m.phase === "halt" && s.now >= m.resume && !(s.now >= m.pause && s.now < m.restart));

      m.reopening = true;
      changePhase(s, m, "open", "resume");
      break;
    case "close":
      check(["open", "halt", "break"].includes(m.phase));
      changePhase(s, m, "closed", "close");
      break;
    case "propose":
      check(m.phase === "closed" && [0, 1, 2].includes(v));
      m.proposal = v;
      m.phase = "review";
      record(s, i, cmd, { v });
      break;
    case "approve":
      check(m.phase === "review");
      m.phase = "pending";
      m.until = s.now + 86400;
      record(s, i, cmd, { v: m.proposal });
      break;
    case "appeal":
      check(m.phase === "pending" && s.now < m.until);
      m.phase = "dispute";
      s.cases.unshift({ i, u, type: cmd });
      record(s, i, cmd, { u });
      break;
    case "uphold":
      check(m.phase === "dispute");
      m.phase = "pending";
      record(s, i, cmd);
      break;
    case "return":
      check(["review", "dispute"].includes(m.phase));
      m.phase = "closed";
      delete m.proposal;
      record(s, i, cmd);
      break;
    case "settle": {
      check(m.phase === "pending" && s.now >= m.until, "STALE");
      m.result = m.proposal;
      for (const user of users) {
        const acc = s.accounts[user],
          pos = acc.positions[i],
          amount =
            pos[0][0] * [1000, 0, 500][m.result] +
            pos[1][0] * [0, 1000, 500][m.result];
        acc.realized += amount - pos[0][1] - pos[1][1];
        acc.cash += amount;
        m.r -= amount;
        if (pos[0][0] + pos[1][0])
          record(s, i, "payout", {
            u: user,
            delta: amount,
            balance: acc.cash,
            shares: pos.map(([q]) => q * 10),
          });
        acc.positions[i] = [
          [0, 0],
          [0, 0],
        ];
      }
      m.x = 0;
      changePhase(s, m, "final", "settle");
      break;
    }
    case "session":
      check((m.phase === "open" && s.now < m.pause) || m.phase === "break");
      tick(s, (m.phase === "break" ? m.restart : m.pause) - s.now);
      break;
    case "advance":
      check([60, 3600, 86400].includes(v));
      tick(s, v);
      break;
    case "featured":
      s.featured = i;
      record(s, i, cmd);
      break;
    case "missions":
    case "auto":
      s[cmd] = !s[cmd];
      record(s, i, cmd);
      break;
    case "case":
      s.cases.unshift({ i, u, type: "case" });
      record(s, i, cmd, { u });
      break;
    case "resolve":
      check(s.cases[v]?.type === "case");
      s.cases[v].done = true;
      record(s, i, cmd);
      break;
    case "cap":
      check([-1, 0, 1, 5, 10].includes(v) && m.phase === "open" && !m.peerOnly);
      m.nextMode = v;
      if (active(s, i).length)
        record(s, i, "scheduled", { v, from: mode(m), round: m.round });
      break;
    default:
      throw Error("INVALID");
  }
  // A real batch keeps its policy through practice settlement. A cancelled or
  // expired last order releases the queued setting without requiring a trade.
  for (const market of s.markets)
    if (
      market.nextMode != null &&
      ((cmd === "batch" && market.id === i) || !active(s, market.id).length)
    )
      applyPolicy(s, market);
  audit(s);
}
export async function save(site, version, mutate) {
  if (!navigator.locks) throw Error("LOCK");
  return navigator.locks.request(key(site), () => {
    let s = load(site);
    if (s.version !== version) throw Error("STALE");
    s = mutate(s) || s;
    audit(s);
    s.version = version + 1;
    localStorage.setItem(key(site), JSON.stringify(s));
    return s;
  });
}
