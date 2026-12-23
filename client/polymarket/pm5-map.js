// Screen map: every member-side screen state, one entry each. Demo only.
// self.html?state=<id>&<q> opens the state on its own data, so the normal demo data is never touched.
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
  voided = () => R.applyVoid(s, s.ms[0], R.voidPlan(s, s.ms[0])),
  limit = (p, q) => { v("ordtype", "limit"); v("price", p); v("qty", q); },
  send = () => { c("review"); c("send"); at(".result"); },
  hold = () => window.__pm5PendingHold({ i: 0, ref: "REQ-1", d: 0, sell: false, p: 60, q: 10, startedAt: Date.now(), status: "checking" }),
  timeline = () => { put(); c("mytab:settle"); at(".tl"); };

// [id, title, query, what to check, { run, back: needs the back office or special timing, pc: also shown on desktop }]
const list = [
  ["site", "站台首頁", [
    ["site-home", "站台首頁", A, "站台原有的頂欄、底欄與左欄。預測市場是首頁的一個分類", { pc: 1 }],
    ["site-pm", "首頁的預測市場區塊", A, "排在推薦之後、電子之前。點題目開題目，點價格直接開下單頁", { run: () => at("#cat-pm") }],
    ["site-guest", "訪客首頁", G, "頂欄改為登入與註冊"],
  ]],
  ["list", "市場列表", [
    ["list", "市場列表（預設：交易中）", L, "議題標題有底色，題目縮排在下方；兩側各自報價，不合成勝率", { pc: 1 }],
    ["list-hold", "有持倉時的摘要列", L, "列表上方多一行持倉估值與未實現損益，點了進我的交易", { run: () => { both(); put(); }, pc: 1 }],
    ["list-orders", "有掛單時的筆數", L, "右上我的交易圖示顯示掛單筆數", { run: () => { B.order(s, 0, 1, 0, false, 50, 20); put(); } }],
    ["list-guest", "訪客列表", G + "&view=market", "可瀏覽；右上是登入，狀態選單沒有「只轉讓」"],
    ["list-b", "B 站（主語系英文、紐約時間）", "site=B&user=beta&lang=en&view=market", "題目用站點主語系，時間用站點時區", { run: () => { B.advance(s, s.ms[3].source.start); put(); }, back: 1 }],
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
    ["list-transfer", "只轉讓", L, "沒有賣單的一側停用", { run: () => { buy(); B.setDisplay(s, s.ms[0], false); put(); v("status", "transfer"); }, back: 1 }],
    ["list-transfer-none", "只轉讓清單為空", L, "文案與一般的「篩選無結果」不同", { run: () => v("status", "transfer") }],
    ["list-hour", "最後一小時倒數", L, "倒數取代截止時間，不閃爍", { run: () => { B.advance(s, s.ms[0].source.officialEnd - 20 * 6e4); put(); }, back: 1 }],
    ["list-resort", "有更新，等待重排", L, "價格原位更新，按「重排」後順序才變", { run: async () => { await wait(50); for (const m of [s.ms[0], s.ms[1]]) B.cancelOrders(s, m, () => true, "user"); B.order(s, 2, 2, 0, false, 40, 20); put(); }, back: 1 }],
    ["list-loading", "載入中", L, "骨架列", { run: () => window.__pm5SetLoadState("loading"), back: 1 }],
    ["list-error", "載入失敗", L, "「重試」保留原篩選", { run: () => window.__pm5SetLoadState("error"), back: 1 }],
    ["list-none", "本站沒有已發布的市場", L, "文案與「篩選無結果」不同", { run: () => { s.ms.forEach((m) => { m.on = m.visible = false; }); put(); }, back: 1 }],
  ]],
  ["detail", "題目詳情", [
    ["detail", "題目詳情（交易中）", M, "規則預設展開；手機底部固定 YES、NO 價格，桌面右側固定下單區", { pc: 1 }],
    ["detail-hold", "題目詳情，有持倉", M, "你的持倉每邊一行，各有賣出鈕", { run: () => { both(); put(); }, pc: 1 }],
    ["detail-history", "成交紀錄", M, "每次 20 筆，異常價有標記", { run: () => { buy(); put(); c("history"); } }],
    ["detail-preopen", "即將開盤", A + "&m=3&side=YES", "只顯示開盤與截止時間，沒有底部價格列", { run: () => { B.setDisplay(s, s.ms[3], true); put(); }, back: 1 }],
    ["detail-paused", "已暫停", M, "停用買賣與合併，持倉保留", { run: () => { buy(); B.setHold(s, s.ms[0], true); put(); }, back: 1 }],
    ["detail-unverified", "待核對", M, "顯示原因", { run: () => { s.ms[0].source.fresh = false; put(); }, back: 1 }],
    ["detail-pending", "待開獎", M, "顯示持倉與結算進度入口", { run: () => { buy(); end(); put(); }, back: 1 }],
    ["detail-settled", "已結算", M, "官方結果、實際入帳、本題損益", { run: () => { buy(); end(); pay(); put(); }, back: 1 }],
    ["detail-void", "作廢結算", M, "每份 0.50 U，手續費另退", { run: () => { buy(); end(); voided(); put(); }, back: 1 }],
    ["detail-off", "題目未發布或已下架", A + "&m=5&side=YES", "只顯示返回本站市場的提示"],
  ]],
  ["ticket", "下單頁", [
    ["ticket", "快速買入", T, "金額置中，含手續費；快捷金額超過餘額或限額時停用"],
    ["ticket-limit", "限價買入", T, "右上選單切換；價格 0.01–0.99、整份，可選沒成交就取消", { run: () => v("ordtype", "limit") }],
    ["ticket-more", "明細與情境展開", T, "保護價、費用，以及猜對、猜錯、作廢三種損益", { run: () => { $(".pv-more").open = true; at(".pv-more", "start"); scrollBy(0, -120); } }],
    ["ticket-sell", "快速賣出", T, "賣出用藍色；比例向下取整", { run: () => { bid(); put(); c("sell"); } }],
    ["ticket-sell-none", "沒有可賣的份數", T, "數量與比例全部停用並說明原因", { run: () => c("sell") }],
    ["ticket-noask", "沒有賣方報價", L, "自動改用限價，價格留空，不顯示假價格", { run: () => c("open:2:0:t") }],
    ["ticket-over", "超過站點限額", T, "單筆、未成交買單、掛單數、每日、持倉五種上限，各有文字", { run: () => { limit("0.60", "900"); at(".preview"); } }],
    ["ticket-transfer", "只轉讓，沒有賣單", T, "買入停用；有賣單時只能立即成交，剩下的取消", { run: () => { buy(); B.setDisplay(s, s.ms[0], false); put(); }, back: 1 }],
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
    ["order-rest", "部分成交，其餘掛單", T, "列出掛單已扣款", { run: () => { limit("0.60", "150"); send(); } }],
    ["order-part", "部分成交，其餘取消", T, "寫清楚取消幾份", { run: () => { limit("0.60", "150"); document.getElementById("ioc").click(); send(); } }],
    ["order-open", "未成交，已掛單", T, "金額已扣，尚未成交", { run: () => { limit("0.50", "20"); send(); } }],
    ["order-nofill", "未成交，已取消", T, "沒有保留任何款項", { run: () => { c("review"); B.cancelOrders(s, s.ms[0], () => true, "user"); save(); c("send"); at(".result"); }, back: 1 }],
    ["order-checking", "扣款確認中", T, "鎖住重送，只能查單；正式版重新整理後仍要保留", { run: () => { hold(); at("#ticket-msg"); }, back: 1 }],
    ["order-timeout", "送單逾時待查", T, "查無回應不等於沒有受理", { run: () => { hold(); c("checkHold"); at("#ticket-msg"); }, back: 1 }],
    ["order-offline", "斷線", T, "保留輸入、停止送單，恢復後重新試算", { run: () => dispatchEvent(new Event("offline")), back: 1 }],
  ]],
  ["my", "我的交易", [
    ["my", "持倉", MY, "先看估值與未實現損益；每邊一行，兩邊都有時可以合併", { run: () => { both(); put(); }, pc: 1 }],
    ["my-open", "持倉展開", MY, "鎖定、可售、含費成本、均價與賣出", { run: () => { both(); B.order(s, 0, 1, 0, true, 70, 5); put(); $(".prow").open = true; at(".prow", "start"); scrollBy(0, -80); } }],
    ["my-balance", "餘額與估值方式", MY, "可售試算只用最佳買價，沒有買單的份數不估", { run: () => { both(); put(); $('[data-k="mysum"]').open = true; c("val:sell"); } }],
    ["my-empty", "沒有持倉", MY, "提供返回市場的入口"],
    ["my-guest", "訪客", G + "&view=my", "需要登入"],
    ["my-merge", "合併確認", MY, "取回金額與剩餘持倉", { run: () => { both(); put(); c("mergeDlg:0"); } }],
    ["my-merge-error", "合併數量錯誤", MY, "欄位旁提示並停用按鈕", { run: () => { both(); put(); v("pairs-0", "999"); at(".merge"); } }],
    ["my-hidden", "題目下架後的持倉", MY, "仍可從這裡掛賣", { run: () => { buy(); B.setDisplay(s, s.ms[0], false); put(); }, back: 1 }],
    ["my-suspended", "交易權停用", MY, "持倉保留到結算，不能買賣或合併", { run: () => { both(); B.setSuspended(s, 1, true); put(); }, back: 1 }],
    ["my-orders", "委託", MY, "成交進度、剩餘份數、已扣款", { run: () => { B.order(s, 0, 1, 0, false, 60, 120); B.order(s, 1, 1, 0, false, 50, 20); put(); c("mytab:orders"); }, pc: 1 }],
    ["my-expired", "已撤銷的委託", MY, "每筆列出原因、時間、撤銷份數和退回金額", { run: () => { for (const [p, q, w] of [[50, 20, "limit"], [48, 10, "expired"], [45, 10, "user"]]) { B.order(s, 0, 1, 0, false, p, q); const o = s.ms[0].orders.find((x) => x.u === 1); o.exp = s.now; B.cancelOrders(s, s.ms[0], (x) => x === o, w); } put(); c("mytab:orders"); }, back: 1 }],
    ["my-cancel", "撤單確認", MY, "列出退回金額；另一個按鈕是「保留原單」", { run: () => { B.order(s, 0, 1, 0, false, 50, 20); put(); c("mytab:orders"); like("cancel:"); } }],
    ["my-cancel-check", "撤單結果待查", MY, "鎖住這一筆，不要重複送出", { run: () => { B.order(s, 0, 1, 0, false, 50, 20); s.ms[0].orders.find((o) => o.u === 1).cancelState = "unknown"; put(); c("mytab:orders"); like("cancel:"); like("doCancel:"); }, back: 1 }],
    ["my-cancel-all", "批次撤單結果", MY, "逐筆回報", { run: () => { B.order(s, 0, 1, 0, false, 50, 20); B.order(s, 0, 1, 0, false, 48, 10); put(); c("mytab:orders"); c("cancelAll:0"); c("doCancelAll:0"); } }],
    ["my-edit", "修改委託確認", MY, "先撤單，再重新排隊", { run: () => { B.order(s, 0, 1, 0, false, 50, 20); put(); c("mytab:orders"); like("edit:"); } }],
    ["my-edit-filled", "修改時原單已成交", MY, "不開修改表單，改看成交", { run: () => { B.order(s, 0, 1, 0, false, 58, 20); put(); c("mytab:orders"); const e = $('[data-a^="edit:"]'), a = e.dataset.a.replace("edit", "doEdit") + ":20"; B.order(s, 0, 0, 1, false, 42, 20, true); save(); e.click(); c(a); }, back: 1 }],
    ["my-fills", "成交", MY, "每筆獨立一列；合併標為持倉操作", { run: () => { both(); B.merge(s, s.ms[0], 1, 10); put(); c("mytab:fills"); }, pc: 1 }],
    ["my-fills-none", "成交查無結果", MY, "可清除查詢", { run: () => { both(); put(); c("mytab:fills"); v("fq", "A-O999"); } }],
  ]],
  ["settle", "結算", [
    ["settle-wait", "等待官方結果", MY, "正常等待，不要寫成錯誤", { run: () => { buy(); end(); timeline(); }, back: 1 }],
    ["settle-paid", "派付完成", MY, "時間軸與淨入帳", { run: () => { buy(); end(); pay(); timeline(); }, back: 1, pc: 1 }],
    ["settle-failed", "派付失敗", MY, "沒入帳的不計入餘額與損益", { run: () => { buy(); end(); pay({ 1: "failed" }); timeline(); }, back: 1 }],
    ["settle-check", "入帳待查", MY, "不可寫成失敗", { run: () => { buy(); end(); pay({ 1: "unknown" }); timeline(); }, back: 1 }],
    ["settle-void", "作廢與退費", MY, "退費獨立一行", { run: () => { buy(); end(); voided(); timeline(); }, back: 1 }],
    ["settle-fixing", "官方更正，處理中", MY, "不預先說會扣款", { run: () => { buy(); end(); pay(); s.ms[0].notice = { d: 1, revision: 2 }; timeline(); }, back: 1 }],
    ["settle-early", "截止提前，已人工結案", MY, "補派與待追回分開寫，待追回不扣款", { run: () => { buy(); end(); R.applyD2(s, s.ms[0], { status: "adjusted", suspectFills: [s.ms[0].fills[0].ref], suspectMerges: [] }, [{ u: 1, amount: -3e6, note: "demo" }, { u: 2, amount: 5e6, note: "demo" }], 5e8); pay(); timeline(); }, back: 1 }],
    ["settle-overpaid", "更正後多領", MY, "由客服聯繫，不自動扣款", { run: () => { buy(); end(); pay(); s.ms[0].notice = { d: 1, revision: 2 }; R.applyCorrection(s, s.ms[0], R.correctionPlan(s, s.ms[0], 1, 1e9), 1e9); timeline(); }, back: 1 }],
  ]],
  ["wallet", "錢包與帳戶", [
    ["wallet", "錢包帳變", A + "&view=wallet", "下單扣款、退款逐筆列出原因和委託號，每筆都有變動後餘額", { run: () => { both(); B.order(s, 1, 1, 0, false, 50, 20); B.order(s, 1, 1, 0, false, 45, 10); B.cancelOrders(s, s.ms[1], (o) => o.u === 1 && o.p === 45, "user"); put(); }, pc: 1 }],
    ["wallet-one", "只看一題的帳變", MY, "從結算進入，可切回全部", { run: () => { buy(); end(); pay(); put(); c("mytab:settle"); c("walletM:0"); }, back: 1 }],
    ["wallet-owed", "派付未入帳", A + "&view=wallet", "待入帳另列，不加進餘額", { run: () => { buy(); end(); pay({ 1: "failed" }); put(); }, back: 1 }],
    ["account", "帳戶 → 投注紀錄 → 預測市場", A + "&view=account", "唯讀，只看本人，每筆成交一列", { run: () => { both(); put(); }, pc: 1 }],
    ["account-empty", "投注紀錄為空", A + "&view=account", "與站台遊戲分頁分開"],
    ["account-games", "站台遊戲分頁", A + "&view=account", "佔位畫面，正式版接站台原頁", { run: () => c("betcat:games") }],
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
