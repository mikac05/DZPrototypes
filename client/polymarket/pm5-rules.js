// PM-V5 rules outside continuous matching: limits, order charge and refund, retro close, void, correction.
// Pure functions over the pm5-book state (integer micro-U). Shared by the back office and the team-page lab.
import { U, peakBuyFreeze, post, memberLeg, closed, quarantined, cancelOrders } from "./pm5-book.js";

export const DEFAULT_LIMITS = { maxOrderAmount: 500, maxOrderShares: 1000, maxPosition: 2000, maxOpenBuy: 1000, maxOpenOrders: 20, dailyBuyLimit: 2000 };
export const QUOTE_MS = 30000; // prototype value, the real lifetime is a technical setting

const sum = (a, f = (x) => x) => a.reduce((n, x) => n + f(x), 0);
const members = [0, 1, 2, 3];

// ---- Order charge (R1222.9). Charge the peak on submit, fills use it, refund what is no longer needed.
// hold = charged, captures = used by fills, kept = still in the resting order, released = refunded ----
export function freezeJournal(p, q, fills, resting, terms) {
  const hold = peakBuyFreeze(p, q, terms);
  const captures = fills.map((f) => ({ ref: f.ref, amount: f.p * 10000 * f.q + f.f }));
  const kept = resting * p * 10000;
  return { hold, captures, kept, released: hold - sum(captures, (c) => c.amount) - kept };
}

// ---- Fees: round the running total, then charge the difference (06.4) ----
export function feeSeries(fills, model, rate, unit) {
  let exact = 0, charged = 0;
  return fills.map(({ p, q }) => {
    const raw = U * (model === "fixed" ? (q * p * rate) / 100 : (q * rate * p * (100 - p)) / 10000);
    exact += raw;
    const total = Math.round(exact / unit + 1e-9) * unit;
    const now = total - charged;
    charged = total;
    return { raw, exact, charged: now, total };
  });
}

// ---- Limits (D3, 13.14, 13.15) ----
const dayOf = (s, t) => new Intl.DateTimeFormat("sv-SE", { timeZone: s.zone }).format(t);
export function boughtToday(s, u) {
  const day = dayOf(s, s.now);
  return sum(s.ms.flatMap((m) => m.fills), (f) => {
    if (dayOf(s, f.time) !== day) return 0;
    const l = memberLeg(f, u);
    return l && !l.sell ? l.principal : 0;
  });
}
export const openBuys = (s, u) =>
  s.ms.flatMap((m) => m.orders.filter((o) => o.u === u && !o.sell).map((o) => ({ m, o, amount: o.p * 10000 * o.q })))
    .sort((a, b) => a.o.n - b.o.n);

// Resting sells count too.
export function countCheck(s, u, limits) {
  const n = sum(s.ms, (m) => m.orders.filter((o) => o.u === u).length);
  return limits.maxOpenOrders && n + 1 > limits.maxOpenOrders ? { code: "OPEN_ORDER_LIMIT" } : null;
}
// Site limits, with the lower per-market overrides on amount and open buys.
export const siteLimits = (s) => ({ ...DEFAULT_LIMITS, ...(s.ops?.cfg?.limits || {}) });
export function orderCheck(s, m, u, d, sell, p, q, ioc) {
  const site = siteLimits(s);
  // The share cap covers sells as well, including ones that never rest.
  if (sell) return site.maxOrderShares && q > site.maxOrderShares ? { code: "ORDER_LIMIT" } : ioc ? null : countCheck(s, u, site);
  const own = s.ops?.cfg?.marketLimits?.[m.id] || {};
  return limitCheck(s, m, u, d, p, q, site, ioc) ||
    limitCheck(s, m, u, d, p, q, { maxOrderAmount: own.maxOrderAmount }, ioc) ||
    (!ioc && own.maxOpenBuy && sum(m.orders.filter((o) => o.u === u && !o.sell), (o) => o.p * 10000 * o.q) + p * 10000 * q > own.maxOpenBuy * U
      ? { code: "OPEN_BUY_LIMIT" } : null);
}
// A new buy counts at its limit. The holding cap counts resting buys too (R1222.6). IOC orders never rest.
export function limitCheck(s, m, u, d, p, q, limits, ioc = false) {
  const amount = p * 10000 * q, open = openBuys(s, u), reserved = sum(open, (x) => x.amount);
  if (limits.maxOrderAmount && amount > limits.maxOrderAmount * U) return { code: "ORDER_LIMIT" };
  if (limits.maxOrderShares && q > limits.maxOrderShares) return { code: "ORDER_LIMIT" };
  if (!ioc && limits.maxOpenBuy && reserved + amount > limits.maxOpenBuy * U) return { code: "OPEN_BUY_LIMIT" };
  const count = ioc ? null : countCheck(s, u, limits);
  if (count) return count;
  if (limits.dailyBuyLimit && boughtToday(s, u) + reserved + amount > limits.dailyBuyLimit * U) return { code: "DAILY_LIMIT" };
  if (limits.maxPosition) {
    const held = m.pos[u][d], waiting = sum(m.orders.filter((o) => o.u === u && !o.sell && o.d === d), (o) => o.q);
    if (held + waiting + q > limits.maxPosition) return { code: "HOLDING_LIMIT" };
  }
  return null;
}

// Lowered limits or a new site day: keep the oldest orders that fit, cancel the others whole. Positions stay.
export function enforceLimits(s, limits, perMarket = {}, why = "limit") {
  const cancelled = [];
  for (const u of members) {
    let used = 0, count = 0;
    const spent = boughtToday(s, u), marketUsed = {}, waiting = {};
    const orders = s.ms.flatMap((m) => m.orders.filter((o) => o.u === u).map((o) => ({ m, o, amount: o.sell ? 0 : o.p * 10000 * o.q })));
    for (const { m, o, amount } of orders.sort((a, b) => a.o.n - b.o.n)) {
      const own = perMarket[m.id] || {}, inMarket = marketUsed[m.id] || 0;
      const key = m.id + "-" + o.d, held = m.pos[u][o.d];
      const over = (limits.maxOrderShares && o.q > limits.maxOrderShares) || (o.sell ? limits.maxOpenOrders && count + 1 > limits.maxOpenOrders :
        (limits.maxPosition && held + (waiting[key] || 0) + o.q > limits.maxPosition) ||
        (limits.maxOrderAmount && amount > limits.maxOrderAmount * U) ||
        (limits.maxOpenBuy && used + amount > limits.maxOpenBuy * U) ||
        (limits.maxOpenOrders && count + 1 > limits.maxOpenOrders) ||
        (limits.dailyBuyLimit && spent + used + amount > limits.dailyBuyLimit * U) ||
        (own.maxOrderAmount && amount > own.maxOrderAmount * U) ||
        (own.maxOpenBuy && inMarket + amount > own.maxOpenBuy * U));
      if (over) {
        cancelOrders(s, m, (x) => x.n === o.n, why);
        cancelled.push({ u, market: m.id, n: o.n, amount });
      } else {
        used += amount;
        count += 1;
        marketUsed[m.id] = inMarket + amount;
        if (!o.sell) waiting[key] = (waiting[key] || 0) + o.q;
      }
    }
  }
  return cancelled;
}

// Older orders take the new site day's quota first (13.14).
export const newDay = (s, before) => dayOf(s, s.now) !== dayOf(s, before);

// ---- D2: fills at or after the earlier close, and what they fed into ----
export function retroTrace(m, newClose) {
  const fills = m.fills.filter((f) => f.time >= newClose).reverse();
  const links = [];
  fills.forEach((f, i) => {
    const got = [memberLeg(f, f.maker), memberLeg(f, f.taker)].map((l, n) => ({ ...l, u: n ? f.taker : f.maker }));
    for (const l of got.filter((x) => !x.sell)) {
      for (const later of fills.slice(i + 1)) for (const u of [later.maker, later.taker]) {
        const n = memberLeg(later, u);
        if (u === l.u && n.sell && n.x === l.x) links.push({ from: f.ref, to: later.ref, kind: "resale", u });
      }
    }
  });
  return { fills: fills.map((f) => f.ref), links };
}

// ---- Void before any payout (08A) and correction after payout started (08B, D5) ----
const feesPaid = (m, u) => sum(m.fills, (f) => (f.taker === u ? f.f : 0));
const feesReturned = (m, u) => (m.paid?.feeRefunds?.[u] || 0) + (m.adjust?.feeRefunds[u] || 0);
export const entitlement = (m, u, d) => (d === -1 ? ((m.pos[u][0] + m.pos[u][1]) * U) / 2 : m.pos[u][d] * U);
export const currentResult = (m) => (m.adjust ? m.adjust.d : m.paid ? m.paid.d : null);
// Anything that could change the money, including a newer official notice, makes a preview stale.
const stamp = (s, m, d, reserve = 0) => JSON.stringify([d, reserve, m.notice || null, m.source.revision, m.pos, m.pot, m.fills.length, m.paid, m.adjust || null, m.commissionSettled || null, s.fees]);

export function voidPlan(s, m) {
  const items = members.map((u) => ({ u, yes: m.pos[u][0], no: m.pos[u][1],
    principal: entitlement(m, u, -1), feeRefund: feesPaid(m, u) - feesReturned(m, u) }));
  return { items, principal: sum(items, (x) => x.principal), feeRefund: sum(items, (x) => x.feeRefund), stamp: stamp(s, m, -1) };
}
export function applyVoid(s, m, plan) {
  if (m.paid) throw Error("已開始派付，請改用改判更正");
  if (!closed(s, m)) throw Error("尚未截止，不能作廢結算");
  if (!Number.isFinite(m.source.officialEnd) || s.now < m.source.officialEnd) throw Error("還沒到官方開獎時刻，不能作廢入帳");
  if (m.source.voidAllowed !== true) throw Error("原約沒有允許作廢，不能執行");
  if (quarantined(s, m)) throw Error("成交還在隔離核對，不能作廢");
  if (plan.stamp !== stamp(s, m, -1)) throw Error("試算已過期，請重新預覽");
  if (plan.principal !== m.pot) throw Error("應派金額與履約款不符");
  const key = [s.site, m.id, "VOID"].join("-");
  for (const x of plan.items) {
    post(s, m, x.u, "派付", x.principal, key + "-P-" + x.u, { why: "void" });
    post(s, m, x.u, "退款", x.feeRefund, key + "-F-" + x.u, { why: "fee" });
  }
  s.fees -= plan.feeRefund;
  m.pot = 0;
  cancelOrders(s, m, () => true, "closed");
  m.paid = { id: "VOID", d: -1, void: true, at: s.now,
    amounts: plan.items.map((x) => x.principal), feeRefunds: plan.items.map((x) => x.feeRefund) };
}

// net principal already in each wallet = original credit + corrections credited - money actually returned
export function correctionPlan(s, m, d, reserve) {
  if (!m.paid) throw Error("尚未派付，不適用改判更正");
  if (![0, 1, -1].includes(d)) throw Error("結果無法對應選項");
  if (d === currentResult(m)) throw Error("結果與目前生效結果相同");
  if (m.paid.states?.includes("unknown")) throw Error("尚有入帳待查，先查清原單");
  const a = m.adjust;
  if (a?.cases.some((c) => c && c.manual && claimLeft(c))) throw Error("有協商或分期中的案件，轉人工處理");
  if (a?.cases.some((c) => c?.writtenOff)) throw Error("有已核銷的案件，轉人工處理");
  const items = members.map((u) => {
    const owed = entitlement(m, u, d);
    const net = (m.paid.amounts[u] || 0) + (a ? a.credits[u] - a.recovered[u] : 0);
    const diff = owed - net;
    return { u, owed, net, diff, credit: Math.max(diff, 0), claim: Math.max(-diff, 0),
      feeRefund: d === -1 ? feesPaid(m, u) - feesReturned(m, u) : 0 };
  });
  if (d === -1 && m.source.voidAllowed !== true) throw Error("原約沒有允許作廢，不能執行");
  if (items.some((x) => (x.diff || x.feeRefund) && m.commissionSettled?.[x.u])) throw Error("有會員的佣金已結算，轉人工處理");
  const credit = sum(items, (x) => x.credit), fromPot = Math.min(m.pot, credit), fromReserve = credit - fromPot;
  return { d, items, credit, fromPot, fromReserve, claim: sum(items, (x) => x.claim),
    feeRefund: sum(items, (x) => x.feeRefund), short: fromReserve > reserve, stamp: stamp(s, m, d, reserve) };
}
export function applyCorrection(s, m, plan, reserve) {
  if (plan.stamp !== stamp(s, m, plan.d, reserve)) throw Error("試算已過期，請重新預覽");
  if (plan.fromReserve > reserve) throw Error("更正預備款不足，整批暫停，請先補足");
  const zero = () => members.map(() => 0);
  const a = (m.adjust ??= { d: null, round: 0, credits: zero(), recovered: zero(), feeRefunds: zero(),
    fromReserve: 0, cases: members.map(() => null), history: [], rounds: [] });
  a.round += 1;
  a.rounds.push({ at: s.now, d: plan.d, credit: plan.credit, fromPot: plan.fromPot, fromReserve: plan.fromReserve });
  const key = [s.site, m.id, "ADJ" + a.round].join("-");
  for (const x of plan.items) {
    post(s, m, x.u, "補派", x.credit, key + "-P-" + x.u, { why: "correct" });
    post(s, m, x.u, "退款", x.feeRefund, key + "-F-" + x.u, { why: "fee" });
    a.credits[x.u] += x.credit;
    a.feeRefunds[x.u] += x.feeRefund;
    // One live claim per account. The previous one becomes history, never an extra debt.
    const old = a.cases[x.u];
    if (old) a.history.push({ ...old, closedBy: a.round });
    a.cases[x.u] = x.claim ? { round: a.round, u: x.u, amount: x.claim, recovered: 0, manual: false } : null;
  }
  s.fees -= plan.feeRefund;
  m.pot -= plan.fromPot;
  a.fromReserve += plan.fromReserve;
  a.d = plan.d;
  if (m.paid.states) m.paid.states = m.paid.states.map(() => "paid"); // the old batch can no longer be replayed
  return reserve - plan.fromReserve;
}
// ---- Claims (R1223.22). A person records every return and every write-off; nothing here runs by itself. ----
export const claimLeft = (c) => (c ? c.amount - c.recovered - (c.writtenOff || 0) : 0);
export const claimId = (s, m, u, d2) => [s.site, m.id, d2 ? "D2" : "ADJ" + m.adjust.cases[u].round, u].join("-");
function openClaim(m, u, d2) {
  if (!d2 && m.notice && m.notice.d !== currentResult(m)) throw Error("官方結果又有更正，先重算再處理追回");
  const c = (d2 ? m.d2 : m.adjust)?.cases[u];
  if (!claimLeft(c)) throw Error("找不到待追回的案件");
  return c;
}
// One wallet entry per return, tied to the case, the payouts it came from and the member's consent.
export function recover(s, m, u, amount, spendable, { basis, by } = {}, d2 = false) {
  const c = openClaim(m, u, d2);
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > claimLeft(c)) throw Error("超過待追回金額");
  if (amount > spendable) throw Error("會員可用餘額不足，不可產生負餘額");
  if (!basis?.trim()) throw Error("請填寫會員同意的依據");
  const origin = s.ledger.filter((e) => e.u === u && e.market === m.id && ["派付", "補派"].includes(e.type)).map((e) => e.ref);
  post(s, m, u, "追回", -amount, claimId(s, m, u, d2) + "-REC" + c.recovered, { why: "consent", caseId: claimId(s, m, u, d2), origin, basis: basis.trim(), by });
  c.recovered += amount;
  (d2 ? m.d2 : m.adjust).recovered[u] += amount;
  return amount;
}
// Closes what cannot be collected. The wallet and the reserve do not move; the tenant carries the loss.
export function writeOff(s, m, u, reason, d2 = false) {
  const c = openClaim(m, u, d2), left = claimLeft(c);
  if (!reason?.trim()) throw Error("請填寫核銷原因");
  c.writtenOff = left;
  c.closedReason = reason.trim();
  return left;
}

// ---- D2 invalid fills: people decide each amount, the market then pays by holdings as usual (R1223.15).
// Credits come from the tenant reserve. A claim is only listed, never debited. Fills and holdings stay. ----
export function d2Members(m, info) {
  const refs = new Set(info?.suspectFills || []);
  const ids = new Set(m.fills.filter((f) => refs.has(f.ref)).flatMap((f) => [f.maker, f.taker]));
  return [...ids].sort();
}
export function applyD2(s, m, info, items, reserve) {
  if (info?.status !== "adjusted" || m.d2) throw Error("這個案件目前不能結案");
  if (m.paid) throw Error("這場已派付，請改用改判更正");
  const want = d2Members(m, info);
  if (items.length !== want.length || want.some((u) => items.filter((x) => x.u === u).length !== 1)) throw Error("每位受影響會員都要有處理結果");
  if (items.some((x) => !Number.isSafeInteger(x.amount) || !x.note?.trim())) throw Error("請填每位會員的差額與處理說明，不需調整請填 0");
  const need = sum(items, (x) => Math.max(x.amount, 0));
  if (need > reserve) throw Error("更正預備款不足，請先補足再結案");
  const zero = () => members.map(() => 0);
  m.d2 = { at: s.now, credits: zero(), recovered: zero(), cases: members.map(() => null), items: structuredClone(items) };
  for (const x of items) {
    post(s, m, x.u, "補派", Math.max(x.amount, 0), [s.site, m.id, "D2", "P", x.u].join("-"), { why: "d2" });
    m.d2.credits[x.u] = Math.max(x.amount, 0);
    if (x.amount < 0) m.d2.cases[x.u] = { u: x.u, amount: -x.amount, recovered: 0 };
  }
  info.status = "completed";
  return reserve - need;
}
