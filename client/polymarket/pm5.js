import {
  catalog as C,
  U,
  block,
  initial,
  available,
  free,
  depth,
  order,
  merge,
  publish,
  supply,
  closed,
  advance,
  settle,
  audit,
} from "./pm5-book.js";
const ccMap = (x) =>
  ({
    體育: "体育",
    足球: "足球",
    港灣盃決賽: "港湾杯决赛",
    "藍隊會贏得冠軍嗎？": "蓝队会赢得冠军吗？",
    "全場會有至少三球嗎？": "全场会有至少三球吗？",
    娛樂: "娱乐",
    電影: "电影",
    城市影展: "城市影展",
    "晨光會拿下最佳影片嗎？": "晨光会拿下最佳影片吗？",
    科技: "科技",
    應用: "应用",
    年度榜單: "年度榜单",
    "首週下載量會達百萬嗎？": "首周下载量会达百万吗？",
    春季聯賽: "春季联赛",
    "開幕戰會平手嗎？": "开幕战会平手吗？",
    音樂: "音乐",
    年度單曲: "年度单曲",
    "新歌會登頂嗎？": "新歌会登顶吗？",
    冬季盃: "冬季杯",
    "白隊會晉級嗎？": "白队会晋级吗？",
    缺結束時間: "缺结束时间",
    時間格式待查: "时间格式待查",
    特殊事件另傳: "特殊事件另传",
    選項待核對: "选项待核对",
  })[x] || x;
const $ = (x) => document.querySelector(x),
  ops = document.body.classList.contains("ops"),
  root = ops ? "../../client/polymarket/" : "./",
  params = new URLSearchParams(location.search);
for (const c of C) {
  c.cn = ccMap(c.title);
  c.cnEvent = ccMap(c.event);
}
let site = params.get("site") === "B" ? "B" : "A",
  u = params.get("user") === "alpha" ? 0 : 1,
  lang = params.get("lang") || "zh-TW",
  i = Number(params.get("m") || 0),
  page = ops ? "list" : params.has("m") ? "trade" : "home",
  d = 0,
  sell = false,
  cat = "",
  filter = "",
  notice,
  planned = new Set(),
  amount = 100,
  price = "",
  ioc = false;
const key = () => "pm5.2-" + site,
  read = () => JSON.parse(localStorage.getItem(key())) || initial(site);
let s = read();
const t = (a, b, c) => (lang === "en" ? b : lang === "zh-CN" ? c || a : a);
const side = (x) => (x ? "NO" : "YES"),
  cash = (v) => +(v / U).toFixed(6),
  px = (v) => (v / 100).toFixed(2),
  title = (j) => t(C[j].title, C[j].en, C[j].cn),
  topic = (j) =>
    t(
      C[j].event,
      ["Harbor Cup", "Harbor Cup", "City Film Festival", "App charts"][j],
      C[j].cnEvent,
    );
const fmt = (v) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: s.zone,
      month: "2-digit",
      day: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZoneName: "shortOffset",
    }).format(new Date(v)),
  end = (j) => (C[j].endDate ? fmt(C[j].endDate) : "—");
const btn = (a, label, cl = "", dis = false) =>
  `<button data-a="${a}" class="${cl}" ${dis ? "disabled" : ""}>${label}</button>`;
const select = (id, opts, v) =>
  `<select id="${id}" aria-label="${id}">${opts.map(([k, x]) => `<option value="${k}" ${String(k) === String(v) ? "selected" : ""}>${x}</option>`).join("")}</select>`;
const row = (a, b) =>
    `<div class="row"><span>${a}</span><strong>${b}</strong></div>`,
  empty = (a) => `<p class="empty">${a}</p>`,
  pair = (m) => Math.min(free(m, u, 0), free(m, u, 1));
const show = (x) => {
  clearTimeout(notice);
  $("output").textContent = x;
  notice = setTimeout(() => ($("output").textContent = ""), 4800);
};
const state = (m) =>
  m.paid
    ? t("已結算", "Settled", "已结算") + " · " + side(m.paid.d)
    : closed(s, m)
      ? t("等候正式結果", "Awaiting result", "等候正式结果")
      : t("交易中", "Open", "交易中");
function quote(m, x, b = false) {
  return depth(m, u, x, b)[0]?.p;
}
function pick(j, x, b = false) {
  i = j;
  d = x;
  sell = b;
  page = "trade";
  price = quote(s.ms[i], x, b) ? px(quote(s.ms[i], x, b)) : "";
  amount = b ? free(s.ms[i], u, x) : 100;
  ioc = false;
}
function cards() {
  const markets = s.ms.filter((m) => m.on && !closed(s, m)),
    groups = [...new Set(markets.map((m) => C[m.id].group))];
  return `<div class="heading"><div><small>MARKETS / ${site}</small><h1>${t("預測市場", "Prediction markets", "预测市场")}</h1><p>${t("價格來自本站掛單。選擇結果，先看費用再送單。", "Prices come from local orders. Choose a side to preview costs.", "价格来自本站挂单。选择结果，先看费用再送单。")}</p></div><strong>${t("可用", "Available", "可用")}　${cash(available(s, u))} U</strong></div>
 <div class="bar">${["", ...groups].map((g) => btn("cat:" + g, g ? t(g, { 體育: "Sports", 娛樂: "Film", 科技: "Tech" }[g], { 體育: "体育", 娛樂: "娱乐", 科技: "科技" }[g]) : t("全部", "All", "全部"), g === cat ? "active" : "")).join("")}</div>
 <div class="grid">${
   markets
     .filter((m) => !cat || C[m.id].group === cat)
     .map((m) => {
       const j = m.id;
       return `<article><div class="meta"><b class="icon i${j}">${["⚽", "⚽", "✦", "↗"][j]}</b><div><b>${topic(j)}</b><br><small>${end(j)}</small></div></div><h2>${title(j)}</h2>
 <p>${m.fills.length ? t("已成交", "Volume", "已成交") + " " + m.fills.reduce((a, f) => a + f.q, 0) : t("尚無成交", "No trades yet", "尚无成交")}${m.stock ? " · " + t("含租戶庫存", "Tenant inventory enabled", "含租户库存") : ""}</p>
 <div class="two">${[0, 1].map((x) => btn("pick:" + j + ":" + x, side(x) + "　" + (quote(m, x) ? px(quote(m, x)) : t("掛單", "Limit", "挂单")), x ? "no" : "yes")).join("")}</div></article>`;
     })
     .join("") ||
   empty(t("目前沒有開放場次。", "No open markets.", "目前没有开放场次。"))
 }</div>
 <p>${t("卡片顯示每份最佳可買價（U）。沒有賣方時，可自行掛價等候。", "Cards show the best available buy price per share in U. You can post a bid if no seller is available.", "卡片显示每份最佳可买价（U）。没有卖方时，可自行挂价等候。")}</p>`;
}
function trade(m) {
  if (!m?.on || closed(s, m)) return portfolio();

  return (
    btn("home", "← " + t("全部場次", "Markets", "全部场次")) +
    `<h1>${title(i)}</h1><p>${topic(i)} · ${t("截止及開獎", "Close & result", "截止及开奖")} ${end(i)}</p>
 <div class="split"><article>
 <div class="bar">${btn("buy", t("買入", "Buy", "买入"), !sell ? "active" : "")}${btn("sell", t("賣出", "Sell", "卖出"), sell ? "active" : "")}</div>
 <div class="two">${[0, 1].map((x) => btn("side:" + x, side(x), x === d ? (x ? "no" : "yes") + " chosen" : "")).join("")}</div>
 <p>${sell ? t("可售份數", "Available shares", "可售份数") + " " + free(m, u, d) : t("可用餘額", "Available", "可用余额") + " " + cash(available(s, u)) + " U"}</p>
 <div class="two"><label>${t("每份限價", "Limit per share", "每份限价")} (U)<input id="price" type="number" min=".01" max=".99" step=".01" placeholder="0.01 – 0.99" value="${price}"></label><label>${t("份數", "Shares", "份数")}<input id="qty" type="number" min="1" max="10000" value="${amount}"></label></div>
 <p><label><input type="checkbox" id="ioc" ${ioc ? "checked" : ""}> ${t("只成交當下可配對的份數，撤銷餘單", "Cancel any unfilled remainder", "只成交当下可配对的份数，撤销余单")}</label></p><div id="preview" aria-live="polite"></div>
 ${btn("review", t("確認委託", "Review order", "确认委托"), "primary wide")}</article>
 <aside><article><h2>${side(d)} · ${t("本站掛單", "Local book", "本站挂单")}</h2><p>${t("點選價格帶入限價，已排除自己的掛單。", "Select a price to fill your limit. Your own orders are excluded.", "点选价格带入限价，已排除自己的挂单。")}</p>
 ${[false, true]
   .map(
     (b) =>
       "<h3>" +
       (b
         ? t("可賣給買方", "Bids", "可卖给买方")
         : t("可買入", "Offers", "可买入")) +
       "</h3>" +
       (depth(m, u, d, b)
         .slice(0, 6)
         .map(({ o, p }) =>
           row(
             btn("price:" + p + ":" + Number(b), px(p) + " U"),
             o.q + " " + t("份", "shares", "份"),
           ),
         )
         .join("") || empty(t("尚無對手", "No matching orders", "尚无对手"))),
   )
   .join("")}
 </article><article><b>${t("最近成交", "Recent fills", "最近成交")}</b>${
   m.fills
     .slice(0, 4)
     .map((f) =>
       row(
         side(f.d) + " · " + px(f.p) + " U",
         f.q + " " + t("份", "shares", "份"),
       ),
     )
     .join("") || empty(t("尚無成交", "No trades yet", "尚无成交"))
 }</article><article><b>${t("結算規則", "Settlement", "结算规则")}</b><p>${t("每份猜對領 1 U，猜錯領 0。成交後才能轉售，沒有對手時無法立即退出。", "Each winning share pays 1 U, losing shares pay 0. Selling requires a buyer.", "每份猜对领 1 U，猜错领 0。成交后才能转售，没有对手时无法立即退出。")}</p>${m.stock ? t("租戶可能承接買單，按你的掛價成交。", "Tenant inventory may fill your resting bid at its limit.", "租户可能承接买单，按你的挂价成交。") : ""}</article></aside></div>`
  );
}
function execute(z) {
  const r = order(z, i, u, d, sell, Math.round(+price * 100), +amount, ioc);
  supply(z, z.ms[i]);
  return r;
}
function preview() {
  try {
    if (!/^([0]?\.[0-9]{1,2})$/.test(price)) throw Error("invalid");
    const z = structuredClone(s),
      r = execute(z);
    if (!audit(z)) throw Error("balance");
    const diff = z.cash[u] - s.cash[u],
      left = z.ms[i].orders.find((o) => o.u === u && o.n > s.seq)?.q || 0;
    $("#preview").innerHTML =
      row(
        t("預計成交", "Expected fill", "预计成交"),
        amount - left - (ioc ? amount - r.q : 0) + " / " + amount,
      ) +
      row(t("吃單費", "Taker fee", "吃单费"), cash(r.fees) + " U") +
      row(
        sell
          ? t("實收", "Net proceeds", "实收")
          : t("實付", "Net cost", "实付"),
        cash(Math.abs(diff)) + " U",
      ) +
      row(
        ioc
          ? t("撤銷", "Canceled", "撤销")
          : t("繼續掛單", "Resting", "继续挂单"),
        ioc ? amount - r.q : left,
      ) +
      (!sell && left
        ? row(
            t("保留款", "Reserved", "保留款"),
            px(Math.round(price * 100) * left) + " U",
          )
        : "") +
      (!sell
        ? row(
            t("成交部分猜對可領", "Payout if correct", "成交部分猜对可领"),
            z.ms[i].pos[u][d] - s.ms[i].pos[u][d] + " U",
          )
        : "");
    $("[data-a=review]").disabled = false;
  } catch (e) {
    $("#preview").innerHTML = empty(
      e.message === "balance"
        ? t(
            "餘額或可售份數不足。",
            "Insufficient funds or shares.",
            "余额或可售份数不足。",
          )
        : t(
            "限價請填 0.01 至 0.99，份數請填正整數。",
            "Enter 0.01–0.99 and a whole number of shares.",
            "限价请填 0.01 至 0.99，份数请填正整数。",
          ),
    );
    $("[data-a=review]").disabled = true;
  }
}
function portfolio() {
  return (
    "<h1>" +
    t("我的交易", "Portfolio", "我的交易") +
    "</h1>" +
    row(
      t("可用 / 保留款", "Available / reserved", "可用 / 保留款"),
      cash(available(s, u)) + " / " + cash(s.cash[u] - available(s, u)) + " U",
    ) +
    (s.ms
      .map((m) => {
        const j = m.id;
        const change = m.fills.reduce(
          (v, f) => {
            if (f.taker === u)
              return v + (f.sell ? 1 : -1) * f.q * f.p * 10000 - f.f;
            if (f.maker === u)
              return (
                v +
                (f.makerSell ? 1 : -1) *
                  f.q *
                  (f.d === f.makerSide ? f.p : 100 - f.p) *
                  10000
              );
            return v;
          },
          (m.merged?.[u] || 0) * U,
        );
        const pnl = m.fills.some((f) => [f.taker, f.maker].includes(u))
          ? row(
              m.paid
                ? t("結算後損益", "Final P&L", "结算后损益")
                : t(
                    "若 YES / NO 勝的損益",
                    "P&L if YES / NO wins",
                    "若 YES / NO 胜的损益",
                  ),
              (m.paid
                ? cash(change + m.paid.amounts[u])
                : m.pos[u].map((q) => cash(change + q * U)).join(" / ")) + " U",
            )
          : "";
        const content =
          pnl +
          m.orders
            .filter((o) => o.u === u)
            .map((o) =>
              row(
                (o.sell ? t("掛賣", "Ask", "挂卖") : t("掛買", "Bid", "挂买")) +
                  " " +
                  side(o.d) +
                  " " +
                  o.q +
                  " × " +
                  px(o.p),
                btn("cancel:" + j + ":" + o.n, t("撤單", "Cancel", "撤单")),
              ),
            )
            .join("") +
          m.pos[u]
            .map((q, x) =>
              q
                ? row(
                    side(x) + " × " + q,
                    m.paid
                      ? cash(q * U * (m.paid.d === x)) + " U"
                      : closed(s, m)
                        ? state(m)
                        : btn(
                            "exit:" + j + ":" + x,
                            t("賣出", "Sell", "卖出"),
                            "active",
                            !free(m, u, x),
                          ),
                  )
                : "",
            )
            .join("") +
          (pair(m) && !closed(s, m)
            ? btn(
                "merge:" + j,
                t("合併完整組合", "Merge pairs", "合并完整组合") +
                  " +" +
                  pair(m) +
                  " U",
              )
            : "") +
          m.fills
            .filter((f) => [f.maker, f.taker].includes(u))
            .map((f) =>
              row(
                (f.maker === u ? "Maker" : "Taker") +
                  " · " +
                  (f.taker === 3
                    ? t("租戶庫存", "Inventory", "租户库存") + " · "
                    : "") +
                  side(f.taker === u ? f.d : f.makerSide) +
                  " " +
                  ((f.taker === u ? f.sell : f.makerSell)
                    ? t("賣出", "Sell", "卖出")
                    : t("買入", "Buy", "买入")),
                f.q +
                  " × " +
                  px(f.taker === u || f.makerSide === f.d ? f.p : 100 - f.p) +
                  " · " +
                  t("費", "Fee", "费") +
                  " " +
                  cash(f.taker === u ? f.f : 0),
              ),
            )
            .join("");
        return content
          ? "<article><small>" +
              state(m) +
              "</small><h2>" +
              title(j) +
              "</h2>" +
              content +
              "</article>"
          : "";
      })
      .join("") ||
      empty(
        t(
          "還沒有交易。到市場選一場試試。",
          "No orders yet. Choose a market to begin.",
          "还没有交易。到市场选一场试试。",
        ),
      ))
  );
}

let budget = 0,
  search = "";
function tree() {
  const node = (ids, level) =>
    Object.entries(
      Object.groupBy(ids, (j) => C[j][["group", "sub", "event"][level]]),
    )
      .map(([k, a]) => {
        const valid = a.filter(
          (j) => !block(C[j]) && !closed(s, s.ms[j]) && !s.ms[j].on,
        );
        return (
          '<details open data-k="' +
          k +
          '"><summary>' +
          k +
          " · " +
          a.length +
          " " +
          (valid.length
            ? btn(
                "group:" + valid.join(","),
                valid.every((j) => planned.has(j)) ? "取消全選" : "全選可用",
              )
            : "") +
          "</summary>" +
          (level < 2
            ? node(a, level + 1)
            : a
                .map((j) => {
                  const c = C[j],
                    why =
                      block(c) ||
                      (s.ms[j].on
                        ? "已開放"
                        : closed(s, s.ms[j])
                          ? "已截止"
                          : "");
                  return (
                    '<label class="leaf"><input type="checkbox" data-pick="' +
                    j +
                    '" ' +
                    (why ? "disabled" : "") +
                    (planned.has(j) ? " checked" : "") +
                    "> " +
                    c.title +
                    "　<b>" +
                    why +
                    "</b><br><small>" +
                    end(j) +
                    " · " +
                    c.options.map((o) => o.outcome + " #" + o.id).join(" / ") +
                    "</small></label>"
                  );
                })
                .join("")) +
          "</details>"
        );
      })
      .join("");
  return (
    '<h1>選擇開放場次</h1><p>完整題庫範圍待確認。全選只涵蓋目前顯示且合格的場次，新增項目不自動開放。</p><div class="split"><article><form id="search"><input type="search" placeholder="搜尋分類、事件或場次"><button>搜尋</button></form>' +
    node(
      C.map((_, j) => j).filter((j) =>
        [C[j].group, C[j].sub, C[j].event, C[j].title]
          .join("")
          .includes(search),
      ),
      0,
    ) +
    "</article><aside><article><h2>待發布 · " +
    planned.size +
    "</h2>" +
    [...planned]
      .map((j) => row(C[j].title, btn("drop:" + j, "移除")))
      .join("") +
    "每場庫存試算 " +
    select(
      "budget",
      [
        [0, "關閉"],
        [10, "10 對"],
        [50, "50 對"],
      ],
      budget,
    ) +
    "<p>上架前鎖定雙側庫存，每對保留 1 U。每側只承接會員先掛的 0.51 U 以上買單，租戶付費。單側售出可能虧損。</p>" +
    row("預鎖資金", planned.size * budget + " U") +
    btn("publish", "確認發布", "primary wide", !planned.size) +
    "</article></aside></div>"
  );
}
function admin() {
  if (page === "tree") return tree();
  if (page === "audit")
    return (
      "<h1>資金與紀錄</h1><article>" +
      row("交易核對", audit(s) ? "帳平" : "待查") +
      row("平台手續費", cash(s.fees) + " U") +
      row("鎖定履約款", cash(s.ms.reduce((a, m) => a + m.pot, 0)) + " U") +
      row("租戶現金", cash(s.cash[3]) + " U") +
      s.ms
        .filter((m) => m.stock)
        .map((m) =>
          row(
            title(m.id),
            "庫存 " +
              m.pos[3].join("/") +
              " · 淨收 " +
              cash(m.net) +
              " U · " +
              (m.paid
                ? "已實現 " + cash(m.net + m.paid.amounts[3] - m.stock * U)
                : "YES / NO 損益 " +
                  m.pos[3]
                    .map((q) => cash(m.net + (q - m.stock) * U))
                    .join(" / ")) +
              " U",
          ),
        )
        .join("") +
      "</article><article><h2>操作紀錄</h2>" +
      s.log.map((x) => "<p>" + x + "</p>").join("") +
      "</article>"
    );
  const all = s.ms.filter((m) => m.on),
    pending = (m) => closed(s, m) && !m.paid;
  return (
    '<div class="heading"><h1>已選事件</h1>' +
    btn("tree", "＋ 新增場次", "primary") +
    '</div><div class="bar">' +
    ["全部", "交易中", "待補開獎", "已結算"]
      .map((k, l) =>
        btn(
          "filter:" + l,
          k +
            " " +
            all.filter((m) => [true, !closed(s, m), pending(m), !!m.paid][l])
              .length,
          +filter === l ? "active" : "",
        ),
      )
      .join("") +
    "</div>" +
    Object.entries(
      Object.groupBy(
        all.filter((m) => [true, !closed(s, m), pending(m), !!m.paid][+filter]),
        (m) => C[m.id].event,
      ),
    )
      .map(
        ([ev, ms]) =>
          "<article><h2>" +
          ev +
          "</h2>" +
          ms
            .map((m) => {
              const j = m.id;
              return (
                '<div class="entry"><div><b>' +
                title(j) +
                "</b><p>" +
                state(m) +
                " · " +
                end(j) +
                "</p><small>同步 " +
                (m.sync ? fmt(m.sync) : "尚未同步") +
                " · 履約 " +
                cash(m.pot) +
                " U · 庫存 " +
                m.stock +
                ' 對</small></div><div class="bar">' +
                btn("sync:" + j, "同步三方數據") +
                btn("retry:" + j, "補開獎", "active", !pending(m)) +
                btn(
                  "off:" + j,
                  "下架",
                  "",
                  !!m.orders.length || !!m.pot || closed(s, m),
                ) +
                "</div></div>"
              );
            })
            .join("") +
          "</article>",
      )
      .join("") +
    "<article><h3>演示時鐘 · " +
    fmt(s.now) +
    "</h3><p>快轉至下一場截止，同時間的場次一起停單。可模擬漏接結果，再逐場補開獎。</p>" +
    btn("time", "截止並接收結果", "", !all.some((m) => !closed(s, m))) +
    btn("miss", "模擬漏接", "", !all.some((m) => !closed(s, m))) +
    "</article>"
  );
}
function render() {
  const collapsed = new Set(
    [...document.querySelectorAll("details:not([open])")].map(
      (el) => el.dataset.k,
    ),
  );
  const nav = ops
    ? [
        ["list", "已選事件"],
        ["tree", "題庫"],
        ["audit", "對帳"],
      ]
    : [
        ["home", t("市場", "Markets", "市场")],
        ["wallet", t("我的交易", "Portfolio", "我的交易")],
      ];
  document.documentElement.lang = ops ? "zh-TW" : lang;
  $("#app").innerHTML =
    '<header><nav><a class="brand" href="' +
    root +
    "self.html?site=" +
    site +
    '">◩　' +
    (ops ? "市場營運" : t("預測市場", "Markets", "预测市场")) +
    "</a>" +
    nav.map(([k, v]) => btn(k, v, k === page ? "active" : "")).join("") +
    '<span class="spacer"></span>' +
    select(
      "site",
      [
        ["A", t("A 站", "Site A", "A 站")],
        ["B", t("B 站", "Site B", "B 站")],
      ],
      site,
    ) +
    (ops
      ? select(
          "zone",
          [
            "Asia/Taipei",
            "Asia/Tokyo",
            "America/New_York",
            "Europe/London",
          ].map((v) => [v, v]),
          s.zone,
        )
      : select(
          "user",
          [
            [0, t("會員甲", "Alex", "会员甲")],
            [1, t("會員乙", "Blair", "会员乙")],
          ],
          u,
        ) +
        select(
          "lang",
          [
            ["zh-TW", "繁中"],
            ["zh-CN", "简中"],
            ["en", "EN"],
          ],
          lang,
        )) +
    '</nav></header><main><div class="strip">' +
    t(
      "模擬交易 · 無官方行情",
      "Simulation · No external quotes",
      "模拟交易 · 无官方行情",
    ) +
    "　" +
    fmt(s.now) +
    "</div>" +
    (ops
      ? admin()
      : page === "trade"
        ? trade(s.ms[i])
        : page === "wallet"
          ? portfolio()
          : cards()) +
    '<footer><a href="' +
    root +
    'learn.html">' +
    t("玩法說明", "Guide", "玩法说明") +
    '</a><a href="' +
    root +
    'team.html">' +
    t("團隊手冊", "Team", "团队手册") +
    '</a><a href="' +
    root +
    'backend.html">' +
    t("後端需求", "Contracts", "后端需求") +
    '</a><a href="' +
    root +
    "../../backoffice/polymarket/self.html?site=" +
    site +
    '">' +
    t("租戶後台", "Operations", "租户后台") +
    "</a>" +
    btn("reset", t("重設本站示範", "Reset site demo", "重设本站示范")) +
    "</footer></main>";
  document.querySelectorAll("details").forEach((el) => {
    if (collapsed.has(el.dataset.k)) el.open = false;
  });
  if ($("#preview")) preview();
  if ($("#search")) {
    $("#search input").value = search;
    $("#search").onsubmit = (e) => {
      e.preventDefault();
      search = $("#search input").value.trim();
      render();
    };
  }
}
function act(a) {
  const [k, x, y] = a.split(":"),
    j = +x,
    m = s.ms[j];
  if (["home", "trade", "wallet", "tree", "audit", "list"].includes(k)) {
    page = k;
    if (k === "home") cat = "";
  } else if (k === "cat") cat = x;
  else if (k === "filter") filter = x;
  else if (k === "pick" || k === "exit") pick(j, +y, k === "exit");
  else if (k === "buy" || k === "sell" || k === "side")
    pick(i, k === "side" ? j : d, k === "side" ? sell : k === "sell");
  else if (k === "price") {
    sell = !!+y;
    price = px(j);
  } else if (k === "group" || k === "drop") {
    const ids = x.split(",").map(Number),
      remove = ids.every((id) => planned.has(id));
    ids.forEach((id) => (remove ? planned.delete(id) : planned.add(id)));
  } else if (k === "review") {
    const dialog = $("dialog");
    dialog.innerHTML =
      "<h2>" +
      title(i) +
      "</h2><b>" +
      (sell ? t("賣出", "Sell", "卖出") : t("買入", "Buy", "买入")) +
      " " +
      side(d) +
      " · " +
      amount +
      " × " +
      price +
      " U</b>" +
      $("#preview").innerHTML +
      "<p>" +
      t(
        "成交後不能取消。未成交份數可在我的交易撤單。",
        "Fills are final. Cancel open orders in Portfolio.",
        "成交后不能取消。未成交份数可在我的交易撤单。",
      ) +
      "</p>" +
      btn("back", t("返回", "Back", "返回")) +
      btn("send", t("送出委託", "Submit order", "送出委托"), "primary");
    dialog.showModal();
    return;
  } else if (k === "back") {
    $("dialog").close();
    return;
  } else {
    if (JSON.stringify(read()) !== JSON.stringify(s)) throw Error("stale");
    let msg = t("已更新", "Updated", "已更新");
    if (k === "send") {
      execute(s);
      page = "wallet";
      msg = t(
        "委託已處理，請查看成交與掛單。",
        "Order processed. Check fills and open orders.",
        "委托已处理，请查看成交与挂单。",
      );
    }
    if (k === "cancel")
      m.orders = m.orders.filter((o) => o.n !== +y || o.u !== u);
    if (k === "merge") merge(s, m, u, pair(m));
    if (k === "reset") {
      if (
        !confirm(
          t("清除本站示範資料？", "Reset this site?", "清除本站示范资料？"),
        )
      )
        return;
      s = initial(site);
      planned.clear();
      cat = "";
      page = ops ? "list" : "home";
    }
    if (k === "publish") {
      for (const id of planned) publish(s, id, true, budget);
      msg = "已發布 " + [...planned].map((id) => title(id)).join("、");
      planned.clear();
      budget = 0;
      page = "list";
      filter = "";
    }
    if (k === "off") {
      publish(s, j, false);
      msg = "下架 " + title(j);
    }
    if (k === "zone") {
      s.zone = x;
      msg = "時區 " + x;
    }
    if (k === "sync") {
      m.sync = s.now;
      msg = title(j) + " · 同步完成，題目及截止時間無變更，未派款";
    }
    if (k === "retry") {
      settle(s, m, C[j].result);
      msg = title(j) + " · 依正式結果補開獎 " + side(m.paid.d);
    }
    if (k === "time" || k === "miss") {
      advance(
        s,
        Math.min(
          ...s.ms
            .filter((v) => v.on && !closed(s, v))
            .map((v) => Date.parse(C[v.id].endDate)),
        ),
      );
      if (k === "time")
        for (const v of s.ms)
          if (
            v.on &&
            closed(s, v) &&
            !v.paid &&
            Date.parse(C[v.id].endDate) === s.now
          )
            settle(s, v, C[v.id].result);
      msg = k === "time" ? "截止並結算" : "已截止，等待補開獎";
      filter = "";
    }
    if (!audit(s)) throw Error("audit");
    if (ops) s.log.unshift(fmt(s.now) + " · " + msg);
    localStorage.setItem(key(), JSON.stringify(s));
    show(msg);
    $("dialog").close();
  }
  render();
}
function safe(a) {
  try {
    act(a);
  } catch (e) {
    $("dialog").close();
    s = read();
    planned.clear();
    render();
    show(
      t(
        "場次或餘額有變動，請重新核對。",
        "Check the latest market and balance.",
        "场次或余额有变动，请重新核对。",
      ),
    );
  }
}
document.onclick = (e) => {
  const el = e.target.closest("[data-a]");
  if (el) safe(el.dataset.a);
};
document.oninput = (e) => {
  if (["qty", "price", "ioc"].includes(e.target.id)) {
    price = $("#price").value;
    amount = +$("#qty").value;
    ioc = $("#ioc").checked;
    preview();
  }
};
document.onchange = (e) => {
  const a = e.target,
    v = a.value;
  if (a.dataset.pick !== undefined) {
    safe("group:" + a.dataset.pick);
    return;
  }
  if (a.id === "zone") {
    safe("zone:" + v);
    return;
  }
  if (a.id === "site") {
    site = v;
    s = read();
    page = ops ? "list" : "home";
    cat = filter = "";
    planned.clear();
    budget = 0;
  } else if (a.id === "user") {
    u = +v;
    if (page === "trade") pick(i, d, sell);
  } else if (a.id === "lang") lang = v;
  else if (a.id === "budget") budget = +v;
  else return;
  render();
};
window.addEventListener("storage", (e) => {
  if (e.key === key()) {
    s = read();
    $("dialog").close();
    planned.clear();
    render();
    show(t("市場已更新", "Market updated", "市场已更新"));
  }
});
render();
