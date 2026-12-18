// PM-V5 player client (Prototype-only). Synthetic data, local storage, no remote calls.
// Shared state: localStorage "pm5.3-<site>" (also read by the tenant back office).
import {
  catalog as C,
  U,
  fee,
  initial,
  available,
  free,
  depth,
  order,
  merge,
  closed,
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
  })[x] || x;

// Character map for zh-CN UI copy (strings are authored in zh-TW).
const ZH = Object.fromEntries(
  (
    "會会 員员 價价 買买 賣卖 單单 幣币 額额 費费 總总 計计 處处 說说 時时 間间 開开 獎奖 結结 預预 測测 場场 與与 們们 這这 個个 為为 從从 還还 進进 選选 擇择 點点 請请 輸输 認认 銷销 餘余 錢钱 頁页 籤签 尋寻 類类 聯联 賽赛 題题 參参 隊队 體体 娛娱 樂乐 電电 應应 週周 載载 達达 萬万 盃杯 決决 戰战 級级 晉晋 頂顶 藍蓝 贏赢 軍军 嗎吗 灣湾 歷历 紀纪 錄录 號号 導导 覽览 顯显 記记 帳账 擬拟 資资 訊讯 態态 暫暂 標标 設设 僅仅 網网 際际 實实 盤盘 後后 歸归 屬属 試试 範范 報报 約约 條条 規规 則则 對对 據据 換换 閱阅 讀读 鍵键 鎖锁 釋释 倉仓 併并 損损 現现 庫库 無无 狀状 動动 圖图 線线 筆笔 數数 側侧 種种 錯错 誤误 廢废 須须 確确 證证 樣样 書书 頭头 戶户 訪访 權权 機机 構构 務务 營营 運运 團团 冊册 臺台 區区 鐘钟 億亿 補补 發发 優优 紅红 綠绿 勝胜 負负 敗败 將将 來来 過过 給给 讓让 準准 備备 較较 傳传 統统 雙双 邊边 盡尽 層层 頻频 寬宽 斷断 連连 舊旧 該该 經经 驗验 擁拥 歡欢 熱热 門门 適适 創创 簡简 語语 濾滤 篩筛 項项 圓圆 環环 張张 帶带 隨随 擊击 觸触 碼码 識识 別别 夠够 滿满 裡里 麼么 東东 獨独 銀银 貸贷 啟启 關关 閉闭 壓压 縮缩 擴扩 紐纽 倫伦 長长 況况 誰谁 視视 續续 寫写 貨货 寶宝 財财 戲戏 遊游 隱隐 蓋盖 圍围 輕轻 鬆松 稱称 兩两 幾几 協协 議议 訴诉 復复 異异 檢检 審审 輪轮 勢势 軸轴 終终 極极 掛挂 轉转 賺赚 虧亏 領领 獲获 習习 練练 問问 劃划 鈕钮 階阶 細细 節节 幫帮 業业 專专 儲储 於于 嚴严 賠赔 臨临 當当 齊齐 剛刚 刪删 際际 際际 據据 這这 份份 鍾钟 竟竟 擔担 錶表 塊块 視视 雜杂 響响 頓顿 濟济 師师 廣广 場场 條条 嘗尝 聽听 須须 寧宁 鬥斗 餅饼 搖摇 蘋苹 靜静 爭争 紙纸 線线 頸颈 驟骤 謝谢 隻只 壞坏 證证 純纯 決决 啞哑 啊啊 喔喔 歲岁 黃黄 縣县 鄉乡 莊庄 戀恋 願愿 傷伤 億亿 構构 圖图 匯汇 彙汇 處处 揭揭 靈灵 現现 晝昼 蝕蚀 偽伪 獎奖 勵励 漲涨 跡迹 盪荡 儘尽 證证 誌志 誠诚 註注 譯译 釐厘 竊窃 恆恒 減减 預预 摺折 擋挡 臉脸 訂订 鋪铺 舉举 稅税 錨锚 罰罚 標标 縱纵 橫横 寬宽 鈴铃 擾扰 憑凭 狹狭 窄窄 顏颜 調调 盞盏 鋼钢 鏈链 綁绑 腦脑 聲声 號号 訊讯 輸输 換换 謂谓 獨独 囉啰 攔拦 遲迟 衝冲 離离 變变 託托 瀏浏 沒没 護护 繪绘 製制 檔档 產产 編编 詳详 並并 評评 內内 組组 見见 風风 險险 頁页"
  )
    .split(" ")
    .filter((p) => p.length === 2)
    .map((p) => [p[0], p[1]]),
);
const conv = (x) => String(x).replace(/./gu, (c) => ZH[c] || c);

const $ = (x) => document.querySelector(x),
  params = new URLSearchParams(location.search),
  BACK = "../../backoffice/polymarket/self.html",
  LANGS = ["zh-TW", "zh-CN", "en"],
  QUICK = [10, 50, 100, 200];
for (const c of C) {
  c.cn = ccMap(c.title);
  c.cnEvent = ccMap(c.event);
}
let site = params.get("site") === "B" ? "B" : "A",
  guest = params.get("user") === "guest",
  u = params.get("user") === "alpha" ? 0 : 1,
  lang = LANGS.includes(params.get("lang")) ? params.get("lang") : "zh-TW",
  i = Math.min(Math.max(Math.trunc(Number(params.get("m"))) || 0, 0), C.length - 1),
  page = params.has("m") ? "trade" : "home",
  d = params.get("side") === "NO" ? 1 : 0,
  sell = false,
  mode = "quick",
  cat = "",
  sub = "",
  status = "open",
  favOnly = false,
  sort = "smart",
  query = "",
  layout = null,
  expanded = new Set(),
  myTab = "pos",
  fillQuery = "",
  chartSide = d,
  budget = "50",
  qty = "10",
  price = "",
  ioc = false,
  result = null,
  pending = null,
  notice,
  offline = !navigator.onLine,
  guide = -1,
  opener = null,
  demoOpen = false;

const key = () => "pm5.3-" + site,
  read = () => {
    try {
      const v = JSON.parse(localStorage.getItem(key()));
      if (v && Array.isArray(v.ms) && v.ms.length === C.length) return v;
    } catch {}
    return initial(site);
  };
let s = read();

const PK = "pm5.3-pref",
  pref = (() => {
    try {
      return JSON.parse(localStorage.getItem(PK)) || {};
    } catch {
      return {};
    }
  })(),
  savePref = () => localStorage.setItem(PK, JSON.stringify(pref)),
  favKey = () => site + ":" + u,
  favs = () => new Set(guest ? [] : pref.fav?.[favKey()] || []);

const t = (a, b, c) => (lang === "en" ? b : lang === "zh-CN" ? c || conv(a) : a);
const EN = {
  體育: "Sports",
  娛樂: "Entertainment",
  科技: "Tech",
  足球: "Football",
  電影: "Film",
  應用: "Apps",
  音樂: "Music",
  港灣盃決賽: "Harbor Cup final",
  城市影展: "City Film Festival",
  年度榜單: "Annual app chart",
  春季聯賽: "Spring League",
  年度單曲: "Single of the year",
  冬季盃: "Winter Cup",
};
const name = (x) => t(x, EN[x] || x, ccMap(x)),
  title = (j) => t(C[j].title, C[j].en, C[j].cn),
  topic = (j) => name(C[j].event),
  side = (x) => x===-1?t("作廢","Void"):(x ? "NO" : "YES"),
  px = (v) => (v / 100).toFixed(2),
  money = (v) =>
    (v / U).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    }),
  signed = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + money(Math.abs(v)),
  esc = (x) =>
    String(x).replace(
      /[&<>"]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
    ),
  sh = () => t("份", "sh"),
  oid = (n) => site + "-" + n;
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
  end = (j) => (C[j].endDate ? fmt(s.ops?.markets?.[j]?.tradeCloseOverride || C[j].endDate) : "—"),
  endT = (j) => Date.parse(s.ops?.markets?.[j]?.tradeCloseOverride || C[j].endDate) || Infinity;

// ---------- icons ----------
const P = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  gift: "M4 11h16v10H4zM2.5 7h19v4h-19zM12 7v14M12 7C10 3 6 3 6 5.5S12 7 12 7zm0 0c2-4 6-4 6-1.5S12 7 12 7z",
  market: "M3 3v18h18M7 15l4-4 3 3 6-7M16 7h4v4",
  wallet: "M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16 14.5h1.5",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20.5 20.5L16 16",
  star: "M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z",
  back: "M15 18l-6-6 6-6",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.2 2",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 17h.01",
  refresh: "M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7",
  ball: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5l3.8 2.8-1.5 4.5H9.7l-1.5-4.5zM12 3v4.5M3.6 9.6l4.6.7M20.4 9.6l-4.6.7M7.2 19.4l2.5-4.6M16.8 19.4l-2.5-4.6",
  film: "M4 4h16v16H4zM8 4v16M16 4v16M4 9h4M4 15h4M16 9h4M16 15h4",
  music: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  chip: "M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  flask: "M9 3h6M10 3v6l-5.5 9.5A1.5 1.5 0 0 0 5.8 21h12.4a1.5 1.5 0 0 0 1.3-2.5L14 9V3M7.3 15h9.4",
  book: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5M8 7h8",
  sliders: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M16 4v4M10 10v4M18 16v4",
  login: "M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  layers: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",
  x: "M6 6l12 12M18 6L6 18",
  chev: "M6 9l6 6 6-6",
  arrow: "M5 12h14M13 6l6 6-6 6",
  trophy: "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3",
  check: "M5 12l5 5 9-10",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3",
  bolt: "M13 2L4 14h7l-1 8 9-12h-7z",
  tag: "M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9zM7.5 7.5h.01",
  wifi: "M2 2l20 20M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.8M19 12.9a10 10 0 0 0-2.2-1.6M12 20h.01",
};
const I = (n, c = "") =>
  `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${P[n]}"/></svg>`;
const catIcon = (j) =>
  I({ 足球: "ball", 電影: "film", 音樂: "music", 應用: "chip" }[C[j].sub] || "grid");
const groupIcon = (g) => ({ 體育: "ball", 娛樂: "film", 科技: "chip" })[g] || "grid";

// ---------- small builders ----------
const row = (a, b, cl = "") =>
    `<div class="row ${cl}"><span>${a}</span><b>${b}</b></div>`,
  chip = (a, label, on, icon = "") =>
    `<button class="chip" data-a="${a}" aria-pressed="${!!on}">${icon ? I(icon) : ""}<span>${label}</span></button>`,
  seg = (items, cur, pre, cl = "") =>
    `<div class="seg ${cl}" role="group">${items.map(([k, l]) => `<button data-a="${pre}${k}" aria-pressed="${k === cur}">${l}</button>`).join("")}</div>`,
  tag = (x) => `<span class="tag ${x ? "no" : "yes"}">${side(x)}</span>`,
  emptyBox = (msg, extra = "") =>
    `<div class="emptybox">${I("search", "big")}<p>${msg}</p>${extra}</div>`;

// ---------- market helpers ----------
const me = () => (guest ? -1 : u),
  ask = (m, x) => depth(m, me(), x, false)[0]?.p,
  bid = (m, x) => depth(m, me(), x, true)[0]?.p,
  freeQ = (m, x) => (guest ? 0 : free(m, u, x)),
  vol = (m) => m.fills.reduce((a, f) => a + f.q, 0),
  stateOf = (m) =>
    m.paid ? "settled" : closed(s, m) ? "pending" : m.paused ? "paused" : m.on ? "open" : "off",
  firstOpen = () => s.ms.find((m) => stateOf(m) === "open")?.id;
const SL = {
  open: ["交易中", "Trading"],
  paused: ["已暫停", "Paused"],
  pending: ["待開獎", "Awaiting result"],
  settled: ["已結算", "Settled"],
  off: ["未發布", "Not listed"],
};
const label = (k) => t(...SL[k]),
  stChip = (m) => {
    const k = stateOf(m);
    return `<span class="st st-${k}"><i aria-hidden="true"></i>${label(k)}</span>`;
  };
function countdown(j) {
  const ms = endT(j) - s.now;
  if (!(ms > 0) || !Number.isFinite(ms)) return "";
  const h = Math.floor(ms / 3600000),
    mn = Math.floor((ms % 3600000) / 60000);
  return h >= 48
    ? t(`${Math.floor(h / 24)} 天後截止`, `Closes in ${Math.floor(h / 24)} d`)
    : t(`${h} 小時 ${mn} 分後截止`, `Closes in ${h} h ${mn} min`);
}
// Price paid for side x in a fill, or null if side x was not traded.
function fillPrice(f, x) {
  if (f.d === x) return f.p;
  if (f.makerSide === x) return f.makerSide === f.d ? f.p : 100 - f.p;
  return null;
}
function lastTrade(m, x) {
  for (const f of m.fills) {
    const p = fillPrice(f, x);
    if (p != null) return { p, time: f.time };
  }
  return null;
}
function legs(f, who) {
  const out = [];
  if (f.taker === who)
    out.push({ x: f.d, sell: f.sell, p: f.p, q: f.q, fee: f.f, role: "taker" });
  if (f.maker === who)
    out.push({
      x: f.makerSide,
      sell: f.makerSell,
      p: f.makerSide === f.d ? f.p : 100 - f.p,
      q: f.q,
      fee: 0,
      role: "maker",
    });
  return out;
}
// Moving-average cost basis (fees included), realized P&L by replaying fills and merges.
function basis(m, who = u) {
  const S = [0, 1].map(() => ({ q: 0, c: 0 })),
    logs = (m.mergeLog || []).filter((g) => g.u === who);
  let realized = 0;
  const ev = [...m.fills]
    .reverse()
    .map((f, k) => ({ seq: f.seq, k, f }))
    .concat(logs.map((g, k) => ({ seq: g.seq + 0.5, k, g })));
  const extra = (m.merged?.[who] || 0) - logs.reduce((a, g) => a + g.q, 0);
  if (extra > 0) ev.push({ seq: Infinity, k: 0, g: { q: extra } });
  ev.sort((a, b) => a.seq - b.seq || a.k - b.k);
  const out = (x, q) => {
    const rm = q >= S[x].q ? S[x].c : Math.round((S[x].c * q) / S[x].q);
    S[x].c -= rm;
    S[x].q = Math.max(0, S[x].q - q);
    return rm;
  };
  for (const e of ev) {
    if (e.g) {
      realized += e.g.q * U - out(0, e.g.q) - out(1, e.g.q);
      continue;
    }
    for (const l of legs(e.f, who)) {
      if (l.sell) realized += l.q * l.p * 10000 - l.fee - out(l.x, l.q);
      else {
        S[l.x].q += l.q;
        S[l.x].c += l.q * l.p * 10000 + l.fee;
      }
    }
  }
  const settle = m.paid ? (m.paid.amounts[who] || 0) + (m.paid.feeRefunds?.[who] || 0) - S[0].c - S[1].c : 0;
  return { S, realized, settle };
}
function sellable(m, x) {
  const lv = depth(m, u, x, true);
  if (!lv.length) return null;
  const p = lv[0].p,
    room = lv.filter((o) => o.p === p).reduce((a, o) => a + o.o.q, 0),
    n = Math.min(free(m, u, x), room);
  return { p, n, net: n * p * 10000 - fee(p, n) };
}
const valMode = () => (pref.val === "sell" ? "sell" : "last");
function valueOf(m, x, b) {
  const Q = m.pos[u][x],
    S = b.S[x];
  if (!Q) return null;
  if (valMode() === "sell" && stateOf(m) === "open") {
    const v = sellable(m, x);
    if (!v || !v.n) return { none: t("暫無買方", "No buyers") };
    return {
      value: v.net,
      pnl: v.net - Math.round((S.c * v.n) / Math.max(S.q, 1)),
      n: v.n,
      Q,
      p: v.p,
      partial: v.n < Q,
    };
  }
  const L = lastTrade(m, x);
  if (!L) return { none: t("無成交參考", "No trade reference") };
  const value = Q * L.p * 10000;
  return { value, pnl: value - S.c, n: Q, Q, p: L.p, time: L.time };
}
function summary() {
  let value = 0,
    unreal = 0,
    realized = 0,
    unpriced = 0;
  for (const m of s.ms) {
    const b = basis(m);
    realized += b.realized + b.settle;
    if (m.paid) continue;
    for (const x of [0, 1]) {
      const v = valueOf(m, x, b);
      if (!v) continue;
      if (v.none) {
        unpriced++;
        continue;
      }
      value += v.value;
      unreal += v.pnl;
      if (v.partial) unpriced++;
    }
  }
  const av = available(s, u);
  return { av, res: s.cash[u] - av, value, unreal, realized, unpriced };
}

// ---------- shell ----------
const SN = [
  ["home", "home", ["首頁", "Home"]],
  ["activity", "gift", ["活動", "Activity"]],
  ["market", "market", ["預測市場", "Predict"]],
  ["wallet", "wallet", ["錢包", "Wallet"]],
  ["account", "user", ["帳戶", "Account"]],
];
function siteNav() {
  const cur = page === "wallet" ? "wallet" : "market";
  return SN.map(
    ([k, ic, l]) =>
      `<button data-a="sn:${k}" class="${k === "market" ? "pm" : ""}" ${k === cur ? 'aria-current="page"' : ""}>${I(ic)}<span>${t(...l)}</span></button>`,
  ).join("");
}
const links = () =>
  `<a href="./team.html">${I("book")}<span>${t("團隊手冊", "Team handbook")}</span></a><a href="${BACK}?site=${site}">${I("sliders")}<span>${t("租戶後台", "Tenant back office")}</span></a>`;
function rail() {
  return `<aside class="rail"><div class="logo">NG<span>SS3</span></div><nav aria-label="${t("站台導覽", "Site navigation")}">${siteNav()}</nav><div class="rail-foot"><button data-a="guide">${I("help")}<span>${t("操作說明", "How it works")}</span></button>${links()}</div></aside>`;
}
function top() {
  const acct = guest
    ? `<button class="login" data-a="login">${I("login")}<span>${t("登入", "Log in")}</span></button>`
    : `<button class="wchip" data-a="sn:wallet" aria-label="${t("錢包可用餘額", "Wallet available balance")}">${I("wallet")}<b>${money(available(s, u))}</b><small>U</small></button>`;
  return `<header class="top"><div class="logo phone">NG<span>SS3</span></div><b class="top-title">${t("預測市場", "Prediction Market")}</b><div class="top-act"><button class="ghost" data-a="guide">${I("help")}<span>${t("操作說明", "How it works")}</span></button>${acct}</div></header>`;
}
function demo() {
  const sel = (id, opts, v) =>
    `<select id="${id}">${opts.map(([k, x]) => `<option value="${k}" ${String(k) === String(v) ? "selected" : ""}>${x}</option>`).join("")}</select>`;
  return `<div class="demo-wrap${demoOpen ? " open" : ""}">
  ${
    demoOpen
      ? `<section id="demo-panel" class="demo-panel" role="dialog" aria-modal="false" aria-labelledby="demo-title" tabindex="-1"><header class="demo-h"><span id="demo-title">${I("flask")}<b>${t("合成示範", "Synthetic demo")}</b></span><button type="button" class="icon-btn" data-a="demo:close" aria-label="${t("關閉合成示範面板", "Close synthetic demo panel")}">${I("x")}</button></header><div class="demo-c"><p class="demo-note">${t("市場、會員、餘額與時間都是合成資料，只存在這台瀏覽器。未連接供應商、錢包或權限，也沒有外部行情。", "Markets, members, balances and time are synthetic and stay in this browser. No provider, wallet, permissions or external quotes are connected.")}</p><div class="demo-f"><label>${t("會員帳戶", "Member account")}${sel("user", [["guest", t("訪客", "Guest")], [0, t("會員甲", "Alex")], [1, t("會員乙", "Blair")]], guest ? "guest" : u)}</label><label>${t("語系", "Language")}${sel("lang", [["zh-TW", "繁中"], ["zh-CN", "简中"], ["en", "EN"]], lang)}</label></div><button type="button" class="demo-reset" data-a="reset">${I("refresh")}<span>${t("重設本站示範", "Reset site demo")}</span></button><div class="demo-l">${links()}</div></div></section>`
      : ""
  }
  <button id="demo-fab" type="button" class="demo-fab" data-a="demo" aria-expanded="${demoOpen}" aria-controls="demo-panel" aria-haspopup="dialog" aria-label="${demoOpen ? t("收合合成示範面板", "Close synthetic demo panel") : t("開啟合成示範面板", "Open synthetic demo panel")}">${I("flask")}<span>${t("合成示範", "Demo")}</span></button>
</div>`;
}
function innerTabs() {
  const n = guest
    ? 0
    : s.ms.reduce((a, m) => a + m.orders.filter((o) => o.u === u).length, 0);
  return `<nav class="itabs" aria-label="${t("預測市場頁籤", "Prediction Market tabs")}">${[
    ["home", I("market") + t("市場", "Markets"), page !== "my"],
    [
      "my",
      I("receipt") + t("我的交易", "My trades") + (n ? `<em>${n}</em>` : ""),
      page === "my",
    ],
  ]
    .map(
      ([k, l, on]) =>
        `<button data-a="nav:${k}" ${on ? 'aria-current="page"' : ""}>${l}</button>`,
    )
    .join("")}</nav>`;
}
const footer = () =>
  `<footer class="foot">${links()}<button data-a="guide">${I("help")}<span>${t("重看操作說明", "Replay the guide")}</span></button><small>${t("Prototype-only · 合成資料，僅供評審", "Prototype-only · Synthetic data for review")}</small></footer>`;

// ---------- market list ----------
function pool() {
  const f = favs();
  return s.ms.filter((m) => {
    if (!m.on) return false;
    const c = C[m.id];
    if (favOnly ? !f.has(m.id) : stateOf(m) !== status) return false;
    if (cat && c.group !== cat) return false;
    if (sub && c.sub !== sub) return false;
    if (query) {
      const hay = [
        c.group,
        c.sub,
        c.event,
        c.title,
        c.en,
        c.cn,
        c.cnEvent,
        EN[c.group],
        EN[c.sub],
        EN[c.event],
        ccMap(c.group),
        ccMap(c.sub),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(query.toLowerCase())) return false;
    }
    return true;
  });
}
function sorted(ms) {
  const has = (m) => (ask(m, 0) || ask(m, 1) ? 0 : 1);
  return [...ms]
    .sort((a, b) =>
      sort === "volume"
        ? vol(b) - vol(a) || endT(a.id) - endT(b.id)
        : sort === "end"
          ? endT(a.id) - endT(b.id)
          : has(a) - has(b) || endT(a.id) - endT(b.id),
    )
    .map((m) => m.id);
}
// Keep card positions stable on live updates; re-sort only on user action.
function ids() {
  const fresh = sorted(pool());
  if (!layout) layout = fresh;
  const out = layout
    .filter((j) => s.ms[j].on)
    .concat(fresh.filter((j) => !layout.includes(j)));
  return { out, dirty: out.join() !== fresh.join() };
}
function qRow(j) {
  const m = s.ms[j],
    st = stateOf(m),
    fav = favs().has(j),
    v = vol(m);
  const pxBtn = (x) => {
    const p = ask(m, x);
    if (st !== "open")
      return `<button class="px ${x ? "no" : "yes"}" disabled><span>${side(x)}</span><b>${label(st)}</b></button>`;
    return `<button class="px ${x ? "no" : "yes"}" data-a="open:${j}:${x}" aria-label="${side(x)} ${p ? t(`每份 ${px(p)} U`, `${px(p)} U per share`) : t("暫無賣方，可掛限價單", "No seller, place a limit order")}"><span>${side(x)}</span><b>${p ? px(p) + "<small> U</small>" : t("掛單", "Limit")}</b></button>`;
  };
  return `<div class="q ${st !== "open" ? "dim" : ""}">
  <div class="q-top"><button class="q-title" data-a="open:${j}:0">${title(j)}</button><button class="star ${fav ? "on" : ""}" data-a="star:${j}" aria-pressed="${fav}" aria-label="${fav ? t("取消收藏", "Remove from favorites") : t("收藏", "Add to favorites")}">${I("star")}</button></div>
  <div class="q-meta">${stChip(m)}<span>${I("clock")}${t("交易截止", "Closes")} ${end(j)}</span><span>${v ? t(`已成交 ${v} 份`, `${v} shares traded`) : t("尚無成交", "No trades yet")}</span></div>
  <div class="q-px">${pxBtn(0)}${pxBtn(1)}</div></div>`;
}
function evCard(k, js) {
  const j = js[0],
    open = expanded.has(k),
    shown = open || js.length <= 2 ? js : js.slice(0, 2);
  return `<article class="ev"><header>${`<span class="cat">${catIcon(j)}</span>`}<div><b>${topic(j)}</b><small>${name(C[j].group)} · ${name(C[j].sub)}</small></div>${js.length > 1 ? `<span class="pill">${t(`${js.length} 題`, `${js.length} questions`)}</span>` : ""}</header>
  ${shown.map(qRow).join("")}
  ${js.length > 2 ? `<button class="more" data-a="expand:${k}" aria-expanded="${open}">${open ? t("收合", "Show less") : t(`展開其餘 ${js.length - 2} 題`, `Show ${js.length - 2} more`)}${I("chev")}</button>` : ""}
  <p class="ev-foot">${t("每份最佳可買價 · 猜對每份得 1 U", "Best buy price per share · Each correct share pays 1 U")}</p></article>`;
}
function listHTML() {
  if (!s.ms.some((m) => m.on))
    return emptyBox(
      t("本站目前沒有已發布的市場。", "No markets are published on this site yet."),
    );
  const { out, dirty } = ids();
  if (!out.length)
    return emptyBox(
      favOnly
        ? t("還沒有收藏的題目。點題目旁的星號即可收藏。", "No favorites yet. Tap the star next to a question.")
        : t("沒有符合條件的市場。", "No markets match these filters."),
      `<button data-a="clear">${t("清除篩選", "Clear filters")}</button>`,
    );
  const g = new Map();
  for (const j of out) { const k=C[j].eventId || "solo-"+j; g.set(k,[...(g.get(k)||[]),j]); }
  return (
    (dirty
      ? `<div class="upd" role="status">${I("refresh")}<span>${t("報價或狀態有更新，卡片先留在原位。", "Prices or status changed. Cards stay in place.")}</span><button data-a="resort">${t("重新排序", "Re-sort")}</button></div>`
      : "") +
    `<div class="grid">${[...g].map(([k, js]) => evCard(k, js)).join("")}</div>`
  );
}
function home() {
  const pub = s.ms.filter((m) => m.on),
    gs = [...new Set(pub.map((m) => C[m.id].group))],
    subs = [
      ...new Set(
        pub.filter((m) => !cat || C[m.id].group === cat).map((m) => C[m.id].sub),
      ),
    ],
    cnt = (k) => pub.filter((m) => stateOf(m) === k).length;
  return `<section class="hero"><div><p class="eyebrow">${I("market")}${t("官方二元市場", "Official binary markets")}</p><h1>${t("預測市場", "Prediction Market")}</h1><p>${t("本站會員之間互相成交。價格來自本站委託，不使用外部行情。", "Members of this site trade with each other. Prices come from orders on this site, never external quotes.")}</p></div>
  <button class="cta" data-a="guide">${I("help")}${t("操作說明", "How it works")}</button></section>
  <section class="toolbar" aria-label="${t("搜尋與篩選市場", "Search and filter markets")}">
  <label class="search">${I("search")}<input id="q" type="search" value="${esc(query)}" placeholder="${t("搜尋事件、題目、分類、聯賽或參賽者", "Search events, questions, categories, leagues or teams")}" aria-label="${t("搜尋市場", "Search markets")}" autocomplete="off"></label>
  <div class="chips">${chip("cat:", t("全部", "All"), !cat, "grid")}${gs.map((g) => chip("cat:" + g, name(g), cat === g, groupIcon(g))).join("")}</div>
  ${subs.length > 1 || sub ? `<div class="chips sub">${chip("sub:", t("全部", "All"), !sub)}${subs.map((x) => chip("sub:" + x, name(x), sub === x)).join("")}</div>` : ""}
  <div class="filters"><div class="chips st">${["open", "paused", "pending", "settled"].map((k) => chip("status:" + k, `${label(k)} <em>${cnt(k)}</em>`, !favOnly && status === k)).join("")}${chip("fav", t("收藏", "Favorites"), favOnly, "star")}</div>
  <label class="sort">${t("排序", "Sort")}<select id="sort">${[
    ["smart", t("可成交優先", "Tradable first")],
    ["end", t("截止時間", "Closing time")],
    ["volume", t("成交量", "Volume")],
  ]
    .map(([k, l]) => `<option value="${k}" ${sort === k ? "selected" : ""}>${l}</option>`)
    .join("")}</select></label></div></section>
  <div id="list">${listHTML()}</div>`;
}

// ---------- detail & trade ----------
function pick(j, x, b, card = false) {
  i = j;
  d = x;
  sell = b;
  page = "trade";
  result = null;
  chartSide = x;
  const m = s.ms[j],
    q = b ? bid(m, x) : ask(m, x);
  price = q ? px(q) : "";
  qty = String(b ? freeQ(m, x) || 1 : 10);
  ioc = false;
  if (card && !q) mode = "limit";
}
function plan() {
  const m = s.ms[i];
  if (stateOf(m) !== "open")
    return { err: t("此市場目前不能交易。", "This market is not trading.") };
  const intQ = /^\d+$/.test(String(qty).trim()) ? +qty : NaN;
  if (sell && free(m, u, d) < 1)
    return {
      err: t(`你在此題沒有可售的 ${side(d)} 份額。`, `You have no ${side(d)} shares to sell here.`),
    };
  if (mode === "quick") {
    const p = sell ? bid(m, d) : ask(m, d);
    if (!p)
      return {
        err:
          (sell
            ? t("目前沒有買方，無法立即賣出。", "No buyers right now.")
            : t("目前沒有賣方，無法立即買入。", "No sellers right now.")) +
          ` <button data-a="mode:limit">${t("改用限價委託", "Use a limit order")}</button>`,
      };
    if (sell) {
      if (!(intQ >= 1))
        return { err: t("請輸入至少 1 份的整數。", "Enter a whole number of at least 1 share.") };
      return { p, q: intQ, ioc: true };
    }
    const amt = Math.round(Number(budget) * U);
    if (!(amt > 0))
      return { err: t("請輸入買入金額。", "Enter an amount to spend.") };
    const each = p * 10000 + fee(p, 1),
      q = Math.min(Math.floor(amt / each), 10000);
    if (q < 1)
      return {
        err: t(`金額不足買 1 份，至少需 ${money(each)} U。`, `Too little for 1 share. You need at least ${money(each)} U.`),
      };
    return { p, q, ioc: true, amt };
  }
  if (!/^0?\.\d{1,2}$/.test(price) || +price < 0.01 || +price > 0.99)
    return { err: t("限價請填 0.01 至 0.99。", "Enter a limit from 0.01 to 0.99.") };
  if (!(intQ >= 1 && intQ <= 10000))
    return { err: t("份數請填 1 至 10000 的整數。", "Enter 1 to 10000 whole shares.") };
  return { p: Math.round(+price * 100), q: intQ, ioc: ioc || (m.transferOnly && !sell) };
}
function simulate(pl) {
  const z = structuredClone(s),
    r = order(z, i, u, d, sell, pl.p, pl.q, pl.ioc);
  if (!audit(z)) throw Error("balance");
  return { r, move: z.cash[u] - s.cash[u] };
}
function previewRows(pl, { r, move }) {
  const m = s.ms[i],
    rest = r.left,
    cancel = pl.q - r.q - rest;
  let h =
    row(
      mode === "quick"
        ? sell
          ? t("保護價（最低可售）", "Price floor")
          : t("保護價（最高可買）", "Price cap")
        : t("每份限價", "Limit per share"),
      px(pl.p) + " U",
    ) +
    row(
      t("預計立即成交", "Fills now"),
      `${r.q} / ${pl.q} ${sh()}` +
        (r.q ? ` · ${t("均價", "avg")} ${money(r.cost / r.q)} U` : ""),
    ) +
    row(t("成交本金", "Principal"), money(r.cost) + " U") +
    row(t("手續費（吃單方）", "Fee (taker)"), money(r.fees) + " U") +
    row(
      sell ? t("本次實收", "You receive") : t("本次支出（含費）", "You pay (incl. fee)"),
      money(Math.abs(move)) + " U",
      "strong",
    );
  if (rest)
    h += sell
      ? row(t("掛售中（鎖定份額）", "Resting sell (locked)"), `${rest} ${sh()}`)
      : row(
          t("掛單中 · 保留款", "Resting · reserved"),
          `${rest} ${sh()} · ${money(rest * pl.p * 10000)} U`,
        );
  if (cancel > 0)
    h += row(
      mode === "quick"
        ? t("超出保護價，立即撤銷", "Beyond price limit, canceled")
        : t("未成交，立即撤銷", "Unfilled, canceled"),
      `${cancel} ${sh()}`,
    );
  if (pl.amt != null)
    h += row(
      t("未使用金額（留在錢包）", "Unused (stays in wallet)"),
      money(pl.amt + move) + " U",
    );
  if (!sell) {
    const n = r.q + rest,
      cost = -move + rest * pl.p * 10000,
      principal = r.cost + rest * pl.p * 10000;
    if (n)
      h += `<div class="scen"><small>${rest ? t(`若本單 ${n} 份全數成交`, `If all ${n} shares fill`) : t(`本次 ${n} 份成交後`, `For the ${n} shares filled`)}</small>
      <div><span>${t("猜對", "Correct")}</span><b class="${n * U - cost >= 0 ? "up" : "down"}">${signed(n * U - cost)} U</b></div>
      <div><span>${t("猜錯", "Wrong")}</span><b class="down">${signed(-cost)} U</b></div>
      <div><span>${t("作廢（每份 0.5 U，退手續費）", "Voided (0.5 U each, fee refunded)")}</span><b class="${n * U / 2 - principal >= 0 ? "up" : "down"}">${signed((n * U) / 2 - principal)} U</b></div></div>`;
  } else {
    const b = basis(m),
      Q = m.pos[u][d],
      avg = Q ? b.S[d].c / Q : 0;
    if (r.q)
      h += row(
        t("本次預計實現損益", "Est. realized P&L"),
        signed(Math.round(move - r.q * avg)) + " U",
        move - r.q * avg >= 0 ? "up" : "down",
      );
    h += row(t("賣出後剩餘持倉", "Shares left after sale"), `${Q - r.q} ${sh()}`);
  }
  if (!r.q && !rest)
    h += `<p class="err">${I("alert")}${t("保護價內暫無可成交份數，送出會零成交。", "Nothing can fill within the price limit.")}</p>`;
  return h;
}
function preview() {
  const box = $("#preview"),
    btn = $("[data-a=review]");
  if (!box) return;
  if (guest) {
    box.innerHTML = `<p class="hint">${t("登入後可試算本次委託的成交、費用與損益。", "Log in to preview fills, fees and outcomes.")}</p>`;
    return;
  }
  const pl = plan();
  if (pl.err) {
    box.innerHTML = `<p class="err">${I("alert")}<span>${pl.err}</span></p>`;
    if (btn) btn.disabled = true;
    return;
  }
  try {
    const sim = simulate(pl);
    box.innerHTML = previewRows(pl, sim);
    if (btn) btn.disabled = offline || (!sim.r.q && !sim.r.left);
  } catch (e) {
    box.innerHTML = `<p class="err">${I("alert")}<span>${
      e.message === "balance"
        ? sell
          ? t("可售份數不足。", "Not enough shares to sell.")
          : t("可用餘額不足。", "Not enough available balance.")
        : t("輸入不符合交易規則。", "This order breaks a trading rule.")
    }</span></p>`;
    if (btn) btn.disabled = true;
  }
}
function resultHTML() {
  if (!result || result.i !== i) return "";
  const { r, q, left, sl } = result,
    canceled = q - r.q - left;
  const head =
    r.q === q
      ? t("全部成交", "Fully filled")
      : r.q
        ? left
          ? t(`部分成交，餘 ${left} 份掛單中`, `Partly filled, ${left} resting`)
          : t(`部分成交，餘 ${canceled} 份已撤銷`, `Partly filled, ${canceled} canceled`)
        : left
          ? t(`尚未成交，已掛單 ${left} 份`, `Not filled yet, ${left} resting`)
          : t("未成交，委託已撤銷", "Not filled, order canceled");
  return `<div class="result ${r.q ? "ok" : "wait"}" role="status"><b>${I(r.q ? "check" : "clock")}${head}</b>
  ${row(t("成交", "Filled"), `${r.q} ${sh()}` + (r.q ? ` · ${t("均價", "avg")} ${money(r.cost / r.q)} U` : ""))}
  ${row(t("手續費", "Fee"), money(r.fees) + " U")}
  ${row(sl ? t("實收", "Received") : t("實付", "Paid"), money(sl ? r.cost - r.fees : r.cost + r.fees) + " U")}
  ${left ? row(sl ? t("鎖定份額", "Locked shares") : t("保留款", "Reserved"), sl ? `${left} ${sh()}` : money(left * result.p * 10000) + " U") : ""}
  <button data-a="mytab:${left ? "orders" : "fills"}">${t("查看我的交易", "Open My trades")}${I("arrow")}</button></div>`;
}
function ticket(m) {
  const st = stateOf(m),
    j = m.id;
  if (st==="paused") return `<section class="ticket closed"><h2>${t("暫停交易","Paused")}</h2><p>${t("未成交委託已撤銷，原持倉保留。","Orders canceled. Your positions remain.")}</p></section>`;
  if (m.paid?.void) return `<section class="ticket closed"><h2>${t("作廢","Void")}</h2><p>${t("每份返還 0.50 U，手續費另退。","Each share returns 0.50 U. Fees are refunded separately.")}</p></section>`;
  if (st !== "open") {
    const b = guest ? null : basis(m),
      mine = guest ? 0 : m.pos[u][0] + m.pos[u][1];
    return `<section class="ticket closed"><h2>${stChip(m)}</h2>${
      m.paid
        ? `<p>${t(`官方結果為 ${side(m.paid.d)}。猜對每份已派 1 U，猜錯為 0。`, `Official result: ${side(m.paid.d)}. Each correct share paid 1 U; wrong shares pay 0.`)}</p>${guest ? "" : row(t("我的派付", "My payout"), money(m.paid.amounts[u] || 0) + " U") + row(t("本題損益（含費）", "P&L incl. fees"), signed(b.realized + b.settle) + " U")}`
        : `<p>${t("交易已截止，未成交委託已撤銷。官方結果核對後自動派付。", "Trading has closed and unfilled orders were canceled. Payouts start after the official result is verified.")}</p>${mine ? row(t("我的持倉", "My position"), `YES ${m.pos[u][0]} · NO ${m.pos[u][1]}`) : ""}`
    }<button data-a="mytab:settle">${t("查看結算進度", "See settlement")}${I("arrow")}</button></section>`;
  }
  const quotes = [0, 1].map((x) => (sell ? bid(m, x) : ask(m, x)));
  const fq = freeQ(m, d),
    av = guest ? 0 : available(s, u);
  let inputs;
  if (mode === "quick" && !sell)
    inputs = `<label class="fld">${t("買入金額（含手續費）", "Amount to spend (incl. fee)")}<span class="inp"><input id="amt" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(budget)}"><em>U</em></span></label>
    <div class="quick">${(s.ops?.cfg.quickAmounts || QUICK).map((v) => `<button data-a="amt:${v}" aria-pressed="${+budget === v}" ${!guest && v * U > av ? "disabled" : ""}>${v}</button>`).join("")}</div>
    <small class="note">${guest ? t("快捷金額依站點設定（合成值）", "Preset amounts follow site settings (synthetic)") : t(`可用 ${money(av)} U · 超過可用餘額的快捷金額會停用`, `Available ${money(av)} U · presets above it are disabled`)}</small>`;
  else if (mode === "quick")
    inputs = `<label class="fld">${t("賣出份數", "Shares to sell")}<span class="inp"><input id="qty" type="number" inputmode="numeric" min="1" step="1" value="${esc(qty)}"><em>${sh()}</em></span></label>
    <div class="quick">${[25, 50, 75, 100].map((n) => `<button data-a="pct:${n}" ${fq ? "" : "disabled"}>${n === 100 ? t("全部", "All") : n + "%"}</button>`).join("")}</div>
    <small class="note">${t(`可售 ${fq} 份（掛售中的份額不計），比例向下取整`, `${fq} shares available to sell (locked ones excluded), rounded down`)}</small>`;
  else
    inputs = `<div class="two"><label class="fld">${t("每份限價", "Limit per share")}<span class="inp"><input id="price" type="number" inputmode="decimal" min="0.01" max="0.99" step="0.01" placeholder="0.01 – 0.99" value="${esc(price)}"><em>U</em></span></label>
    <label class="fld">${t("份數", "Shares")}<span class="inp"><input id="qty" type="number" inputmode="numeric" min="1" max="10000" step="1" value="${esc(qty)}"><em>${sh()}</em></span></label></div>
    ${m.transferOnly && !sell ? t("只轉讓，僅能承接既有賣單。買餘即撤。","Transfers only. Unfilled buys are canceled.") : ""}<label class="check" ${m.transferOnly && !sell ? "hidden" : ""}><input type="checkbox" id="ioc" ${ioc ? "checked" : ""}><span>${t("未成交部分立即撤銷（預設保留到交易截止）", "Cancel any unfilled part now (default: rest until close)")}</span></label>
    <small class="note">${sell ? t(`可售 ${fq} 份 · 掛售期間份額鎖定`, `${fq} shares available · listed shares are locked`) : t(`可用 ${money(av)} U · 掛單按限價保留款項`, `Available ${money(av)} U · resting bids reserve funds at the limit`)}</small>`;
  return `<section class="ticket" aria-label="${t("交易", "Trade")}">
  ${seg([["buy", t("買入", "Buy")], ["sell", t("賣出", "Sell")]], sell ? "sell" : "buy", "", "big")}
  ${seg([["quick", I("bolt") + t("快速交易", "Quick")], ["limit", I("tag") + t("限價委託", "Limit")]], mode, "mode:", "sm")}
  <div class="sides" role="group" aria-label="${t("選擇結果", "Choose outcome")}">${[0, 1]
    .map(
      (x) =>
        `<button class="side ${x ? "no" : "yes"}" data-a="side:${x}" aria-pressed="${x === d}"><span>${side(x)}</span><b>${quotes[x] ? px(quotes[x]) + " U" : "—"}</b><small>${sell ? t("最佳可售", "Best bid") : t("最佳可買", "Best ask")}</small></button>`,
    )
    .join("")}</div>
  ${inputs}
  <div id="preview" class="preview" aria-live="polite"></div>
  ${
    guest
      ? `<button class="primary wide" data-a="login">${I("login")}${t("登入後交易", "Log in to trade")}</button>`
      : `<button class="primary wide" data-a="review" disabled>${t("預覽並確認", "Review order")}</button>`
  }
  ${offline ? `<p class="err">${I("wifi")}${t("連線中斷，已暫停送單。輸入已保留。", "Offline. Submitting is paused; your input is kept.")}</p>` : ""}
  ${resultHTML()}
  <p class="fine">${mode === "quick" ? t("快速交易以確認時的最佳價為界，只成交界內份數，其餘立即撤銷。", "Quick trades are capped at the best price when you confirm. Anything beyond it is canceled.") : t("限價委託不會以更差的價格成交。修改委託需先撤單，新單重新排隊。", "Limit orders never fill at a worse price. To change one, cancel it and place a new order.")}</p></section>`;
}
function chart(m, x) {
  const pts = [...m.fills]
    .reverse()
    .map((f) => fillPrice(f, x))
    .filter((p) => p != null);
  if (!pts.length)
    return `<p class="muted chart-empty">${t("尚無本站成交，暫不繪製走勢。", "No trades on this site yet, so there is no line.")}</p>`;
  const W = 340,
    H = 140,
    n = pts.length,
    X = (k) => (n === 1 ? W / 2 : 12 + (k * (W - 24)) / (n - 1)),
    Y = (p) => H - 10 - (p / 100) * (H - 20);
  const grid = [25, 50, 75]
    .map(
      (g) =>
        `<line x1="0" x2="${W}" y1="${Y(g)}" y2="${Y(g)}"/><text x="2" y="${Y(g) - 3}">${px(g)}</text>`,
    )
    .join("");
  const line =
    n > 1
      ? `<polyline points="${pts.map((p, k) => `${X(k).toFixed(1)},${Y(p).toFixed(1)}`).join(" ")}"/>`
      : "";
  return `<svg class="chart ${x ? "no" : "yes"}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t(`${side(x)} 本站成交價，共 ${n} 筆，最新 ${px(pts.at(-1))} U`, `${side(x)} trades on this site: ${n}, latest ${px(pts.at(-1))} U`)}"><g class="g">${grid}</g>${line}${pts.map((p, k) => `<circle cx="${X(k).toFixed(1)}" cy="${Y(p).toFixed(1)}" r="${k === n - 1 ? 4.5 : 2.5}"/>`).join("")}</svg>
  <small class="muted">${t("最新", "Latest")} ${px(pts.at(-1))} U · ${t(`${n} 筆成交`, `${n} trades`)} · ${t("更新於", "Updated")} ${fmt(s.now)}</small>`;
}
function trade() {
  const m = s.ms[i],
    j = i;
  if (!m.on && !m.paid)
    return emptyBox(
      t("這一題未在本站發布或已下架。", "This question is not listed on this site."),
      `<button data-a="nav:home">${t("返回市場", "Back to markets")}</button>`,
    );
  const fav = favs().has(j),
    cd = countdown(j);
  const head = `<section class="d-head">
  <button class="back" data-a="nav:home">${I("back")}${t("全部市場", "All markets")}</button>
  <div class="d-head-card">
  <div class="d-ev"><span class="cat">${catIcon(j)}</span><span>${topic(j)} · ${name(C[j].group)} · ${name(C[j].sub)}</span></div>
  <div class="d-title"><h1>${title(j)}</h1><button class="star ${fav ? "on" : ""}" data-a="star:${j}" aria-pressed="${fav}" aria-label="${fav ? t("取消收藏", "Remove from favorites") : t("收藏", "Add to favorites")}">${I("star")}</button></div>
  <div class="d-meta">${stChip(m)}${cd ? `<span class="cd">${I("clock")}${cd}<small>${t("（合成時鐘）", "(demo clock)")}</small></span>` : ""}</div>
  <dl class="times"><div><dt>${t("交易截止", "Trading closes")}</dt><dd>${end(j)}</dd></div><div><dt>${t("官方開獎", "Official result")}</dt><dd>${t("事件截止時，依官方結果", "At event close, per official result")}</dd></div><div><dt>${t("站點時區", "Site time zone")}</dt><dd>${s.zone}</dd></div></dl>
  <ul class="rules"><li>${t("猜對每份得 1 U，猜錯為 0。", "Each correct share pays 1 U; wrong shares pay 0.")}</li><li>${t("只和本站會員成交，沒有對手就不會成交。", "You trade only with members of this site. No counterparty, no fill.")}</li><li>${t("截止時撤銷未成交委託，官方結果核對後自動派付。", "At close, unfilled orders are canceled; payouts follow the verified official result.")}</li></ul></div></section>`;
  const info = `<section class="d-info">
  <article class="panel"><header class="ph"><h2>${t("本站成交走勢", "Trades on this site")}</h2>${seg([[0, "YES"], [1, "NO"]], chartSide, "chart:", "sm")}</header>${chart(m, chartSide)}</article>
  <article class="panel"><h2>${t("本站最佳報價", "Best prices on this site")}</h2><table class="quote"><thead><tr><th></th><th>${t("可買入", "Buy at")}</th><th>${t("可賣出", "Sell at")}</th></tr></thead><tbody>${[0, 1].map((x) => `<tr><td>${tag(x)}</td><td>${ask(m, x) ? px(ask(m, x)) + " U" : "—"}</td><td>${bid(m, x) ? px(bid(m, x)) + " U" : "—"}</td></tr>`).join("")}</tbody></table><small class="muted">${t("只顯示每側最佳價，不提供訂單簿或逐檔數量。", "Only the best price per side is shown. No order book or depth.")}</small></article>
  <article class="panel"><h2>${t("最近成交", "Recent trades")}</h2>${m.fills.length ? `<ul class="trades">${m.fills.slice(0, 6).map((f) => `<li>${tag(f.d)}<b>${px(f.p)} U</b><span>× ${f.q} ${sh()}</span><small>${fmt(f.time)}</small></li>`).join("")}</ul>` : `<p class="muted">${t("尚無成交。", "No trades yet.")}</p>`}</article>
  <article class="panel"><details><summary>${t("完整規則與費用", "Full rules and fees")}</summary><ul class="rules">
  <li>${t("題目與結果來自授權供應商，本站不改價格、賠率或結果。", "Questions and results come from a licensed provider. The site does not change prices, odds or results.")}</li>
  <li>${t("吃單方付手續費，掛單方免費。費用 = 份數 × 面值 × k × p × (1 − p)，原型 k = 0.04 僅為試算。", "Takers pay a fee; makers pay none. Fee = shares × face value × k × p × (1 − p). The prototype uses k = 0.04 for illustration only.")}</li>
  <li>${t("只交易整份，價格最小單位 0.01 U。快速交易有價格保護，沒有無限價的市價單。", "Whole shares only, priced in 0.01 U steps. Quick trades carry a price limit; there are no unlimited market orders.")}</li>
  <li>${t("市場正式作廢時，每份按面值 50% 派付，另退還已付手續費，可能產生盈虧。", "If a market is formally voided, each share pays 50% of face value and paid fees are refunded. This can still mean a gain or loss.")}</li>
  <li>${t("同時持有 YES 與 NO 可在截止前合併，每對取回 1 U，不收手續費。", "Holding both YES and NO, you can merge pairs before close for 1 U each, fee-free.")}</li></ul></details></article></section>`;
  return `<div class="detail">${head}<aside class="d-ticket">${ticket(m)}</aside>${info}</div>`;
}

// ---------- my trades ----------
const loginBox = () =>
  emptyBox(
    t("登入後可查看持倉、委託、成交與結算。", "Log in to see positions, orders, fills and settlement."),
    `<button class="primary" data-a="login">${I("login")}${t("登入（合成）", "Log in (synthetic)")}</button>`,
  );
function posCard(m) {
  const j = m.id,
    b = basis(m),
    st = stateOf(m),
    pr = Math.min(free(m, u, 0), free(m, u, 1));
  const col = (x) => {
    const Q = m.pos[u][x];
    if (!Q)
      return `<div class="pcol">${tag(x)}<p class="muted">${t("未持有", "None")}</p></div>`;
    const f = free(m, u, x),
      S = b.S[x],
      v = valueOf(m, x, b);
    return `<div class="pcol">${tag(x)}
    ${row(t("持有", "Held"), `${Q} ${sh()}`)}${row(t("掛售鎖定", "Locked"), `${Q - f} ${sh()}`)}${row(t("可售", "Sellable"), `${f} ${sh()}`)}
    ${row(t("含費成本", "Cost incl. fees"), money(S.c) + " U")}${row(t("平均成本", "Avg cost"), money(S.c / Q) + " U")}
    ${
      v.none
        ? row(valMode() === "sell" ? t("可售試算", "Sell estimate") : t("參考價", "Reference"), v.none)
        : row(valMode() === "sell" && st === "open" ? t(`可售試算 ${v.n}/${Q} 份`, `Sell estimate ${v.n}/${Q}`) : t("最近成交價", "Last trade"), px(v.p) + " U") +
          row(t("參考估值", "Reference value"), money(v.value) + " U") +
          row(t("未實現損益", "Unrealized P&L"), signed(v.pnl) + " U", v.pnl >= 0 ? "up" : "down")
    }
    ${st === "open" && f ? `<button data-a="exit:${j}:${x}">${t(`賣出 ${side(x)}`, `Sell ${side(x)}`)}</button>` : ""}</div>`;
  };
  return `<article class="pcard"><header><div><small>${topic(j)}</small><button class="q-title" data-a="open:${j}:0">${title(j)}</button></div>${stChip(m)}</header>
  <div class="pcols">${col(0)}${col(1)}</div>
  ${
    st === "open" && pr > 0
      ? `<div class="merge"><label>${I("layers")}${t("合併整對", "Merge pairs")}<input id="pairs-${j}" type="number" inputmode="numeric" min="1" max="${pr}" step="1" value="${pr}"></label><button data-a="pairsAll:${j}">${t("全部", "All")}</button><button data-a="mergeDlg:${j}">${t("合併", "Merge")}</button><small>${t(`上限 ${pr} 對（兩側未鎖定份額較小者），每對取回 1 U，不收費`, `Up to ${pr} pairs (the smaller unlocked side). Each pair returns 1 U, no fee`)}</small></div>`
      : ""
  }
  ${valMode() === "last" ? `<small class="muted">${t("估值依最近成交價，不保證能以此價賣出。", "Value uses the last trade price. You may not be able to sell at it.")}</small>` : `<small class="muted">${t("可售試算只取目前最佳可售價，不往下一檔累計；未覆蓋的份數不估。", "The sell estimate uses only the current best bid and its size; uncovered shares are not valued.")}</small>`}</article>`;
}
function posTab() {
  const ms = s.ms.filter((m) => !m.paid && (m.pos[u][0] || m.pos[u][1]));
  return ms.length
    ? `<div class="cards">${ms.map(posCard).join("")}</div>`
    : emptyBox(t("目前沒有持倉。", "No open positions."), `<button data-a="nav:home">${t("去看市場", "Browse markets")}</button>`);
}
function ordersTab() {
  const ms = s.ms.filter((m) => m.orders.some((o) => o.u === u));
  const open = ms
    .map((m) => {
      const os = m.orders.filter((o) => o.u === u);
      return `<article class="panel"><header class="ph"><div><small>${stChip(m)}</small><b>${title(m.id)}</b></div><button data-a="cancelAll:${m.id}">${t("撤銷本題全部", "Cancel all here")}</button></header>
    ${os
      .map(
        (o) => `<div class="orow"><div><b>#${oid(o.n)}</b> ${o.sell ? t("賣出", "Sell") : t("買入", "Buy")} ${tag(o.d)}<span>${t("限價", "Limit")} ${px(o.p)} U · ${t("剩", "left")} ${o.q} ${sh()}</span><small>${o.sell ? t(`鎖定 ${o.q} 份`, `${o.q} shares locked`) : t(`保留 ${money(o.p * 10000 * o.q)} U`, `${money(o.p * 10000 * o.q)} U reserved`)} · ${t("保留至交易截止", "rests until close")}</small></div>
      <div class="oact"><button data-a="edit:${m.id}:${o.n}">${t("修改", "Edit")}</button><button data-a="cancel:${m.id}:${o.n}">${t("撤單", "Cancel")}</button></div></div>`,
      )
      .join("")}</article>`;
    })
    .join("");
  const hist = new Map();
  for (const m of s.ms)
    for (const f of m.fills)
      if (f.taker === u) {
        const k = m.id + ":" + f.seq,
          h = hist.get(k) || { m, n: f.seq, d: f.d, sell: f.sell, q: 0, cost: 0 };
        h.q += f.q;
        h.cost += f.q * f.p * 10000;
        hist.set(k, h);
      }
  const past = [...hist.values()].sort((a, b) => b.n - a.n);
  return `<h2 class="sec">${t("目前委託", "Open orders")}</h2>${open || `<p class="muted">${t("沒有未成交的委託。", "No open orders.")}</p>`}
  <h2 class="sec">${t("已成交的委託", "Orders with fills")}</h2>${
    past.length
      ? `<div class="panel list">${past.map((h) => `<div class="orow"><div><b>#${oid(h.n)}</b> ${h.sell ? t("賣出", "Sell") : t("買入", "Buy")} ${tag(h.d)}<span>${title(h.m.id)}</span><small>${t(`成交 ${h.q} 份 · 均價 ${money(h.cost / h.q)} U`, `${h.q} filled · avg ${money(h.cost / h.q)} U`)}</small></div><div class="oact"><button data-a="fq:${h.n}">${t("看成交", "Fills")}</button></div></div>`).join("")}</div>`
      : `<p class="muted">${t("尚無成交的委託。", "No filled orders yet.")}</p>`
  }<small class="muted">${t("原型未保存已撤銷委託的歷史。", "This prototype does not keep history for canceled orders.")}</small>`;
}
function fillRows() {
  const out = [];
  for (const m of s.ms) {
    const seen = {};
    [...m.fills].reverse().forEach((f) => {
      seen[f.seq] = (seen[f.seq] || 0) + 1;
      for (const l of legs(f, u))
        out.push({
          id: `T${site}-${f.seq}-${seen[f.seq]}`,
          on: l.role === "taker" ? f.seq : null,
          m,
          ...l,
          time: f.time,
          seq: f.seq,
        });
    });
    (m.mergeLog || [])
      .filter((g) => g.u === u)
      .forEach((g, k) =>
        out.push({ id: `M${site}-${m.id}-${k + 1}`, merge: true, m, q: g.q, time: g.time, seq: g.seq + 0.5 }),
      );
  }
  return out.sort((a, b) => b.seq - a.seq);
}
function fillsHTML() {
  const qv = fillQuery.replace(/\D/g, ""),
    rows = fillRows().filter((r) => !qv || String(r.on) === qv);
  if (!rows.length)
    return `<p class="muted">${qv ? t("查無此委託號的成交。", "No fills for this order number.") : t("尚無成交紀錄。", "No fills yet.")}</p>`;
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${t("成交號", "Fill ID")}</th><th>${t("委託號", "Order")}</th><th>${t("時間", "Time")}</th><th>${t("市場", "Market")}</th><th>${t("方向", "Side")}</th><th>${t("單價", "Price")}</th><th>${t("份數", "Shares")}</th><th>${t("角色", "Role")}</th><th>${t("手續費", "Fee")}</th></tr></thead><tbody>${rows
    .map((r) =>
      r.merge
        ? `<tr class="mrg"><td data-l="${t("編號", "ID")}">${r.id}</td><td data-l="${t("委託號", "Order")}">—</td><td data-l="${t("時間", "Time")}">${fmt(r.time)}</td><td data-l="${t("市場", "Market")}">${title(r.m.id)}</td><td data-l="${t("方向", "Side")}">${t("合併 YES + NO", "Merge YES + NO")}</td><td data-l="${t("單價", "Price")}">${t("每對 1 U", "1 U per pair")}</td><td data-l="${t("份數", "Shares")}">${r.q} ${t("對", "pairs")}</td><td data-l="${t("角色", "Role")}">${t("持倉操作", "Position action")}</td><td data-l="${t("手續費", "Fee")}">0</td></tr>`
        : `<tr><td data-l="${t("成交號", "Fill ID")}">${r.id}</td><td data-l="${t("委託號", "Order")}">${r.on != null ? "#" + oid(r.on) : `<span title="${t("原型未記錄掛單方的委託號", "Maker order ID is not recorded in this prototype")}">—</span>`}</td><td data-l="${t("時間", "Time")}">${fmt(r.time)}</td><td data-l="${t("市場", "Market")}">${title(r.m.id)}</td><td data-l="${t("方向", "Side")}">${r.sell ? t("賣出", "Sell") : t("買入", "Buy")} ${tag(r.x)}</td><td data-l="${t("單價", "Price")}">${px(r.p)} U</td><td data-l="${t("份數", "Shares")}">${r.q}</td><td data-l="${t("角色", "Role")}">${r.role === "taker" ? t("吃單", "Taker") : t("掛單", "Maker")}</td><td data-l="${t("手續費", "Fee")}">${money(r.fee)} U</td></tr>`,
    )
    .join("")}</tbody></table></div>`;
}
function fillsTab() {
  return `<label class="search slim">${I("search")}<input id="fq" type="search" inputmode="numeric" value="${esc(fillQuery)}" placeholder="${t("按委託號查詢，例如 3", "Find by order number, e.g. 3")}" aria-label="${t("按委託號查詢", "Find by order number")}"></label><div id="fills">${fillsHTML()}</div>`;
}
function settleTab() {
  const ms = s.ms.filter(
    (m) =>
      m.on &&
      closed(s, m) &&
      (m.pos[u][0] || m.pos[u][1] || m.merged?.[u] || m.fills.some((f) => f.maker === u || f.taker === u)),
  );
  if (!ms.length)
    return emptyBox(t("還沒有已截止的參與市場。尚未截止的市場不會出現在這裡。", "No closed markets you took part in yet. Open markets do not appear here."));
  return `<div class="cards">${ms
    .map((m) => {
      const b = basis(m),
        paid = m.paid,
        amt = paid ? paid.amounts[u] || 0 : 0;
      const step = (ok, h, p) =>
        `<li class="${ok ? "done" : "wait"}"><i>${I(ok ? "check" : "clock")}</i><div><b>${h}</b><small>${p}</small></div></li>`;
      return `<article class="pcard"><header><div><small>${topic(m.id)}</small><b>${title(m.id)}</b></div>${stChip(m)}</header>
    <ol class="tl">${step(true, t("交易截止", "Trading closed"), end(m.id))}${step(!!paid, t("官方結果", "Official result"), paid ? side(paid.d) : t("等候官方結果核對", "Waiting for the official result"))}${step(!!paid, t("派付", "Payout"), paid ? t(`已入帳 ${money(amt)} U`, `${money(amt)} U credited`) : t("尚未開始", "Not started"))}${step(!!paid, t("更正紀錄", "Corrections"), t("無", "None"))}</ol>
    ${row(t("累計實際派付", "Total paid out"), money(amt) + " U")}${paid ? row(t("本題損益（含費）", "P&L incl. fees"), signed(b.realized + b.settle) + " U", b.realized + b.settle >= 0 ? "up" : "down") : ""}
    <div class="oact"><button data-a="nav:wallet">${t("帳變紀錄", "Account ledger")}</button><button data-a="appeal">${t("申訴", "Appeal")}</button></div></article>`;
    })
    .join("")}</div>`;
}
function my() {
  if (guest) return loginBox();
  const S = summary(),
    n = {
      pos: s.ms.filter((m) => !m.paid && (m.pos[u][0] || m.pos[u][1])).length,
      orders: s.ms.reduce((a, m) => a + m.orders.filter((o) => o.u === u).length, 0),
      fills: fillRows().length,
      settle: s.ms.filter((m) => m.on && closed(s, m) && (m.pos[u][0] || m.pos[u][1] || m.fills.some((f) => f.maker === u || f.taker === u))).length,
    };
  return `<section class="sum">
  <div><small>${t("錢包可用", "Available")}</small><b>${money(S.av)} U</b></div>
  <div><small>${t("買單保留款", "Reserved for bids")}</small><b>${money(S.res)} U</b></div>
  <div><small>${t("持倉參考估值", "Reference value")}</small><b>${money(S.value)} U</b>${S.unpriced ? `<em>${t(`${S.unpriced} 個部位未估`, `${S.unpriced} positions not valued`)}</em>` : ""}</div>
  <div><small>${t("已實現損益", "Realized P&L")}</small><b class="${S.realized >= 0 ? "up" : "down"}">${signed(S.realized)} U</b></div>
  <div><small>${t("未實現損益", "Unrealized P&L")}</small><b class="${S.unreal >= 0 ? "up" : "down"}">${signed(S.unreal)} U</b></div></section>
  <div class="valbar"><span>${t("估值方式", "Valuation")}</span>${seg([["last", t("最近成交價", "Last trade")], ["sell", t("可售試算", "Sell estimate")]], valMode(), "val:", "sm")}<small>${t("估值不計入可用餘額，切換只影響顯示。", "Values are not part of your balance; switching only changes the display.")}</small></div>
  <nav id="mytabs" class="tabs2" aria-label="${t("我的交易分頁", "My trades sections")}">${[
    ["pos", t("持倉", "Positions")],
    ["orders", t("委託", "Orders")],
    ["fills", t("成交", "Fills")],
    ["settle", t("結算", "Settlement")],
  ]
    .map(([k, l]) => `<button data-a="mytab:${k}" ${myTab === k ? 'aria-current="page"' : ""}>${l}<em>${n[k]}</em></button>`)
    .join("")}</nav>
  <div class="mybody">${{ pos: posTab, orders: ordersTab, fills: fillsTab, settle: settleTab }[myTab]()}</div>`;
}

// ---------- wallet ----------
function wallet() {
  if (guest) return loginBox();
  const S = summary(),
    rows = [];
  for (const m of s.ms) {
    for (const f of m.fills)
      for (const l of legs(f, u))
        rows.push({
          seq: f.seq,
          time: f.time,
          what: `${l.sell ? t("預測市場賣出", "Sold") : t("預測市場買入", "Bought")} ${side(l.x)} × ${l.q}`,
          m,
          amt: l.sell ? l.q * l.p * 10000 - l.fee : -(l.q * l.p * 10000 + l.fee),
        });
    for (const g of (m.mergeLog || []).filter((g) => g.u === u))
      rows.push({ seq: g.seq + 0.5, time: g.time, what: t(`合併 ${g.q} 對`, `Merged ${g.q} pairs`), m, amt: g.q * U });
    if(m.paid?.feeRefunds?.[u]) rows.push({seq:1e9+m.id+.1,time:m.paid.at,what:t("作廢退費","Fee refund"),m,amt:m.paid.feeRefunds[u]});
    if (m.paid && m.paid.amounts[u])
      rows.push({ seq: 1e9 + m.id, time: m.paid.at || s.now, what: t(`結算派付（${side(m.paid.d)}）`, `Settlement payout (${side(m.paid.d)})`), m, amt: m.paid.amounts[u] });
  }
  rows.sort((a, b) => b.seq - a.seq);
  return `<section class="wallet"><div class="wtop"><div><small>${t("錢包可用（現金）", "Available cash")}</small><b>${money(S.av)} <em>U</em></b></div><button class="primary" data-a="deposit">${t("充值", "Deposit")}</button></div>
  <div class="sum"><div><small>${t("買單保留款", "Reserved for bids")}</small><b>${money(S.res)} U</b></div><div><small>${t("錢包總額", "Wallet total")}</small><b>${money(s.cash[u])} U</b></div><div><small>${t("持倉參考估值（不計入餘額）", "Position value (not in balance)")}</small><b>${money(S.value)} U</b></div></div>
  <p class="muted">${t("預測市場沿用主錢包、獨立記帳，只使用可用現金，不使用彩金或信用額度。保留款是鎖定，不是扣款；撤單或成交後重算。", "The market uses your main wallet with separate records. Only available cash is used, never bonus or credit. Reserved funds are locked, not charged, and are recalculated after cancel or fill.")}</p>
  <h2 class="sec">${t("預測市場帳變", "Prediction Market ledger")}</h2>
  ${
    rows.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${t("時間", "Time")}</th><th>${t("項目", "Item")}</th><th>${t("市場", "Market")}</th><th>${t("金額", "Amount")}</th></tr></thead><tbody>${rows.map((r) => `<tr><td data-l="${t("時間", "Time")}">${fmt(r.time)}</td><td data-l="${t("項目", "Item")}">${r.what}</td><td data-l="${t("市場", "Market")}">${title(r.m.id)}</td><td data-l="${t("金額", "Amount")}" class="${r.amt >= 0 ? "up" : "down"}">${signed(r.amt)} U</td></tr>`).join("")}</tbody></table></div>`
      : `<p class="muted">${t("還沒有帳變。", "No ledger entries yet.")}</p>`
  }</section>`;
}

// ---------- walkthrough ----------
const steps = [
  {
    h: ["找市場", "Find a market"],
    b: ["用搜尋或分類找題目。點星號收藏，收藏的題目截止後仍可查閱。", "Search or pick a category. Star a question to keep it; starred questions stay viewable after close."],
    go: () => page !== "trade" && go("home"),
    spot: "#q",
  },
  {
    h: ["選結果", "Pick an outcome"],
    b: ["每題分 YES 和 NO 兩側，各有報價，兩側不會合成勝率。點價格會進入詳情並預選方向，不會直接下單。", "Each question has a YES side and a NO side, each with its own price. Tapping a price opens the question with that side selected. Nothing is submitted."],
    go: () => {
      const j = page === "trade" && stateOf(s.ms[i]) === "open" ? i : firstOpen();
      if (j != null) pick(j, d, false, true);
    },
    spot: ".sides",
  },
  {
    h: ["買入", "Buy"],
    b: ["快速交易：輸入含手續費的金額，以確認時的最佳價為上限，買不到的部分立即撤銷。限價委託：自訂每份價格，未成交部分預設保留到交易截止。送出前會看到費用與猜對、猜錯、作廢三種結果。", "Quick trade: enter a fee-inclusive amount; the price is capped at the best price when you confirm and anything unfilled is canceled. Limit order: set your price; the unfilled part rests until close. Before submitting you see the fee and the outcome if right, wrong or voided."],
    go: () => {
      if (page === "trade") pick(i, d, false);
    },
    spot: ".ticket",
  },
  {
    h: ["轉售與合併", "Sell or merge"],
    b: ["截止前可把份額賣給本站其他會員。沒有買方就無法立即賣出，可以掛單等候。同一題同時持有 YES 和 NO，可在我的交易合併，每對取回 1 U。", "Before close you can sell shares to other members. With no buyer you cannot sell right away, but you can list a limit order. Holding both YES and NO, merge pairs in My trades for 1 U each."],
    go: () => {
      if (page === "trade") {
        pick(i, d, true);
        mode = "quick";
      }
    },
    spot: ".ticket",
  },
  {
    h: ["結算", "Settlement"],
    b: ["交易截止後，官方結果核對完成就自動派付：猜對每份 1 U，猜錯為 0。市場正式作廢時，每份按面值 50% 派付並退手續費，仍可能有盈虧。進度在我的交易的結算頁。", "After close and once the official result is verified, payouts are automatic: 1 U per correct share, 0 otherwise. If a market is formally voided, each share pays 50% of face value and fees are refunded, which can still mean a gain or loss. Track progress under My trades › Settlement."],
    go: () => {
      go("my");
      myTab = "settle";
    },
    spot: "#mytabs",
  },
];
function spot(scroll = false) {
  document.querySelectorAll(".spot").forEach((el) => el.classList.remove("spot"));
  if (guide < 0) return;
  const el = $(steps[guide].spot);
  if (el) {
    el.classList.add("spot");
    if (scroll)
      el.scrollIntoView({
        block: "center",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
  }
}
function showGuide() {
  const g = steps[guide],
    dl = $("dialog");
  g.go();
  render();
  if (dl.open && dl.dataset.kind !== "coach") dl.close();
  dl.dataset.kind = "coach";
  dl.className = "coach";
  dl.setAttribute("aria-label", t("操作說明", "How it works"));
  dl.innerHTML = `<div class="coach-h"><span>${I("help")}${t("操作說明", "How it works")} · ${guide + 1} / ${steps.length}</span><button data-a="guide:close" aria-label="${t("略過導覽", "Skip guide")}">${I("x")}</button></div>
  <h2>${t(...g.h)}</h2><p>${t(...g.b)}</p>
  <div class="dots">${steps.map((_, k) => `<i class="${k === guide ? "on" : ""}"></i>`).join("")}</div>
  <div class="actions"><button data-a="guide:close">${t("略過", "Skip")}</button>${guide ? `<button data-a="guide:prev">${t("上一步", "Back")}</button>` : ""}<button class="primary" data-a="guide:next">${guide === steps.length - 1 ? t("完成", "Done") : t("下一步", "Next")}</button></div>`;
  if (!dl.open) dl.show();
  spot(true);
}
function modal(html) {
  const dl = $("dialog");
  opener = document.activeElement?.closest?.("[data-a]")?.dataset.a || null;
  guide = -1;
  if (dl.open) dl.close();
  spot();
  dl.dataset.kind = "modal";
  dl.className = "";
  dl.removeAttribute("aria-label");
  dl.innerHTML = html;
  dl.showModal();
}
const dlg = (h, body, actions) =>
  `<form method="dialog" class="dlg"><header><h2>${h}</h2><button value="x" class="icon-btn" aria-label="${t("關閉", "Close")}">${I("x")}</button></header>${body}<div class="actions">${actions}</div></form>`;
const closeBtn = (l) => `<button value="x">${l || t("返回", "Back")}</button>`;

// ---------- actions ----------
const show = (x) => {
  clearTimeout(notice);
  $("output").textContent = x;
  notice = setTimeout(() => ($("output").textContent = ""), 4800);
};
function go(p) {
  page = p;
  result = null;
  if (p === "home") layout = null;
  scrollTo(0, 0);
}
function commit(fn) {
  if (offline) throw Error("offline");
  if (JSON.stringify(read()) !== JSON.stringify(s)) throw Error("stale");
  const msg = fn();
  if (!audit(s)) throw Error("audit");
  localStorage.setItem(key(), JSON.stringify(s));
  return msg;
}
function login() {
  guest = false;
  u = 1;
  layout = null;
  if (page === "trade") pick(i, d, sell);
  show(t("已以會員乙登入（合成）。請重新核對報價再送出。", "Logged in as Blair (synthetic). Check the price again before submitting."));
}
function act(a) {
  const [k, x, y] = a.split(":"),
    j = +x,
    m = s.ms[j];
  if (k === "nav") go(x);
  else if (k === "sn") {
    if (x === "market") go("home");
    else if (x === "wallet") go("wallet");
    else
      return show(t("此原型只示範預測市場，其他入口沿用站台原頁。", "This prototype covers the Prediction Market only; other entries use existing site pages."));
  } else if (k === "demo") {
    demoOpen = x === "close" ? false : !demoOpen;
    render();
    (demoOpen ? $("#user") || $("#demo-panel") : $("#demo-fab"))?.focus();
    return;
  } else if (k === "cat") (cat = x || ""), (sub = ""), (layout = null);
  else if (k === "sub") (sub = x || ""), (layout = null);
  else if (k === "status") (status = x), (favOnly = false), (layout = null);
  else if (k === "fav") {
    if (guest) return loginPrompt(t("登入後才能收藏題目。", "Log in to keep favorites."));
    favOnly = !favOnly;
    layout = null;
  } else if (k === "clear") {
    cat = sub = query = "";
    favOnly = false;
    status = "open";
    layout = null;
  } else if (k === "resort") layout = null;
  else if (k === "expand") expanded.has(x) ? expanded.delete(x) : expanded.add(x);
  else if (k === "star") {
    if (guest) return loginPrompt(t("登入後才能收藏題目。", "Log in to keep favorites."));
    const f = favs();
    f.has(j) ? f.delete(j) : f.add(j);
    (pref.fav ??= {})[favKey()] = [...f];
    savePref();
    show(f.has(j) ? t("已加入收藏", "Added to favorites") : t("已取消收藏", "Removed from favorites"));
  } else if (k === "open") {
    pick(j, +y, false, true);
    scrollTo(0, 0);
  } else if (k === "exit") {
    mode = "quick";
    pick(j, +y, true);
    scrollTo(0, 0);
  } else if (k === "buy" || k === "sell") pick(i, d, k === "sell");
  else if (k === "side") pick(i, j, sell);
  else if (k === "mode") {
    mode = x;
    if (x === "limit" && !price) {
      const q = sell ? bid(s.ms[i], d) : ask(s.ms[i], d);
      price = q ? px(q) : "";
    }
  } else if (k === "amt") budget = x;
  else if (k === "pct") {
    const f = freeQ(s.ms[i], d);
    qty = String(j === 100 ? f : Math.floor((f * j) / 100));
    if (+qty < 1) show(t("取整後為 0 份，無法送出。", "Rounds down to 0 shares; nothing to submit."));
  } else if (k === "chart") chartSide = j;
  else if (k === "mytab") {
    page = "my";
    myTab = x;
  } else if (k === "fq") {
    page = "my";
    myTab = "fills";
    fillQuery = x;
  } else if (k === "val") {
    pref.val = x;
    savePref();
  } else if (k === "login") {
    $("dialog").open && $("dialog").dataset.kind === "modal" && $("dialog").close();
    login();
  } else if (k === "deposit")
    return show(t("充值沿用站台錢包頁，原型未串接。", "Deposits use the site wallet page; not connected in this prototype."));
  else if (k === "appeal")
    return show(t("申訴沿用站台客服案件，原型未串接。", "Appeals use the site's support cases; not connected in this prototype."));
  else if (k === "guide") {
    guide = x === "next" ? guide + 1 : x === "prev" ? guide - 1 : x === "close" ? -2 : 0;
    if (guide < 0 || guide >= steps.length) {
      pref.guided = true;
      savePref();
      guide = -1;
      $("dialog").close();
      spot();
      return;
    }
    return showGuide();
  } else if (k === "review") {
    if (guest) return loginPrompt(t("登入後才能交易。", "Log in to trade."));
    const pl = plan();
    if (pl.err) return preview();
    const sim = simulate(pl);
    pending = { ...pl, i, d, sell, mode };
    return modal(
      dlg(
        t("確認委託", "Confirm order"),
        `<p class="dlg-sub">${title(i)}</p><p class="dlg-tag">${sell ? t("賣出", "Sell") : t("買入", "Buy")} ${tag(d)} · ${mode === "quick" ? t("快速交易", "Quick trade") : t("限價委託", "Limit order")}</p>${previewRows(pl, sim)}<p class="fine">${t("試算依目前本站委託計算，不保證成交。已成交部分不能取消，未成交部分可在我的交易撤單。", "Estimates use current orders on this site and are not guaranteed. Filled shares are final; unfilled parts can be canceled in My trades.")}</p>`,
        closeBtn(t("返回修改", "Back")) +
          `<button type="button" class="primary" data-a="send" ${offline ? "disabled" : ""}>${t("送出委託", "Submit order")}</button>`,
      ),
    );
  } else if (k === "pairsAll") {
    const el = $("#pairs-" + j);
    if (el) el.value = el.max;
    return;
  } else if (k === "mergeDlg") {
    const pr = Math.min(free(m, u, 0), free(m, u, 1)),
      n = Number($("#pairs-" + j)?.value);
    if (!Number.isInteger(n) || n < 1 || n > pr)
      return show(t(`請輸入 1 至 ${pr} 的整數對數。`, `Enter a whole number of pairs from 1 to ${pr}.`));
    return modal(
      dlg(
        t("合併持倉", "Merge pairs"),
        `<p class="dlg-sub">${title(j)}</p>${row(t("合併", "Merge"), t(`${n} 對（YES + NO 各 ${n} 份）`, `${n} pairs (${n} YES + ${n} NO)`))}${row(t("取回", "You get back"), money(n * U) + " U", "strong")}${row(t("合併後剩餘", "Left after merge"), `YES ${m.pos[u][0] - n} · NO ${m.pos[u][1] - n}`)}${row(t("手續費", "Fee"), "0 U")}<p class="fine">${t("合併後這些份額不再參與結算。", "Merged shares no longer take part in settlement.")}</p>`,
        closeBtn() + `<button type="button" class="primary" data-a="doMerge:${j}:${n}">${t("確認合併", "Merge")}</button>`,
      ),
    );
  } else if (k === "cancelAll") {
    const os = m.orders.filter((o) => o.u === u),
      rel = os.filter((o) => !o.sell).reduce((a, o) => a + o.p * 10000 * o.q, 0),
      lock = os.filter((o) => o.sell).reduce((a, o) => a + o.q, 0);
    return modal(
      dlg(
        t("撤銷本題全部委託", "Cancel all orders here"),
        `<p class="dlg-sub">${title(j)}</p>${row(t("範圍", "Scope"), t(`${os.length} 筆未成交委託`, `${os.length} open orders`))}${row(t("預計釋放保留款", "Funds released"), money(rel) + " U")}${row(t("預計解除鎖定", "Shares unlocked"), `${lock} ${sh()}`)}<p class="fine">${t("已成交部分不受影響。送出後逐筆回報結果。", "Filled parts are not affected. Each order reports its own result.")}</p>`,
        closeBtn() + `<button type="button" class="primary" data-a="doCancelAll:${j}">${t("確認撤銷", "Cancel orders")}</button>`,
      ),
    );
  } else if (k === "back") {
    $("dialog").close();
    return;
  } else if (k === "reset") {
    if (!confirm(t("清除本站示範資料？", "Reset this site's demo data?"))) return;
    s = initial(site);
    localStorage.setItem(key(), JSON.stringify(s));
    cat = sub = query = "";
    favOnly = false;
    status = "open";
    layout = null;
    result = null;
    page = "home";
    demoOpen = false;
    show(t("已重設本站示範資料", "Site demo reset"));
  } else {
    // State-changing actions: verify against storage first.
    let msg = t("已更新", "Updated"),
      report = null;
    msg = commit(() => {
      if (k === "send") {
        const p = pending;
        if (!p || p.i !== i || p.d !== d || p.sell !== sell) throw Error("stale");
        const r = order(s, i, u, d, sell, p.p, p.q, p.ioc);
        result = { i, r, q: p.q, left: r.left, sl: sell, p: p.p };
        pending = null;
        return r.q === p.q
          ? t(`已全部成交 ${r.q} 份`, `Filled ${r.q} shares`)
          : r.q
            ? t(`已成交 ${r.q} 份，其餘${r.left ? "掛單中" : "已撤銷"}`, `Filled ${r.q}; the rest is ${r.left ? "resting" : "canceled"}`)
            : r.left
              ? t("已掛單，等待本站會員成交", "Order placed and resting")
              : t("未成交，委託已撤銷", "Not filled; order canceled");
      }
      if (k === "cancel" || k === "edit") {
        const o = m.orders.find((o) => o.n === +y && o.u === u);
        if (!o) throw Error("gone");
        m.orders = m.orders.filter((v) => v !== o);
        if (k === "edit") {
          pick(j, o.d, o.sell);
          mode = "limit";
          price = px(o.p);
          qty = String(o.q);
          return t(`原單 #${oid(o.n)} 未成交部分已撤銷。確認新條件後重新送出，新單重新排隊。`, `Order #${oid(o.n)} canceled. Confirm the new terms to place a new order; it joins the queue again.`);
        }
        return o.sell
          ? t(`已撤銷 #${oid(o.n)}，解除鎖定 ${o.q} 份`, `Canceled #${oid(o.n)}; ${o.q} shares unlocked`)
          : t(`已撤銷 #${oid(o.n)}，釋放 ${money(o.p * 10000 * o.q)} U`, `Canceled #${oid(o.n)}; ${money(o.p * 10000 * o.q)} U released`);
      }
      if (k === "doCancelAll") {
        const os = m.orders.filter((o) => o.u === u);
        m.orders = m.orders.filter((o) => o.u !== u);
        report = os.map((o) =>
          row(`#${oid(o.n)} ${o.sell ? t("賣出", "Sell") : t("買入", "Buy")} ${side(o.d)}`, `${I("check")}${t("已撤銷", "Canceled")} · ${o.sell ? `${o.q} ${sh()}` : money(o.p * 10000 * o.q) + " U"}`),
        );
        return t(`已撤銷 ${os.length} 筆委託`, `${os.length} orders canceled`);
      }
      if (k === "doMerge") {
        const n = +y;
        merge(s, m, u, n);
        (m.mergeLog ??= []).push({ u, q: n, seq: s.seq, time: s.now });
        return t(`已合併 ${n} 對，取回 ${money(n * U)} U`, `Merged ${n} pairs; ${money(n * U)} U returned`);
      }
      throw Error("unknown");
    });
    if (k === "edit") page = "trade";
    if (report) {
      render();
      modal(dlg(t("撤銷結果", "Cancel results"), report.join(""), closeBtn(t("關閉", "Close"))));
      show(msg);
      return;
    }
    if ($("dialog").dataset.kind === "modal") $("dialog").close();
    show(msg);
  }
  render();
}
function loginPrompt(msg) {
  modal(
    dlg(
      t("需要登入", "Log in required"),
      `<p>${msg}</p><p class="fine">${t("登入後回到這一題並保留方向，不會自動送單。", "After logging in you return to this question with your side kept. Nothing is submitted for you.")}</p>`,
      closeBtn() + `<button type="button" class="primary" data-a="login">${I("login")}${t("登入（合成）", "Log in (synthetic)")}</button>`,
    ),
  );
}
function safe(a) {
  try {
    act(a);
  } catch (e) {
    if ($("dialog").dataset.kind === "modal") $("dialog").close();
    s = read();
    pending = null;
    render();
    show(
      e.message === "offline"
        ? t("連線中斷，送單已暫停。輸入已保留。", "Offline. Submitting is paused; your input is kept.")
        : e.message === "gone"
          ? t("這筆委託已成交或已撤銷，清單已更新。", "That order already filled or was canceled. The list is updated.")
          : e.message === "balance"
            ? t("餘額或可售份數不足，請重新核對。", "Not enough balance or shares. Please check again.")
            : t("市場或餘額有變動，請重新核對後再送出。", "The market or your balance changed. Check again before submitting."),
    );
  }
}

// ---------- render ----------
function syncUrl() {
  const p = new URLSearchParams(location.search);
  p.set("site", site);
  p.set("user", guest ? "guest" : u ? "beta" : "alpha");
  p.set("lang", lang);
  if (page === "trade") {
    p.set("m", i);
    p.set("side", side(d));
  } else {
    p.delete("m");
    p.delete("side");
  }
  history.replaceState(null, "", "?" + p);
}
function render() {
  document.documentElement.lang = lang;
  document.title = t("預測市場", "Prediction Market") + " · " + site;
  const view =
    page === "trade" ? trade() : page === "my" ? my() : page === "wallet" ? wallet() : home();
  $("#app").innerHTML =
    rail() +
    top() +
    `<main class="main"><div class="main-in">${offline ? `<div class="offline" role="alert">${I("wifi")}${t("連線中斷。輸入已保留，送單暫停；恢復後會重新核對市場、餘額與報價。", "You are offline. Input is kept and submitting is paused; market, balance and prices are checked again on reconnect.")}</div>` : ""}${page === "wallet" ? "" : innerTabs()}<div class="view">${view}</div>${footer()}</div></main>` +
    `<nav class="bottom" aria-label="${t("站台導覽", "Site navigation")}">${siteNav()}</nav>` +
    demo();
  preview();
  spot();
  syncUrl();
}

document.onclick = (e) => {
  const el = e.target.closest("[data-a]");
  if (el && !el.disabled) return safe(el.dataset.a);
  if (demoOpen && !e.target.closest(".demo-wrap")) {
    demoOpen = false;
    render();
  }
};
document.oninput = (e) => {
  const id = e.target.id;
  if (["amt", "qty", "price", "ioc"].includes(id)) {
    if (id === "amt") budget = e.target.value;
    if (id === "qty") qty = e.target.value;
    if (id === "price") price = e.target.value;
    if (id === "ioc") ioc = e.target.checked;
    preview();
  } else if (id === "q") {
    query = e.target.value.trim();
    layout = null;
    $("#list").innerHTML = listHTML();
  } else if (id === "fq") {
    fillQuery = e.target.value;
    $("#fills").innerHTML = fillsHTML();
  }
};
document.onchange = (e) => {
  const a = e.target,
    v = a.value;
  if (a.id === "site") {
    site = v === "B" ? "B" : "A";
    s = read();
    page = "home";
    cat = sub = query = "";
    favOnly = false;
    status = "open";
    layout = null;
    result = pending = null;
  } else if (a.id === "user") {
    guest = v === "guest";
    if (!guest) u = +v;
    layout = null;
    result = null;
    if (page === "trade") pick(i, d, sell);
  } else if (a.id === "lang") lang = LANGS.includes(v) ? v : "zh-TW";
  else if (a.id === "sort") {
    sort = v;
    layout = null;
  } else return;
  render();
  if (demoOpen && (a.id === "user" || a.id === "lang")) $("#" + a.id)?.focus();
};
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (guide >= 0) safe("guide:close");
    else if (demoOpen) {
      e.preventDefault();
      safe("demo:close");
    }
    return;
  }
  if (e.key === "Tab" && demoOpen) {
    const wrap = $(".demo-wrap");
    if (!wrap) return;
    const focusables = [...wrap.querySelectorAll('button:not(:disabled), select:not(:disabled), a[href], input:not(:disabled)')];
    if (!focusables.length) return;
    const first = focusables[0],
      last = focusables[focusables.length - 1];
    if (!wrap.contains(document.activeElement)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    } else if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
});
const dl = $("dialog");
dl.addEventListener("close", () => {
  if (dl.open) return;
  if (dl.dataset.kind === "coach") {
    guide = -1;
    spot();
  } else if (opener) {
    document.querySelector(`[data-a="${CSS.escape(opener)}"]`)?.focus();
    opener = null;
  }
});
window.addEventListener("storage", (e) => {
  if (e.key === PK) {
    try {
      Object.assign(pref, JSON.parse(e.newValue) || {});
    } catch {}
    render();
    return;
  }
  if (e.key !== key()) return;
  s = read();
  pending = null;
  if (dl.open && dl.dataset.kind === "modal") dl.close();
  render();
  show(t("市場已更新，請重新核對報價", "Market updated. Check prices again"));
});
addEventListener("offline", () => {
  offline = true;
  render();
});
addEventListener("online", () => {
  offline = false;
  s = read();
  pending = null;
  render();
  show(t("已重新連線。市場與餘額已更新，請重新確認試算。", "Back online. Market and balance refreshed; review your order again."));
});

render();
if (!pref.guided && params.has("guide")) {
  guide = 0;
  showGuide();
}
