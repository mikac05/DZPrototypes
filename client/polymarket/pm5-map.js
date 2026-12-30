// Screen map: every member-side screen state, one entry each. Demo only.
// self.html?state=<id>&<q> opens the state on its own data, so the normal demo data is never touched.
// Existing site pages are left out; only what Prediction Market adds or changes is listed.
// tools/pm5_design.py (NGSS3 repo) builds the team.html list from `groups`;
// tests/polymarket/pm5-map-ui.mjs checks every state and takes the pictures in screens/.
import * as B from "./pm5-book.js";
import * as R from "./pm5-rules.js";

const A = "site=A&user=beta", G = "site=A&user=guest", L = A + "&view=market", M = A + "&m=0&side=YES", T = M + "&ticket=1",
  MY = A + "&view=my";
let s, KEY;
const $ = (q) => document.querySelector(q),
  wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  save = () => localStorage.setItem(KEY, JSON.stringify(s)),
  put = () => { save(); dispatchEvent(new StorageEvent("storage", { key: KEY })); },
  c = (a) => $(`[data-a="${a}"]`).click(),
  like = (a) => $(`[data-a^="${a}"]`).click(),
  v = (id, x) => {
    const e = document.getElementById(id);
    e.value = x;
    for (const type of ["input", "change"]) e.dispatchEvent(new Event(type, { bubbles: true }));
  },
  at = (q, block = "center") => $(q).scrollIntoView({ block }),
  buy = () => B.order(s, 0, 1, 0, false, 60, 100, true),
  both = () => { buy(); B.order(s, 0, 2, 0, false, 55, 80); B.order(s, 0, 1, 1, false, 45, 30, true); },
  bid = () => { buy(); B.order(s, 0, 2, 0, false, 55, 80); },
  end = () => B.advance(s, s.ms[0].source.officialEnd),
  pay = (faults) => B.settle(s, s.ms[0], s.ms[0].optionMap.find((o) => o.outcome === "YES").id, faults),
  who = { by: "demo", reason: "demo" },
  notice = (d) => R.raiseCase(s, s.ms[0], "result", "demo", { results: [d] }),
  adopt = (d) => R.adoptResult(s, s.ms[0], d, 1e9, who),
  voided = () => { notice(-1); adopt(-1); },
  limit = (p, q) => { v("ordtype", "limit"); v("price", p); v("qty", q); },
  send = () => { c("review"); c("send"); at(".result"); },
  hold = () => window.__pm5PendingHold({ i: 0, ref: "REQ-1", d: 0, sell: false, p: 60, q: 10, startedAt: Date.now(), status: "checking" }),
  timeline = () => { put(); c("mytab:settle"); at(".tl"); };

// My trades with every state at once. Real engine orders on extra synthetic questions, so all four tabs,
// the ledger and the totals agree. Member B (1) is the viewer; A (0) and C (2) are the other side.
// Runs from 20:00 to 00:30 site time, so it also crosses a site day.
export function sampleTrades(z) {
  const start = z.now, en = B.SITES[z.site].lang === "en", YES = 0, NO = 1, me = 1,
    time = (min) => start + min * 6e4,
    at = (min) => B.advance(z, time(min)),
    face = B.SITES[z.site].face * B.U,
    who = { by: "demo", reason: "demo" },
    add = (event, zh, english, end = 1560, patch = {}) => {
      const id = B.addQuestion(z, z.ms[0], { zh, en: english }), m = z.ms[id], close = time(end);
      Object.assign(B.catalog[id], { event: event[en ? 1 : 0], eventId: "sample-" + event[1], endDate: new Date(close).toISOString() });
      Object.assign(m.source, { eventStart: close - 36e5, eventEnd: close, officialEnd: close, tradeClose: close }, patch);
      B.setDisplay(z, m, true);
      return m;
    },
    buy = (m, u, x, p, q, ioc) => B.order(z, m.id, u, x, false, p, q, ioc),
    sell = (m, u, x, p, q) => B.order(z, m.id, u, x, true, p, q),
    take = (m, x, p, q) => { buy(m, 2, 1 - x, 100 - p, q); buy(m, me, x, p, q); }, // viewer pays the fee
    make = (m, x, p, q) => { buy(m, me, x, p, q); buy(m, 2, 1 - x, 100 - p, q); }, // viewer was resting
    drop = (m, p, why) => B.cancelOrders(z, m, (o) => o.u === me && o.p === p, why),
    pay = (m, x, faults) => B.settle(z, m, m.optionMap.find((o) => o.outcome === ["YES", "NO"][x]).id, faults),
    notice = (m, x) => R.raiseCase(z, m, "result", "demo", { results: [x] }),
    adopt = (m, x) => R.adoptResult(z, m, x, 1e15, who),
    adjust = (m, amount) => R.adjust(z, m, [{ u: me, amount, basis: "demo" }], 1e15, who),
    owed = (m) => R.reference(m, me);
  const cup = ["海岸盃", "Coast Cup"], league = ["城市聯賽", "City League"], open = ["湖畔公開賽", "Lakeside Open"], film = ["夏日影展", "Summer Film Festival"];
  // Still trading, or stopped before close
  const up = add(cup, "東港隊會晉級決賽嗎？", "Will East Harbor reach the final?"),
    both = add(cup, "準決賽會踢進延長賽嗎？", "Will the semi-final go to extra time?"),
    risk = add(cup, "下半場會有紅牌嗎？", "Will there be a second-half red card?", 1560, { eventStart: time(90) }),
    odd = add(league, "榜首隊會全勝收官嗎？", "Will the leaders finish unbeaten?"),
    held = add(league, "南城隊會保級成功嗎？", "Will South City stay up?"),
    halted = add(league, "最佳新人會是門將嗎？", "Will a goalkeeper be best rookie?"),
    hidden = add(league, "本季進球會破紀錄嗎？", "Will this season set a goals record?"),
    review = add(open, "決賽會打滿五盤嗎？", "Will the final go to five sets?"),
    stale = add(open, "女單冠軍會是新面孔嗎？", "Will there be a first-time women's champion?");
  // Closed
  const wait = add(open, "混雙決賽會搶七嗎？", "Will the mixed doubles final need a tie-break?", 265),
    late = add(open, "首日會因雨延賽嗎？", "Will rain delay day one?", 100),
    won = add(film, "開幕片會加映嗎？", "Will the opening film get extra screenings?", 60),
    lost = add(film, "觀眾票選會是動畫片嗎？", "Will an animation win the audience vote?", 60),
    sold = add(film, "短片獎會出現並列嗎？", "Will the short film prize be shared?", 60),
    failed = add(cup, "首場會有三球以上嗎？", "At least three goals in the first match?", 60),
    unsure = add(cup, "首場會有點球嗎？", "Will the first match have a penalty?", 60),
    voided = add(cup, "表演賽會踢滿全場嗎？", "Will the exhibition match be completed?", 60),
    early = add(league, "德比戰主隊會贏嗎？", "Will the home side win the derby?", 60),
    fixing = add(league, "德比戰會有烏龍球嗎？", "Will the derby have an own goal?", 60),
    raised = add(league, "德比戰客隊會先進球嗎？", "Will the away side score first in the derby?", 60),
    over = add(league, "德比戰上半場會和局嗎？", "Will the derby be level at half-time?", 60),
    back = add(league, "德比戰會有人戴帽嗎？", "Will the derby have a hat-trick?", 60);
  risk.riskMinutes = 30;

  at(5);
  take(won, YES, 55, 40); buy(won, me, YES, 40, 20); // the rest is canceled at close
  take(lost, YES, 62, 30);
  take(sold, YES, 45, 30); buy(sold, 0, YES, 58, 30); sell(sold, me, YES, 58, 30);
  take(failed, YES, 48, 50); take(unsure, NO, 35, 40); take(voided, YES, 60, 20);
  take(early, YES, 57, 20); make(fixing, YES, 52, 25); take(raised, YES, 41, 30);
  take(over, YES, 66, 20); take(back, YES, 50, 20); take(late, NO, 44, 25);
  at(62);
  pay(won, YES); pay(lost, NO); pay(sold, YES); pay(failed, YES, { 1: "failed" }); pay(unsure, NO, { 1: "unknown" });
  notice(voided, -1); adopt(voided, -1); R.closeCase(z, voided, who);
  R.raiseCase(z, early, "close", "demo"); adjust(early, face / 2); R.releaseCase(z, early, who); pay(early, YES); R.closeCase(z, early, who);
  pay(fixing, YES); pay(raised, NO); pay(over, YES); pay(back, YES);
  at(80);
  notice(fixing, NO);
  notice(raised, YES); adopt(raised, YES); adjust(raised, owed(raised)); R.closeCase(z, raised, who);
  notice(over, NO); adopt(over, NO);
  notice(back, NO); adopt(back, NO); adjust(back, owed(back)); R.closeCase(z, back, who);

  at(150);
  take(up, YES, 60, 100); buy(up, 0, YES, 68, 20); sell(up, me, YES, 68, 20);
  sell(up, me, YES, 85, 30); buy(up, 0, YES, 85, 10); // 20 shares stay locked
  buy(up, 2, NO, 28, 5); buy(up, 0, YES, 72, 5); buy(up, 0, YES, 70, 40); // a bid for part of the holding
  make(both, YES, 58, 40); take(both, NO, 47, 25);
  buy(risk, me, YES, 40, 25); // expires at 180
  take(odd, YES, 64, 20); odd.fills[0].anomaly = true;
  take(held, YES, 52, 30); buy(held, me, YES, 45, 10);
  take(halted, NO, 38, 45); sell(halted, me, NO, 60, 10);
  take(hidden, YES, 33, 60); take(stale, NO, 44, 30); take(wait, YES, 71, 35);
  at(200);
  take(review, YES, 50, 20); buy(review, me, YES, 41, 10);
  buy(both, me, YES, 42, 15); drop(both, 42, "user");
  buy(both, 2, NO, 52, 10); buy(both, me, YES, 48, 30, true);
  buy(both, me, YES, 44, 30); drop(both, 44, "limit");
  at(220); B.setDisplay(z, held, false);
  at(225); B.setHold(z, halted, true); B.setHold(z, hidden, true); B.setDisplay(z, hidden, false);
  at(235); buy(review, 2, NO, 34, 10); buy(review, me, YES, 66, 10);
  at(236); R.raiseCase(z, review, "close", "demo", { newClose: time(230) });
  buy(both, me, YES, 43, 60);
  at(240); drop(both, 43, "day");
  at(255); buy(risk, 2, NO, 50, 50); buy(risk, me, YES, 50, 120);
  buy(both, me, YES, 46, 30); buy(both, me, YES, 45, 20);
  at(262);
  buy(both, me, YES, 41, 25); drop(both, 41, "user");
  // The wallet has not confirmed this refund, so it is not in the balance yet.
  z.cash[me] -= z.ledger.shift().delta; both.canceled[0].refundPending = true;
  at(270);
  (z.ops ??= {}).markets = { ...z.ops.markets, [late.id]: { missed: true } };
  stale.source.fresh = false;
  return { hold: { i: up.id, ref: "REQ-1", d: YES, sell: false, p: 70, q: 10, startedAt: Date.now(), status: "checking" },
    cancel: { mid: both.id, n: both.orders.find((o) => o.u === me && o.p === 45).n } };
}
const all = (tab) => async () => {
  const x = sampleTrades(s);
  put();
  window.__pm5PendingHold(x.hold);
  window.__pm5PendingCancel(x.cancel);
  c("mytab:" + tab);
  scrollTo(0, 0);
};

// [id, title, query, what to check, { run, back: needs the back office or special timing, pc: also shown on desktop }]
const list = [
  ["site", "側選單入口", [
    ["site-pm", "側選單的預測市場入口", A, "緊接提款、存款下方。桌面固定在左欄，收合時只留圖示；手機由左上選單鈕打開", { run: () => c("menu"), pc: 1 }],
  ]],
  ["list", "市場列表", [
    ["list", "市場列表（預設：交易中）", L, "議題標題有底色，題目縮排在下方；報價先看百分比，下方是每份金額；兩側各自報價，不稱為勝率", { pc: 1 }],
    ["list-hold", "有持倉時的摘要列", L, "列表上方多一行持倉估值與未實現損益，點了進我的交易", { run: () => { both(); put(); }, pc: 1 }],
    ["list-orders", "有掛單時的筆數", L, "右上我的交易圖示顯示掛單筆數", { run: () => { B.order(s, 0, 1, 0, false, 50, 20); put(); } }],
    ["list-guest", "訪客列表", G + "&view=market", "可瀏覽；右上是登入"],
    ["list-b", "B 站（主語系英文、紐約時間）", "site=B&user=beta&lang=en&view=market", "題目用站點主語系，時間用站點時區", { run: () => { B.advance(s, s.ms[3].source.start); put(); }, back: 1 }],
    ["list-inr", "印度盧比站的市場列表", "site=C&user=beta&lang=en&view=market", "題目用英文，百分比與其他站相同，下方金額用 ₹", { pc: 1 }],
    ["list-lang", "介面語系與題目語系不同", L + "&lang=en", "介面是英文，題目維持繁中並提示"],
    ["list-filter", "篩選展開", L, "子分類與排序，可清除", { run: () => c("adv") }],
    ["list-search", "搜尋無結果", L, "保留條件，可清除篩選；輸入法組字中不觸發搜尋", { run: async () => { v("q", "zzz"); await wait(400); } }],
    ["list-fav", "收藏為空", L, "文案與「篩選無結果」不同", { run: () => c("fav") }],
    ["list-preopen", "即將開盤", L, "唯讀，顯示開盤時間，不提供預掛", { run: () => { B.setDisplay(s, s.ms[3], true); put(); v("status", "preopen"); }, back: 1 }],
    ["list-paused", "已暫停", L, "說明掛單已撤銷", { run: () => { B.setHold(s, s.ms[0], true); put(); v("status", "paused"); }, back: 1 }],
    ["list-unverified", "待核對", L, "有待核對的題目時，狀態選單才出現這一項", { run: () => { s.ms[0].source.fresh = false; put(); v("status", "unverified"); }, back: 1 }],
    ["list-pending", "待開獎", L, "狀態文字取代兩側價格", { run: () => { end(); put(); v("status", "pending"); }, back: 1 }],
    ["list-settled", "已結算", L, "顯示結果與每份派付", { run: () => { buy(); end(); pay(); put(); v("status", "settled"); }, back: 1 }],
    ["list-void", "已作廢", L, "先判斷作廢再判斷結果，否則會誤寫成 NO 獲勝", { run: () => { buy(); end(); voided(); put(); v("status", "settled"); }, back: 1 }],
    ["list-hour", "最後一小時倒數", L, "倒數取代截止時間，不閃爍", { run: () => { B.advance(s, s.ms[0].source.officialEnd - 20 * 6e4); put(); }, back: 1 }],
    ["list-resort", "有更新，等待重排", L, "價格原位更新，按「重排」後順序才變", { run: async () => { await wait(50); for (const m of [s.ms[0], s.ms[1]]) B.cancelOrders(s, m, () => true, "user"); B.order(s, 2, 2, 0, false, 40, 20); put(); }, back: 1 }],
    ["list-loading", "載入中", L, "骨架列", { run: () => window.__pm5SetLoadState("loading"), back: 1 }],
    ["list-error", "載入失敗", L, "「重試」保留原篩選", { run: () => window.__pm5SetLoadState("error"), back: 1 }],
    ["list-none", "本站沒有已發布的市場", L, "文案與「篩選無結果」不同", { run: () => { s.ms.forEach((m) => { m.on = m.visible = false; }); put(); }, back: 1 }],
  ]],
  ["detail", "題目詳情", [
    ["detail", "題目詳情（交易中）", M, "規則預設展開；手機底部固定 YES、NO 價格，桌面右側固定下單區", { pc: 1 }],
    ["detail-hold", "題目詳情，有持倉", M, "你的持倉每邊一行，各有賣出鈕", { run: () => { both(); put(); }, pc: 1 }],
    ["detail-idr", "大面額幣別（IDR，符號 Rp）", "site=B&user=beta&m=3&side=YES&ticket=1", "幣別跟隨站點，一份總值 Rp1,000；價格、快捷金額、手續費與餘額都用原幣，顯示 2 位小數", { run: () => { B.advance(s, s.ms[3].source.start); B.order(s, 3, 2, 1, false, 40, 100); put(); v("ordtype", "quick"); }, back: 1, pc: 1 }],
    ["detail-inr", "印度盧比站（INR，符號 ₹）", "site=C&user=beta&lang=en&m=0&side=YES&ticket=1", "一份總值 ₹10，快捷 100、500、1,000、2,000；60% 即每份 ₹6.00；時區 GMT+5:30", { pc: 1 }],
    ["detail-history", "成交紀錄", M, "每次 20 筆，異常價有標記", { run: () => { buy(); put(); c("history"); } }],
    ["detail-preopen", "即將開盤", A + "&m=3&side=YES", "只顯示開盤與截止時間，沒有底部價格列", { run: () => { B.setDisplay(s, s.ms[3], true); put(); }, back: 1 }],
    ["detail-paused", "已暫停", M, "停用買賣，持倉保留", { run: () => { buy(); B.setHold(s, s.ms[0], true); put(); }, back: 1 }],
    ["detail-held", "持有至結算", M, "站點停止展示後不能買賣，沒有下單欄位；持倉保留到開獎派付", { run: () => { buy(); B.setDisplay(s, s.ms[0], false); put(); }, back: 1, pc: 1 }],
    ["detail-unverified", "待核對", M, "顯示原因", { run: () => { s.ms[0].source.fresh = false; put(); }, back: 1 }],
    ["detail-pending", "待開獎", M, "顯示持倉與結算進度入口", { run: () => { buy(); end(); put(); }, back: 1 }],
    ["detail-settled", "已結算", M, "官方結果、實際入帳、本題損益", { run: () => { buy(); end(); pay(); put(); }, back: 1 }],
    ["detail-void", "作廢結算", M, "每份 ₹5.00，手續費另退", { run: () => { buy(); end(); voided(); put(); }, back: 1 }],
    ["detail-off", "題目未發布或已下架", A + "&m=5&side=YES", "只顯示返回本站市場的提示"],
  ]],
  ["ticket", "下單頁", [
    ["ticket", "快速買入", T, "金額置中，含手續費；快捷金額超過餘額或限額時停用"],
    ["ticket-limit", "限價買入", T, "右上選單切換；價格填 1–99 的整數（%），下方即時換算每份金額；整份，可選沒成交就取消", { run: () => v("ordtype", "limit") }],
    ["ticket-more", "明細與情境展開", T, "保護價、費用，以及猜對、猜錯、作廢三種損益", { run: () => { $(".pv-more").open = true; at(".pv-more", "start"); scrollBy(0, -120); } }],
    ["ticket-sell", "快速賣出", T, "賣出用藍色；比例向下取整", { run: () => { bid(); put(); c("sell"); } }],
    ["ticket-sell-none", "沒有可賣的份數", T, "數量與比例全部停用並說明原因", { run: () => c("sell") }],
    ["ticket-noask", "沒有賣方報價", L, "自動改用限價，價格留空，不顯示假價格", { run: () => c("open:2:0:t") }],
    ["ticket-over", "超過站點限額", T, "單筆、未成交買單、掛單數、每日、持倉五種上限，各有文字", { run: () => { limit("60", "900"); at(".preview"); } }],
    ["ticket-guest", "訪客", G + "&m=0&side=YES&ticket=1", "不顯示餘額，按鈕是「登入後交易」"],
  ]],
  ["order", "確認與送單", [
    ["order-login", "需要登入", L.replace("beta", "guest"), "登入後回到原題並保留輸入，絕不自動送單", { run: () => c("fav") }],
    ["order-confirm", "確認買入", T, "方向、保護價、預計成交、先扣金額、三種損益全部列出", { run: () => c("review"), pc: 1 }],
    ["order-confirm-sell", "確認賣出", T, "預計已實現損益與剩餘份數", { run: () => { bid(); put(); c("sell"); v("qty", "40"); c("review"); } }],
    ["order-updated", "確認中報價變動，仍有效", T, "原地更新試算，保護價不變，可以送出", { run: () => { c("review"); s.ms[0].orders.find((o) => o.d === 1 && o.u === 2).q = 30; put(); }, back: 1 }],
    ["order-expired", "試算過期", T, "要按「重新試算」才能送出", { run: async () => { c("review"); const n = Date.now; Date.now = () => n() + 31000; await wait(700); Date.now = n; } }],
    ["order-closed", "確認中市場停止", T, "只剩「返回」", { run: () => { c("review"); B.setHold(s, s.ms[0], true); put(); }, back: 1 }],
    ["order-full", "全部成交", T, "成交份數、均價、手續費、實付", { run: send }],
    ["order-rest", "部分成交，其餘掛單", T, "列出掛單已扣款", { run: () => { limit("60", "150"); send(); } }],
    ["order-part", "部分成交，其餘取消", T, "寫清楚取消幾份", { run: () => { limit("60", "150"); document.getElementById("ioc").click(); send(); } }],
    ["order-open", "未成交，已掛單", T, "金額已扣，尚未成交", { run: () => { limit("50", "20"); send(); } }],
    ["order-nofill", "未成交，已取消", T, "沒有保留任何款項", { run: () => { c("review"); B.cancelOrders(s, s.ms[0], () => true, "user"); save(); c("send"); at(".result"); }, back: 1 }],
    ["order-checking", "扣款確認中", T, "鎖住重送，只能查單；正式版重新整理後仍要保留", { run: () => { hold(); at("#ticket-msg"); }, back: 1 }],
    ["order-timeout", "送單逾時待查", T, "查無回應不等於沒有受理", { run: () => { hold(); c("checkHold"); at("#ticket-msg"); }, back: 1 }],
    ["order-offline", "斷線", T, "保留輸入、停止送單，恢復後重新試算", { run: () => dispatchEvent(new Event("offline")), back: 1 }],
  ]],
  ["my", "我的交易", [
    ["my", "持倉", MY, "先看估值與未實現損益；每邊一行，兩邊都有時提示不會互相抵銷", { run: () => { both(); put(); }, pc: 1 }],
    ["my-open", "持倉展開", MY, "鎖定、可售、含費成本、均價與賣出", { run: () => { both(); B.order(s, 0, 1, 0, true, 70, 5); put(); $(".prow").open = true; at(".prow", "start"); scrollBy(0, -80); } }],
    ["my-balance", "餘額與估值方式", MY, "可售試算只用最佳買價，沒有買單的份數不估", { run: () => { both(); put(); $('[data-k="mysum"]').open = true; c("val:sell"); } }],
    ["my-empty", "沒有持倉", MY, "提供返回市場的入口"],
    ["my-guest", "訪客", G + "&view=my", "需要登入"],
    ["my-hidden", "站點停止展示後的持倉", MY, "標示「持有至結算」，沒有賣出鈕", { run: () => { buy(); B.setDisplay(s, s.ms[0], false); put(); }, back: 1 }],
    ["my-orders", "委託", MY, "成交進度、剩餘份數、已扣款", { run: () => { B.order(s, 0, 1, 0, false, 60, 120); B.order(s, 1, 1, 0, false, 50, 20); put(); c("mytab:orders"); }, pc: 1 }],
    ["my-expired", "已撤銷的委託", MY, "每筆列出原因、時間、撤銷份數和退回金額", { run: () => { for (const [p, q, w] of [[50, 20, "limit"], [48, 10, "expired"], [45, 10, "user"]]) { B.order(s, 0, 1, 0, false, p, q); const o = s.ms[0].orders.find((x) => x.u === 1); o.exp = s.now; B.cancelOrders(s, s.ms[0], (x) => x === o, w); } put(); c("mytab:orders"); }, back: 1 }],
    ["my-cancel", "撤單確認", MY, "列出退回金額；另一個按鈕是「保留原單」", { run: () => { B.order(s, 0, 1, 0, false, 50, 20); put(); c("mytab:orders"); like("cancel:"); } }],
    ["my-cancel-check", "撤單結果待查", MY, "鎖住這一筆，不要重複送出", { run: () => { B.order(s, 0, 1, 0, false, 50, 20); s.ms[0].orders.find((o) => o.u === 1).cancelState = "unknown"; put(); c("mytab:orders"); like("cancel:"); like("doCancel:"); }, back: 1 }],
    ["my-cancel-all", "批次撤單結果", MY, "逐筆回報", { run: () => { B.order(s, 0, 1, 0, false, 50, 20); B.order(s, 0, 1, 0, false, 48, 10); put(); c("mytab:orders"); c("cancelAll:0"); c("doCancelAll:0"); } }],
    ["my-edit", "修改委託確認", MY, "先撤單，再重新排隊", { run: () => { B.order(s, 0, 1, 0, false, 50, 20); put(); c("mytab:orders"); like("edit:"); } }],
    ["my-edit-filled", "修改時原單已成交", MY, "不開修改表單，改看成交", { run: () => { B.order(s, 0, 1, 0, false, 58, 20); put(); c("mytab:orders"); const e = $('[data-a^="edit:"]'), a = e.dataset.a.replace("edit", "doEdit") + ":20"; B.order(s, 0, 0, 1, false, 42, 20, true); save(); e.click(); c(a); }, back: 1 }],
    ["my-fills", "成交", MY, "每筆獨立一列", { run: () => { both(); put(); c("mytab:fills"); }, pc: 1 }],
    ["my-fills-none", "成交查無結果", MY, "可清除查詢", { run: () => { both(); put(); c("mytab:fills"); v("fq", "A-O999"); } }],
  ]],
  ["my-all", "我的交易完整範例", [
    ["my-all", "持倉：所有狀況", MY, "同一份資料可切換四個分頁。交易中、兩邊都有、部分掛賣、無參考價、持有至結算、暫停、核對中、待核對、待開獎、派付失敗、入帳待查", { run: all("pos"), back: 1, pc: 1 }],
    ["my-all-orders", "委託：所有狀況", MY, "扣款確認中、掛單、部分成交、掛賣、有期限、撤單待查，以及每一種撤銷原因和退款處理中", { run: all("orders"), back: 1, pc: 1 }],
    ["my-all-fills", "成交：所有狀況", MY, "買入、賣出、吃單、掛單，另有核對中與異常價標記", { run: all("fills"), back: 1, pc: 1 }],
    ["my-all-settle", "結算：所有狀況", MY, "等待結果、逾時重查、猜對、猜錯、已全部賣出、派付失敗、入帳待查、作廢退費、更正中、補派、多領、已返還", { run: all("settle"), back: 1, pc: 1 }],
  ]],
  ["settle", "結算", [
    ["settle-wait", "等待官方結果", MY, "正常等待，不要寫成錯誤", { run: () => { buy(); end(); timeline(); }, back: 1 }],
    ["settle-paid", "派付完成", MY, "時間軸與淨入帳", { run: () => { buy(); end(); pay(); timeline(); }, back: 1, pc: 1 }],
    ["settle-failed", "派付失敗", MY, "沒入帳的不計入餘額與損益", { run: () => { buy(); end(); pay({ 1: "failed" }); timeline(); }, back: 1 }],
    ["settle-check", "入帳待查", MY, "不可寫成失敗", { run: () => { buy(); end(); pay({ 1: "unknown" }); timeline(); }, back: 1 }],
    ["settle-void", "作廢與退費", MY, "退費獨立一行", { run: () => { buy(); end(); voided(); timeline(); }, back: 1 }],
    ["settle-fixing", "官方更正，處理中", MY, "不預先說會扣款", { run: () => { buy(); end(); pay(); notice(1); timeline(); }, back: 1 }],
    ["settle-early", "人工核定補款", MY, "寫明補了多少，與派付分開", { run: () => { buy(); end(); R.raiseCase(s, s.ms[0], "close", "demo"); R.adjust(s, s.ms[0], [{ u: 1, amount: 5e6 }], 5e8, who); R.releaseCase(s, s.ms[0], who); pay(); timeline(); }, back: 1 }],
    ["settle-overpaid", "更正後多領", MY, "顯示多領金額，不自動扣款", { run: () => { buy(); end(); pay(); notice(1); adopt(1); timeline(); }, back: 1 }],
  ]],
  ["wallet", "錢包與帳戶", [
    ["wallet", "錢包帳變", A + "&view=wallet", "下單扣款、退款逐筆列出原因和委託號，每筆都有變動後餘額", { run: () => { both(); B.order(s, 1, 1, 0, false, 50, 20); B.order(s, 1, 1, 0, false, 45, 10); B.cancelOrders(s, s.ms[1], (o) => o.u === 1 && o.p === 45, "user"); put(); }, pc: 1 }],
    ["wallet-one", "只看一題的帳變", MY, "從結算進入，可切回全部", { run: () => { buy(); end(); pay(); put(); c("mytab:settle"); c("walletM:0"); }, back: 1 }],
    ["wallet-owed", "派付未入帳", A + "&view=wallet", "待入帳另列，不加進餘額", { run: () => { buy(); end(); pay({ 1: "failed" }); put(); }, back: 1 }],
    ["account", "帳戶 → 投注紀錄 → 預測市場", A + "&view=account", "唯讀，只看本人，每筆成交一列", { run: () => { both(); put(); }, pc: 1 }],
    ["account-empty", "投注紀錄為空", A + "&view=account", "與站台遊戲分頁分開"],
  ]],
  ["shared", "共用", [
    ["guide", "操作說明（5 步）", L, "可略過、可重看，入口在列表最下方", { run: () => c("guide") }],
    ["light", "淺色主題", M, "正式版跟隨站點主題", { run: () => { c("demo"); c("theme"); c("demo:close"); } }],
    ["demo", "示範面板", L, "只給 Demo 用，正式版不做", { run: () => c("demo") }],
  ]],
];
export const groups = list.map(([id, title, items]) => ({
  id, title, items: items.map(([id, title, q, check, o = {}]) => ({ id, title, q, check, run: o.run, back: !!o.back, pc: !!o.pc })),
}));

// Seeds the state's own storage key, then replays the steps on the page.
export async function run(id, key, site) {
  const x = groups.flatMap((g) => g.items).find((y) => y.id === id);
  if (!x) return;
  KEY = key;
  s = B.initial(site);
  put();
  await x.run?.();
  if (id.startsWith("list")) scrollTo(0, 0);
  document.documentElement.dataset.state = id;
}
