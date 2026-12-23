// Interactive matching lab for the team page. Every number shown comes from pm5-book.js or pm5-rules.js.
import { U, fee, peakBuyFee, peakBuyFreeze, initial, marketGate, closed, setHold, setDisplay, available, free, depth,
  order, merge, advance, cancelOrders, chargedOpen, orderCharge, WHY, expireOrders, setSuspended, isSuspended, TERMS, settle, retryPayout, audit, memberLeg, marketAccounting } from "./pm5-book.js";
import { QUOTE_MS, limitCheck, countCheck, enforceLimits, boughtToday, openBuys, freezeJournal, feeSeries, retroTrace, voidPlan, applyVoid,
  correctionPlan, applyCorrection, currentResult, recover, applyD2, d2Members } from "./pm5-rules.js";
import { CASES } from "./pm5-lab-cases.js";

const WHO = ["甲", "乙", "丙"], SIDE = ["YES", "NO"], MI = 2, HOUR = 3600000, RESERVE = 500 * U;
const sideOf = (x) => SIDE.indexOf(x);
const resultOf = (x) => (x === "VOID" ? -1 : sideOf(x));
const resultName = (d) => (d === -1 ? "作廢" : d === null || d === undefined ? "未定" : SIDE[d] + " 勝");
const cut = (n) => (n / U).toFixed(6).replace(/(\.\d\d\d*?)0+$/, "$1");
const price = (p) => (Number.isInteger(p) ? (p / 100).toFixed(2) : String(+(p / 100).toFixed(6)));
const REASON = { invalid: "目前狀態、價格或數量不允許這個操作", balance: "錢包餘額或可用份數不足", blocked: "還不能結算",
  conflict: "結果衝突或處於隔離，停止派付", audit: "帳不平，停止派付",
  ORDER_LIMIT: "超過單筆上限", OPEN_BUY_LIMIT: "超過未成交買單上限", OPEN_ORDER_LIMIT: "超過掛單筆數上限",
  DAILY_LIMIT: "超過每日買入額度", HOLDING_LIMIT: "超過單邊持倉上限",
  suspended: "交易權已停用，不能買賣或合併", QUOTE_EXPIRED: "報價已過期，要重新試算才能送出" };

export function start() {
  const s = initial("A");
  s.ms.forEach((m) => { cancelOrders(s, m, () => true, "user"); m.canceled = []; if (m.id !== MI) m.on = m.visible = false; });
  s.seq = 0;
  s.ledger = [];
  s.ops = { markets: { [MI]: { mode: "normal" } } };
  const end = s.now + 72 * HOUR;
  Object.assign(s.ms[MI].source, { start: s.now - HOUR, eventStart: end - HOUR, eventEnd: end, tradeClose: end - HOUR / 2, officialEnd: end });
  return { s, reserve: RESERVE, limits: {} };
}
const market = (L) => L.s.ms[MI];
const need = (ok, message) => { if (!ok) throw Error(message); };

const feeLocked = (L) => L.s.seq > 0 || !!L.quote || !!L.seen;
const sellCheck = (L, u, q, ioc) => L.limits.maxOrderShares && q > L.limits.maxOrderShares ? { code: "ORDER_LIMIT" } : ioc ? null : countCheck(L.s, u, L.limits);
const ACT = {
  buy(L, u, side, p, q, ioc) {
    const hit = limitCheck(L.s, market(L), u, sideOf(side), p, q, L.limits, !!ioc || market(L).transferOnly);
    if (hit) throw Error(hit.code);
    order(L.s, MI, u, sideOf(side), false, p, q, !!ioc);
  },
  sell(L, u, side, p, q, ioc) {
    const hit = sellCheck(L, u, q, ioc);
    if (hit) throw Error(hit.code);
    order(L.s, MI, u, sideOf(side), true, p, q, !!ioc);
  },
  cancelAll(L, u) {
    const m = market(L);
    need(m.orders.some((o) => o.u === u), "沒有可撤的掛單");
    cancelOrders(L.s, m, (o) => o.u === u, "user");
  },
  merge(L, u, q) { merge(L.s, market(L), u, q); },
  link(L, a, b) { need(a !== b && WHO[a] && WHO[b], "請選兩個不同會員"); (market(L).links ??= []).push([a, b]); },
  hide(L) { setDisplay(L.s, market(L), false); },
  show(L) { setDisplay(L.s, market(L), true); },
  halt(L) { setHold(L.s, market(L), true); },
  resume(L) { setHold(L.s, market(L), false); },
  close(L) { need(!closed(L.s, market(L)), "已經截止"); advance(L.s, market(L).source.tradeClose); },
  settle(L, side, faults) {
    const m = market(L);
    need(!m.paid, "已經派付，結果有變請用官方更正");
    need(closed(L.s, m), "還沒截止，不能派付");
    if (L.s.now < m.source.officialEnd) advance(L.s, m.source.officialEnd);
    settle(L.s, m, m.optionMap.find((o) => o.outcome === side)?.id, faults || {});
  },
  query(L, u, answer) {
    need(market(L).paid?.states?.[u] === "unknown", "這位會員沒有入帳待查");
    retryPayout(L.s, market(L), u, answer === "credited" ? "confirmed" : "not_credited");
  },
  retry(L, u) { need(retryPayout(L.s, market(L), u, "retry"), market(L).notice ? "官方結果已更正，舊批次不能再補派" : "沒有可補派的款項，重送不會重複入帳"); },
  void(L) {
    const m = market(L);
    need(closed(L.s, m), "還沒截止，不能作廢結算");
    if (L.s.now < m.source.officialEnd) advance(L.s, m.source.officialEnd); // an early notice waits for the official time
    applyVoid(L.s, market(L), voidPlan(L.s, market(L)));
  },
  correct(L, side) {
    need(market(L).paid, "還沒派付，不適用更正");
    market(L).notice = { d: resultOf(side), revision: (market(L).notice?.revision || 1) + 1 };
    L.reserve = applyCorrection(L.s, market(L), correctionPlan(L.s, market(L), resultOf(side), L.reserve), L.reserve);
  },
  recover(L, u, amount) { L.reserve += recover(L.s, market(L), u, Math.round(amount * U), available(L.s, u)); },
  limits(L, next) {
    for (const [k, v] of Object.entries(next)) need(LIMITS[k] && Number.isFinite(v) && v >= 0, "限額須為 0 或正數");
    L.limits = { ...L.limits, ...next };
    L.cancelled = enforceLimits(L.s, L.limits);
  },
  nextday(L) {
    const day = (t) => new Intl.DateTimeFormat("sv-SE", { timeZone: L.s.zone }).format(t);
    let t = L.s.now;
    while (day(t) === day(L.s.now)) t += 60000;
    advance(L.s, t);
    L.cancelled = enforceLimits(L.s, L.limits, {}, "day");
  },
  retro(L, count) {
    const m = market(L), fills = m.fills.slice(0, count);
    need(!m.paid && !closed(L.s, m) && Number.isInteger(count) && count > 0 && fills.length === count, "沒有這麼多筆成交可追溯");
    const from = fills[count - 1].time;
    L.trace = retroTrace(m, from);
    m.source.tradeClose = from;
    advance(L.s, L.s.now);
    Object.assign(L.s.ops.markets[MI], { mode: "retro_close",
      retroCloseInfo: { newClose: from, suspectFills: L.trace.fills, suspectMerges: L.trace.merges, links: L.trace.links, status: "pending" } });
  },
  retroManual(L) {
    need(L.s.ops.markets[MI].mode === "retro_close" && !L.manual, "目前沒有待處置的隔離成交");
    L.manual = true;
    L.s.ops.markets[MI].retroCloseInfo.status = "adjusted";
  },
  retroDone(L, amounts = {}) {
    const meta = L.s.ops.markets[MI], m = market(L);
    need(L.manual, "先認定無效並轉人工");
    L.reserve = applyD2(L.s, m, meta.retroCloseInfo, d2Members(m, meta.retroCloseInfo).map((u) => ({ u, amount: Math.round((amounts[u] || 0) * U), note: "人工核定" })), L.reserve);
    meta.mode = "normal";
    L.manual = false;
  },
  fee(L, model, rate) {
    // The first order proves members have seen the terms. Canceling it does not unlock them.
    need(!feeLocked(L), "費率在上架時鎖定，撤單後也不能改");
    need(["curve", "fixed"].includes(model) && rate >= 0 && rate <= 0.2, "費率超出範圍");
    market(L).terms = { ...TERMS, model, [model === "fixed" ? "r" : "k"]: rate };
  },
  suspend(L, u) { need(!isSuspended(L.s, u), "已經停用"); setSuspended(L.s, u, true); },
  restore(L, u) { need(isSuspended(L.s, u), "沒有停用"); setSuspended(L.s, u, false); },
  risk(L, minutes) { need(minutes >= 0 && minutes <= 1440, "效期須為 0 至 1440 分鐘"); market(L).riskMinutes = minutes || null; },
  inplay(L) { need(L.s.now < market(L).source.eventStart, "已經開賽"); advance(L.s, market(L).source.eventStart); },
  wait(L, seconds) { need(seconds > 0, "請填秒數"); advance(L.s, L.s.now + seconds * 1000); },
  quote(L, u, side, p, q) {
    order(structuredClone(L.s), MI, u, sideOf(side), false, p, q); // a dry run on a copy, nothing is charged
    L.seen = true;
    L.quote = { args: [u, side, p, q], until: L.s.now + QUOTE_MS };
  },
  submit(L) {
    need(L.quote, "還沒有試算");
    const { args, until } = L.quote;
    if (L.s.now >= until) throw Error("QUOTE_EXPIRED");
    L.quote = null;
    ACT.buy(L, ...args);
  },
  retroValid(L) {
    need(L.s.ops.markets[MI].mode === "retro_close", "目前沒有隔離中的成交");
    need(!L.manual, "已轉人工處理，不能再自動放行");
    L.s.ops.markets[MI].mode = "normal";
    L.s.ops.markets[MI].retroCloseInfo.status = "validated";
    L.trace = null;
  },
};
const LIMITS = { maxOrderAmount: "單筆金額（U）", maxOrderShares: "單筆份數", maxOpenBuy: "未成交買單合計（U）",
  maxOpenOrders: "未成交買單筆數", dailyBuyLimit: "每日買入（U）", maxPosition: "單邊持倉（份）" };

export function opText(op) {
  const [k, a, b, c, d, e] = op, who = WHO[a];
  switch (k) {
    case "buy": case "sell": return `${who} ${k === "buy" ? "買" : "賣"} ${b}　${price(c)} × ${d} 份${e ? "（只吃現價）" : ""}`;
    case "cancelAll": return `${who} 撤掉全部掛單`;
    case "merge": return `${who} 合併 ${b} 對`;
    case "link": return `標記 ${who}、${WHO[b]} 為關聯帳號`;
    case "settle": return `官方結果 ${a}，派付` + (b ? "（" + Object.entries(b).map(([u, v]) => WHO[u] + (v === "failed" ? " 失敗" : " 入帳待查")).join("、") + "）" : "");
    case "query": return `查單：${who} ${b === "credited" ? "已入帳" : "未入帳"}`;
    case "retry": return `補派給 ${who}`;
    case "correct": return `官方更正為 ${a === "VOID" ? "作廢" : a + " 勝"}`;
    case "recover": return `${who} 授權返還 ${b} U`;
    case "limits": return "設定限額：" + Object.entries(a).map(([x, v]) => LIMITS[x] + " " + (v || "不限")).join("、");
    case "fee": return `上架費率：${a === "fixed" ? "固定 r" : "曲線 k"} = ${b}`;
    case "suspend": return `停用 ${who} 的交易權`;
    case "restore": return `恢復 ${who} 的交易權`;
    case "risk": return a ? `高風險賽中掛單效期 ${a} 分鐘` : "掛單恢復保留到截止";
    case "wait": return `經過 ${a} 秒`;
    case "quote": return `${who} 試算買 ${b}　${price(c)} × ${d} 份`;
    case "retro": return `官方把截止提前到倒數第 ${a} 筆成交`;
    default: return { hide: "關閉展示", show: "重新展示", halt: "停盤", resume: "恢復交易", close: "到達截止時間", void: "官方正式作廢",
      nextday: "跨到下一個站點日", retroValid: "核對後認定成交有效", retroManual: "認定無效，轉人工逐案處理",
      retroDone: "人工結案" + (a && Object.keys(a).length ? "（" + Object.entries(a).map(([u, v]) => `${WHO[u]} ${v > 0 ? "補 " + v : "待追回 " + -v} U`).join("、") + "）" : "，不需調整"),
      inplay: "到達開賽時間", submit: "用剛才的試算送出" }[k];
  }
}

// Why each resting order can or cannot trade. The accepted list and its order come from the engine's depth().
export function explain(L, op) {
  const [k, u, side, p, q, ioc] = op, m = market(L), s = L.s, d = sideOf(side), sell = k === "sell";
  if (k !== "buy" && k !== "sell") return null;
  const gate = marketGate(s, m), gates = [];
  gates.push([["open", "transfer"].includes(gate.code), "市場狀態", STATE[gate.code]]);
  gates.push([!isSuspended(s, u), "交易權", isSuspended(s, u) ? "已停用" : "正常"]);
  gates.push([Number.isInteger(p) && p > 0 && p < 100 && Number.isInteger(q) && q > 0 && q <= 10000, "價格與數量", `${price(p)} × ${q} 份`]);
  if (sell) {
    const hit = sellCheck(L, u, q, ioc);
    gates.push([free(m, u, d) >= q, "可賣份數", `可用 ${free(m, u, d)}，要賣 ${q}`]);
    gates.push([!hit, "限額", hit ? REASON[hit.code] : Object.values(L.limits).some(Boolean) ? "在限額內" : "未設定"]);
  }
  else {
    const hit = limitCheck(s, m, u, d, p, q, L.limits, !!ioc || m.transferOnly);
    gates.push([!hit, "限額", hit ? REASON[hit.code] : Object.values(L.limits).some(Boolean) ? "在限額內" : "未設定"]);
    gates.push([peakBuyFreeze(p, q, m.terms) <= available(s, u), "先扣款金額",
      `${price(p)} × ${q} ＋ 最高手續費 ${cut(peakBuyFee(p, q, m.terms))} ＝ ${cut(peakBuyFreeze(p, q, m.terms))} U，錢包餘額 ${cut(available(s, u))} U`]);
  }
  const ok = depth(m, u, d, sell), rows = ok.map(({ o, p: v }, i) => {
    const reach = sell ? v >= p : v <= p;
    return { o, v, rank: i + 1, ok: reach, why: reach ? (o.d === d ? (o.sell ? "轉售" : "賣給買方") : "兩邊都是買，湊成一對開新倉") : `價格不合，限價 ${price(p)}` };
  });
  for (const o of m.orders) if (!ok.some((x) => x.o === o)) {
    const same = o.d === d, why = o.u === u ? "自己的單，跳過" : (m.links || []).some((g) => g.includes(o.u) && g.includes(u)) ? "關聯帳號，跳過"
      : same ? "同方向的單" : o.sell || sell ? "一買一賣但選項不同，或兩邊都賣，不能湊成一對" : "只轉讓期間不開新倉";
    rows.push({ o, v: same ? o.p : 100 - o.p, rank: 0, ok: false, why });
  }
  return { gates, rows };
}
const STATE = { open: "可交易", transfer: "只轉讓", paused: "停盤", pending: "已截止，待開獎", settled: "已派付", off: "未展示", unverified: "來源待核對", preopen: "未開盤" };

export function checks(L) {
  const { s, reserve } = L, m = market(L), sum = (a) => a.reduce((x, y) => x + y, 0);
  const wallets = sum(WHO.map((_, u) => available(s, u))), charged = sum(WHO.map((_, u) => chargedOpen(s, u)));
  const cash = wallets + charged, yes = sum(m.pos.map((x) => x[0])), no = sum(m.pos.map((x) => x[1]));
  const total = cash + s.fees + m.pot + reserve, x = marketAccounting(m);
  const out = [[total === 3000 * U + RESERVE, "總額不變", `會員錢包 ${cut(wallets)} ＋ 掛單已扣款 ${cut(charged)} ＋ 手續費 ${cut(s.fees)} ＋ 履約款 ${cut(m.pot)} ＋ 預備款 ${cut(reserve)} ＝ ${cut(total)}`]];
  if (!m.paid) out.push([yes === no && yes * U === m.pot, "YES ＝ NO ＝ 履約款", `${yes} ＝ ${no} ＝ ${cut(m.pot)}`]);
  out.push([x.difference === 0, "履約款來去相符", `開倉 ${cut(x.opening)} − 合併 ${cut(x.merges)} − 派付 ${cut(x.payouts + x.adjusted)} ＝ 剩餘 ${cut(m.pot)}`]);
  out.push([WHO.every((_, u) => available(s, u) >= 0 && [0, 1].every((d) => free(m, u, d) >= 0)), "扣款不超過餘額", "每位會員的錢包餘額與可用份數都不為負"]);
  out.push([audit(s), "逐筆帳變重算", `${s.ledger.length} 筆帳變，從 1000 U 重算後與錢包餘額一致`]);
  return out;
}

export function actual(L, frames) {
  const { s, reserve, limits } = L, m = market(L), three = (f) => WHO.map((_, u) => f(u));
  const first = frames.find((f) => f.op[0] === "buy"), bad = frames.findIndex((f) => f.error);
  return { cash: three((u) => (available(s, u) + chargedOpen(s, u)) / U), avail: three((u) => available(s, u) / U), pos: three((u) => [...m.pos[u]]),
    pot: m.pot / U, fees: s.fees / U, reserve: reserve / U, openCases: three((u) => { const left = (c) => (c ? c.amount - c.recovered : 0); return (left(m.adjust?.cases[u]) + left(m.d2?.cases[u])) / U; }),
    fills: m.fills.length, resting: m.orders.length, rejectedAt: bad < 0 ? undefined : bad,
    freezeFirst: first && peakBuyFreeze(first.op[3], first.op[4], m.terms) / U,
    dailyLeft: three((u) => (limits.dailyBuyLimit ? Math.max(0, limits.dailyBuyLimit - (boughtToday(s, u) + openBuys(s, u).reduce((a, x) => a + x.amount, 0)) / U) : 0)),
    suspect: L.trace ? [L.trace.fills.length, L.trace.merges.length, L.trace.links.length] : [0, 0, 0] };
}
const close6 = (a, b) => Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((x, i) => close6(x, b[i])) : typeof b === "number" && Math.abs(a - b) < 5e-7;
export function compare(expected, got) {
  const rows = Object.entries(expected).map(([k, v]) => ({ k, want: v, got: got[k], ok: close6(v, got[k]) }));
  if (expected.rejectedAt === undefined && got.rejectedAt !== undefined) rows.push({ k: "rejectedAt", want: "無", got: got.rejectedAt, ok: false });
  return rows;
}

// Replays the operations from an empty market. A rejected step leaves the state untouched.
export function play(ops) {
  let L = start();
  const frames = [];
  for (const op of ops) {
    const next = structuredClone(L), sent = op[0] === "submit" && L.quote ? ["buy", ...L.quote.args] : op, plan = explain(L, sent), was = market(L).fills.length, ledger = L.s.ledger.length;
    next.cancelled = null;
    let error = "";
    try {
      need(Object.hasOwn(ACT, op[0]), "未知操作");
      next.s.now += 1000;
      expireOrders(next.s);
      ACT[op[0]](next, ...op.slice(1));
    } catch (e) { error = REASON[e.message] || e.message; }
    let state = error ? L : next;
    if (error && op[0] === "correct" && market(next).notice) { // the notice stands even when no money can move yet
      state = structuredClone(L);
      market(state).notice = market(next).notice;
    }
    const m = market(state);
    frames.push({ op, sent, plan, error, state, before: L,
      fills: error ? [] : m.fills.slice(0, m.fills.length - was).reverse(),
      moves: error ? [] : state.s.ledger.slice(0, state.s.ledger.length - ledger).reverse(),
      delta: WHO.map((_, u) => available(state.s, u) - available(L.s, u)) });
    L = state;
  }
  return frames;
}
export function verify(c) {
  const frames = play(c.setup), rows = compare(c.checks, actual(frames.at(-1).state, frames));
  return { ok: rows.every((r) => r.ok) && frames.every((f) => checks(f.state).every((x) => x[0])), rows };
}

// ---------------------------------------------------------------- UI
export function mount(root) {
  const zh = (t) => (document.documentElement.lang === "zh-CN" && globalThis.toZhCN ? globalThis.toZhCN(t) : t);
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const ui = { id: "00", ops: [], at: 0, who: 0, act: "buy", side: "YES", price: 60, qty: 10, ioc: false, all: null, note: "", timer: 0,
    fm: "curve", fr: 0.04, fp: 60, fq: 1, fn: 5, fu: 10000 };
  const scenario = () => CASES.find((c) => c.id === ui.id);
  const load = (id) => { ui.id = id; ui.ops = id ? structuredClone(scenario().setup) : []; ui.at = id ? 1 : 0; ui.note = ""; };
  const stop = () => { clearInterval(ui.timer); ui.timer = 0; };
  load("00");

  const btn = (a, label, cls = "", off = false) => `<button type="button" data-l="${a}" class="${cls}" ${off ? "disabled" : ""}>${label}</button>`;
  const mark = (ok) => ok === null ? '<b class="lab-na">－</b>' : ok ? '<b class="lab-ok">✓</b>' : '<b class="lab-no">✕</b>';
  const table = (head, rows, empty) => `<div class="scroll"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${
    rows.length ? rows.map((r) => `<tr class="${r.cls || ""}">${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${head.length}">${empty}</td></tr>`}</tbody></table></div>`;
  const signed = (n) => (n > 0 ? "+" : "") + cut(n);

  const feeSum = (m, p, q) => { const t = m.terms || TERMS; return t.model === "fixed" ? `${t.r} × ${price(p)} × ${q}` : `${t.k} × ${price(p)} × ${price(100 - p)} × ${q}`; };
  function fillText(m, f) {
    const open = f.makerSide !== f.d, mk = WHO[f.maker], tk = WHO[f.taker], mp = open ? 100 - f.p : f.p, amount = f.p * 10000 * f.q;
    const deal = open
      ? `${mk} 先掛買 ${SIDE[f.makerSide]} ${price(mp)}，等於替 ${tk} 提供 ${SIDE[f.d]} 1 − ${price(mp)} ＝ ${price(f.p)}。兩邊各出一份錢，新開 ${f.q} 對，${f.q} U 進履約款。`
      : `${f.sell ? tk : mk} 把 ${f.q} 份 ${SIDE[f.d]} 轉給 ${f.sell ? mk : tk}，照先掛單的 ${price(f.p)} 成交。履約款不變。`;
    const cost = `手續費 ${feeSum(m, f.p, f.q)} ＝ ${cut(f.f)} U，由後到的 ${tk} 付。`;
    const cash = f.sell ? `${tk} 收 ${cut(amount)} − ${cut(f.f)} ＝ ${cut(amount - f.f)} U。` : `${tk} 付 ${cut(amount)} ＋ ${cut(f.f)} ＝ ${cut(amount + f.f)} U。`;
    return `<li>${deal}<br>${cost}${cash}</li>`;
  }

  function stepPanel(f) {
    if (!f) return "<p>空市場。甲、乙、丙各有 1000 U，沒有任何掛單。</p>";
    let h = `<p class="${f.error ? "lab-bad" : ""}"><strong>${esc(opText(f.op))}</strong>${f.error ? `<br>拒絕：${esc(f.error)}。帳務沒有變動。${f.op[0] === "correct" && market(f.state).notice ? "更正通知保留待處理，舊批次不能再補派。" : ""}` : ""}</p>`;
    if (f.plan) {
      h += `<h4>1　送單檢查</h4><ul class="lab-gates">${f.plan.gates.map(([ok, a, b]) => `<li>${mark(ok)} ${a}：${b}</li>`).join("")}</ul>`;
      h += `<h4>2　找對手</h4>` + table(["順位", "掛單", "對這張單的價格", "判斷"], f.plan.rows.map((r) => Object.assign(
        [r.rank || "—", `#${r.o.n} ${WHO[r.o.u]} ${r.o.sell ? "賣" : "買"} ${SIDE[r.o.d]} ${price(r.o.p)} × ${r.o.q}`,
          r.o.d === sideOf(f.sent[2]) ? price(r.v) : `1 − ${price(r.o.p)} ＝ ${price(r.v)}`, mark(r.ok) + " " + r.why], { cls: r.ok ? "lab-hit" : "" })), "簿上沒有掛單");
      if (!f.error) {
        h += `<h4>3　成交</h4>${f.fills.length ? `<ol>${f.fills.map((x) => fillText(market(f.state), x)).join("")}</ol>` : "<p>沒有成交。</p>"}`;
        const own = market(f.state).orders.find((o) => o.n === f.fills[0]?.seq || (!f.fills.length && !market(f.before).orders.some((x) => x.n === o.n)));
        const left = own?.q || 0, done = f.fills.reduce((a, x) => a + x.q, 0), gone = f.sent[4] - done - left;
        h += `<p>送出 ${f.sent[4]} 份：成交 ${done}，掛著 ${left}，撤掉 ${gone}。${own?.exp ? `餘單在 ${Math.round((own.exp - f.state.s.now) / 1000)} 秒後到期。` : ""}</p>`;
        if (f.sent[0] === "buy") {
          const j = freezeJournal(f.sent[3], f.sent[4], f.fills, left, market(f.state).terms);
          h += `<h4>4　錢包先扣款再退</h4><p>先扣 ${cut(j.hold)} → 成交用掉 ${j.captures.map((c) => cut(c.amount)).join(" ＋ ") || "0"} → 掛單留用 ${cut(j.kept)} → 退回錢包 ${cut(j.released)} U</p>`;
        }
      }
    }
    if (f.state.cancelled && !f.error) h += f.state.cancelled.length
      ? `<p>依掛單先後重驗，撤掉：${f.state.cancelled.map((x) => `${WHO[x.u]} #${x.n}（${cut(x.amount)} U）`).join("、")}。超額的整張撤，既有持倉不動。</p>` : "<p>依掛單先後重驗，沒有掛單超額。</p>";
    if (f.op[0] === "retro" && !f.error) h += `<div class="lab-open"><p>隔離 ${f.state.trace.fills.length} 筆成交、${f.state.trace.merges.length} 筆合併，牽連 ${new Set(f.state.trace.links.map((x) => x.to)).size} 筆後續交易。核對有效可照常結算。認定無效就轉人工逐案處理，結案前不派付，系統不自動算差額。</p></div>`;
    if (f.op[0] === "quote" && !f.error) h += `<p>試算 ${QUOTE_MS / 1000} 秒內有效，不會扣款。過期要重新試算。秒數是 Demo 值。</p>`;
    const ended = (market(f.state).canceled || []).length - (market(f.before).canceled || []).length;
    if (ended > 0) h += `<p>撤銷：${market(f.state).canceled.slice(0, ended).map((o) => `${WHO[o.u]} #${o.n} ${o.q} 份（${WHY[o.why][0]}${o.refund ? `，退回 ${cut(o.refund)} U` : o.sell ? "，解除鎖定" : ""}）`).join("、")}。</p>`;
    if (["void", "correct"].includes(f.op[0]) && !f.error) {
      const plan = f.op[0] === "void" ? voidPlan(f.before.s, market(f.before)) : correctionPlan(f.before.s, market(f.before), resultOf(f.op[1]), f.before.reserve);
      h += f.op[0] === "void"
        ? table(["會員", "現持 YES / NO", "本金（每份 0.5）", "退手續費"], plan.items.slice(0, 3).map((x) => [WHO[x.u], `${x.yes} / ${x.no}`, cut(x.principal), cut(x.feeRefund)]))
        : table(["會員", "新結果應得", "已入帳淨額", "差額", "退手續費", "處理"], plan.items.slice(0, 3).map((x) => [WHO[x.u], cut(x.owed), cut(x.net), signed(x.diff), cut(x.feeRefund), x.diff > 0 ? "立即補派" : x.diff < 0 ? "立案，不自動扣" : "不動"]))
          + `<p>補派 ${cut(plan.credit)} U，先用履約款 ${cut(plan.fromPot)}，再用預備款 ${cut(plan.fromReserve)}。</p>`;
    }
    if (f.op[0] === "settle" && !f.error) h += `<p>${f.op[1]} 每份 1 U，另一邊每份 0。只看截止時手上還有的份數，已轉賣或合併的不算。派付不收手續費。</p>` + table(["會員", "應得", "已入帳", "狀態"],
      WHO.map((w, u) => { const p = market(f.state).paid; return [w, cut(p.due[u]), cut(p.amounts[u]), !p.due[u] ? "無應付" : { paid: "已入帳", failed: "派付失敗，可補派", unknown: "入帳待查，先查單" }[p.states[u]]]; }));
    if (f.moves.length) h += `<h4>錢包帳變</h4><p>買方在下單時扣款，成交不再扣第二次。同一委託號可查到扣款和每筆退款。</p>` + table(["會員", "類型", "說明", "金額", "變動後餘額", "關聯單號"], f.moves.map((e) => [WHO[e.u], e.type, WHY[e.why]?.[0] || "—", signed(e.delta), cut(e.after), `<code>${esc(e.ref)}</code>`]));
    if (f.fills.length) h += `<details><summary>會員成交明細（1 次撮合 ＝ 2 筆）</summary>${table(["成交號", "會員", "角色", "方向", "單價 × 份數", "手續費"],
      f.fills.flatMap((x) => [x.maker, x.taker].map((u, i) => { const l = memberLeg(x, u); return [`<code>${x.ref}</code>`, WHO[u], i ? "後到（Taker）" : "先掛（Maker）", l.type + " " + SIDE[l.x], `${price(l.p)} × ${l.q}`, cut(l.fee)]; })))}</details>`;
    return h;
  }

  function controls(L) {
    const m = market(L), code = marketGate(L.s, m).code, isClosed = closed(L.s, m), who = WHO[ui.who], c = m.adjust?.cases[ui.who];
    const pick = (key, list) => `<div class="lab-seg">${list.map(([v, t]) => btn(`set:${key}:${v}`, t, ui[key] === v || String(ui[key]) === String(v) ? "on" : "")).join("")}</div>`;
    return `<h3>操作</h3>${pick("who", WHO.map((w, i) => [i, w]))}
      <div class="lab-pair">${pick("act", [["buy", "買"], ["sell", "賣"]])}${pick("side", [["YES", "YES"], ["NO", "NO"]])}</div>
      <div class="lab-pair"><label>限價<input id="lab-price" type="number" min="0.01" max="0.99" step="0.01" value="${price(ui.price)}"></label>
      <label>份數<input id="lab-qty" type="number" min="1" max="10000" step="1" value="${ui.qty}"></label></div>
      <label class="lab-check"><input id="lab-ioc" type="checkbox" ${ui.ioc ? "checked" : ""}> 只吃現價，不留餘單</label>
      ${btn("send", `${who} 送出`, "lab-main")}
      <div class="lab-row">${btn("op:cancelAll", who + " 全部撤單")}${btn("op:merge", who + " 合併（份數）")}</div>
      <h4>市場　<span class="lab-tag">${STATE[code]}</span></h4>
      <div class="lab-row">${m.on && !m.transferOnly ? btn("do:hide", "關閉展示", "", isClosed) : btn("do:show", "重新展示", "", isClosed)}${m.hold ? btn("do:resume", "恢復交易", "", isClosed) : btn("do:halt", "停盤", "", isClosed)}${btn("do:nextday", "跨到隔天", "", isClosed)}${btn("do:close", "到達截止", "", isClosed)}</div>
      <h4>結算</h4>
      ${!m.paid ? `<div class="lab-row">${btn("do:settle:YES", "YES 勝", "", !isClosed)}${btn("do:settle:NO", "NO 勝", "", !isClosed)}${btn("do:void", "正式作廢", "", !isClosed)}</div>
        <div class="lab-row">${btn("fault:failed", `YES 勝，${who} 派付失敗`, "", !isClosed)}${btn("fault:unknown", `YES 勝，${who} 入帳待查`, "", !isClosed)}</div>`
      : `<div class="lab-row">${["YES", "NO", "VOID"].map((x) => btn("do:correct:" + x, "官方更正為" + (x === "VOID" ? "作廢" : " " + x), "", currentResult(m) === resultOf(x))).join("")}</div>
        <div class="lab-row">${btn("op:queryYes", `查單：${who} 已入帳`, "", m.paid.states?.[ui.who] !== "unknown")}${btn("op:queryNo", `查單：${who} 未入帳`, "", m.paid.states?.[ui.who] !== "unknown")}${btn("op:retry", "補派給 " + who, "", m.paid.states?.[ui.who] !== "failed")}${btn("op:recover", who + " 返還 1 U", "", !c)}</div>`}
      <details ${ui.more ? "open" : ""} id="lab-more"><summary>限額、效期、報價、費率、風控</summary>
        <div class="lab-pair">${Object.entries(LIMITS).map(([k, t]) => `<label>${t}<input data-limit="${k}" type="number" min="0" value="${L.limits[k] || 0}"></label>`).join("")}</div>
        <div class="lab-row">${btn("limits", "套用限額（0 為不限）")}${btn("do:link:0:2", "甲、丙設為關聯")}${btn("do:retro:1", "截止提前到最後一筆成交", "", isClosed || !m.fills.length)}${btn("do:retro:2", "提前到倒數第二筆", "", isClosed || m.fills.length < 2)}${btn("do:retroValid", "核對後認定有效", "", L.s.ops.markets[MI].mode !== "retro_close" || L.manual)}${btn("do:retroManual", "認定無效，轉人工", "", L.s.ops.markets[MI].mode !== "retro_close" || L.manual)}${btn("do:retroDone", "人工結案（不需調整）", "", !L.manual)}</div>
        <div class="lab-row">${isSuspended(L.s, ui.who) ? btn("op:restore", "恢復 " + who + " 交易權") : btn("op:suspend", "停用 " + who + " 交易權")}${btn("do:risk:10", "賽中掛單效期 10 分鐘", "", isClosed)}${btn("do:inplay", "到達開賽", "", isClosed || L.s.now >= m.source.eventStart)}${btn("do:wait:600", "經過 10 分鐘", "", isClosed)}</div>
        <div class="lab-row">${btn("op:quote", who + " 試算買單")}${btn("do:wait:31", "經過 31 秒")}${btn("do:submit", "用試算送出", "", !L.quote)}</div>
        <div class="lab-row">${btn("do:fee:fixed:0.02", "改用固定費率 0.02", "", feeLocked(L))}${btn("do:fee:curve:0.04", "曲線費率 0.04", "", feeLocked(L))}</div>
      </details>`;
  }

  function book(L) {
    const m = market(L), best = (d) => depth(m, ui.who, d, false)[0]?.p;
    const y = best(0), n = best(1);
    return `<h3>掛單簿</h3><p>${WHO[ui.who]} 現在能買到的最低價：YES ${y ? price(y) : "沒有對手"}，NO ${n ? price(n) : "沒有對手"}。</p>`
      + table(["序號", "會員", "掛單", "剩餘", "到期", "換成另一邊"], m.orders.map((o) => [`#${o.n}`, WHO[o.u], `${o.sell ? "賣" : "買"} ${SIDE[o.d]} ${price(o.p)}`, o.q, o.exp ? `${Math.round((o.exp - L.s.now) / 1000)} 秒後` : "截止時", o.sell ? "只能轉售" : `可當成賣 ${SIDE[1 - o.d]} ${price(100 - o.p)}`]), "沒有掛單");
  }

  function wallets(L, f) {
    const m = market(L);
    return `<h3>資金與持倉</h3>` + table(["會員", "錢包餘額", "本步增減", "掛單已扣款", "YES", "NO", "待追回"], WHO.map((w, u) => {
      const hold = (d) => { const k = m.pos[u][d] - free(m, u, d); return m.pos[u][d] + (k ? `（掛賣 ${k}）` : ""); }, c = m.adjust?.cases[u] || m.d2?.cases[u];
      return [w, cut(available(L.s, u)), f ? signed(f.delta[u]) : "0.00", cut(chargedOpen(L.s, u)), hold(0), hold(1), c ? cut(c.amount - c.recovered) : "—"];
    })) + `<p>履約款 <strong>${cut(m.pot)}</strong>　租戶手續費 <strong>${cut(L.s.fees)}</strong>　更正預備款 <strong>${cut(L.reserve)}</strong>${m.paid ? `　目前結果 <strong>${resultName(currentResult(m))}</strong>` : ""}</p>`;
  }

  const NAMES = { cash: "錢包餘額＋掛單已扣款", avail: "錢包餘額", pos: "持倉", pot: "履約款", fees: "手續費", reserve: "預備款", openCases: "待追回", fills: "成交次數", resting: "掛單數", rejectedAt: "拒絕步驟", freezeFirst: "首張買單先扣款", dailyLeft: "每日剩餘額度", suspect: "隔離成交 / 合併 / 關聯" };
  const show = (v) => Array.isArray(v) ? v.map(show).join(" / ") : typeof v === "number" ? String(+v.toFixed(6)) : v === undefined ? "無" : v;
  function proof(L, frames) {
    const c = scenario(), full = c && ui.at === ui.ops.length;
    let h = `<h3>驗算</h3><ul class="lab-gates">${checks(L).map(([ok, a, b]) => `<li>${mark(ok)} <strong>${a}</strong>：${b}</li>`).join("")}</ul>`;
    if (c) h += full ? `<h4>和獨立算出的答案比對</h4>` + table(["項目", "預期", "引擎算出", ""], compare(c.checks, actual(L, frames)).map((r) => [NAMES[r.k], show(r.k === "rejectedAt" && typeof r.want === "number" ? r.want + 1 : r.want), show(r.k === "rejectedAt" && r.got !== undefined ? r.got + 1 : r.got), mark(r.ok)]))
      : "<p>走到最後一步，會列出預期答案和引擎結果。</p>";
    return h;
  }

  function render() {
    const frames = play(ui.ops), f = frames[ui.at - 1], L = f ? f.state : start(), c = scenario(), end = ui.at >= ui.ops.length;
    const groups = [...new Set(CASES.map((x) => x.group))];
    const json = JSON.stringify({ case: ui.id || "自由操作", ops: ui.ops, actual: actual(frames.at(-1)?.state || start(), frames) });
    const series = feeSeries(Array.from({ length: ui.fn }, () => ({ p: ui.fp, q: ui.fq })), ui.fm, ui.fr, ui.fu);
    root.innerHTML = zh(`
      <p>選一個情境逐步看，或直接下單。可用鍵盤 ← → 逐步切換。每一步都由 Demo 的撮合引擎實際執行，資料只存在這個頁面。價格以 1 U 面值舉例，費率預設曲線 0.04。</p>
      <div class="lab-bar"><label>情境<select id="lab-case"><option value="">自由操作（空市場）</option>${groups.map((g) => `<optgroup label="${g}">${CASES.filter((x) => x.group === g).map((x) => `<option value="${x.id}" ${x.id === ui.id ? "selected" : ""}>${x.id}　${x.title}</option>`).join("")}</optgroup>`).join("")}</select></label>
        <div class="lab-row">${btn("prev", "上一步", "", !ui.at)}${btn("next", "下一步", "lab-main", end)}${btn("play", ui.timer ? "停止" : "自動播放", "", !ui.ops.length)}${btn("end", "到最後", "", end)}${btn("restart", "重來", "", !ui.at)}</div></div>
      <p class="lab-meta">${c ? `<strong>${c.title}</strong>　規則 §${c.rule}　<span class="lab-tag">${c.setup.some((op) => ["void", "correct", "limits", "nextday", "quote", "retro"].includes(op[0])) ? "引擎＋規則模組" : "引擎實算"}</span>` : "<strong>自由操作</strong>"}</p>
      ${ui.note ? `<p class="lab-bad" role="alert">${esc(ui.note)}</p>` : ""}
      <ol class="lab-steps">${ui.ops.map((op, i) => `<li class="${i + 1 === ui.at ? "on" : i >= ui.at ? "later" : ""} ${frames[i].error ? "bad" : ""}"><button type="button" data-l="go:${i + 1}" ${i + 1 === ui.at ? 'aria-current="step"' : ""}>${i + 1}　${esc(opText(op))}${frames[i].error ? "　拒絕" : ""}</button></li>`).join("")}</ol>
      <div class="lab-grid"><section class="lab-card">${controls(L)}</section>
        <div><section class="lab-card" aria-live="polite"><h3>這一步發生了什麼</h3>${stepPanel(f)}</section></div>
        <div><section class="lab-card">${wallets(L, f)}</section><section class="lab-card">${book(L)}</section><section class="lab-card">${proof(L, frames)}</section></div></div>
      <section class="lab-card"><h3>全部情境驗算</h3><p>${CASES.length} 組情境的預期值不由引擎產生。改動引擎後按一次，可以看出哪一組不合。</p>${btn("all", "執行全部驗算")}
        ${ui.all ? `<p><strong>${ui.all.filter((x) => x.ok).length} / ${ui.all.length} 通過</strong></p>` + (ui.all.every((x) => x.ok) ? "" : table(["情境", "不合項目"], ui.all.filter((x) => !x.ok).map((x) => [x.id, x.rows.filter((r) => !r.ok).map((r) => `${NAMES[r.k]}：預期 ${show(r.want)}，算出 ${show(r.got)}`).join("；") || "驗算式不成立"]))) : ""}</section>
      <section class="lab-card"><h3>手續費取整試算</h3><p>規則試算。每筆先加總精確金額，再取整並扣掉已收的部分。逐筆各自取整會多收或少收。</p>
        <div class="lab-fee"><label>費率<select data-fee="fm"><option value="curve" ${ui.fm === "curve" ? "selected" : ""}>曲線</option><option value="fixed" ${ui.fm === "fixed" ? "selected" : ""}>固定</option></select></label>
        <label>係數<input data-fee="fr" type="number" step="0.01" min="0" max="1" value="${ui.fr}"></label><label>成交價<input data-fee="fp" type="number" step="0.01" min="0.01" max="0.99" value="${price(ui.fp)}"></label>
        <label>每筆份數<input data-fee="fq" type="number" min="1" max="10000" value="${ui.fq}"></label><label>筆數<input data-fee="fn" type="number" min="1" max="20" value="${ui.fn}"></label>
        <label>錢包單位<select data-fee="fu">${[[10000, "0.01 U"], [100, "0.0001 U"], [1, "0.000001 U"]].map(([v, t]) => `<option value="${v}" ${ui.fu === v ? "selected" : ""}>${t}</option>`).join("")}</select></label></div>
        ${table(["筆", "精確金額", "累計精確", "本筆實收", "累計實收"], series.map((x, i) => [i + 1, cut(x.raw), cut(x.exact), cut(x.charged), cut(x.total)]))}</section>
      <section class="lab-card lab-open"><h3>實驗室的範圍</h3>
        <p>報價 30 秒、賽中效期 10 分鐘是 Demo 值，正式數字由站點和技術團隊設定。提前截止被判無效的成交由人工核定差額，結案後照現有持倉派付。</p>
        <p>沒有模擬供應商更新、估值顯示和正式錢包。這些看「交易規則」。</p></section>
      <details class="lab-card" id="lab-json" ${ui.json ? "open" : ""}><summary>匯出或貼上操作步驟（JSON）</summary><textarea id="lab-text" rows="5" spellcheck="false" aria-label="操作步驟">${esc(json)}</textarea>${btn("import", "載入這段步驟")}</details>`);
  }

  // A new action from an earlier step replaces everything after it.
  const push = (op) => { stop(); ui.ops = ui.ops.slice(0, ui.at).concat([op]); ui.at = ui.ops.length; ui.id = ""; ui.note = ""; };
  const readTicket = () => {
    const p = root.querySelector("#lab-price"), q = root.querySelector("#lab-qty"), i = root.querySelector("#lab-ioc");
    if (p) { ui.price = +(Number(p.value) * 100).toFixed(6); ui.qty = Number(q.value); ui.ioc = i.checked; }
  };
  root.addEventListener("click", (e) => {
    const el = e.target.closest("[data-l]");
    if (!el || el.disabled) return;
    readTicket();
    const [a, x, y, z] = el.dataset.l.split(":"), u = ui.who, key = el.dataset.l;
    if (a !== "play") stop();
    ui.note = "";
    if (a === "set") ui[x] = x === "who" ? +y : y;
    else if (a === "send") push([ui.act, u, ui.side, ui.price, ui.qty, ...(ui.ioc ? [true] : [])]);
    else if (a === "op") push({ cancelAll: ["cancelAll", u], merge: ["merge", u, ui.qty], retry: ["retry", u], suspend: ["suspend", u], restore: ["restore", u], quote: ["quote", u, ui.side, ui.price, ui.qty], recover: ["recover", u, 1],
      queryYes: ["query", u, "credited"], queryNo: ["query", u, "not_credited"] }[x]);
    else if (a === "do") push(x === "link" ? ["link", +y, +z] : ["retro", "wait", "risk"].includes(x) ? [x, +y] : x === "fee" ? ["fee", y, +z] : y ? [x, y] : [x]);
    else if (a === "fault") push(["settle", "YES", { [u]: x }]);
    else if (a === "limits") push(["limits", Object.fromEntries([...root.querySelectorAll("[data-limit]")].map((i) => [i.dataset.limit, Number(i.value)]))]);
    else if (a === "go") ui.at = +x;
    else if (a === "prev") ui.at -= 1;
    else if (a === "next") ui.at += 1;
    else if (a === "end") ui.at = ui.ops.length;
    else if (a === "restart") ui.at = 0;
    else if (a === "all") ui.all = CASES.map((c) => ({ id: c.id, ...verify(c) }));
    else if (a === "play") {
      if (ui.timer) stop();
      else {
        if (ui.at >= ui.ops.length) ui.at = 0;
        ui.timer = setInterval(() => { ui.at += 1; if (ui.at >= ui.ops.length) stop(); render(); }, 1800);
      }
    } else if (a === "import") {
      try {
        const data = JSON.parse(root.querySelector("#lab-text").value), ops = Array.isArray(data) ? data : data.ops;
        need(Array.isArray(ops) && ops.length <= 200 && ops.every((op) => Array.isArray(op) && Object.hasOwn(ACT, op[0]) && valid(op)), "格式不符");
        ui.ops = ops; ui.at = ops.length; ui.id = ""; ui.json = false;
      } catch (err) { ui.note = "無法載入：" + err.message; ui.json = true; }
    }
    render();
    root.querySelector(`[data-l="${key}"]`)?.focus({ preventScroll: true });
  });
  document.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key], at = ui.at + step;
    if (!step || e.ctrlKey || e.altKey || e.metaKey || !root.offsetParent || e.target.closest?.("input,select,textarea,nav") || at < 0 || at > ui.ops.length) return;
    e.preventDefault(); stop(); readTicket(); ui.note = ""; ui.at = at; render();
  });
  root.addEventListener("toggle", (e) => {
    if (e.target.id === "lab-more") ui.more = e.target.open;
    if (e.target.id === "lab-json") ui.json = e.target.open;
  }, true);
  root.addEventListener("change", (e) => {
    const t = e.target;
    if (t.id === "lab-case") { stop(); load(t.value); render(); root.querySelector("#lab-case").focus(); }
    else if (t.dataset.fee) {
      const k = t.dataset.fee, n = Number(t.value), clamp = (lo, hi, v) => Math.min(hi, Math.max(lo, v || lo));
      ui[k] = { fm: t.value, fr: clamp(0, 1, n), fp: clamp(1, 99, Math.round(n * 100)), fq: clamp(1, 10000, Math.round(n)), fn: clamp(1, 20, Math.round(n)), fu: n }[k];
      readTicket(); render(); root.querySelector(`[data-fee="${k}"]`).focus();
    }
  });
  render();
  return { render };
}
const isWho = (u) => Number.isInteger(u) && !!WHO[u];
function valid([k, a, b, c, d]) {
  if (k === "buy" || k === "sell") return isWho(a) && SIDE.includes(b) && [c, d].every(Number.isInteger);
  if (["cancelAll", "retry"].includes(k)) return isWho(a);
  if (["merge", "recover"].includes(k)) return isWho(a) && Number.isFinite(b);
  if (k === "link") return isWho(a) && isWho(b);
  if (k === "query") return isWho(a) && ["credited", "not_credited"].includes(b);
  if (k === "settle") return SIDE.includes(a) && (!b || Object.entries(b).every(([u, v]) => isWho(+u) && ["failed", "unknown"].includes(v)));
  if (k === "correct") return [...SIDE, "VOID"].includes(a);
  if (k === "limits") return !!a && typeof a === "object" && Object.entries(a).every(([x, v]) => Object.hasOwn(LIMITS, x) && Number.isFinite(v));
  if (["retro", "wait", "risk"].includes(k)) return Number.isInteger(a);
  if (["suspend", "restore"].includes(k)) return isWho(a);
  if (k === "quote") return isWho(a) && SIDE.includes(b) && [c, d].every(Number.isInteger);
  if (k === "fee") return ["curve", "fixed"].includes(a) && Number.isFinite(b);
  return true;
}
if (typeof document !== "undefined") globalThis.pm5Lab = mount(document.querySelector("#lab-root"));
