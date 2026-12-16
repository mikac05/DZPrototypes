import {
  list,
  load,
  initial,
  key,
  save,
  reserveFor,
  price,
  mode,
  makerQuote,
  reducing,
  free,
  held,
  sellable,
  action,
  active,
  pendingDrills,
  clear,
  audit,
  totals,
} from "./market3.js";
const $ = (x) => document.querySelector(x),
  ops = document.body.classList.contains("ops"),
  root = ops ? "../../client/polymarket/" : "./",
  admin = ops ? "./" : "../../backoffice/polymarket/",
  args = new URLSearchParams(location.search);
let site = args.get("site") === "B" ? "B" : "A",
  user = args.get("user") === "alpha" ? "alpha" : "beta",
  lang = ["zh-TW", "en", "zh-CN"].indexOf(args.get("lang")),
  i = Math.max(0, Math.min(2, Number(args.get("m")) | 0)),
  page = ops
    ? "ops"
    : args.has("practice")
      ? "play"
      : args.has("m")
        ? "trade"
        : "home",
  s = load(site),
  d = 0,
  sell = false,
  tab = 0,
  role = "值班",
  notice,
  preview;
if (lang < 0 || ops) lang = 0;
const dialog = $("dialog"),
  t = (a, b, c) => [a, b, c || a][lang],
  title = (j) => list[j][lang],
  src = (j) => list[j][lang + 5],
  money = (c) => (c / 100).toFixed(2),
  px = (n) => (n / 1000).toFixed(3),
  pct = (n) => +(n / 10).toFixed(1) + "%",
  clock = (n) =>
    new Date(Date.UTC(2027, 0, 1, 12) + n * 1000)
      .toISOString()
      .slice(5, 19)
      .replace("T", " "),
  name = (u) =>
    u === "alpha"
      ? t("甲", "Alex", "甲")
      : u === "beta"
        ? t("乙", "Bo", "乙")
        : t("測試群", "Pool", "测试群"),
  side = (v) => [t("是", "Yes"), t("否", "No"), t("無效", "Void", "无效")][v],
  tag = (x, cl = "") => '<span class="tag ' + cl + '">' + x + "</span>",
  row = (a, b) =>
    '<div class="line row"><span>' +
    a +
    "</span><strong>" +
    b +
    "</strong></div>",
  stats = (arr) =>
    '<div class="stats">' +
    arr
      .map(
        ([a, b]) =>
          '<div class="stat"><small>' + a + "</small><b>" + b + "</b></div>",
      )
      .join("") +
    "</div>",
  btn = (a, b, cl = "", off = false) =>
    '<button data-a="' +
    a +
    '" class="' +
    cl +
    '" ' +
    (off ? "disabled" : "") +
    ">" +
    b +
    "</button>",
  select = (id, opts, v) =>
    '<select aria-label="' +
    id +
    '" id="' +
    id +
    '">' +
    opts
      .map(
        ([k, l]) =>
          '<option value="' +
          k +
          '" ' +
          (k == v ? "selected" : "") +
          ">" +
          l +
          "</option>",
      )
      .join("") +
    "</select>",
  empty = () =>
    '<p class="muted">' + t("尚無紀錄", "No records yet", "暂无记录") + "</p>",
  track = (v) =>
    '<div class="track"><i style="width:' + pct(v) + '"></i></div>',
  market = () => s.markets[i],
  acc = () => s.accounts[user],
  query = () =>
    "?site=" +
    site +
    "&user=" +
    user +
    "&lang=" +
    ["zh-TW", "en", "zh-CN"][lang],
  phase = (m) => tag(label(m.phase), m.phase === "open" ? "ok" : "warn");
function label(k) {
  return (
    {
      session: t("分時交易", "Trading sessions", "分时交易"),
      break: t("休市", "Intermission", "休市"),
      cap: "造市設定生效",
      scheduled: "已排定調整",
      open: t("交易中", "Open"),
      halt: t("暫停", "Paused", "暂停"),
      closed: t("待判定", "Closed"),
      review: t("待覆核", "In review", "待复核"),
      pending: t("初判", "Provisional"),
      dispute: t("異議中", "Disputed", "异议中"),
      final: t("已結算", "Settled", "已结算"),
      live: t("委託中", "Working", "委托中"),
      cancel: t("已撤銷", "Cancelled", "已撤销"),
      expired: t("撤餘", "Expired", "撤余"),
      filled: t("全成", "Filled"),
      fill: t("成交", "Fill"),
      thin: t(
        "限價內可成交量不足",
        "Insufficient depth at limit",
        "限价内可成交量不足",
      ),
      missLimit: t("批次價未達限價", "Limit not met", "批次价未达限价"),
      merge: t("完整組合併", "Merge pairs", "完整组合并"),
      COOL: t(
        "合併後請等 3 秒再試",
        "Wait 3s after merging",
        "合并后请等 3 秒再试",
      ),
      payout: t("結算入帳", "Settlement", "结算入账"),
      delay: t("行情延遲", "Stale feed", "行情延迟"),
      risk: t("風險上限", "Risk limit", "风险上限"),
      jump: t("行情跳動", "Price jump", "行情跳动"),
      leak: t("提前揭曉", "Early release", "提前揭晓"),
      deadline: t("已截止", "Cutoff"),
      close: t("已停售", "Closed"),
      resume: t("恢復交易", "Resumed", "恢复交易"),
      pick: t("已鎖答", "Locked", "已锁答"),
      case: t("客服案件", "Support", "客服工单"),
      appeal: t("提出異議", "Dispute", "提出异议"),
      CASH: t("可用餘額不足", "Insufficient balance", "可用余额不足"),
      SHARES: t("可售份額不足", "Insufficient shares", "可售份额不足"),
      DUP: t(
        "同題限一筆委託，請先撤單",
        "Cancel your existing order first",
        "同题限一笔委托，请先撤单",
      ),
      STALE: t(
        "狀態已改變，請重新確認",
        "State changed. Review again.",
        "状态已改变，请重新确认",
      ),
      LOCK: "Use HTTPS / localhost",
      INVALID: t(
        "請檢查數量、價格與操作狀態",
        "Check quantity, price and status",
        "请检查数量、价格及状态",
      ),
    }[k] || k
  );
}
const photo = (j) =>
  'style="--pic:url(' + root + "assets/market-" + list[j][3] + '.jpg)"';
const globalLabel = () => t("全球參考", "Global reference", "全球参考"),
  localLabel = () => t("本站最近成交", "Last local fill", "本站最近成交"),
  last = (m) => m.history.at(-1)?.p;
const sample = () =>
  t("合成資料 · 不可兌現", "Simulated · No cash value", "模拟数据 · 不可兑现");
function head() {
  return `<header><div class="bar"><b><span class="logo">N</span>NGSS3　${ops ? "市場營運" : t("預測市場", "Predictions", "预测市场")}</b><div class="flex">${tag("Demo · " + site)}${
    ops
      ? select(
          "role",
          ["值班", "裁定", "覆核", "財務"].map((a) => [a, a]),
          role,
        )
      : select(
          "lang",
          [
            [0, "繁中"],
            [2, "简中"],
            [1, "EN"],
          ],
          lang,
        ) +
        btn(
          "mine",
          name(user) +
            " · " +
            t("錢包", "Wallet", "钱包") +
            " " +
            money(free(s, user)) +
            " U",
        )
  }</div></div></header>
<main><nav>${
    ops
      ? '<a href="' +
        root +
        "self.html" +
        query() +
        "&m=" +
        i +
        '">玩家端 ↗</a>'
      : '<a href="./ngss3.html' +
        query() +
        '&mode=self-v3&category=prediction">← NGSS3</a>' +
        [
          ["home", t("市場", "Markets", "市场")],
          ["play", t("每日三題", "Daily trio", "每日三题")],
          ["mine", t("持倉與委託", "Portfolio", "持仓与委托")],
        ]
          .map(([k, v]) => btn(k, v, page === k ? "on" : ""))
          .join("")
  }<a href="${root}learn.html${query()}">${t("說明中心", "Guide · 中文", "说明中心")} ↗</a><small style="margin-left:auto">${sample()}</small></nav>`;
}
function lobby() {
  const f =
    [s.markets[s.featured], ...s.markets].find((m) => m.phase === "open")?.id ??
    0;
  return `<section class="hero" ${photo(f)}><div class="eyebrow">0${f + 1} / 03　 ·　${t("本日焦點", "Spotlight", "今日焦点")}</div><h1>${title(f)}</h1><p>${globalLabel()}　${pct(s.markets[f].ref)}　 ·　${t("截止", "Closes")} ${clock(s.markets[f].deadline)} UTC</p><p>${t("限價相符才成交，可能無法賣出。也可以先免費預測，揭曉後回來看結果。", "Orders may not fill. You can also make a free pick and return for the recap.", "限价相符才成交，可能无法卖出。也可以先免费预测，揭晓后回来看结果。")}</p><div class="flex">${btn("play", Object.keys(acc().picks).length ? t("我的預測與回顧", "My picks & recaps", "我的预测与回顾") : t("免費挑戰三題", "Free challenge", "免费挑战三题"), "primary")}${btn("trade:" + f, t("查看市場", "View market", "查看市场") + " →")}</div></section><div class="row"><h2>${t("今日市場", "Markets today", "今日市场")}</h2><small>${clock(s.now)} UTC</small></div><div class="grid">${s.markets.map((m) => `<article class="card" ${photo(m.id)}><div class="photo">${phase(m)}</div><div class="inside"><small>${availability(m)}</small><h3>${title(m.id)}</h3><div class="row"><small>${globalLabel()}</small><b class="yes">${m.reason === "delay" ? label("delay") : pct(m.ref)}</b></div>${m.reason === "delay" ? "" : track(m.ref)}<div class="row"><small>${localLabel()}</small>${last(m) ? pct(last(m)) : "—"}</div><small>UTC · ${clock(m.deadline)}</small><hr>${btn("trade:" + m.id, t("看詳情", "Details", "看详情") + " →")}</div></article>`).join("")}</div>
<section class="row"><div><div class="eyebrow">DAILY 03</div><h2>${t("今天，你比市場看得準嗎？", "Can you beat the market?", "今天，你比市场看得准吗？")}</h2>${t("選信心程度，終局後與開盤共識比一比。", "Pick a probability and compare after settlement.", "选信心程度，终局后与开盘共识比较。")}</div>${btn("play", Object.keys(acc().picks).length + " / 3 →", "green")}</section>`;
}
function chart(m) {
  const h = m.history.slice(-24),
    x = (j) => 32 + (490 * j) / Math.max(1, h.length - 1),
    y = (p) => 164 - p * 0.14;
  return `<svg class="chart" viewBox="0 0 550 190" role="img" aria-label="${localLabel()}">${[0, 500, 1000].map((n) => '<path stroke="#dbe5ee" d="M30 ' + y(n) + 'H532"/><text fill="#637891" y="' + (y(n) - 5) + '" x="2" font-size="12">' + pct(n) + "</text>").join("")}<path stroke="#d4932a" stroke-dasharray="6 4" stroke-width="2" d="M32 ${y(m.ref)}H530"/><polyline fill="none" stroke="#1365cc" stroke-width="3" points="${h.map((a, j) => x(j) + "," + y(a.p)).join(" ")}"/>${h.map((a, j) => '<circle cx="' + x(j) + '" cy="' + y(a.p) + '" r="5" fill="#1365cc"><title>#' + a.round + " · " + px(a.p) + "</title></circle>").join("")}${h.length ? "" : '<text x="275" y="65" text-anchor="middle" fill="#536b83">' + t("尚無本站成交", "No local trades yet", "暂无本站成交") + "</text>"}</svg>`;
}
function decision(m) {
  return `<section><h3>${t("判定依據", "Resolution", "判定依据")} · M${i + 1} / v1</h3><p>${src(i)}</p><small>${t("截止", "Cutoff")} ${clock(m.deadline)} UTC · ${t("預定公告", "Release", "预定公告")} ${clock(m.deadline + 900)} UTC</small><div class="hint">${t("每份答對得 1，答錯得 0。無效各付 0.5，依終局持倉計算。", "Each winning share pays 1, losing 0, void 0.5 to final holders.", "每份猜对得 1，猜错得 0。无效各付 0.5，按最终持仓计算。")}</div>${m.proposal != null && m.phase !== "review" ? row(label(m.phase), side(m.proposal)) + "<p>" + evidence(m) + "</p>" : ""}${m.phase === "pending" ? row(t("異議截止", "Dispute deadline", "异议截止"), clock(m.until ?? 0) + " UTC") + btn("appeal", label("appeal"), "", s.now >= m.until) : ""}${m.phase === "dispute" ? label("dispute") : ""}</section>`;
}
function evidence(m) {
  return (
    t("合成證據", "Demo evidence", "模拟证据") +
    " #M" +
    (m.id + 1) +
    "-" +
    m.proposal +
    " · " +
    (m.proposal === 2
      ? t(
          "主備來源均無法判定",
          "Neither source available",
          "主备来源均无法判定",
        )
      : src(m.id) + " → " + side(m.proposal))
  );
}
const peer = () => t("純玩家互撮", "Players only", "纯玩家互撮");
function hours(m) {
  if (!["open","break","halt"].includes(m.phase)) return "";
  return row(t("交易時段 UTC","Sessions UTC","交易时段 UTC"), "12:00–"+clock(m.pause).slice(6,11)+" / "+clock(m.restart).slice(6,11)+"–"+clock(m.deadline).slice(6,11)) +
    (m.phase === "break" ? '<p class="hint">'+t("休市已撤餘單，持倉保留。下次開市前無法退出。","Unfilled orders cancelled. Positions carry over. No exits until reopening.","休市已撤余单，持仓保留。下次开市前无法退出。")+"</p>" : "");
}
function preset(v) {
  if (v === -1) return peer();
  return v === 0
    ? t("只降險", "Reduce only", "只降险")
    : v * 10 + t(" 份 / 批", " shares / batch", " 份 / 批");
}
function availability(m) {
  if (m.phase !== "open") return label(m.phase);
  if (m.peerOnly)
    return t(
      "跳價復盤 · 本題僅玩家互撮",
      "Post-jump · peers only until close",
      "跳价复盘 · 本题仅玩家互撮",
    );
  if (!m.cap) return peer();
  if (m.reopening)
    return t(
      "復盤首批 · 僅玩家互撮",
      "First batch · peers only",
      "复盘首批 · 仅玩家互撮",
    );
  if (Math.abs(price(m) - m.ref) > 80)
    return t(
      "偏離參考 · 僅玩家互撮",
      "Outside band · peers only",
      "偏离参考 · 仅玩家互撮",
    );
  if (reducing(m))
    return t(
      "只降險 · 玩家仍可互撮",
      "Reduce only · peer matching open",
      "只降险 · 玩家仍可互撮",
    );
  return t("造市上限 ", "Maker cap ", "造市上限 ") + preset(m.cap);
}
function depth(m) {
  if (!m.cap) return '<p class="hint">'+t("有對手且限價相符才成交，可能只成交一部分。休市會撤回餘單，持倉仍保留。","A compatible counterparty is required. Fills may be partial or zero. Resting orders expire at intermission, positions carry over.","有对手且限价相符才成交，可能只成交一部分。休市会撤回余单，持仓仍保留。")+"</p>";
  const sizes = [...new Set([1, 5, 10, Math.abs(m.x), 20 - Math.abs(m.x)])]
    .filter((k) => k > 0 && k <= m.cap)
    .sort((a, b) => a - b);
  const at = (k) => {
    const v = makerQuote(m, k);
    return v == null ? "—" : px(v);
  };
  return (
    '<p class="hint">' +
    availability(m) +
    (m.nextMode != null
      ? " · " + t("下批", "Next batch") + " " + preset(m.nextMode)
      : "") +
    "</p>" +
    sizes
      .map((k) =>
        row(k * 10 + " " + t("份", "shares"), at(k) + "　/　" + at(-k)),
      )
      .join("")
  );
}
function policyPanel(m) {
  return (
    "<h3>租戶造市 · 第二階段選配</h3>" +
    row("目前有效", availability(m)) +
    row("原設定", preset(mode(m))) +
    (m.nextMode == null ? "" : row("本批結束後", preset(m.nextMode))) +
    row("啟用所需造市準備金", money(reserveFor(m.base))+" U") +
    "<p>純互撮可直接交易，無須先存造市金。只降險仍可能承接委託。任何設定都須足額履約。</p>" +
    '<div class="flex">' +
    [-1, 1, 5, 10, 0]
      .map((v, j) =>
        btn(
          "tune:" + v,
          ["關閉造市", "觀察 · 10 份", "一般 · 50 份", "充足 · 100 份", "只降險"][j],
          (m.nextMode ?? mode(m)) === v ? "on" : "",
          role !== "財務" ||
            m.phase !== "open" ||
            m.peerOnly ||
            (m.nextMode ?? mode(m)) === v,
        ),
      )
      .join("") +
    "</div>" +
    "<p>財務可切換。無委託立即生效，有單則本批後生效，續掛保留原限價與到期。只降險每批最多 100 份，不能跨過零淨倉。已成交金額不變。</p>" +
    '<small>淨倉達 200 份自動只降險，回到界內恢復設定。跳價復盤後僅玩家互撮。關閉後不再補量，既有曝險仍保留準備金。</small><p><a href="' +
    root +
    'team.html#tuning">查看議題範例與調整時機 ↗</a></p>'
  );
}
function compareExit(m, x) {
  if (m.result == null)
    return (
      "<small>" +
      t("終局後比較同量持有", "Compare at settlement", "终局后比较同量持有") +
      "</small>"
    );
  const rate = m.result === 2 ? 500 : m.result === x.d ? 1000 : 0,
    alt = x.q * rate;
  return (
    row(
      t("持有同量至終局", "Hold same shares", "持有同量至终局") +
        " · " +
        side(m.result),
      money(alt) + " U",
    ) +
    row(
      t(
        "提前收款差額（非損益）",
        "Receipt difference, not P/L",
        "提前收款差额（非损益）",
      ),
      money(x.net - alt) + " U",
    )
  );
}
function review(j) {
  const m = s.markets[j],
    a = acc(),
    sales = (a.exits || []).filter((x) => x.i === j);
  const merges = s.log.filter(
    (e) => e.u === user && e.i === j && e.kind === "merge",
  );
  const paid = s.log.find(
    (e) => e.u === user && e.i === j && e.kind === "payout",
  );
  if (!sales.length && !merges.length && !paid) return "";
  return (
    "<section><h3>M" +
    (j + 1) +
    " · " +
    t("交易回顧", "Trade review", "交易回顾") +
    "</h3>" +
    (paid
      ? row(
          t("餘倉結算", "Remaining payout", "余仓结算") +
            (paid.shares
              ? " · " +
                side(0) +
                " " +
                paid.shares[0] +
                " / " +
                side(1) +
                " " +
                paid.shares[1]
              : ""),
          money(paid.delta) + " U",
        )
      : "") +
    sales
      .map(
        (x) =>
          "<hr>" +
          row(
            "#" +
              x.id +
              " · " +
              side(x.d) +
              " × " +
              x.q * 10 +
              " · " +
              t("批次", "Batch") +
              " " +
              x.round,
            t("實收", "Net", "实收") + " " + money(x.net) + " U",
          ) +
          row(
            t(
              "收回成本 / 已實現損益",
              "Cost / realized P&L",
              "收回成本 / 已实现损益",
            ),
            money(x.cost) + " / " + money(x.net - x.cost) + " U",
          ) +
          compareExit(m, x),
      )
      .join("") +
    merges
      .map((e) =>
        row(
          label("merge") +
            " × " +
            e.q * 10 +
            " · " +
            t("實收 / 損益", "Net / P&L", "实收 / 损益"),
          money(e.delta) + " / " + money(e.delta - e.cost) + " U",
        ),
      )
      .join("") +
    "</section>"
  );
}
function positionPanel(m) {
  const pair = acc().positions[i],
    available = pair.map((_, z) => sellable(s, user, i, z)),
    max = Math.min(...available),
    alert = acc().alerts?.[i];
  if (!pair.some(([q]) => q) && !alert) return "";
  return (
    '<section id="position"><h3>' +
    t("我的持倉", "My position", "我的持仓") +
    "</h3>" +
    pair
      .map(([q, c], z) =>
        !q
          ? ""
          : row(
              side(z) +
                " × " +
                10 * q +
                " · " +
                t("成本", "Cost") +
                " " +
                money(c) +
                " U<br><small>" +
                t("可用 / 掛賣鎖定", "Available / on sale", "可用 / 挂卖锁定") +
                " " +
                available[z] * 10 +
                " / " +
                (q - available[z]) * 10 +
                "</small>",
              m.phase === "open"
                ? btn(
                    "exit:" + i + ":" + z,
                    t("提前賣出", "Sell early", "提前卖出"),
                    "",
                    !available[z],
                  )
                : "",
            ),
      )
      .join("") +
    (alert
      ? row(
          t("本站成交價提醒", "Local trade alert", "本站成交价提醒") +
            " · " +
            side(alert.d) +
            " ≥ " +
            px(alert.limit),
          alert.hit
            ? "✓ #" + alert.hit
            : t("不會自動交易", "No auto-trade", "不会自动交易"),
        )
      : "") +
    (max && m.phase === "open"
      ? `<hr><h3>${label("merge")}</h3><small>${t("是、否各 10 份換回 10 U，零費。只扣可用持倉。合併後等 3 秒才能再合併。", "10 Yes + 10 No return 10 U. No fee. Unlocked pairs only. Wait 3s between merges.", "是、否各 10 份换回 10 U，零费。只扣可用持仓。合并间隔 3 秒。")}</small><label>${t("組數", "Pairs", "组数")} ≤ ${max * 10}<input id="pairs" type="number" step="10" min="10" max="${max * 10}" value="${max * 10}"></label>${btn("pairReview", label("merge"), "green")}`
      : "") +
    "</section>"
  );
}
function practice(m) {
  const j = m.id,
    q = acc().picks[j],
    x = acc().drills?.[j];
  if (q == null || (!x && (!s.missions || m.phase !== "open"))) return "";
  const z = q < 50 ? 1 : 0;
  return `<div class="drill"><h3>${t("免費出場練習", "Exit practice", "免费出场练习")}</h3><b>${t("虛擬", "Virtual", "虚拟")} · ${side(z)} × 100</b>
 <p>${t("只使用剩餘造市額度。關閉造市時試賣不成交，不動錢包。", "Uses spare maker liquidity only. No fill when disabled. No funds or score.", "只使用剩余造市额度。关闭造市时试卖不成交，不动钱包。")}</p>
 ${
   x
     ? x.pending
       ? label("live") + countdown(m, x)
       : row(
           x.reason === "hold"
             ? t("持有", "Hold")
             : t("已售 / 保留", "Sold / held"),
           x.reason === "hold" ? "100" : x.q * 10 + " / " + (100 - x.q * 10),
         ) +
         (x.time != null
           ? "<small>UTC " +
             clock(x.time) +
             " · #" +
             x.round +
             " · " +
             px(x.limit) +
             "</small>"
           : "") +
         (x.q
           ? row(
               t("虛擬收入", "Virtual proceeds", "虚拟收入"),
               t("實收", "Net", "实收") + " " + money(x.net) + " U",
             ) + compareExit(m, x)
           : x.reason === "hold"
             ? ""
             : x.reason === "expired"
               ? t(
                   "限價或剩餘深度不足",
                   "Limit or insufficient depth",
                   "限价或剩余深度不足",
                 )
               : label(x.reason)) +
         (m.result != null
           ? row(
               t("保留部分分配", "Held payout"),
               money(
                 (10 - x.q) *
                   (m.result === 2 ? 500 : m.result === z ? 1000 : 0),
               ) + " U",
             )
           : "")
     : `<label>${t("最低賣價", "Minimum sale price", "最低卖价")}<input id="sim${j}" type="number" min=".001" max=".999" step=".001" value="${px((z ? 1000 - price(m) : price(m)) - 30)}"></label><div class="flex">${btn("drill:" + j + ":0", t("下批試賣", "Try selling", "下批试卖"), "green")}${btn("drill:" + j + ":1", t("持有", "Hold"))}</div>`
 }</div>`;
}
function countdown(m, x) {
  return s.auto
    ? ' <b data-due="' + (x?.due || m.due || 0) + '">…</b>'
    : t(" · 手動下一批", " · Manual batch", " · 手动下一批");
}
function estimate(n, p) {
  const [q, c] = acc().positions[i][d],
    cost = q ? Math.round((c * n) / q) : 0;
  return (
    row(
      t("預估實收 / 成本", "Est. net / cost", "预计实收 / 成本"),
      money(n * p) + " / " + money(cost) + " U",
    ) +
    row(
      t("預估已實現損益", "Est. realized P&L", "预计已实现损益"),
      money(n * p - cost) + " U",
    ) +
    row(
      t(
        "預估剩餘份數 / 成本",
        "Remaining shares / cost",
        "预计剩余份数 / 成本",
      ),
      10 * (q - n) + " / " + money(c - cost) + " U",
    ) +
    row(
      t(
        "餘倉勝 / 敗 / 無效",
        "Remaining win / loss / void",
        "余仓胜 / 负 / 无效",
      ),
      [1000, 0, 500].map((v) => money(v * (q - n))).join(" / "),
    ) +
    (!n
      ? '<p class="hint">' +
        t(
          "目前造市額度或限價無法成交，仍可等玩家接手。",
          "No maker fill at this limit. Another player may match.",
          "当前造市额度或限价无法成交，仍可等玩家接手。",
        ) +
        "</p>"
      : "")
  );
}
function trade() {
  const m = market();
  return `<div class="quick row"><strong>${phase(m)} M${i + 1}</strong><a class="link primary" href="#ticket">${t("前往交易單", "Order ticket", "前往交易单")} ↓</a></div><div class="split"><div><section><div class="row">${phase(m)}<small>M${i + 1}　·　UTC ${clock(m.deadline)}</small></div><h1 style="margin-top:16px">${title(i)}</h1>${hours(m)}${stats(
    [
      [globalLabel(), m.reason === "delay" ? "—" : pct(m.ref)],
      [localLabel(), last(m) ? pct(last(m)) : "—"],
      [
        t("成交份數", "Shares traded", "成交份数"),
        m.history.reduce((v, r) => v + 5 * (r.volume + Math.abs(r.k)), 0),
      ],
    ],
  )}<small>● ${localLabel()}　 <span style="color:#9c6514">┄ ${globalLabel()}</span> · UTC ${clock(s.now)}</small>${m.reason === "delay" ? "<p>" + label("delay") + "</p>" : chart(m)}${m.history
    .slice(-3)
    .reverse()
    .map((h) =>
      row(
        "#" + h.round + " · " + clock(h.time),
        px(h.p) + " × " + 5 * (h.volume + Math.abs(h.k)),
      ),
    )
    .join("")}</section>
<section><h3>${m.cap?t("造市深度 · 是","Maker depth · Yes","造市深度 · 是"):peer()}</h3>${m.cap ? '<small>'+t("累計份數 · 買入價 / 賣出價，批內委託保密","Cumulative shares · Buy / Sell. Batch orders are private.","累计份数 · 买入价 / 卖出价，批内委托保密")+'</small>':""}${depth(m)}</section>${positionPanel(m)}</div><div><section id="ticket"><div class="row"><h2>${t("交易單", "Order ticket", "交易单")}</h2>${tag("3s · " + name(user))}</div>${m.phase !== "open" ? '<p class="hint">' + label(m.phase) + " · " + label(m.reason) + "</p>" : ticket(m)}${btn("play", t("免費預測 →", "Free picks →", "免费预测 →"))}</section>${decision(m)}</div></div>${orders(i)}${review(i)}`;
}
function ticket(m) {
  return `<p class="hint">${availability(m)}</p><div class="flex fill">${[t("買入", "Buy", "买入"), t("賣出", "Sell", "卖出")].map((x, j) => btn("sell:" + j, x, +sell === j ? "on" : "")).join("")}</div><div class="flex fill">${[0, 1].map((j) => btn("side:" + j, side(j), d === j ? (j ? "red" : "green") : "")).join("")}</div>
<small>${sell ? t("可售", "Available shares") + " " + sellable(s, user, i, d) * 10 : t("可用", "Available") + " " + money(free(s, user)) + " U"}</small>
<div class="flex fill"><label>${t("份數 · 10 的倍數", "Shares · ×10", "份数 · 10 的倍数")}<input id="qty" type="number" step="10" min="10" max="1000" value="10"></label><label>${sell ? t("每份最低賣價", "Min gross / share", "每份最低卖价") : t("每份限價", "Limit / share", "每份限价")}<input id="limit" type="number" min="0.001" max="0.999" step="0.001" value="${px((d ? 1000 - price(m) : price(m)) + (sell ? -30 : 30))}"></label></div>
<div class="flex">${
    sell
      ? [25, 50, 75, 100]
          .map((v) => {
            const q = Math.floor((sellable(s, user, i, d) * v) / 100);
            return btn(
              "qty:" + 10 * q,
              v === 100 ? t("全部", "All") : v + "%",
              "",
              !q || q > 100,
            );
          })
          .join("")
      : [10, 50, 100].map((n) => btn("qty:" + n, "× " + n)).join("")
  }</div><p></p>
<label><input id="keep" type="checkbox"> ${t("未成交續掛 5 分鐘", "Keep remainder for 5 min", "未成交续挂 5 分钟")}</label><div id="quote"></div>${sell ? btn("alert", t("依限價提醒我 · 不送單", "Alert at limit · no trade", "按限价提醒我 · 不下单")) : ""}<small>${t("10–1,000 份，每題限一筆待成交委託。", "10–1,000 shares. One working order per market.", "10–1,000 份，每题限一个未完成委托。")}</small><div class="flex fill">${btn(
    "preview",
    t("確認明細", "Review order", "确认明细"),
    "primary",
    active(s, i).some((o) => o.u === user),
  )}</div>`;
}
function quote() {
  const m = market(),
    left = Number($("#qty").value) / 10,
    limit = Math.round(Number($("#limit").value) * 1000),
    o = {
      left,
      limit,
      epoch: m.epoch,
      d,
      sell,
      keep: $("#keep").checked,
      id: -1,
      u: user,
    };
  if (
    !Number.isInteger(left) ||
    left < 1 ||
    left > 100 ||
    limit < 1 ||
    limit > 999 ||
    !$("#limit").validity.valid
  )
    return [null, label("INVALID")];
  // No unpublished player orders in previews.
  const r = clear(m, [o]),
    n = Math.abs(r.p - m.ref) > 80 ? 0 : r.volume,
    p = d ? 1000 - r.p : r.p;
  const after = {
    ...m,
    x: m.x + r.k,
    reopening: false,
    cap: m.nextMode == null ? m.cap : m.nextMode === -1 ? 0 : m.nextMode || 10,
    reduce: m.nextMode == null ? m.reduce : m.nextMode === 0,
  };
  const out =
    Math.abs(price(after) - after.ref) > 80
      ? { volume: 0, p: 0 }
      : clear(after, [{ ...o, sell: true, left: n, limit: 1 }]);
  const exit = d ? 1000 - out.p : out.p;
  const invalid = sell
    ? left > sellable(s, user, i, d)
    : left * limit > free(s, user);
  const details =
    row(
      t("方向", "Side"),
      (sell ? t("賣出", "Sell", "卖出") : t("買入", "Buy", "买入")) +
        " · " +
        side(d) +
        " × " +
        left * 10 +
        " @ " +
        px(limit),
    ) +
    row(
      sell
        ? t("全成最低毛額", "Minimum gross if filled", "全成最低毛额")
        : t("最高保留", "Max hold"),
      money(left * limit) + " U",
    ) +
    (!m.cap ? row(t("成交條件","Execution","成交条件"), t("等待對手，可能零成交","Requires a match. May go unfilled.","等待对手，可能零成交")) : row(
      t(
        "造市試算 · 份數 × 均價",
        "Maker · shares × avg",
        "造市试算 · 份数 × 均价",
      ),
      n ? n * 10 + " × " + px(p) + " = " + money(n * p) : "—",
    )) +
    (!sell && n && out.volume === n
      ? row(
          t("全售往返成本估計", "Est. round-trip cost", "全售往返成本估计"),
          money(n * (p - exit)) + " U",
        )
      : "") +
    (sell && !invalid && m.cap ? estimate(n, p) : "") +
    (!sell && n
      ? row(
          t("次批試賣", "Next batch exit", "下批试卖"),
          out.volume * 10 +
            " / " +
            n * 10 +
            " · " +
            (out.volume ? px(exit) + " × " + out.volume * 10 + " = " : "") +
            money(out.volume * exit) +
            " U",
        ) +
        row(
          t("勝 / 敗 / 無效入帳", "Win / lose / void", "胜 / 负 / 无效入账"),
          [1000, 0, 500].map((x) => money(x * n)).join(" / "),
        )
      : "") +
    "<small>" +
    t(
      "模擬零費。試算未含其他玩家與停盤風險，可能零成交。",
      "No demo fee. Estimates exclude other orders and halts. Fills may be zero.",
      "模拟零费。试算未含其他玩家和停盘风险，可能零成交。",
    ) +
    "</small>" +
    (invalid
      ? '<p class="warn">' + label(sell ? "SHARES" : "CASH") + "</p>"
      : "");
  return [invalid ? null : o, details];
}
function orders(j) {
  return (
    "<section><h3>" +
    t("我的委託", "My orders", "我的委托") +
    "</h3>" +
    (s.orders
      .filter((o) => o.u === user && (j == null || j === o.i))
      .map((o) =>
        row(
          "#" +
            o.id +
            " · M" +
            (o.i + 1) +
            " " +
            (o.sell ? t("賣", "Sell", "卖") : t("買", "Buy", "买")) +
            side(o.d) +
            " @ " +
            px(o.limit) +
            "<br><small>" +
            (o.state === "expired" ? (o.size===o.left ? t("零成交","No fill","零成交") : t("部分成交","Partial fill","部分成交")) : label(o.state)) +
            (o.reason ? " · " + label(o.reason) : "") +
            (o.left
              ? " · " +
                (o.state === "live"
                  ? o.sell
                    ? t("掛賣鎖定", "Locked", "挂卖锁定")
                    : t("待買", "Working", "待买")
                  : t("未成已釋放", "Unfilled, released", "未成已释放")) +
                " " +
                10 * o.left
              : "") +
            " · " +
            (o.size - o.left) * 10 +
            "/" +
            o.size * 10 +
            " " +
            o.fills
              .map((f) => "#" + f.round + " × " + f.q * 10 + " @ " + px(f.unit))
              .join(" · ") +
            "</small>",
          money(-o.spent) +
            " U " +
            (o.state === "live"
              ? countdown(s.markets[o.i]) +
                btn("edit:" + o.id, t("改價", "Reprice", "改价")) +
                btn("cancel:" + o.id, t("撤單", "Cancel", "撤单"))
              : ""),
        ),
      )
      .join("") || empty()) +
    "</section>"
  );
}
function portfolio() {
  return (
    "<section><h2>NGSS3 · " +
    name(user) +
    "</h2>" +
    stats([
      [t("錢包總額", "Wallet", "钱包总额"), money(acc().cash)],
      [t("已保留", "Held"), money(held(s, user))],
      [t("可用", "Available"), money(free(s, user))],
      [t("已實現損益", "Realized P/L", "已实现损益"), money(acc().realized)],
    ]) +
    "<h3>" +
    t("持倉", "Positions", "持仓") +
    "</h3>" +
    (acc()
      .positions.map((pair, j) =>
        pair
          .map(([q, c], z) =>
            q
              ? row(
                  title(j) +
                    " · " +
                    side(z) +
                    " × " +
                    10 * q +
                    "<br><small>" +
                    t("成本", "Cost") +
                    " " +
                    money(c) +
                    " U · " +
                    t("可售", "Available shares") +
                    " " +
                    sellable(s, user, j, z) * 10 +
                    " · " +
                    t("掛賣鎖定", "On sale", "挂卖锁定") +
                    " " +
                    (q - sellable(s, user, j, z)) * 10 +
                    "</small>",
                  btn(
                    "exit:" + j + ":" + z,
                    t("查看 / 賣出", "View / sell", "查看 / 卖出"),
                  ),
                )
              : "",
          )
          .join(""),
      )
      .join("") || empty()) +
    "</section>" +
    orders() +
    s.markets.map((m) => review(m.id)).join("") +
    "<section><h3>" +
    t("帳變紀錄", "Wallet activity", "账变记录") +
    "</h3>" +
    logs(
      s.log.filter(
        (e) =>
          e.u === user &&
          (e.delta != null || e.hold != null || e.release != null),
      ),
    ) +
    btn("case", t("建立示範客服案件", "Open demo case", "创建模拟工单")) +
    "</section>"
  );
}
function logs(l) {
  return (
    l
      .map((e) =>
        row(
          "#" +
            e.seq +
            " · M" +
            (e.i + 1) +
            " · " +
            label(e.kind) +
            (["cap", "scheduled"].includes(e.kind) && e.v != null
              ? " · " +
                (e.from != null ? preset(e.from) + " → " : "") +
                preset(e.v) +
                (e.epoch ? " · v" + e.epoch : "")
              : "") +
            " " +
            (e.u ? name(e.u) : "") +
            (e.id ? " → #" + e.id : "") +
            (e.actor ? " · " + e.actor : "") +
            "<br><small>" +
            clock(e.time) +
            " UTC " +
            (e.reason ? label(e.reason) : "") +
            "</small>",
          e.delta != null
            ? money(e.delta) + " → " + money(e.balance)
            : e.hold != null
              ? t("保留", "Hold") + " " + money(e.hold)
              : e.release != null
                ? t("釋放", "Release", "释放") + " " + money(e.release)
                : "",
        ),
      )
      .join("") || empty()
  );
}
const points = (v, y) => +(100 * (1 - (v / 100 - (1 - y)) ** 2)).toFixed(2);
function play() {
  let me = 0,
    them = 0,
    hits = 0,
    count = 0;
  const other = user === "alpha" ? "beta" : "alpha";
  const cards = s.markets
    .map((m) => {
      const j = m.id,
        q = acc().picks[j],
        r = s.accounts[other].picks[j],
        valid = m.result < 2;
      if (valid && q != null) {
        if ((q > 50 && m.result === 0) || (q < 50 && m.result === 1)) hits++;
        if (r != null) {
          count++;
          me += points(q, m.result);
          them += points(r, m.result);
        }
      }
      return `<article><div class="row">${phase(m)}${tag("0" + (j + 1))}</div><h3 style="margin-top:14px">${title(j)}</h3>${q != null ? row(label("pick"), q + "%") + row(t("開盤共識", "Opening reference", "开盘共识"), pct(m.base)) + (valid ? row(t("我 / 市場得分", "Me / market", "我 / 市场得分"), points(q, m.result) + " / " + points(m.base / 10, m.result)) : m.result === 2 ? side(2) : "") + (r != null ? row(name(other), r + "%") : "") : m.phase === "open" && s.missions ? `<label>${t("你認為「是」的機率", "Your probability of Yes", "你认为“是”的概率")} <b id="v${j}">50%</b><input type="range" id="q${j}" min="0" max="100" value="50"></label><div class="row"><small>0% · ${side(1)}</small><small>${side(0)} · 100%</small></div><p></p>${btn("pick:" + j, t("鎖定答案", "Lock answer", "锁定答案"), "green")}` : t("未開放", "Unavailable", "未开放")}${practice(m)}<hr>${btn("trade:" + j, t("市場詳情", "Details", "市场详情"))}</article>`;
    })
    .join("");
  return `<section class="hero" ${photo(1)}><div class="eyebrow">DAILY 03 · ${name(user)}</div><h1>${t("三題對決", "Daily duel", "三题对决")}　${Object.keys(acc().picks).length} / 3</h1><p>${t("免費，每題只能回答一次。換帳號與朋友對決，兩人都鎖答才揭曉彼此的選擇。", "Free. Lock once per question. Switch players to compare after both answer.", "免费，每题只能回答一次。切换账号与朋友对决，双方锁定后公布选择。")}</p>${btn("switch", t("換成", "Switch to", "切换为") + " " + name(other))}</section><div class="grid">${cards}</div><section><h2>${t("雙人賽", "Duel", "双人赛")} · ${count} / 3</h2>${stats(
    [
      [name(user), me.toFixed(2)],
      [name(other), them.toFixed(2)],
      [t("徽章", "Badge", "徽章"), hits === 3 ? "🏆 3/3" : hits + " / 3"],
    ],
  )}<small>${t("只比雙方都有答的有效終局題。每題 100 × (1 − 機率誤差²)。三題方向全中獲得紀念徽章，50% 不算命中，不可轉讓或兌換。", "Only shared resolved picks count. Score = 100 × (1 − error²). Three correct directions earn a non-transferable badge. 50% is neutral.", "仅比较双方都回答的有效终局题。每题 100 × (1 − 概率误差²)。三题方向全中获纪念徽章，50% 不计命中，不可转让或兑换。")}</small></section>`;
}
const areas = [
  "值班總覽",
  "議題與契約",
  "首頁版位",
  "行情與造市",
  "會員查詢",
  "錢包保留",
  "委託與成交",
  "裁定與異議",
  "對帳",
  "預測活動",
  "參與分析",
  "造市損益",
  "站點政策",
  "角色與稽核",
  "客服案件",
];
function exitSummary(i) {
  const list = s.orders.filter(
    (o) => o.i === i && o.sell && o.state !== "live" && o.u !== "crowd",
  );
  return list.length
    ? list.filter((o) => !o.left).length + " / " + list.length
    : "尚無樣本";
}
let filter = "all";
function candidateList(){
  const outcomes = [{name:"Onyu Choi",outcomeIndex:0,canonicalOutcome:null,chancePercent:60.5},{name:"Gaeul Jang",outcomeIndex:0,canonicalOutcome:null,chancePercent:39.5}];
  const ambiguous = new Set(outcomes.map(x=>x.outcomeIndex)).size!==outcomes.length || outcomes.some(x=>!x.canonicalOutcome);
  return "<h3>候選題庫 · 列表樣本</h3>" + select("sourceFilter",[["all","全部"],["review","待核對"],["ready","可上架"]],filter) +
    (filter==="ready" && ambiguous ? "<p>目前沒有可上架的外部題目。</p>" :
    "<h3>W15 Hua Hin</h3>"+row("外部參考",outcomes.map(x=>x.name+" "+x.chancePercent+"%").join(" / "))+
    row("來源狀態","開放 · 末筆 0.61，方向待核")+
    row("外部 24h 成交量 / 流動性","138,587.11 / 51,171.27")+
    '<p>僅供選題，不計入本站可售量或資金。兩個 outcomeIndex 都是 0，canonicalOutcome 均空白。請核對選手識別、官方賽果、退賽及延期規則。</p>'+
    '<p class="hint">第 1 頁回傳 1 筆，總頁數為 0。保留此筆，暫停自動翻頁。</p>'+btn("blocked","待核對，禁止上架","",true));
}
function opsView() {
  const m = market(),
    z = totals(s, i),
    review = ["裁定", "覆核"].includes(role),
    locked = s.markets.reduce(
      (n, v) => n + (v.phase === "final" ? 0 : v.reserve),
      0,
    );
  const go = (id, l, allowed = "值班") =>
    btn(id, l, allowed === role ? "primary" : "", allowed !== role);
  const all = () =>
    s.markets
      .map((v) =>
        row(
          "M" + (v.id + 1) + " · " + title(v.id) + "　" + phase(v),
          btn("market:" + v.id, "查看 →"),
        ),
      )
      .join("");
  const risk = () =>
    stats([
      ["造市淨賣是", m.x * 10 + " 份"],
      ["造市預鎖 U", money(m.phase === "final" ? 0 : m.reserve)],
      ["最壞淨損", money(m.phase === "final" ? 0 : Math.max(0, z.worst))],
      ["造市狀態", availability(m)],
    ]);
  const cover = () => stats([
    ["交易淨收扣除派付 U",money(m.r)],
    ["最高待付 U",money(Math.max(z.y,z.n))],
    ["買單保留 U",money(active(s,i).filter(o=>!o.sell).reduce((sum,o)=>sum+o.left*o.limit,0))],
    ["造市預鎖 U",money(m.phase==="final"?0:m.reserve)]
  ]);
  let html = "";
  if (review && ![1, 7].includes(tab))
    html = "裁定與覆核角色僅能查閱契約和裁定。";
  else
    switch (tab) {
      case 0:
        html =
          stats([
            ["開放", s.markets.filter((x) => x.phase === "open").length],
            [
              "異常",
              s.markets.filter((x) => ["halt", "dispute"].includes(x.phase))
                .length,
            ],
            ["未完成委託", s.orders.filter((x) => x.state === "live").length],
            ["本站造市預鎖 U", money(locked)],
          ]) +
          "<h3>目前議題 · 履約核對</h3>"+cover() +
          "<p>同站玩家可直接互撮。造市由財務選配，不影響既有持倉的派付義務。</p>" +
          all() +
          btn("tab:3", "處理行情與風險") +
          " " +
          btn("tab:7", "處理結算");
        break;
      case 1:
        html =
          hours(m)+row("證據來源 · v1", src(i)) +
          row("預定公告 UTC", clock(m.deadline + 900)) +
          row("停售 UTC", clock(m.deadline)) +
          row("無效", "每份 0.50 U") +
          '<p class="hint">三題均已預審。外部議題和行情為本機樣本，開盤後不覆寫原契約。來源矛盾先停盤並送審。</p>' +
          all() + candidateList();
        break;
      case 2:
        html =
          row("優先推薦", title(s.featured)) +
          go("featured", "推薦目前議題") +
          "<p>首頁自動略過暫停與截止題。</p>";
        break;
      case 3:
        html =
          hours(m) +
          (m.phase==="break" || (m.phase==="open" && s.now<m.pause) ? go("session",m.phase==="break"?"推進全站至復市":"推進全站至休市") : "") +
          risk() +
          row(
            "全球參考 / 模型中心",
            (m.reason === "delay" ? "延遲" : pct(m.ref)) +
              " / " +
              pct(price(m)),
          ) +
          row("狀態", phase(m) + " " + (m.reason ? label(m.reason) : "")) +
          policyPanel(m) +
          (m.cap?"<h3>造市階梯 · 累計買 / 賣</h3>":"") +
          depth(m) +
          '<div class="flex">' +
          (m.phase === "open"
            ? go("halt", "暫停") +
              go("delay", "模擬延遲") +
              go("jump", "外盤跳升 10 pp") +
              go("leak", "提前揭曉") +
              go("crowd:0", "測試群買是 1,000 份") +
              go("crowd:1", "測試群買否 1,000 份")
            : m.phase === "halt" && m.reason !== "leak"
              ? m.resume == null
                ? go("health", "核對新快照")
                : s.now < m.resume
                  ? go("advance:60", "觀察 60 秒")
                  : go("resume", "覆核復盤", "財務")
              : "") +
          '</div><p class="hint">暫停會撤掉未成交委託。值班核對新快照並觀察 60 秒，財務覆核後首批只撮合玩家。若已揭曉，請到 A08 截止。</p>';
        break;
      case 4:
      case 5:
        html =
          ["alpha", "beta", "crowd"]
            .map(
              (u) =>
                "<h3>" +
                name(u) +
                "</h3>" +
                stats([
                  ["總額", money(s.accounts[u].cash)],
                  ["可用", money(free(s, u))],
                  ["委託保留", money(held(s, u))],
                  [
                    "是 / 否份數",
                    s.accounts[u].positions[i]
                      .map((x) => x[0] * 10)
                      .join(" / "),
                  ],
                ]),
            )
            .join("") +
          (tab === 5
            ? logs(
                s.log.filter(
                  (e) => e.hold != null || e.release != null || e.delta != null,
                ),
              )
            : "");
        break;
      case 6:
        html =
          s.orders
            .filter((o) => o.i === i)
            .map((o) =>
              row(
                "#" +
                  o.id +
                  " " +
                  name(o.u) +
                  " · " +
                  (o.sell ? "賣" : "買") +
                  side(o.d) +
                  " × " +
                  o.size * 10 +
                  " @ " +
                  px(o.limit) +
                  " · " +
                  label(o.state),
                o.fills
                  .map(
                    (f) =>
                      "批次 " + f.round + " · " + 10 * f.q + " @ " + px(f.unit),
                  )
                  .join(" / ") || "—",
              ),
            )
            .join("") || empty();
        break;
      case 7:
        html =
          cover() + row("契約 v1", src(i)) +
          row("狀態", phase(m)) +
          (m.proposal != null ? row(side(m.proposal), evidence(m)) : "") +
          '<p class="hint">右上切換示範角色。值班截止 → 裁定選證據版本 → 覆核公示 → 等待 24 小時 → 財務結算。異議由覆核處理。角色為本機模擬。</p><div class="flex">' +
          {
            open: go("close", "模擬截止與公告"),
            break: go("close","提前截止"),
            halt: go("close", "截止待判"),
            closed: [0, 1, 2]
              .map((n) => go("propose:" + n, "合成公告 · " + side(n), "裁定"))
              .join(""),
            review:
              go("approve", "核對證據並公示", "覆核") +
              go("return", "退回重查", "覆核"),
            pending:
              "異議截止 " +
              clock(m.until ?? 0) +
              " UTC " +
              (s.now < m.until
                ? btn("advance:86400", "全站快轉 24 小時")
                : go("settle", "按快照派付", "財務")),
            dispute:
              go("uphold", "複審維持", "覆核") +
              go("return", "退回重判", "覆核"),
            final: "已派付，禁止重派。",
          }[m.phase] +
          "</div>" +
          logs(
            s.log.filter(
              (e) =>
                e.i === i &&
                [
                  "propose",
                  "approve",
                  "appeal",
                  "return",
                  "uphold",
                  "payout",
                  "final",
                ].includes(e.kind) &&
                (!review || e.kind !== "payout"),
            ),
          );
        break;
      case 8:
        html =
          row("全站合成帳本", audit(s) ? "平衡" : "差異") +
          row("起始會員總額", "3,000.00 U") +
          row(
            "會員餘額",
            money(Object.values(s.accounts).reduce((n, a) => n + a.cash, 0)),
          ) +
          row("各盤累計淨收", money(s.markets.reduce((n, x) => n + x.r, 0))) +
          row("本盤是 / 否到期負債", money(z.y) + " / " + money(z.n)) +
          btn("audit", "重新核對") +
          "<p>檢查餘額、保留、庫存、站級上限及最壞應付。不代表已與正式錢包對帳。</p>";
        break;
      case 9:
        html =
          row("三題對決", s.missions ? "開放" : "暫停新答") +
          go("missions", s.missions ? "停止新答" : "重新開放") +
          "<p>終局按答案與開盤參考分開計算。三題方向全對得紀念徽章，無資金支出。</p>";
        break;
      case 10:
        html =
          stats([
            [
              "已答人數",
              Object.values(s.accounts).filter((a) => a.picks[i] != null)
                .length,
            ],
            [
              "下單人數",
              new Set(s.orders.filter((o) => o.i === i).map((o) => o.u)).size,
            ],
            ["有成交批次", m.history.length],
            [
              "造市承接份數",
              m.history.reduce((n, h) => n + 10 * Math.abs(h.k), 0),
            ],
          ]) +
          row(
            "免費練習人數",
            Object.values(s.accounts).filter((a) => a.drills?.[i]).length,
          ) +
          row("賣出全成 / 已結束賣單", exitSummary(i)) +
          "<small>以上是本機示範帳戶。零成交也列入已結束賣單。正式版按人追蹤首次鎖答與第七天再答。</small>" +
          m.history
            .map((h) =>
              row(
                "批次 " + h.round + " · " + clock(h.time),
                "成交 " + px(h.p) + " / 淨造市 " + h.k * 10 + " 份",
              ),
            )
            .join("");
        break;
      case 11:
        html =
          risk() +
          row("本站累計淨收 R", money(m.r)) +
          (m.phase === "final"
            ? row("終局損益", money(m.r))
            : ["是勝", "否勝", "無效"]
                .map((a, n) =>
                  row(a + " 損益", money(m.r - [z.y, z.n, (z.y + z.n) / 2][n])),
                )
                .join("")) +
          "<p>費用 0。預鎖準備金不是營收。終局前先扣除各結果的應付金額。另需考慮營運成本及事故補償。</p>";
        break;
      case 12:
        html =
          row("站別 / 總預算", site + " / 5,000 U") +
          row("造市深度 b / 常態淨倉界線", "1,000 / 200 份") +
          policyPanel(m) +
          "<p>不允許開啟真錢或外部交易。未接正式帳戶與身分系統。</p>";
        break;
      case 13:
        html =
          "<p>值班管理盤口、財務管資金、裁定提交證據、覆核確認結果。切換角色僅供示範。</p>" +
          logs(s.log);
        break;
      case 14:
        html =
          s.cases
            .map((e, n) =>
              row(
                "M" + (e.i + 1) + " · " + name(e.u) + " · " + label(e.type),
                e.type === "appeal"
                  ? btn("appealTab:" + e.i, "查看裁定")
                  : e.done
                    ? "已結案"
                    : go("resolve:" + n, "完成追查"),
              ),
            )
            .join("") || empty();
    }
  return `<div class="desk"><section class="aside">${areas.map((a, j) => btn("tab:" + j, "A" + String(j + 1).padStart(2, "0") + "　" + a, tab === j ? "on" : "", review && ![1, 7].includes(j))).join("")}</section><div><div class="row"><h1>${areas[tab]}</h1>${select(
    "market",
    list.map((a, j) => [j, "M" + (j + 1) + " · " + a[0]]),
    i,
  )}</div><p><small>UTC ${clock(s.now)} · ${site} 站 · 本機角色模擬</small></p><section>${html}</section></div></div>`;
}
function controls() {
  return `<section class="control"><div class="row"><b>Demo · ${clock(s.now)} UTC</b><div class="flex">${select(
    "site",
    [
      ["A", "A"],
      ["B", "B"],
    ],
    site,
  )}${
    ops
      ? ""
      : select(
          "user",
          [
            ["alpha", name("alpha")],
            ["beta", name("beta")],
          ],
          user,
        )
  }${btn("auto", s.auto ? t("切手動", "Manual", "切手动") : t("切自動", "Auto", "切自动"))}${btn("batch", t("下一批", "Next batch"))}${btn("advance:3600", "+1h")}</div></div><p><small>${t("示範時鐘隨批次推進。切到手動可換帳號撮合。", "Demo clock advances per batch. Use manual mode to switch players.", "模拟时钟随批次推进。手动模式可切换账号撮合。")} M${i + 1} · ${s.auto ? "3s" : "Manual"}</small></p><div class="flex">${!ops ? '<a href="' + admin + "self.html" + query() + "&m=" + i + '">' + t("管理後台", "Operations · 中文", "管理后台") + " ↗</a>" : ""}${btn("reset", t("重設本站示範", "Reset site", "重置本站模拟"))}</div></section>`;
}
function render() {
  document.documentElement.lang = ["zh-TW", "en", "zh-CN"][lang];
  const current = new URL(location.href);
  current.searchParams.set("site", site);
  current.searchParams.set("user", user);
  current.searchParams.set("lang", ["zh-TW", "en", "zh-CN"][lang]);
  current.searchParams.delete("practice");
  if (ops || page === "trade") current.searchParams.set("m", i);
  else current.searchParams.delete("m");
  if (current.href !== location.href) history.replaceState(null, "", current);
  $("#app").innerHTML =
    head() +
    (ops ? opsView() : { home: lobby, trade, play, mine: portfolio }[page]()) +
    controls() +
    "</main>";
  if ($("#quote")) $("#quote").innerHTML = quote()[1];
}
function toast(msg) {
  clearTimeout(notice);
  $("output").textContent = msg;
  notice = setTimeout(() => ($("output").textContent = ""), 3600);
}
function confirmBox(text, cmd) {
  dialog.innerHTML =
    text +
    '<hr><div class="flex fill">' +
    btn("back", t("返回", "Back")) +
    btn(cmd, t("確認", "Confirm", "确认"), "primary") +
    "</div>";
  dialog.showModal();
}
let busy = false;
async function update(cmd, v, j = i, quiet = false) {
  if (busy) return;
  busy = true;
  try {
    s = await save(site, s.version, (state) => {
      if (cmd === "resetNow") return initial();
      const before = state.seq;
      action(state, j, user, cmd, v);
      for (const e of state.log) {
        if (e.seq <= before) break;
        e.actor = ops ? role : undefined;
      }
    });
    if (dialog.open) dialog.close();
    render();
    if (!quiet)
      toast(
        cmd === "place"
          ? label("live")
          : cmd === "case"
            ? t("已建立客服案件", "Case created", "已创建工单")
            : t("已更新", "Updated", "已更新"),
      );
    else if (!ops)
      toast(
        t(
          "批次完成，請查委託",
          "Batch complete. See orders.",
          "批次完成，请查委托",
        ),
      );
  } catch (e) {
    dialog.close();
    s = load(site);
    render();
    toast(label(e.message));
  } finally {
    busy = false;
  }
}
document.addEventListener("input", (e) => {
  if (e.target.id === "qty" || e.target.id === "limit")
    $("#quote").innerHTML = quote()[1];
  if (/^q[0-2]$/.test(e.target.id))
    $("#v" + e.target.id.slice(1)).textContent = e.target.value + "%";
});
document.addEventListener("change", (e) => {
  const { id, value } = e.target;
  if (id === "site") {
    site = value;
    s = load(site);
  } else if (id === "user") user = value;
  else if (id === "lang") lang = +value;
  else if (id === "sourceFilter") filter=value;
  else if (id === "market") i = +value;
  else if (id === "role") {
    role = value;
    if (["裁定", "覆核"].includes(role)) tab = 7;
  } else return;
  render();
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-a]");
  if (!b) return;
  const [cmd, v, z] = b.dataset.a.split(":"),
    n = Number(v);
  if (cmd === "back") {
    dialog.close();
    return;
  }
  if (cmd === "tune" && ops && role === "財務")
    return confirmBox(
      "<h3>" +
        title(i) +
        "</h3>" +
        row("切換後預鎖 U",n===-1 ? (market().x || market().r<0 || active(s,i).length ? "依封批後曝險保留" : "0.00") : money(reserveFor(market().base))) +
        row("原設定 → 新設定", preset(mode(market())) + " → " + preset(n)) +
        "<p>" +
        (active(s, i).length
          ? "本批維持原設定。結束或全撤後套用最新設定，未成續掛保留限價和期限。"
          : "立即生效，原預覽須重新確認。") +
        "</p>",
      "cap:" + n,
    );
  if (cmd === "alert" || cmd === "drill") {
    const sim = cmd === "drill",
      field = sim ? $("#sim" + n) : $("#limit"),
      hold = !!Number(z);
    if (!hold && (!field.value || !field.validity.valid))
      return toast(label("INVALID"));
    if (sim) i = n;
    return update(sim ? "practice" : "alert", {
      limit: hold ? 1 : Math.round(+field.value * 1000),
      hold,
      d: sim ? Number(acc().picks[i] < 50) : d,
    });
  }
  if (cmd === "pairReview") {
    const field = $("#pairs");
    if (!field.value || !field.validity.valid) return toast(label("INVALID"));
    preview = { q: +field.value / 10, epoch: market().epoch };
    const cost = acc().positions[i].reduce(
      (sum, [qty, c]) => sum + Math.round((c * preview.q) / qty),
      0,
    );
    return confirmBox(
      "<h3>" +
        label("merge") +
        "</h3>" +
        row(
          "−" +
            field.value +
            " " +
            side(0) +
            " / −" +
            field.value +
            " " +
            side(1),
          "+" + field.value + " U",
        ) +
        row(
          t("成本 / 損益", "Cost / P&L", "成本 / 损益"),
          money(cost) + " / " + money(preview.q * 1000 - cost) + " U",
        ),
      "merge",
    );
  }
  if (cmd === "merge") return update("merge", preview);
  if (cmd === "edit") {
    const o = s.orders.find((x) => x.id === n);
    preview = { id: n, left: o.left, epoch: o.epoch, i: o.i };
    return confirmBox(
      "<h3>" +
        title(o.i) +
        " · " +
        side(o.d) +
        " × " +
        10 * o.left +
        "</h3><label>" +
        (o.sell
          ? t("最低賣價", "Minimum sale", "最低卖价")
          : t("最高買價", "Max buy", "最高买价")) +
        '<input id="reprice" type="number" min=".001" max=".999" step=".001" value="' +
        px(o.limit) +
        '"></label><p>' +
        t(
          "只改未成部分，原到期時間不變。",
          "Unfilled shares only. Original expiry applies.",
          "只改未成部分，原到期时间不变。",
        ) +
        "</p>",
      "replace",
    );
  }
  if (cmd === "replace") {
    const field = $("#reprice");
    if (!field.value || !field.validity.valid) return toast(label("INVALID"));
    return update(
      cmd,
      { ...preview, limit: Math.round(+field.value * 1000) },
      preview.i,
    );
  }
  if (cmd === "preview") {
    const [o, txt] = quote();
    if (!o) return toast($("#quote .warn")?.textContent || label("INVALID"));
    preview = o;
    confirmBox(
      "<h2>" +
        title(i) +
        "</h2>" +
        txt +
        '<p class="hint">' +
        (o.keep
          ? t("續掛 5 分鐘", "Keep 5 min", "续挂5分钟")
          : t("本批未成撤銷", "Cancel remainder", "本批未成撤销")) +
        "</p>",
      "place",
    );
    return;
  }
  if (cmd === "place") return update("place", preview);
  if (cmd === "reset")
    return confirmBox(
      "<h3>" +
        site +
        " · " +
        t(
          "清除本站全部合成紀錄？",
          "Clear this site’s demo data?",
          "清除本站全部模拟记录？",
        ) +
        "</h3>",
      "resetNow",
    );
  if (cmd === "pick") return update(cmd, +$("#q" + n).value, n);
  if (cmd === "qty") {
    $("#qty").value = v;
    $("#quote").innerHTML = quote()[1];
    return;
  }
  if (cmd === "cancel")
    return update(cmd, n, s.orders.find((o) => o.id === n).i);
  if (["home", "play", "mine"].includes(cmd)) page = cmd;
  else if (cmd === "trade" || cmd === "exit") {
    page = "trade";
    i = n;
    sell = cmd === "exit";
    d = +z || 0;
  } else if (cmd === "sell") sell = !!n;
  else if (cmd === "side") d = n;
  else if (cmd === "market") {
    i = n;
    tab = role === "裁定" || role === "覆核" ? 1 : 3;
  } else if (cmd === "tab") tab = n;
  else if (cmd === "appealTab") {
    i = n;
    tab = 7;
  } else if (cmd === "switch") user = user === "alpha" ? "beta" : "alpha";
  else if (cmd === "audit") return toast(audit(s) ? "核對通過" : "差異");
  else return update(cmd, n);
  render();
  if (["trade", "home", "play", "mine", "exit", "tab"].includes(cmd))
    window.scrollTo(0, 0);
  if (["exit", "side", "sell"].includes(cmd) && innerWidth < 851)
    $("#ticket")?.scrollIntoView();
});
window.addEventListener("storage", (e) => {
  if (e.key === key(site)) {
    dialog.close();
    s = load(site);
    render();
    toast(label("STALE"));
  }
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) {
    dialog.close();
    s = load(site);
    render();
  }
});
setInterval(() => {
  for (const el of document.querySelectorAll("[data-due]"))
    el.textContent =
      Math.max(0, Math.ceil((+el.dataset.due - Date.now()) / 1000)) + "s";
  const ready = s.markets.find((m) =>
    active(s, m.id).length
      ? m.due && Date.now() >= m.due
      : pendingDrills(s, m.id).some((x) => Date.now() >= x.due),
  );
  if (s.auto && ready && !busy) update("batch", null, ready.id, true);
}, 250);
render();
