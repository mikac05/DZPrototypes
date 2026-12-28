// PM-V5 rules outside continuous matching: limits, order charge and refund, cases.
// Pure functions over the pm5-book state (integer micro-U). Shared by the back office and the team-page lab.
import { U, amountOf, orderCharge, siteUnit, exactFee, to8, toWallet, peakBuyFreeze, post, memberLeg, closed, openCase, settle, cancelOrders } from "./pm5-book.js";

export const DEFAULT_LIMITS = { maxOrderAmount: 500, maxOrderShares: 1000, maxPosition: 2000, maxOpenBuy: 1000, maxOpenOrders: 20, dailyBuyLimit: 2000 };
// The defaults assume 1 per share. A site with a larger face value scales the money limits, not the share limits.
export const defaultLimits = (face) => ({ ...DEFAULT_LIMITS, maxOrderAmount: DEFAULT_LIMITS.maxOrderAmount * face, maxOpenBuy: DEFAULT_LIMITS.maxOpenBuy * face, dailyBuyLimit: DEFAULT_LIMITS.dailyBuyLimit * face });
export const QUOTE_MS = 30000; // prototype value, the real lifetime is a technical setting

const sum = (a, f = (x) => x) => a.reduce((n, x) => n + f(x), 0);
const members = [0, 1, 2, 3];

// ---- Order charge (R1222.9). Charge the peak on submit, fills use it, refund what is no longer needed.
// hold = charged, captures = used by fills, kept = still in the resting order, released = refunded ----
export function freezeJournal(p, q, fills, resting, terms) {
  const hold = peakBuyFreeze(p, q, terms);
  const captures = fills.map((f) => ({ ref: f.ref, amount: amountOf(f.p, f.q, terms) + f.f }));
  const kept = amountOf(p, resting, terms);
  return { hold, captures, kept, released: hold - sum(captures, (c) => c.amount) - kept };
}

// ---- Fees: round the running total, then charge the difference (06.4) ----
export function feeSeries(fills, model, rate, face = 1) {
  let exact = 0, charged = 0;
  return fills.map(({ p, q }) => {
    const raw = exactFee(p, q, { model, k: rate, r: rate, face });
    exact = to8(exact + raw);
    const total = toWallet(exact);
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
  s.ms.flatMap((m) => m.orders.filter((o) => o.u === u && !o.sell).map((o) => ({ m, o, amount: orderCharge(o) })))
    .sort((a, b) => a.o.n - b.o.n);

// Resting sells count too.
export function countCheck(s, u, limits) {
  const n = sum(s.ms, (m) => m.orders.filter((o) => o.u === u).length);
  return limits.maxOpenOrders && n + 1 > limits.maxOpenOrders ? { code: "OPEN_ORDER_LIMIT" } : null;
}
// Site limits, with the lower per-market overrides on amount and open buys.
export const siteLimits = (s) => ({ ...defaultLimits(siteUnit(s).face), ...(s.ops?.cfg?.limits || {}) });
export function orderCheck(s, m, u, d, sell, p, q, ioc) {
  const site = siteLimits(s);
  // The share cap covers sells as well, including ones that never rest.
  if (sell) return site.maxOrderShares && q > site.maxOrderShares ? { code: "ORDER_LIMIT" } : ioc ? null : countCheck(s, u, site);
  const own = s.ops?.cfg?.marketLimits?.[m.id] || {};
  return limitCheck(s, m, u, d, p, q, site, ioc) ||
    limitCheck(s, m, u, d, p, q, { maxOrderAmount: own.maxOrderAmount }, ioc) ||
    (!ioc && own.maxOpenBuy && sum(m.orders.filter((o) => o.u === u && !o.sell), orderCharge) + amountOf(p, q, m) > own.maxOpenBuy * U
      ? { code: "OPEN_BUY_LIMIT" } : null);
}
// A new buy counts at its limit. The holding cap counts resting buys too (R1222.6). IOC orders never rest.
export function limitCheck(s, m, u, d, p, q, limits, ioc = false) {
  const amount = amountOf(p, q, m), open = openBuys(s, u), reserved = sum(open, (x) => x.amount);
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
    const orders = s.ms.flatMap((m) => m.orders.filter((o) => o.u === u).map((o) => ({ m, o, amount: orderCharge(o) })));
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

// ---- Cases. The system only stops the market, holds unpaid money and opens a case. People do the rest,
// and every step is one line in the case log. One open case per market; later notices join it. ----
export const CASE_KIND = { result: "官方結果異動", close: "截止提前", question: "題意變更", manual: "人工開案" };
const zero = () => members.map(() => 0);
const needReason = (who) => { if (!who?.reason?.trim()) throw Error("請填寫原因與依據"); };
const needCase = (s, m) => { const c = openCase(s, m); if (!c) throw Error("案件已結案或不存在，請重新整理"); return c; };
const write = (s, c, act, text, who, extra = {}) => c.log.push({ at: s.now, by: who?.by || "系統", act, text, ...(who?.reason && { reason: who.reason.trim() }), ...extra });

// Which provider changes open a case by themselves. Null means the normal flow absorbs the change.
// was: the last official result received, if any. result: 0, 1, -1 for a void, null when it matches no option.
export function autoCase(m, { was, result, newClose, question }) {
  if (result !== undefined) return result === null || (result !== was && (result === -1 || was != null)) ? "result" : null;
  if (newClose) return m.fills.some((f) => f.time >= newClose) ? "close" : null;
  return question && m.fills.length ? "question" : null;
}
// text is the changed field, old value and new value. results are official outcomes, never typed by staff.
export function raiseCase(s, m, kind, text, { results = [], newClose, ref, who } = {}) {
  let c = openCase(s, m);
  if (!c) {
    const cases = (s.cases ??= []);
    cases.unshift(c = { id: `${s.site}-C${String(cases.length + 1).padStart(3, "0")}`, market: m.id, kind, openedAt: s.now, hold: false, results: [], log: [] });
  }
  c.hold = !m.paid || m.pot > 0;
  for (const d of results) if (c.results.at(-1)?.d !== d) c.results.push({ d, at: s.now });
  if (newClose) c.newClose = Math.min(newClose, c.newClose ?? newClose);
  if (kind === "question") m.questionChanged = true;
  if (!m.paid && !closed(s, m)) { cancelOrders(s, m, () => true, "source"); m.hold = m.paused = true; }
  write(s, c, kind === "manual" ? "open" : "notice", text, who, ref && { ref });
  return c;
}
export function noteCase(s, m, who) { needReason(who); write(s, needCase(s, m), "note", "", who); }
export function releaseCase(s, m, who) {
  const c = needCase(s, m);
  needReason(who);
  if (!c.hold) throw Error("案件已解除隔離");
  if (!m.paid && c.results.length) throw Error("已收到官方結果異動，請採用其中一個官方結果");
  c.hold = false;
  write(s, c, "release", m.paid ? "維持原結果，恢復派付" : "解除隔離，照原流程結算", who);
}
export function closeCase(s, m, who) {
  const c = needCase(s, m);
  needReason(who);
  if (c.hold) throw Error("請先解除隔離或採用官方結果，再結案");
  c.closedAt = s.now;
  write(s, c, "close", "", who);
}
export const heldFill = (s, m, f) => { const at = openCase(s, m)?.newClose; return !!at && f.time >= at; };

// ---- Official results: adopt a received one, then settle what is left by hand ----
const feesPaid = (m, u) => sum(m.fills, (f) => (f.taker === u ? f.f : 0));
export const entitlement = (m, u, d) => (d === -1 ? amountOf(50, m.pos[u][0] + m.pos[u][1], m) : amountOf(100, m.pos[u][d], m));
export const currentResult = (m) => (m.final ? m.final.d : m.paid ? m.paid.d : null);
export const credited = (m, u) => (m.paid?.amounts[u] || 0) + (m.adjust ? m.adjust.credits[u] - m.adjust.recovered[u] : 0);
// Reference only, and only after a paid result changed: what the member should have, less what arrived.
export const reference = (m, u) => (m.final ? entitlement(m, u, m.final.d) - credited(m, u) : null);

// Unpaid: the normal settlement, or 0.5 a share with fees back for a void.
// Paid: the result changes and the old batch ends. Its unpaid money moves to the tenant reserve; wallets wait for adjust().
export function adoptResult(s, m, d, reserve, who) {
  const c = needCase(s, m);
  needReason(who);
  if (!c.results.some((r) => r.d === d)) throw Error("只能採用已收到的官方結果");
  if (!closed(s, m) || !Number.isFinite(m.source.officialEnd) || s.now < m.source.officialEnd) throw Error("還沒到官方開獎時刻，不能結算");
  if (!m.source.fresh) throw Error("來源更新中斷，請先重查來源");
  if (d === -1 && m.source.voidAllowed !== true) throw Error("原約沒有允許作廢，不能執行");
  if (m.paid?.states?.includes("unknown")) throw Error("尚有入帳待查，先查清原單");
  if (d === currentResult(m)) throw Error("結果與目前生效結果相同");
  c.hold = false;
  if (!m.paid && d >= 0) settle(s, m, m.optionMap.find((o) => o.outcome === ["YES", "NO"][d]).id);
  else {
    const key = [s.site, m.id, "VOID"].join("-");
    if (m.paid) {
      if (m.pot) m.toReserve = { at: s.now, amount: m.pot };
      reserve += m.pot;
      m.final = { d, at: s.now };
      if (m.paid.states) m.paid.states = m.paid.states.map(() => "paid"); // the old batch can no longer be replayed
    } else {
      const amounts = members.map((u) => entitlement(m, u, -1));
      if (sum(amounts) !== m.pot) throw Error("應派金額與履約款不符");
      amounts.forEach((v, u) => post(s, m, u, "派付", v, key + "-P-" + u, { why: "void" }));
      m.paid = { id: "VOID", d: -1, void: true, at: s.now, amounts };
    }
    m.pot = 0;
    if (d === -1 && !m.paid.feeRefunds) { // an original fee is returned once at most
      m.paid.feeRefunds = members.map((u) => feesPaid(m, u));
      m.paid.feeRefunds.forEach((v, u) => post(s, m, u, "退款", v, key + "-F-" + u, { why: "fee" }));
      s.fees -= sum(m.paid.feeRefunds);
    }
  }
  write(s, c, "adopt", "", who, { d });
  return reserve;
}
// One signed amount per member: + credits from the tenant reserve, - returns money with the member's consent.
export function adjust(s, m, items, reserve, who) {
  const c = needCase(s, m), rows = items.filter((x) => x.amount !== 0), n = c.log.length;
  needReason(who);
  if (!rows.length) throw Error("請至少填一位會員的金額");
  if (m.paid?.states?.some((x) => x !== "paid")) throw Error("還有沒入帳的派付，請先查單補派，或採用新的官方結果");
  if (new Set(rows.map((x) => x.u)).size !== rows.length || rows.some((x) => !Number.isSafeInteger(x.amount))) throw Error("金額格式不正確");
  for (const x of rows.filter((x) => x.amount < 0)) {
    if (!x.basis?.trim()) throw Error("追回須填會員同意的依據");
    if (-x.amount > s.cash[x.u]) throw Error("會員可用餘額不足，不可產生負餘額");
    if (m.final && x.amount < reference(m, x.u)) throw Error("追回超過這位會員多領的金額");
  }
  if (sum(rows, (x) => Math.max(x.amount, 0)) > reserve) throw Error("更正預備款不足，請先補足");
  const a = (m.adjust ??= { credits: zero(), recovered: zero() });
  for (const x of rows) {
    post(s, m, x.u, x.amount > 0 ? "補派" : "追回", x.amount, [c.id, n, x.u].join("-"),
      { why: x.amount > 0 ? "adjust" : "consent", caseId: c.id, basis: x.basis?.trim() || "", by: who.by });
    a[x.amount > 0 ? "credits" : "recovered"][x.u] += Math.abs(x.amount);
  }
  write(s, c, "adjust", "", who, { rows: structuredClone(rows) });
  return reserve - sum(rows, (x) => x.amount);
}
