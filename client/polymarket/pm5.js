// PM-V5 player client (Prototype-only). Synthetic data, local storage, no remote calls.
// Shared state: localStorage "pm5.8-<site>" (also read by the tenant back office).
import {
  catalog as C,
  U,
  fee,
  peakBuyFee,
  peakBuyFreeze,
  initial,
  available,
  free,
  depth,
  order,
  closed,
  audit,
  marketGate,
  memberLeg,
  positionSummary,
  orderExpiry,
  orderCharge,
  chargedOpen,
  refundsPending,
  cancelOrders,
  syncCatalog,
  openCase,
  WHY,
  TERMS,
  SITES,
  siteId,
  siteUnit,
  symbolOf,
  withSymbol,
  quickAmounts,
  faceOf,
  amountOf,
} from "./pm5-book.js";
import { currentResult, reference, credited, heldFill as held, orderCheck, siteLimits, QUOTE_MS } from "./pm5-rules.js";
import { toZhCN as conv } from "./zh-cn.js";
import { SITE_PAGES, siteRail, siteTop, siteBottom, siteHome } from "./pm5-site.js";
import { visibleAreas, entryOn } from "./home-areas.js";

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

const $ = (x) => document.querySelector(x),
  params = new URLSearchParams(location.search),
  BACK = "../../backoffice/polymarket/self.html",
  LANGS = ["zh-TW", "zh-CN", "en"];
// The catalog can grow when the tenant lists a revised question, so names are filled on every load.
const loadCatalog = (state) => {
  syncCatalog(state);
  for (const c of C) {
    c.cn = ccMap(c.title);
    c.cnEvent = ccMap(c.event);
  }
  return state;
};
// Pages: "lobby" = site home, "home" = market list (?view=market), "trade" = one question (?m=),
// "my" = My trades. "wallet" and "account" are existing site pages.
const pageOf = (q) =>
  q.has("m")
    ? "trade"
    : q.get("view") === "market"
      ? "home"
      : ["my", "wallet", "account"].includes(q.get("view"))
        ? q.get("view")
        : "lobby";
let site = siteId(params.get("site")),
  guest = params.get("user") === "guest",
  u = params.get("user") === "alpha" ? 0 : 1,
  lang = LANGS.includes(params.get("lang")) ? params.get("lang") : "zh-TW",
  i = 0,
  page = pageOf(params),
  d = params.get("side") === "NO" ? 1 : 0,
  sell = false,
  mode = "quick",
  cat = "",
  sub = "",
  status = "open",
  favOnly = false,
  sort = "smart",
  query = "",
  rawQuery = "",
  layout = null,
  expanded = new Set(),
  myTab = "pos",
  fillQuery = "",
  walletMarket = null,
  shown = 20,
  budget = "",
  budgetEdited = false,
  qty = "10",
  price = "",
  ioc = false,
  result = null,
  ticketMsg = null,
  pending = null,
  pendingHold = null,
  pendingCancel = null,
  pvDetailsOpen = false,
  loadState = "ready",
  homeState = null,
  lobbyY = 0,
  menuOpen = false, // mobile side menu
  mini = false, // desktop rail collapsed to icons
  sheet = params.has("ticket"), // mobile only: the order page is open over the question
  sheetPushed = false,
  myFrom = "home", // where Back leads from My trades
  composing = false,
  searchTimer = null,
  notice,
  offline = !navigator.onLine,
  guide = -1,
  opener = null,
  demoOpen = false,
  advOpen = false,
  betCat = "pm",
  acctQuery = "";

// ?state=<id> replays one entry of the screen map (pm5-map.js) on separate storage.
const mapId = /^[\w-]+$/.exec(params.get("state") || "")?.[0],
  store = mapId ? `pm5.8-map-${mapId}-` : "pm5.8-";
// The demo panel can switch to the full My trades sample and back; the normal demo data stays as it was.
const sampleOn = /^my-all/.test(mapId || "");
if (mapId) for (const k of [...Object.keys(SITES), "pref"]) localStorage.removeItem(store + k);
const key = () => store + site,
  read = () => {
    try {
      const v = JSON.parse(localStorage.getItem(key()));
      if (v && Array.isArray(v.ms) && loadCatalog(v).ms.length === C.length) return keepIndex(v);
    } catch {}
    return keepIndex(loadCatalog(initial(site)));
  },
  // A reset can remove the question that is open.
  keepIndex = (state) => {
    if (i >= C.length) i = 0;
    return state;
  };
let s = read();
i = Math.min(Math.max(Math.trunc(Number(params.get("m"))) || 0, 0), C.length - 1);

const PK = store + "pref",
  pref = (() => {
    try {
      return JSON.parse(localStorage.getItem(PK)) || {};
    } catch {
      return {};
    }
  })(),
  savePref = () => localStorage.setItem(PK, JSON.stringify(pref)),
  isLight = () => pref.theme === "light",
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
// 4c: provider question/event text is fetched in the site's primary language only; UI chrome follows the member locale.
const primary = () => SITES[site].lang,
  pLang = () => (lang !== primary() ? ` lang="${primary()}"` : ""),
  pnlCls = (v) => (v > 0 ? "up" : v < 0 ? "down" : "flat");
const name = (x) => t(x, EN[x] || x, ccMap(x)),
  title = (j) => (primary() === "en" ? C[j].en : C[j].title),
  topic = (j) => (primary() === "en" ? EN[C[j].event] || C[j].event : C[j].event),
  side = (x) => x===-1?t("作廢","Void"):(x ? "NO" : "YES"),
  cur = () => symbolOf(s),
  coin = (amount) => withSymbol(amount, s),
  num = (n) => n.toLocaleString("en-US"),
  two = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  // A price is a whole percent of the face value. Quotes lead with the percent and add the money per share (R1228.3).
  px = (p, x = s.ms[i]) => two((p * faceOf(x)) / 100),
  perShare = (p, x) => `${coin(px(p, x))}`,
  quote = (p, x) => `${p}% · ${perShare(p, x)}`,
  avgPct = (cost, q, x) => +(cost / q / (10000 * faceOf(x))).toFixed(1) + "%",
  // Like the rest of NGSS3, members see 2 decimals while the wallet keeps 4 (R1228.1).
  money = (v) => (v > 0 && v < U / 100 ? "< 0.01" : two(v / U)),
  moneyDown = (v) => two(Math.floor(v / (U / 100)) / 100), // what can be spent
  moneyUp = (v) => two(Math.ceil(v / (U / 100)) / 100), // what is needed
  signed = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + money(Math.abs(v)),
  // Questions listed before a settings change keep their own face value.
  listFaces = () => [...new Set(s.ms.filter((m) => m.visible).map(faceOf))],
  esc = (x) =>
    String(x).replace(
      /[&<>"]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
    ),
  sh = () => t("份", "sh"),
  oid = (n) => site + "-O" + n;
const fmtParts = (ts, withYear) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: s.zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZoneName: "shortOffset",
    }).formatToParts(new Date(ts));
    const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
    const md = `${p.month}/${p.day}`;
    return `${withYear ? p.year + "/" + md : md} ${p.hour}:${p.minute} ${p.timeZoneName}`;
  },
  fmt = (v) => fmtParts(v, true),
  fmtMs = (ts) => (ts != null && Number.isFinite(ts) ? fmt(ts) : "—"),
  fmtCompact = (ts) => (ts != null && Number.isFinite(ts) ? fmtParts(ts, false) : "—"),
  gateOf = (m) => marketGate(s, m),
  end = (j) => fmtMs(gateOf(s.ms[j]).close),
  endShort = (j) => fmtCompact(gateOf(s.ms[j]).close),
  endT = (j) => {
    const g = gateOf(s.ms[j]);
    return g.close != null && Number.isFinite(g.close) ? g.close : Infinity;
  };
// Site-zone date parts for an instant; never the device clock.
const zoneParts = (ts) =>
    Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: s.zone, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "shortOffset",
      }).formatToParts(new Date(ts)).map((x) => [x.type, x.value]),
    ),
  zoneOff = (ts) => zoneParts(ts).timeZoneName,
  dayNo = (p) => Date.UTC(+p.year, p.month - 1, +p.day) / 864e5;
// Shared final-hour countdown helper (used on both card and detail; only within 60 min).
function finalHourCountdown(ts, open = false) {
  if (ts == null || !Number.isFinite(ts)) return "";
  const ms = ts - s.now;
  if (!(ms > 0 && ms <= 3600000)) return "";
  if (ms < 60000)
    return open ? t("<1 分後開盤", "Opens in <1 min") : t("<1 分後截止", "Closes in <1 min");
  const mn = Math.ceil(ms / 60000);
  return open ? t(`${mn} 分後開盤`, `Opens in ${mn} min`) : t(`${mn} 分後截止`, `Closes in ${mn} min`);
}
const isFinalHour = (ts) => ts != null && Number.isFinite(ts) && ts - s.now > 0 && ts - s.now <= 3600000;
// Card time: today / tomorrow / date, countdown in the final hour; offset only when it differs from now.
function whenLabel(ts, open = false) {
  if (ts == null || !Number.isFinite(ts)) return "—";
  const cd = finalHourCountdown(ts, open);
  if (cd) return cd;
  const a = zoneParts(ts), n = zoneParts(s.now), diff = dayNo(a) - dayNo(n),
    day = diff === 0 ? t("今天", "Today") : diff === 1 ? t("明天", "Tomorrow") : (a.year === n.year ? "" : a.year + "/") + a.month + "/" + a.day,
    hm = `${a.hour}:${a.minute}${a.timeZoneName === n.timeZoneName ? "" : " " + a.timeZoneName}`;
  return open ? t(`${day} ${hm} 開盤`, `Opens ${day} ${hm}`) : t(`${day} ${hm} 截止`, `Closes ${day} ${hm}`);
}
// Detail time: one line; final-hour countdown replaces close/open time cleanly; offsets per time only when mixed.
function timeLine(g, inlineChip = "") {
  const n = zoneParts(s.now),
    stamps = [g.code === "preopen" ? g.start : null, g.close, g.officialEnd].filter((x) => x != null && Number.isFinite(x)),
    mixed = new Set(stamps.map(zoneOff)).size > 1,
    f = (ts) => {
      if (ts == null || !Number.isFinite(ts)) return "—";
      const p = zoneParts(ts);
      return `${p.year === n.year ? "" : p.year + "/"}${p.month}/${p.day} ${p.hour}:${p.minute}${mixed ? " " + p.timeZoneName : ""}`;
    },
    openCd = g.code === "preopen" ? finalHourCountdown(g.start, true) : "",
    closeCd = g.code !== "preopen" ? finalHourCountdown(g.close, false) : "",
    it = (l, v, cls = "") => `<span${cls ? ` class="${cls}"` : ""}><em>${l}</em>${v}</span>`,
    parts = [
      ...(g.code === "preopen" && g.start != null
        ? [openCd ? `<span class="urgent">${openCd}</span>` : it(t("開盤", "Opens"), f(g.start))]
        : []),
      closeCd ? `<span class="urgent">${closeCd}</span>` : it(t("截止", "Closes"), f(g.close)),
      it(t("開獎", "Result"), g.officialEnd == null ? t("依官方公布", "Per official notice") : g.officialEnd === g.close ? t("同時", "Same time") : f(g.officialEnd)),
    ];
  return `<div class="d-time-row">${inlineChip}<p class="when">${parts.join('<i aria-hidden="true">·</i>')}</p></div><p class="when-zone">${t("站點時間", "Site time")} ${mixed ? t("含夏令時間差異", "incl. DST offsets") + " · " : zoneOff(stamps[0] ?? s.now) + " · "}${s.zone}</p>`;
}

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
  trayIn: "M12 3v11M7 10l5 5 5-5M4 20h16",
  trayOut: "M12 15V4M7 8l5-5 5 5M4 20h16",
  bolt: "M13 2L4 14h7l-1 8 9-12h-7z",
  tag: "M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9zM7.5 7.5h.01",
  wifi: "M2 2l20 20M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.8M19 12.9a10 10 0 0 0-2.2-1.6M12 20h.01",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  moon: "M20.4 14.8A9 9 0 0 1 9.2 3.6a7 7 0 1 0 11.2 11.2z",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16v-4M12 8h.01",
  swap: "M7 7h11l-3-3M17 17H6l3 3",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18",
  flame: "M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 1 1 1.5 2 1.5 3C12 9 12 6 12 3z",
  medal: "M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM9 14.5L8 21l4-2 4 2-1-6.5",
  seven: "M6 5h12l-7 15M9 12h7",
  ticket: "M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 7v10",
  fish: "M3 12c4-6 10-6 14 0-4 6-10 6-14 0zM17 12l4-4v8zM7.5 11h.01",
  chipc: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 3v5M12 16v5M3 12h5M16 12h5",
  cards: "M8 3h11v15H8zM8 6L4 7l3 14 9-2M13.5 8l2 2.5-2 2.5-2-2.5z",
  plus: "M12 5v14M5 12h14",
  copy: "M8 8h12v12H8zM16 8V4H4v12h4",
  menu: "M4 4h6v6H4zM4 14h6v6H4zM14 5h6M14 9h6M14 15h6M14 19h6",
  megaphone: "M3 10v4h4l9 5V5l-9 5zM19.5 9.5a4 4 0 0 1 0 5M7 14l1 6h3l-1-5",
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
  tip = (aria, text) =>
    `<details class="tip"><summary aria-label="${esc(aria)}">${I("info")}</summary><span class="tip-pop">${text}</span></details>`,
  emptyBox = (msg, extra = "") =>
    `<div class="emptybox">${I("search", "big")}<p>${msg}</p>${extra}</div>`;

// ---------- market helpers ----------
const me = () => (guest ? -1 : u),
  ask = (m, x) => depth(m, me(), x, false)[0]?.p,
  bid = (m, x) => depth(m, me(), x, true)[0]?.p,
  freeQ = (m, x) => (guest ? 0 : free(m, u, x)),
  vol = (m) => m.fills.reduce((a, f) => a + f.q, 0),
  stateOf = (m) => gateOf(m).code,
  canTrade = (g) => g.code === "open",
  hasActivity = (m, who = u) =>
    !!(
      m.pos[who][0] ||
      m.pos[who][1] ||
      m.orders.some((o) => o.u === who) ||
      m.fills.some((f) => f.maker === who || f.taker === who) ||
      m.paid?.due?.[who] ||
      m.paid?.amounts?.[who] ||
      m.paid?.feeRefunds?.[who]
    ),
  // Unlisted questions stay readable for members who traded or saved them.
  canView = (m) => {
    const g = gateOf(m);
    return g.listed || (!guest && g.code !== "off" && (hasActivity(m) || favs().has(m.id)));
  },
  firstOpen = () => s.ms.find((m) => stateOf(m) === "open")?.id;
const SL = {
  open: ["交易中", "Trading"],
  preopen: ["即將開盤", "Opens soon"],
  held: ["持有至結算", "Held to settlement"],
  paused: ["已暫停", "Paused"],
  unverified: ["待核對", "Unverified"],
  pending: ["待開獎", "Awaiting result"],
  settled: ["已結算", "Settled"],
  off: ["未發布", "Not listed"],
};
const ST_GLYPH = {
  open: "●",
  preopen: "◷",
  held: "◆",
  paused: "⏸",
  unverified: "⚠",
  pending: "◔",
  settled: "✓",
  off: "○",
};
const label = (k) => t(...(SL[k] || SL.off)),
  stChip = (m) => {
    const k = stateOf(m);
    return `<span class="st st-${k}"><i aria-hidden="true">${ST_GLYPH[k] || "●"}</i>${label(k)}</span>`;
  };
const PAY_SL = {
  paid: ["已入帳", "Credited"],
  failed: ["派付失敗", "Failed"],
  unknown: ["入帳待查", "Credit pending check"],
};
const ISSUE_EN = {
  來源規則待核對: "Source rules need review",
  來源更新中斷: "Source feed interrupted",
  來源狀態衝突: "Conflicting source status",
  來源已關閉: "Source market closed",
  來源已停用: "Source market disabled",
  來源狀態待確認: "Source status unconfirmed",
  提前收到結果: "Result received early",
  交易時間待確認: "Trading hours unconfirmed",
  交易時間衝突: "Conflicting trading hours",
  賽前交易已停止: "Pre-game trading stopped",
};
const issueText = (msg) =>
  !msg ? "" : lang === "en" ? ISSUE_EN[msg] || "Pending source verification" : lang === "zh-CN" ? conv(msg) : msg;
function payoutInfo(m, who = u) {
  if (!m.paid)
    return { has: false, state: "pending", due: 0, paid: 0, owed: 0, refund: 0 };
  const paid = credited(m, who);
  // After a correction the old batch is closed, so nothing stays owed from it.
  const due = m.final ? paid : m.paid.due?.[who] ?? paid;
  const refund = m.paid.feeRefunds?.[who] || 0;
  const raw = m.paid.states?.[who];
  const state =
    raw === "failed" || raw === "unknown" || raw === "paid"
      ? raw
      : due > 0 && paid < due
        ? "unknown"
        : "paid";
  return { has: true, state, due, paid, owed: Math.max(0, due - paid), refund, claim: overpaid(m, who) };
}
// Official correction: what changed, what was credited, what is still being handled.
const overpaid = (m, who) => (openCase(s, m) ? Math.max(0, -(reference(m, who) || 0)) : 0);
const newResult = (m) => openCase(s, m)?.results.at(-1)?.d ?? currentResult(m);
const fixing = (m) => !!m.paid && newResult(m) !== currentResult(m);
function fixText(m, who = u) {
  if (fixing(m)) return t(`官方已更正為 ${side(newResult(m))}，本站處理中`, `Corrected to ${side(newResult(m))}; processing`);
  const got = m.adjust?.credits[who], back = m.adjust?.recovered[who], left = overpaid(m, who);
  return [
    m.final ? t(`官方更正，結果改為 ${side(m.final.d)}`, `Corrected: result is now ${side(m.final.d)}`) : got || back ? t("人工核定", "Manually reviewed") : "",
    got ? t(`補派 ${coin(money(got))}`, `${coin(money(got))} credited`) : "",
    back ? t(`已返還 ${coin(money(back))}`, `${coin(money(back))} returned`) : "",
    left ? t(`多領 ${coin(money(left))}，不會自動扣款`, `${coin(money(left))} overpaid; it will not be debited automatically`) : "",
  ].filter(Boolean).join(t("；", "; ")) || t("無", "None");
}
function fillRefId(f, who) {
  return (f.ref || `F${f.seq}-${f.makerOrder ?? 0}`) + "-" + who;
}
// Price paid for side x in a fill, or null if side x was not traded.
function fillPrice(f, x) {
  if (f.d === x) return f.p;
  if (f.makerSide === x) return f.makerSide === f.d ? f.p : 100 - f.p;
  return null;
}
// Fills after an earlier close never set a price while their case is open.
const heldFill = (m, f) => held(s, m, f);
const flagTag = (m, f) => (heldFill(m, f) ? `<span class="anom-tag">${t("核對中，不計估值", "Under review, not used for value")}</span>` : f.anomaly ? `<span class="anom-tag">${t("異常價", "Anomaly")}</span>` : "");
function lastTrade(m, x) {
  for (const f of m.fills) {
    if (f.anomaly || heldFill(m, f)) continue;
    const p = fillPrice(f, x);
    if (p != null) return { p, time: f.time };
  }
  return null;
}
function orderFilledQty(m, orderN, who) {
  let sum = 0;
  for (const f of m.fills) {
    for (const l of legs(f, who)) {
      const on = l.role === "taker" ? f.seq : f.makerOrder ?? null;
      if (on === orderN) sum += l.q;
    }
  }
  return sum;
}
function legs(f, who) {
  const leg = memberLeg(f, who);
  return leg ? [{ ...leg, role: f.taker === who ? "taker" : "maker" }] : [];
}
// The client and the back office share one cost basis, including unpaid receivables.
function basis(m, who = u) {
  const summary = positionSummary(m, who);
  return { ...summary, settledPaid: !!m.paid && !summary.pending };
}
function sellable(m, x) {
  const lv = depth(m, u, x, true);
  if (!lv.length) return null;
  const p = lv[0].p,
    room = lv.filter((o) => o.p === p).reduce((a, o) => a + o.o.q, 0),
    n = Math.min(free(m, u, x), room);
  return { p, n, net: amountOf(p, n, m) - fee(p, n, m.terms) };
}
const valMode = () => (pref.val === "sell" ? "sell" : "last");
function valueOf(m, x, b) {
  const Q = m.pos[u][x],
    S = b.S[x];
  if (!Q) return null;
  if (valMode() === "sell" && canTrade(gateOf(m))) {
    const v = sellable(m, x);
    if (!v || !v.n) return { none: t("暫無買方", "No buyers"), method: "sell" };
    return {
      value: v.net,
      pnl: v.net - Math.round((S.c * v.n) / Math.max(S.q, 1)),
      n: v.n,
      Q,
      p: v.p,
      partial: v.n < Q,
      method: "sell",
    };
  }
  const L = lastTrade(m, x);
  if (!L) return { none: t("無成交參考", "No trade reference"), method: "last" };
  const value = amountOf(L.p, Q, m);
  return { value, pnl: value - S.c, n: Q, Q, p: L.p, time: L.time, method: "last" };
}
function summary() {
  let value = 0,
    unreal = 0,
    realized = 0,
    unpriced = 0,
    priced = 0,
    partial = 0,
    positions = 0,
    receivable = 0;
  for (const m of s.ms) {
    const b = basis(m);
    if (m.paid) {
      realized += b.realized + (b.settledPaid ? b.settle : 0);
      receivable += b.receivable;
      continue;
    }
    realized += b.realized;
    for (const x of [0, 1]) {
      const v = valueOf(m, x, b);
      if (!v) continue;
      positions++;
      if (v.none) {
        unpriced++;
        continue;
      }
      priced++;
      value += v.value;
      unreal += v.pnl;
      if (v.partial) {
        partial++;
        unpriced++;
      }
    }
  }
  const av = available(s, u);
  return {
    av,
    res: chargedOpen(s, u),
    refunding: refundsPending(s, u),
    value,
    unreal,
    realized,
    unpriced,
    priced,
    partial,
    positions,
    allUnpriced: positions > 0 && priced === 0,
    partUnpriced: priced > 0 && (unpriced > 0 || partial > 0),
    receivable,
  };
}

// ---------- shell ----------
// Site pages keep the live site's own chrome. Inside Prediction Market there is no top bar or
// bottom nav: one row with back, title, help and balance (desktop also keeps the site rail).
const DESK = matchMedia("(min-width: 1024px)");
const inSheet = () => page === "trade" && sheet && !DESK.matches;
const inSite = () => SITE_PAGES.includes(page);
const siteCtx = () => ({
  t,
  I,
  lang,
  guest,
  page,
  entry: entryOn(s),
  menuOpen,
  mini: mini && DESK.matches,
  balance: coin(moneyDown(available(s, u))),
  memberId: "0000000" + (u + 1), // synthetic
  member: guest ? t("訪客", "Guest") : u ? t("會員乙", "Blair") : t("會員甲", "Alex"),
});
const links = () =>
  `<a href="./team.html?lang=${lang}">${I("book")}<span>${t("團隊手冊", "Team handbook")}</span></a><a href="${BACK}?site=${site}&lang=${lang}">${I("sliders")}<span>${t("租戶後台", "Tenant back office")}</span></a>`;
function pmBar() {
  const acct = guest
    ? `<button class="login" data-a="login">${I("login")}<span>${t("登入", "Log in")}</span></button>`
    : `<button class="wchip" data-a="sn:wallet" aria-label="${t("錢包餘額", "Wallet balance")}">${I("wallet")}<b>${coin(moneyDown(available(s, u)))}</b></button>`;
  const onMy = page === "my",
    n = guest ? 0 : s.ms.reduce((a, m) => a + m.orders.filter((o) => o.u === u).length, 0),
    back = inSheet()
      ? t("返回題目", "Back to question")
      : onMy
        ? t("返回上一頁", "Back")
        : page === "trade"
          ? t("返回全部市場", "Back to all markets")
          : t("返回首頁", "Back to home"),
    heading = inSheet() ? t("下單", "Place order") : onMy ? t("我的交易", "My trades") : t("預測市場", "Prediction Market"),
    mine = onMy
      ? ""
      : `<button class="to-my" data-a="nav:my" aria-label="${t("我的交易", "My trades")}${n ? t(`，${n} 筆掛單`, `, ${n} open orders`) : ""}">${I("receipt")}${n ? `<em>${n}</em>` : ""}</button>`;
  return `<header class="top"><button class="pm-back" data-a="pmback" aria-label="${back}">${I("back")}</button><b class="top-title">${heading}</b><div class="top-act">${acct}${mine}</div></header>`;
}
// Prototype control, not product UI: a tab on the screen edge.
const demoFab = () =>
  `<button id="demo-fab" type="button" class="demo-btn${demoOpen ? " on" : ""}" data-a="demo" aria-expanded="${demoOpen}" aria-controls="demo-panel" aria-haspopup="dialog" aria-label="${demoOpen ? t("收合合成示範面板", "Close synthetic demo panel") : t("開啟合成示範面板", "Open synthetic demo panel")}">${t("示範", "Demo")}</button>`;
function demo() {
  if (!demoOpen) return "";
  const sel = (id, opts, v) =>
    `<select id="${id}">${opts.map(([k, x]) => `<option value="${k}" ${String(k) === String(v) ? "selected" : ""}>${x}</option>`).join("")}</select>`;
  return `<div class="demo-wrap open"><section id="demo-panel" class="demo-panel" role="dialog" aria-modal="false" aria-labelledby="demo-title" tabindex="-1"><header class="demo-h"><span id="demo-title">${I("flask")}<b>${t("合成示範", "Synthetic demo")}</b></span><button type="button" class="icon-btn" data-a="demo:close" aria-label="${t("關閉合成示範面板", "Close synthetic demo panel")}">${I("x")}</button></header><div class="demo-c"><p class="demo-note">${t("市場、會員、餘額、時間均為本機合成資料，無外部行情或真實錢包。", "Markets, members, balances and time are local synthetic data. No external quotes or real wallet.")}</p><button type="button" class="demo-switch" role="switch" aria-checked="${sampleOn}" data-a="sample"><span><b>${t("有資料顯示", "Show sample data")}</b><small>${sampleOn ? t("關閉後回到原本的示範資料", "Turn off to return to your own demo data") : t("載入我的交易範例，含各種狀況", "Load My trades with every state")}</small></span><i aria-hidden="true"></i></button><div class="demo-f"><label>${t("會員帳戶", "Member account")}${sel("user", [["guest", t("訪客", "Guest")], [0, t("會員甲", "Alex")], [1, t("會員乙", "Blair")]], guest ? "guest" : u)}</label><label>${t("語系", "Language")}${sel("lang", [["zh-TW", "繁中"], ["zh-CN", "简中"], ["en", "EN"]], lang)}</label></div><div class="demo-tools">${inSite() ? "" : `<button type="button" class="demo-act" data-a="theme">${I(isLight() ? "moon" : "sun")}<span>${isLight() ? t("深色主題", "Dark theme") : t("淺色主題", "Light theme")}</span></button>`}<button type="button" class="demo-act" data-a="guide">${I("help")}<span>${t("操作說明", "How it works")}</span></button></div><button type="button" class="demo-reset" data-a="reset">${I("refresh")}<span>${t("重設本站示範", "Reset site demo")}</span></button><div class="demo-l">${links()}</div></div></section></div>`;
}
const footer = () =>
  `<footer class="foot"><small>${t("Prototype-only · 本機合成資料", "Prototype-only · Local synthetic data")}</small></footer>`;

// ---------- market list ----------
function matchSearch(m) {
  if (!query) return true;
  const c = C[m.id];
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
  return hay.includes(query.toLowerCase());
}
function inScope(m) {
  const g = gateOf(m);
  // Saved questions stay with their status after they close or leave the list.
  return favOnly ? g.code !== "off" && favs().has(m.id) : g.listed;
}
const inFilter = (m) => {
  const c = C[m.id];
  return inScope(m) && (!cat || c.group === cat) && (!sub || c.sub === sub) && matchSearch(m);
};
const pool = () => s.ms.filter((m) => inFilter(m) && (favOnly || stateOf(m) === status));
function sorted(ms) {
  const has = (m) => (ask(m, 0) || ask(m, 1) ? 0 : 1);
  const feat = (m) => (m.source?.featured ? 1 : 0);
  const listedAt = (m) => m.listedAt ?? m.source?.listedAt ?? m.source?.start ?? m.source?.receivedAt ?? 0;
  return [...ms]
    .sort((a, b) =>
      sort === "volume"
        ? vol(b) - vol(a) || endT(a.id) - endT(b.id)
        : sort === "end"
          ? endT(a.id) - endT(b.id)
          : sort === "listed"
            ? listedAt(b) - listedAt(a) || a.id - b.id
            : has(a) - has(b) || feat(b) - feat(a) || endT(a.id) - endT(b.id),
    )
    .map((m) => m.id);
}
// Keep card positions stable on live updates; never keep a card that left the scope.
function ids() {
  const fresh = sorted(pool());
  if (!layout) (layout = fresh), (shown = 20);
  const out = layout
    .filter((j) => inFilter(s.ms[j]))
    .concat(fresh.filter((j) => !layout.includes(j)));
  return { out, dirty: out.join() !== fresh.join() };
}
function nonTradableBand(m, g) {
  const j = m.id,
    st = g.code;
  let text = label(st);
  let cls = "st-band-" + st;
  if (st === "settled" && m.paid) {
    if (currentResult(m) === -1) {
      text = t(`已作廢 · 每份 ${coin(px(50, m))}，另退手續費`, `Voided · ${coin(px(50, m))}/sh, fees refunded`);
      cls = "st-band-void";
    } else {
      text = t(`✓ 結果 ${side(currentResult(m))} · 每份 ${coin(px(100, m))}`, `✓ Result ${side(currentResult(m))} · ${coin(px(100, m))}/sh`) + (m.final ? t(" · 已更正", " · corrected") : "");
    }
  } else if (st === "pending") {
    text = t("待官方結果核對", "Awaiting official result");
  } else if (st === "paused") {
    text = t("已暫停 · 未成交委託已撤銷", "Paused · open orders canceled") + (g.issue ? " · " + issueText(g.issue) : "");
  } else if (st === "held") {
    text = t("已停止買賣，開獎後派付", "Trading stopped, pays at settlement");
  } else if (st === "unverified") {
    text = t("待核對", "Unverified") + (g.issue ? " · " + issueText(g.issue) : "");
  } else if (st === "preopen") {
    text = g.start != null ? t(`預定 ${fmtCompact(g.start)} 開盤`, `Opens ${fmtCompact(g.start)}`) : t("即將開盤", "Opens soon");
  }
  return `<button class="q-band ${cls}" data-a="open:${j}:0"><span>${esc(text)}</span>${I("arrow")}</button>`;
}
function pxBtn(m, x) {
  const j = m.id;
  const p = ask(m, x);
  return `<button class="px ${x ? "no" : "yes"}" data-a="open:${j}:${x}:t" aria-label="${side(x)} ${p ? t(`買價 ${p}%，每份 ${perShare(p, m)}`, `price ${p}%, ${perShare(p, m)} per share`) : t("暫無賣方，可掛限價單", "No seller, place a limit order")}"><span>${side(x)}</span><b>${p ? `${p}%<small>${perShare(p, m)}</small>` : t("掛單", "Limit")}</b></button>`;
}
function qRow(j) {
  const m = s.ms[j],
    g = gateOf(m),
    st = g.code,
    fav = favs().has(j),
    v = vol(m),
    isTradable = canTrade(g);
  const targetTs = st === "preopen" ? g.start : g.close,
    urgent = isTradable && isFinalHour(targetTs),
    timeText = `${I("clock")}${st === "preopen" ? whenLabel(g.start, true) : whenLabel(g.close)}`;
  return `<div class="q${isTradable ? "" : " non-trade"}">
  <div class="q-top"><button class="q-title"${pLang()} data-a="open:${j}:0">${title(j)}</button><button class="star ${fav ? "on" : ""}" data-a="star:${j}" aria-pressed="${fav}" aria-label="${fav ? t("取消收藏", "Remove from favorites") : t("收藏", "Add to favorites")}">${I("star")}</button></div>
  <div class="q-meta">${st === "open" ? "" : stChip(m)}<span${urgent ? ' class="urgent"' : ""}>${timeText}</span>${v ? `<span>${t(`${v} 份`, `${v} sh`)}</span>` : ""}</div>
  ${isTradable ? `<div class="q-px">${pxBtn(m, 0)}${pxBtn(m, 1)}</div>` : nonTradableBand(m, g)}</div>`;
}
function evCard(k, js) {
  const j = js[0],
    open = expanded.has(k),
    shownJs = open || js.length <= 2 ? js : js.slice(0, 2);
  return `<article class="ev"><header><span class="cat">${catIcon(j)}</span><div><b${pLang()}>${topic(j)}</b><small>${name(C[j].group)} · ${name(C[j].sub)}</small></div>${js.length > 1 ? `<span class="pill">${t(`${js.length} 題`, `${js.length} Q`)}</span>` : ""}</header>
  <div class="ev-qs">${shownJs.map(qRow).join("")}
  ${js.length > 2 ? `<button class="more" data-a="expand:${k}" aria-expanded="${open}">${open ? t("收合", "Less") : t(`其餘 ${js.length - 2} 題`, `+${js.length - 2} more`)}${I("chev")}</button>` : ""}</div></article>`;
}
function listHTML() {
  if (loadState === "loading") {
    return `<div class="list-bar" role="status"><span>${t("載入市場中…", "Loading markets…")}</span></div>
      <div class="grid" aria-busy="true" aria-label="${t("載入市場", "Loading markets")}">${[0, 1, 2]
        .map(() => `<article class="ev skel"><div class="skel-h"></div><div class="skel-l"></div><div class="skel-b"></div></article>`)
        .join("")}</div>`;
  }
  if (loadState === "error") {
    return emptyBox(
      t("市場資料載入失敗，請重試。", "Could not load market data. Please retry."),
      `<button class="primary" data-a="retryLoad">${I("refresh")}${t("重試", "Retry")}</button>`,
    );
  }
  if (!favOnly && !s.ms.some(inScope))
    return emptyBox(
      t("本站目前沒有已發布的市場。", "No markets are published on this site yet."),
    );
  const { out, dirty } = ids();
  if (!out.length) {
    return emptyBox(
      favOnly
        ? t("尚無收藏。點星號保留題目。", "No favorites yet. Tap a star to keep a question.")
        : status === "preopen"
          ? t("目前沒有即將開盤的市場。", "No markets opening soon.")
          : t("沒有符合條件的市場。", "No markets match these filters."),
      `<button data-a="clear">${t("清除篩選", "Clear filters")}</button>`,
    );
  }
  const g = new Map();
  for (const j of out) {
    const k = C[j].eventId || "solo-" + j;
    g.set(k, [...(g.get(k) || []), j]);
  }
  const offsets = new Set(
    out
      .map((j) => {
        const gt = gateOf(s.ms[j]);
        const ts = gt.code === "preopen" ? gt.start : gt.close;
        return ts != null && Number.isFinite(ts) ? zoneOff(ts) : null;
      })
      .filter(Boolean),
  );
  const mixedDst = offsets.size > 1;
  const barContent = dirty
    ? `<span class="bar-upd">${I("refresh")}${t("有更新", "Updated")}</span><button type="button" data-a="resort">${t("重排", "Re-sort")}</button>`
    : `<span class="bar-info">${t("買價占一份總值的比例", "Buy price, % of face value")} · ${t("站點時間", "Site time")} ${zoneOff(s.now)}${mixedDst ? ` · ${t("含夏令時間差異", "incl. DST offsets")}` : ""}${lang !== primary() ? ` · ${t("題目採主語系", "Titles in site lang")}` : ""}</span>`;
  return (
    `<div class="list-bar${dirty ? " is-dirty" : ""}" role="status">${barContent}</div>` +
    `<div class="grid">${[...g].slice(0, shown).map(([k, js]) => evCard(k, js)).join("")}</div>` +
    (g.size > shown ? `<button class="load-more" data-a="more">${t(`載入更多（還有 ${g.size - shown} 場）`, `Load more (${g.size - shown} left)`)}</button>` : "") +
    `<p class="list-foot">${(listFaces().length > 1 ? t("猜對每份領一份總值（見題目），猜錯為 0", "Correct shares pay the face value shown on the question, wrong shares pay 0") : t(`猜對每份 ${coin(num(listFaces()[0] ?? siteUnit(s).face))}，猜錯為 0`, `${coin(num(listFaces()[0] ?? siteUnit(s).face))} if correct, 0 if wrong`))} · ${t("站點時間", "Site time")} ${zoneOff(s.now)}${mixedDst ? ` (${t("各題含夏令時間差異", "offsets vary across DST")})` : ""}</p>`
  );
}
function scopeCatalogs() {
  const pub = s.ms.filter((m) => gateOf(m).listed);
  return {
    pub,
    gs: [...new Set(pub.map((m) => C[m.id].group))],
    subs: [...new Set(pub.filter((m) => !cat || C[m.id].group === cat).map((m) => C[m.id].sub))],
  };
}
function pruneOrphanScopeFilters() {
  const { gs, subs } = scopeCatalogs();
  if (cat && !gs.includes(cat)) {
    cat = "";
    sub = "";
  } else if (sub && !subs.includes(sub)) {
    sub = "";
  }
}
const lobby = () => siteHome({ ...siteCtx(), areas: visibleAreas(s) });
function home() {
  const { pub, gs, subs } = scopeCatalogs(),
    statusKeys = [
      "open",
      "preopen",
      "paused",
      "pending",
      "settled",
      ...(pub.some((m) => stateOf(m) === "unverified") ? ["unverified"] : []),
    ],
    advBadge = (sub ? 1 : 0) + (sort !== "smart" ? 1 : 0);
  return `<h1 class="sr-only">${t("預測市場", "Prediction Market")}</h1>
  ${posLine()}<section class="toolbar" aria-label="${t("搜尋與篩選市場", "Search and filter markets")}">
  <div class="tb-row">
    <label class="search tb-search">${I("search")}<input id="q" type="search" value="${esc(rawQuery)}" placeholder="${t("搜尋事件、題目、隊伍", "Search events, questions, teams")}" aria-label="${t("搜尋市場", "Search markets")}" autocomplete="off"></label>
    <button type="button" class="adv-btn tb-adv${advOpen || advBadge ? " on" : ""}" data-a="adv" aria-expanded="${advOpen}" aria-controls="adv-panel" aria-label="${t("篩選", "Filters")}">${I("sliders")}<span class="adv-l">${t("篩選", "Filters")}</span>${advBadge ? `<em>${advBadge}</em>` : ""}</button>
    <select id="status" class="st-sel tb-status" aria-label="${t("市場狀態", "Market status")}">${favOnly ? `<option value="" selected>${t("收藏・全部狀態", "Saved · all")}</option>` : ""}${statusKeys.map((k) => `<option value="${k}" ${!favOnly && status === k ? "selected" : ""}>${label(k)}</option>`).join("")}</select>
    <div class="chips cat-row tb-cats">${chip("cat:", t("全部", "All"), !cat && !favOnly)}${gs.map((g) => chip("cat:" + g, name(g), cat === g)).join("")}${chip("fav", t("收藏", "Saved"), favOnly)}</div>
  </div>
  ${
    advOpen
      ? `<div id="adv-panel" class="adv-panel">
        ${subs.length > 1 || sub ? `<div class="chips sub">${chip("sub:", t("全部子分類", "All sub"), !sub)}${subs.map((x) => chip("sub:" + x, name(x), sub === x)).join("")}</div>` : ""}
        <div class="adv-row">
          <label class="sort">${t("排序", "Sort")}<select id="sort">${[
            ["smart", t("可成交優先", "Tradable first")],
            ["end", t("截止時間", "Closing time")],
            ["listed", t("上架時間", "Listed time")],
            ["volume", t("成交量", "Volume")],
          ]
            .map(([k, l]) => `<option value="${k}" ${sort === k ? "selected" : ""}>${l}</option>`)
            .join("")}</select></label>
          <button type="button" class="adv-clear" data-a="clear">${t("清除篩選", "Reset")}</button>
        </div>
      </div>`
      : ""
  }</section>
  <div id="list">${listHTML()}</div>
  <button class="help-link" data-a="guide">${I("help")}${t("操作說明", "How it works")}</button>`;
}
// One line above the list, only when the member holds something.
function posLine() {
  if (guest) return "";
  const S = summary(),
    n = s.ms.reduce((a, m) => a + m.orders.filter((o) => o.u === u).length, 0);
  if (!S.positions && !n && !S.receivable) return "";
  const parts = [
    S.positions ? `<span>${t("我的持倉", "My positions")}</span>${S.allUnpriced ? `<b>${t(`${S.positions} 個`, `${S.positions}`)}</b>` : `<b>${coin(money(S.value))}</b><b class="${pnlCls(S.unreal)}">${coin(signed(S.unreal))}</b>`}` : "",
    S.receivable > 0 ? `<span>${t("待入帳", "Pending payout")}</span><b>${coin(money(S.receivable))}</b>` : "",
    n ? `<span>${t(`掛單 ${n} 筆`, `${n} open`)}</span>` : "",
  ];
  return `<button class="pos-line" data-a="nav:my">${parts.filter(Boolean).join('<i aria-hidden="true">·</i>')}${I("arrow")}</button>`;
}

// ---------- detail & trade ----------
function pick(j, x, b, card = false) {
  i = j;
  d = x;
  sell = b;
  page = "trade";
  result = null;
  ticketMsg = null;
  const m = s.ms[j],
    q = b ? bid(m, x) : ask(m, x);
  price = q ? String(q) : "";
  qty = b ? (freeQ(m, x) >= 1 ? "1" : "") : "10";
  ioc = false;
  if (card) {
    pvDetailsOpen = false;
    mode = q ? "quick" : "limit";
    budgetEdited = false;
    budget = defaultBudget();
  }
}
// Share presets stop at the per-order cap, which also covers sells.
const pctQty = (n, pct) => Math.min(Math.floor((n * pct) / 100), siteLimits(s).maxOrderShares || Infinity, s.ops?.cfg?.marketLimits?.[i]?.maxOrderShares || Infinity);
// Whole shares a budget buys at price p, fee included.
function budgetQty(m, p, amt) {
  let q = Math.min(Math.floor(amt / (amountOf(p, 1, m) + fee(p, 1, m.terms))), 10000);
  // The fee is rounded on the order total, which can exceed the sum of rounded single shares.
  while (q > 0 && amountOf(p, q, m) + fee(p, q, m.terms) > amt) q--;
  return q;
}
// A preset is offered only if that order would pass the balance and every limit right now.
function presetOk(v) {
  const m = s.ms[i], cap = Math.min(siteLimits(s).maxOrderAmount, s.ops?.cfg?.marketLimits?.[i]?.maxOrderAmount || Infinity);
  if (v > cap) return false;
  if (guest) return true;
  if (v * U > available(s, u)) return false;
  const p = ask(m, d), q = p ? budgetQty(m, p, v * U) : 0;
  return q < 1 || !ruleError(s, i, u, d, false, { p, q, ioc: true, amt: v * U });
}
const presets = () => quickAmounts(faceOf(s.ms[i]));
// Largest preset not above 50 times the face value that can be sent; blank if none.
function defaultBudget() {
  const ok = presets().filter((v) => v <= 50 * faceOf(s.ms[i]) && presetOk(v));
  return ok.length ? String(Math.max(...ok)) : "";
}
// The typed limit as a whole percent, or 0 if it is not a valid price.
const limitPct = () => (/^[1-9]\d?$/.test(String(price).trim()) ? +price : 0);
function planInput() {
  const m = s.ms[i],
    g = gateOf(m);
  if (!canTrade(g))
    return { err: t("此市場目前不能交易。", "This market is not trading.") };
  const intQ = /^\d+$/.test(String(qty).trim()) ? +qty : NaN;
  if (sell && free(m, u, d) < 1)
    return {
      err: t(`此題沒有可售的 ${side(d)} 份額。`, `No ${side(d)} shares available to sell.`),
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
    const each = amountOf(p, 1, m) + fee(p, 1, m.terms);
    const q = budgetQty(m, p, amt);
    if (q < 1)
      return {
        err: t(`金額不足買 1 份，至少需 ${coin(moneyUp(each))}。`, `Too little for 1 share. Need at least ${coin(moneyUp(each))}.`),
      };
    return { p, q, ioc: true, amt };
  }
  const pct = limitPct();
  if (!pct) return { err: t("限價請填 1 至 99 的整數（%）。", "Enter a whole number from 1 to 99 (%).") };
  if (!(intQ >= 1 && intQ <= 10000))
    return { err: t("份數請填 1 至 10000 的整數。", "Enter 1 to 10000 whole shares.") };
  return { p: pct, q: intQ, ioc };
}
// What the wallet is charged on submit: the most this buy can cost, or the quick budget if lower.
const chargeOf = (m, pl) => Math.min(peakBuyFreeze(pl.p, pl.q, m.terms), pl.amt ?? Infinity);
// Checks the engine leaves to the caller: site limits, and the peak charge of a limit IOC order.
function ruleError(st, idx, who, x, isSell, pl) {
  const m = st.ms[idx];
  const hit = orderCheck(st, m, who, x, isSell, pl.p, pl.q, pl.ioc),
    L = siteLimits(st), own = st.ops?.cfg?.marketLimits?.[idx] || {};
  if (hit && hit.code === "ORDER_LIMIT" && isSell)
    return t(`單筆最多賣 ${L.maxOrderShares} 份，請分次賣出。`, `You can sell up to ${L.maxOrderShares} shares per order. Split it into smaller orders.`);
  if (hit)
    return {
      ORDER_LIMIT: t(`超過單筆上限（${coin(num(own.maxOrderAmount || L.maxOrderAmount))}、${L.maxOrderShares} 份）。`, `Over the per-order limit (${coin(num(own.maxOrderAmount || L.maxOrderAmount))}, ${L.maxOrderShares} shares).`),
      OPEN_BUY_LIMIT: t(`未成交買單合計會超過 ${coin(num(own.maxOpenBuy || L.maxOpenBuy))}。`, `Open buy orders would exceed ${coin(num(own.maxOpenBuy || L.maxOpenBuy))}.`),
      OPEN_ORDER_LIMIT: t(`掛單已達 ${L.maxOpenOrders} 筆上限，請先撤單。`, `You have reached ${L.maxOpenOrders} open orders. Cancel one first.`),
      DAILY_LIMIT: t(`會超過今日買入額度 ${coin(num(L.dailyBuyLimit))}（已成交買入加未成交買單）。`, `This would exceed today's buy limit of ${coin(num(L.dailyBuyLimit))} (fills plus open buys).`),
      HOLDING_LIMIT: t(`${side(x)} 持倉加未成交買單會超過 ${L.maxPosition} 份上限。`, `${side(x)} shares plus open buys would exceed the ${L.maxPosition}-share cap.`),
    }[hit.code];
  if (!isSell && chargeOf(m, pl) > available(st, who))
    return t(`錢包餘額不足。送出時要先扣 ${coin(moneyUp(chargeOf(m, pl)))}（含最高手續費），未用部分會退回。`, `Not enough balance. ${coin(moneyUp(chargeOf(m, pl)))} (incl. max fee) is charged on submit; the unused part is refunded.`);
  return "";
}
function plan() {
  const pl = planInput(),
    err = pl.err || guest ? "" : ruleError(s, i, u, d, sell, pl);
  return err ? { err } : pl;
}
function simulate(pl) {
  const z = structuredClone(s),
    r = order(z, i, u, d, sell, pl.p, pl.q, pl.ioc, pl.amt);
  if (!audit(z)) throw Error("balance");
  return { r, move: z.cash[u] - s.cash[u] };
}
function previewRows(pl, { r, move }, compact = false, orderMode = mode) {
  const m = s.ms[i],
    rest = r.left,
    cancel = pl.q - r.q - rest;
  const cap =
    row(
      orderMode === "quick"
        ? sell
          ? t("保護價（最低可售）", "Price floor")
          : t("保護價（最高可買）", "Price cap")
        : t("每份限價", "Limit per share"),
      quote(pl.p),
    ),
    fills = row(
      t("預計立即成交", "Fills now"),
      `${r.q} / ${pl.q} ${sh()}` +
        (r.q ? ` · ${t("均價", "avg")} ${avgPct(r.cost, r.q, m)}` : ""),
    ),
    pay = row(
      sell ? t("本次實收", "You receive") : rest ? t("本次支出（含費與掛單）", "You pay (incl. fee and open order)") : t("本次支出（含費）", "You pay (incl. fee)"),
      // What the wallet is down by after the refund: fills, fees and the resting principal.
      coin(money(Math.abs(move))),
      "strong",
    ),
    cost = row(t("成交本金", "Principal"), coin(money(r.cost))) + row(t("手續費（吃單方）", "Fee (taker)"), coin(money(r.fees)));
  let h = compact ? "" : cap + fills + cost + pay;
  if (compact) h += cost;
  if (!sell) {
    const capped = pl.amt != null && r.charge >= pl.amt,
      maxFee = coin(money(peakBuyFee(pl.p, pl.q, m.terms)));
    h += row(
      t("送出時先扣款", "Charged on submit"),
      capped
        ? t(`${coin(money(r.charge))}（你輸入的金額，含手續費）`, `${coin(money(r.charge))} (your amount, fee included)`)
        : t(`${coin(money(r.charge))}（含最高手續費 ${maxFee}）`, `${coin(money(r.charge))} (incl. max fee ${maxFee})`),
    ) + row(t("成交後立即退回", "Refunded right after matching"), coin(money(r.refund)));
  }
  if (rest)
    h += sell
      ? row(t("掛售中（鎖定份額）", "Resting sell (locked)"), `${rest} ${sh()}`)
      : row(
          t("掛單中 · 已扣款", "Resting · charged"),
          `${rest} ${sh()} · ${coin(money(amountOf(pl.p, rest, m)))}`,
        );
  if (rest && m.riskMinutes) h += row(t("掛單有效至（到期撤餘）", "Order expires (rest canceled)"), fmtMs(orderExpiry(s, m)));
  if (cancel > 0)
    h += row(
      orderMode === "quick"
        ? t("超出保護價，立即撤銷", "Beyond price limit, canceled")
        : t("未成交，立即撤銷", "Unfilled, canceled"),
      `${cancel} ${sh()}`,
    );
  if (!sell) {
    const n = r.q + rest,
      totalCost = -move,
      principal = r.cost + amountOf(pl.p, rest, m);
    if (n)
      h += `<div class="scen"><small>${rest ? t(`若本單 ${n} 份全數成交`, `If all ${n} shares fill`) : t(`本次 ${n} 份成交後`, `For the ${n} shares filled`)}</small>
      <div><span>${t("猜對", "Correct")}</span><b class="${pnlCls(amountOf(100, n, m) - totalCost)}">${coin(signed(amountOf(100, n, m) - totalCost))}</b></div>
      <div><span>${t("猜錯", "Wrong")}</span><b class="down">${coin(signed(-totalCost))}</b></div>
      <div><span>${t(`作廢（每份 ${coin(px(50, m))}，退手續費）`, `Voided (${coin(px(50, m))} each, fee refunded)`)}</span><b class="${pnlCls(amountOf(50, n, m) - principal)}">${coin(signed(amountOf(50, n, m) - principal))}</b></div></div>`;
  } else {
    const b = basis(m),
      Q = m.pos[u][d],
      avg = Q ? b.S[d].c / Q : 0;
    if (r.q) {
      const estPnl = Math.round(move - r.q * avg);
      h += row(
        t("本次預計實現損益", "Est. realized P&L"),
        coin(signed(estPnl)),
        pnlCls(estPnl),
      );
    }
    h += row(t("賣出後剩餘持倉", "Shares left after sale"), `${Q - r.q} ${sh()}`);
  }
  const got = sell ? 0 : r.q + rest,
    win = got ? row(rest ? t("全數成交且猜對可領", "Pays if all fills and correct") : t("猜對可領", "Pays if correct"), `${coin(money(amountOf(100, got, m)))}<small class="${pnlCls(amountOf(100, got, m) + move)}">${t("淨 ", "net ")}${coin(signed(amountOf(100, got, m) + move))}</small>`, "win") : "";
  const err = !r.q && !rest ? `<p class="err">${I("alert")}${t("保護價內暫無可成交份數，送出會零成交。", "Nothing can fill within the price limit.")}</p>` : "";
  // Ticket shows the key rows; the full breakdown stays one tap away and is repeated in the confirm dialog.
  return compact
    ? fills + win + `<details class="pv-more" data-k="pv"${pvDetailsOpen ? " open" : ""}><summary>${t("明細與情境", "Breakdown and outcomes")}</summary>${cap + h}</details>` + err
    : h + err;
}
// What the typed percent means in money, under the limit field.
const limitAmt = () => (limitPct() ? t(`每份 ${perShare(limitPct())}`, `${perShare(limitPct())} per share`) : t(`一份總值 ${coin(num(faceOf(s.ms[i])))}`, `Face value ${coin(num(faceOf(s.ms[i])))}`));
function preview() {
  if ($("#price-amt")) $("#price-amt").textContent = limitAmt();
  const box = $("#preview"),
    live = $("#pv-live"),
    footSum = $("#ticket-foot-sum"),
    btn = $("[data-a=review]");
  if (!box) return;
  const pvEl = box.querySelector("details.pv-more");
  if (pvEl) pvDetailsOpen = pvEl.open;
  const setLive = (txt) => {
    if (live && live.textContent !== txt) live.textContent = txt;
  };
  const setFoot = (labelTxt, valTxt) => {
    if (!footSum) return;
    footSum.innerHTML = valTxt ? `<span>${labelTxt}</span><b>${valTxt}</b>` : "";
  };
  const holdBlocked = !!(pendingHold && pendingHold.i === i);
  if (guest) {
    const msg = t("登入後試算成交、費用與損益。", "Log in to preview fills, fees and outcomes.");
    box.innerHTML = `<p class="hint">${msg}</p>`;
    setLive(msg);
    setFoot("", "");
    if (btn) btn.disabled = true;
    return;
  }
  const pl = plan();
  if (pl.err) {
    box.innerHTML = `<p class="err">${I("alert")}<span>${pl.err}</span></p>`;
    setLive(pl.err.replace(/<[^>]+>/g, ""));
    setFoot("", "");
    if (btn) btn.disabled = true;
    return;
  }
  try {
    const sim = simulate(pl);
    box.innerHTML = previewRows(pl, sim, true);
    const payLabel = sell ? t("本次實收", "You receive") : t("本次支出", "You pay"),
      payVal = coin(money(Math.abs(sim.move) + (sell ? 0 : amountOf(pl.p, sim.r.left, s.ms[i]))));
    setFoot(payLabel, payVal);
    setLive(
      t(
        `預計成交 ${sim.r.q} 份，${payLabel} ${payVal}${sim.r.left ? `，掛單 ${sim.r.left} 份` : ""}`,
        `Est. fill ${sim.r.q} sh, ${payLabel} ${payVal}${sim.r.left ? `, ${sim.r.left} resting` : ""}`,
      ),
    );
    if (btn) btn.disabled = offline || holdBlocked || (!sim.r.q && !sim.r.left);
  } catch (e) {
    const errMsg =
      e.message === "balance"
        ? sell
          ? t("可售份數不足。", "Not enough shares to sell.")
          : t("錢包餘額不足。", "Not enough wallet balance.")
        : t("輸入不符合交易規則。", "This order breaks a trading rule.");
    box.innerHTML = `<p class="err">${I("alert")}<span>${errMsg}</span></p>`;
    setLive(errMsg);
    setFoot("", "");
    if (btn) btn.disabled = true;
  }
}
function pendingHoldHTML() {
  if (!pendingHold || pendingHold.i !== i) return "";
  const h = pendingHold;
  return `<div class="result wait pending-hold" role="status">
    <b>${I("clock")}${h.status === "timeout" ? t("送單回傳逾時，待查單確認", "Submission timed out; check status") : t("委託扣款確認中（PENDING_DEBIT）", "Order pending confirmation")}</b>
    ${row(t("參考單號", "Reference"), `#${esc(h.ref)}`)}
    ${row(t("內容", "Order"), `${h.sell ? t("賣出", "Sell") : t("買入", "Buy")} ${side(h.d)} · ${quote(h.p, s.ms[h.i])} × ${h.q} ${sh()}`)}
    <p class="fine">${t("已鎖定防重複送出，請點擊「查單確認」確認是否已寫入委託或成交。", "Re-submit is disabled to prevent duplicates. Tap Check status to verify whether the order was recorded.")}</p>
    <div class="oact"><button type="button" data-a="checkHold">${I("refresh")}${t("查單確認", "Check status")}</button><button type="button" data-a="mytab:orders">${t("查看委託", "View orders")}</button></div>
  </div>`;
}
function ticketMsgHTML() {
  if (pendingHold && pendingHold.i === i) return pendingHoldHTML();
  if (ticketMsg && ticketMsg.i === i) {
    return `<div class="ticket-inline ${ticketMsg.kind}" role="${ticketMsg.kind === "err" ? "alert" : "status"}">${I(ticketMsg.kind === "err" ? "alert" : "info")}<span>${esc(ticketMsg.text)}</span></div>`;
  }
  return resultHTML();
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
  ${row(t("成交", "Filled"), `${r.q} ${sh()}` + (r.q ? ` · ${t("均價", "avg")} ${avgPct(r.cost, r.q, s.ms[i])}` : ""))}
  ${row(t("手續費", "Fee"), coin(money(r.fees)))}
  ${row(sl ? t("實收", "Received") : t("實付", "Paid"), coin(money(sl ? r.cost - r.fees : r.cost + r.fees)))}
  ${sl ? "" : row(t("先扣款／已退回", "Charged / refunded"), `${money(r.charge)} / ${coin(money(r.refund))}`)}
  ${left ? row(sl ? t("鎖定份額", "Locked shares") : t("掛單已扣款", "Charged for open order"), sl ? `${left} ${sh()}` : coin(money(amountOf(result.p, left, s.ms[i])))) : ""}
  <button data-a="mytab:${left ? "orders" : "fills"}">${t("查看我的交易", "Open My trades")}${I("arrow")}</button></div>`;
}
function ticket(m) {
  const g = gateOf(m),
    st = g.code;
  if (st === "preopen")
    return `<section class="ticket closed"><h2>${stChip(m)}</h2><p>${t("尚未開盤，目前不能下單。", "Not open yet. Trading starts at the scheduled time.")}</p>${row(t("預定開盤", "Opens"), fmtMs(g.start))}${row(t("交易截止", "Closes"), fmtMs(g.close))}</section>`;
  if (st === "unverified")
    return `<section class="ticket closed"><h2>${stChip(m)}</h2><p>${t("市場資料待核對，暫停交易。", "Market details are pending verification. Trading is paused.")}</p>${g.issue ? `<p class="inline-note">${I("alert")}<span>${esc(issueText(g.issue))}</span></p>` : ""}</section>`;
  if (st === "paused")
    return `<section class="ticket closed"><h2>${stChip(m)}</h2><p>${t("未成交委託已撤銷，原持倉保留。", "Open orders canceled. Existing positions remain.")}</p>${g.issue ? `<p class="inline-note">${I("alert")}<span>${esc(issueText(g.issue))}</span></p>` : ""}</section>`;
  if (st === "held")
    return `<section class="ticket closed"><h2>${stChip(m)}</h2><p>${t("本站已停止展示這一題，目前不能買賣。持倉保留，開獎後照常派付。", "This site no longer lists this question, so it cannot be traded. Positions stay and pay out at settlement.")}</p>${row(t("預計開獎", "Expected result"), fmtMs(g.officialEnd))}</section>`;
  const fixNote = m.paid && (m.final || m.adjust || fixing(m)) ? `<p class="inline-note">${I("info")}<span>${guest ? t("官方結果已更正。", "The official result was corrected.") : fixText(m)}</span></p>` : "";
  if (m.paid && currentResult(m) === -1) {
    const pi = guest ? null : payoutInfo(m);
    const showRetry = !!(pi && pi.state !== "paid" && pi.due > 0);
    return `<section class="ticket closed"><h2>${t("作廢結算", "Void settlement")}</h2><p>${t(`每份領總值的 50%（${coin(px(50, m))}），原付手續費另退。`, `50% of face value (${coin(px(50, m))}) per share; fees refunded separately.`)}</p>${fixNote}${
      pi && (pi.due > 0 || pi.paid > 0 || pi.refund > 0)
        ? (showRetry ? row(t("應得派付", "Total due"), coin(money(pi.due))) + row(t("待入帳派付", "Pending payout"), coin(money(pi.owed))) : "") +
          (showRetry && pi.paid === 0 ? "" : row(t("實際已入帳", "Actually credited"), coin(money(pi.paid)))) +
          (showRetry ? row(t("派付狀態", "Payout status"), t(...PAY_SL[pi.state]), pi.state === "failed" ? "down" : "") : "") +
          (pi.refund ? row(t("退還手續費", "Fee refund"), coin(money(pi.refund))) : "")
        : ""
    }<button data-a="mytab:settle">${t("查看結算進度", "See settlement")}${I("arrow")}</button></section>`;
  }
  if (!canTrade(g)) {
    const b = guest ? null : basis(m),
      mine = guest ? 0 : m.pos[u][0] + m.pos[u][1],
      pi = guest ? null : payoutInfo(m),
      showRetry = !!(pi && pi.state !== "paid" && pi.due > 0);
    return `<section class="ticket closed"><h2>${stChip(m)}</h2>${
      m.paid
        ? `<p>${t(`官方結果為 ${side(currentResult(m))}。猜對每份 ${coin(px(100, m))}，猜錯為 0。`, `Official result: ${side(currentResult(m))}. Correct shares pay ${coin(px(100, m))}; wrong shares pay 0.`)}</p>${fixNote}${
            pi && (pi.due > 0 || pi.paid > 0 || mine > 0)
              ? (showRetry
                  ? `<p class="err">${I("alert")}<span>${pi.state === "failed" ? t("個人派付失敗，待營運補派；未入帳金額不計入餘額或損益。", "Your payout failed and awaits retry. Uncredited funds are excluded from balance and P&L.") : t("個人派付狀態未知，待查單確認；未入帳金額不計入餘額或損益。", "Your payout status is unknown and under check. Uncredited funds are excluded from balance and P&L.")}</span></p>` +
                    row(t("派付狀態", "Payout status"), t(...PAY_SL[pi.state]), pi.state === "failed" ? "down" : "") +
                    row(t("應得派付", "Total due"), coin(money(pi.due))) +
                    row(t("待入帳派付", "Pending payout"), coin(money(pi.owed)))
                  : row(t("實際已入帳", "Actually credited"), coin(money(pi.paid))) +
                    row(t("本題損益（含費）", "P&L incl. fees"), coin(signed(b.realized + b.settle))))
              : ""
          }`
        : `<p>${t("交易已截止，未成交委託已撤銷。待官方結果核對後派付。", "Trading closed and unfilled orders canceled. Payouts follow official verification.")}</p>${mine ? row(t("我的持倉", "My position"), `YES ${m.pos[u][0]} · NO ${m.pos[u][1]}`) : ""}`
    }<button data-a="mytab:settle">${t("查看結算進度", "See settlement")}${I("arrow")}</button></section>`;
  }
  const quotes = [0, 1].map((x) => (sell ? bid(m, x) : ask(m, x))),
    fq = freeQ(m, d),
    noSellShares = sell && !guest && fq === 0,
    av = guest ? 0 : available(s, u);
  let inputs;
  if (mode === "quick" && !sell)
    inputs = `<label class="fld mid">${t("買入金額（含手續費）", "Amount to spend (incl. fee)")}<span class="inp big"><em>${cur()}</em><input id="amt" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(budget)}"></span></label>
    <div class="quick">${presets().map((v) => `<button data-a="amt:${v}" aria-pressed="${+budget === v}" ${!presetOk(v) ? "disabled" : ""}>${num(v)}</button>`).join("")}</div>
    <small class="note">${guest ? t("快捷金額依站點設定（合成值）", "Preset amounts follow site settings (synthetic)") : t(`錢包餘額 ${coin(moneyDown(av))}`, `Balance ${coin(moneyDown(av))}`)}</small>`;
  else if (mode === "quick")
    inputs = `<label class="fld mid">${t("賣出份數", "Shares to sell")}<span class="inp big"><input id="qty" type="number" inputmode="numeric" min="1" step="1" value="${esc(qty)}" ${noSellShares ? "disabled" : ""}><em>${sh()}</em></span></label>
    <div class="quick">${[25, 50, 75, 100]
      .map((n) => {
        const tq = pctQty(fq, n);
        return `<button data-a="pct:${n}" aria-pressed="${tq >= 1 && Number(qty) === tq}" ${tq < 1 ? "disabled" : ""}>${n === 100 ? t("全部", "All") : n + "%"}</button>`;
      })
      .join("")}</div>
    <small class="note${noSellShares ? " warn-text" : ""}">${
      guest
        ? t("登入後顯示可售份數", "Log in to see sellable shares")
        : noSellShares
          ? t(`目前沒有可售的 ${side(d)} 份額（已掛售鎖定不計）`, `No sellable ${side(d)} shares (locked excluded)`)
          : t(`可售 ${fq} 份（鎖定不計），比例向下取整`, `${fq} sellable (locked excluded), rounded down`)
    }</small>`;
  else
    inputs = `<div class="two"><label class="fld">${t("每份限價", "Limit per share")}<span class="inp"><input id="price" type="number" inputmode="numeric" min="1" max="99" step="1" placeholder="1 – 99" value="${esc(price)}" aria-describedby="price-amt"><em>%</em></span><small id="price-amt">${limitAmt()}</small></label>
    <label class="fld">${t("份數", "Shares")}<span class="inp"><input id="qty" type="number" inputmode="numeric" min="1" max="10000" step="1" value="${esc(qty)}" ${noSellShares ? "disabled" : ""}><em>${sh()}</em></span></label></div>
    <label class="check"><input type="checkbox" id="ioc" ${ioc ? "checked" : ""}><span>${m.riskMinutes ? t(`未成交部分立即撤銷（預設掛到 ${fmtMs(orderExpiry(s, m))}）`, `Cancel unfilled part immediately (default: rest until ${fmtMs(orderExpiry(s, m))})`) : t("未成交部分立即撤銷（預設保留至截止）", "Cancel unfilled part immediately (default: rest until close)")}</span></label>${m.riskMinutes ? `<p class="inline-note">${I("clock")}<span>${t(`高風險賽中市場：開賽後掛單只保留 ${m.riskMinutes} 分鐘，到期自動撤餘。`, `High-risk live market: resting orders last ${m.riskMinutes} min once the event starts, then cancel.`)}</span></p>` : ""}
    <small class="note${noSellShares ? " warn-text" : ""}">${
      guest
        ? sell
          ? t("登入後顯示可售份數", "Log in to see sellable shares")
          : t("下單先扣款，未用部分退回", "Charged on submit; unused part refunded")
        : sell
          ? noSellShares
            ? t(`目前沒有可售的 ${side(d)} 份額`, `No sellable ${side(d)} shares`)
            : t(`可售 ${fq} 份 · 掛售期間鎖定`, `${fq} sellable · locked while resting`)
          : t(`錢包餘額 ${coin(moneyDown(av))} · 下單先扣款，未用退回`, `Balance ${coin(moneyDown(av))} · charged on submit, unused refunded`)
    }</small>`;
  return `<section class="ticket ${sell ? "act-sell" : "act-buy"}" aria-label="${t("交易", "Trade")}">
  <div class="ticket-body">
  <p class="tk-q"${pLang()}>${title(m.id)}</p>
  <div class="tk-top">${seg([["buy", t("買入", "Buy")], ["sell", t("賣出", "Sell")]], sell ? "sell" : "buy", "", "big")}
  <select id="ordtype" aria-label="${t("下單方式", "Order type")}">${[["quick", t("快速交易", "Quick trade")], ["limit", t("限價委託", "Limit order")]].map(([k, l]) => `<option value="${k}" ${k === mode ? "selected" : ""}>${l}</option>`).join("")}</select></div>
  <div class="sides" role="group" aria-label="${t("選擇結果", "Choose outcome")}">${[0, 1]
    .map(
      (x) =>
        `<button class="side ${x ? "no" : "yes"}" data-a="side:${x}" aria-pressed="${x === d}"><span>${side(x)}</span><b>${quotes[x] ? quotes[x] + "%" : "—"}</b><small>${quotes[x] ? perShare(quotes[x], m) + " · " : ""}${sell ? t("最佳可售", "Best bid") : t("最佳可買", "Best ask")}</small></button>`,
    )
    .join("")}</div>
  <div class="mode-panel">${inputs}</div>
  <div id="preview" class="preview"></div>
  <p id="pv-live" class="sr-only" aria-live="polite" aria-atomic="true"></p>
  <div id="ticket-msg" class="ticket-msg">${ticketMsgHTML()}</div>
  ${offline ? `<p class="err">${I("wifi")}${t("連線中斷，已暫停送單，輸入保留。", "Offline. Submitting paused; input kept.")}</p>` : ""}
  <p class="fine">${
    mode === "quick"
      ? t("快速交易以確認時最佳價為界，超出部分立即撤銷。", "Quick trades cap at best price on confirm; remainder cancels.")
      : t("限價委託不以更差價成交。改單須先撤單並重新排隊。", "Limit orders never fill worse. Editing cancels and re-queues.")
  }</p></div>
  <div class="ticket-foot">
    <div id="ticket-foot-sum" class="ticket-foot-sum"></div>
    ${
      guest
        ? `<button class="primary wide" data-a="login">${I("login")}${t("登入後交易", "Log in to trade")}</button>`
        : `<button class="primary wide" data-a="review" disabled>${sell ? t(`預覽賣出 ${side(d)}`, `Review sell ${side(d)}`) : t(`預覽買入 ${side(d)}`, `Review buy ${side(d)}`)}</button>`
    }
  </div></section>`;
}
function feeText(m) {
  const f = m.terms || TERMS;
  return f.model === "fixed"
    ? t(`吃單方付手續費，掛單方免費。費用 = 成交金額 × ${f.r}（上架時鎖定，合成值）。`, `Takers pay a fee; makers pay none. Fee = trade value × ${f.r}, fixed at listing (synthetic).`)
    : t(`吃單方付手續費，掛單方免費。費用 = 份數 × 一份總值 × ${f.k} × p × (1 − p)（上架時鎖定，合成值）。`, `Takers pay a fee; makers pay none. Fee = shares × face value × ${f.k} × p × (1 − p), fixed at listing (synthetic).`);
}
function trade() {
  const m = s.ms[i],
    j = i,
    g = gateOf(m);
  if (!canView(m))
    return emptyBox(
      t("這一題未在本站發布或已下架。", "This question is not listed on this site."),
      `<button data-a="nav:home">${t("返回市場", "Back to markets")}</button>`,
    );
  const fav = favs().has(j),
    last = m.fills[0],
    recent =
      last && s.now - last.time <= 864e5
        ? `<span>${t("最近成交", "Last trade")} ${tag(last.d)} <b>${quote(last.p)}</b>${flagTag(m, last)}</span>`
        : "",
    act = `<div class="d-act">${recent}<button class="linkish" data-a="history">${t("成交紀錄", "Trade history")}${I("arrow")}</button></div>`;
  const head = `<section class="d-head">
  <div class="d-head-card">
  <div class="d-top-row">
    <p class="crumb"><span${pLang()}>${topic(j)}</span><small>· ${name(C[j].sub)}</small></p>
    <button class="star ${fav ? "on" : ""}" data-a="star:${j}" aria-pressed="${fav}" aria-label="${fav ? t("取消收藏", "Remove from favorites") : t("收藏", "Add to favorites")}">${I("star")}</button>
  </div>
  <h1 class="d-h1"${pLang()}>${title(j)}</h1>
  ${timeLine(g, stChip(m))}${lang !== primary() ? `<p class="lang-note">${I("info")}${t("題目以本站主語系顯示", "Questions are shown in this site's primary language")}</p>` : ""}
  <p class="rules-brief">${t(`猜對每份 ${coin(num(faceOf(m)))}，猜錯 0 · 無對手不成交`, `${coin(num(faceOf(m)))} if correct, 0 if wrong · No counterparty, no fill`)}</p>${act}</div></section>`;
  const info = `<section class="d-info">
  <article class="panel"><details data-k="rules-${m.id}" open><summary>${t("完整規則與費用", "Full rules and fees")}</summary><ul class="rules">
  <li>${t("判定規則：", "Resolution criteria: ")}${m.source?.resolutionCriteria ? esc(m.source.resolutionCriteria) : t("判定規則待供應商提供", "Resolution criteria pending from provider")}</li>
  ${m.source?.eventStart != null ? `<li>${t("事件開始：", "Event start: ")}${fmtMs(m.source.eventStart)}</li>` : ""}
  ${g.code !== "preopen" && g.start != null ? `<li>${t("開始交易：", "Trading opened: ")}${fmtMs(g.start)}</li>` : ""}
  ${m.source?.receivedAt != null ? `<li>${t("來源更新：", "Source updated: ")}${fmtMs(m.source.receivedAt)}</li>` : ""}
  <li>${t("截止撤銷未成交委託，核對結果後派付。", "Unfilled orders cancel at close; payouts follow verification.")}</li>
  <li>${t("題目與結果來自授權供應商，本站不改價格、賠率或結果。", "Questions and results come from a licensed provider. The site does not change prices, odds or results.")}</li>
  <li>${t("本站可能停止展示題目。屆時掛單全部撤銷退款，持倉不能買賣，保留到開獎派付；重新展示後才恢復交易。", "The site may stop listing a question. Open orders are then canceled and refunded, and positions cannot be traded until it is listed again or pays out at settlement.")}</li>
  <li>${feeText(m)}</li>
  <li>${t(`只交易整份，一份總值 ${coin(num(faceOf(m)))}，上架時鎖定。價格是占一份總值的比例，1% 至 99%，每格 1%（${perShare(1, m)}），不代表勝率。快速交易帶價格保護，不設無限價市價單。`, `Whole shares only. Face value ${coin(num(faceOf(m)))}, fixed at listing. A price is a share of the face value, 1% to 99% in 1% steps (${perShare(1, m)}); it is not a win probability. Quick trades carry a price limit; no unlimited market orders.`)}</li>
  <li>${t("市場正式作廢時，每份按總值的 50% 派付並退還已付手續費，仍可能產生盈虧。", "On formal void, each share pays 50% of face value and paid fees refund. Gain or loss is still possible.")}</li>
  <li>${t(`YES 與 NO 可以同時持有，不會互相抵銷。每對開獎時固定派付 ${coin(num(faceOf(m)))}，要提早退出只能分別賣出。`, `You can hold both YES and NO; they do not cancel out. Each pair pays ${coin(num(faceOf(m)))} at settlement. To exit earlier, sell each side.`)}</li></ul></details></article></section>`;
  const open = canTrade(g);
  return `<div class="detail${inSheet() ? " in-sheet" : ""}${open ? " can-trade" : ""}">${head}<aside class="d-ticket">${ticket(m)}</aside><div class="d-side">${myPos(m, open)}${info}</div>${open ? `<div class="buybar">${pxBtn(m, 0)}${pxBtn(m, 1)}</div>` : ""}</div>`;
}

// The member's own position and resting orders on this question.
function myPos(m, open) {
  if (guest) return "";
  const b = m.paid ? null : basis(m),
    n = m.orders.filter((o) => o.u === u).length,
    held = m.paid ? [] : [0, 1].filter((x) => m.pos[u][x]);
  if (!held.length && !n) return "";
  return `<section class="mypos"><h2>${t("你的持倉", "Your position")}</h2>${held
    .map((x) => {
      const v = valueOf(m, x, b);
      return `<div class="mypos-r">${tag(x)}<span>${m.pos[u][x]} ${sh()}</span><span class="v">${v.none ? "—" : `<b>${coin(money(v.value))}</b><small class="${pnlCls(v.pnl)}">${coin(signed(v.pnl))}</small>`}</span>${open && free(m, u, x) ? `<button data-a="exit:${m.id}:${x}">${t(`賣出 ${side(x)}`, `Sell ${side(x)}`)}</button>` : ""}</div>`;
    })
    .join("")}${n ? `<button class="linkish" data-a="mytab:orders">${t(`掛單 ${n} 筆`, `${n} open orders`)}${I("arrow")}</button>` : ""}</section>`;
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
    g = gateOf(m),
    pi = m.paid ? payoutInfo(m) : null,
    unpaidWin = !!(pi && pi.state !== "paid" && pi.due > 0),
    tradable = !m.paid && canTrade(g),
    usedSell = valMode() === "sell" && tradable,
    both = m.pos[u][0] && m.pos[u][1] && !m.paid;
  // One line per holding; cost, average and Sell are one tap away.
  const line = (x) => {
    const Q = m.pos[u][x];
    if (!Q) return "";
    const f = free(m, u, x),
      S = b.S[x],
      v = unpaidWin ? null : valueOf(m, x, b);
    return `<details class="prow" data-k="pos-${j}-${x}"><summary><span class="pr-t"><b${pLang()}>${title(j)}</b><small>${tag(x)} ${Q} ${sh()}${st}</small></span><span class="pr-v">${
      unpaidWin ? `<small>${t("待入帳", "Pending")}</small>` : v.none ? `<b>—</b><small>${v.none}</small>` : `<b>${coin(money(v.value))}</b><small class="${pnlCls(v.pnl)}">${coin(signed(v.pnl))}</small>`
    }</span>${I("chev")}</summary><div class="pr-d">
    ${!tradable ? "" : row(t("掛售鎖定", "Locked"), `${Q - f} ${sh()}`) + row(t("可售", "Sellable"), `${f} ${sh()}`)}
    ${row(t("含費成本", "Cost incl. fees"), coin(money(S.c)))}${row(t("平均成本", "Avg cost"), coin(money(S.c / Q)))}
    ${unpaidWin || v.none ? "" : row(v.method === "sell" ? t(`可售試算 ${v.n}/${Q} 份`, `Sell estimate ${v.n}/${Q}`) : t("最近成交價", "Last trade"), quote(v.p, m))}
    ${unpaidWin ? "" : `<small class="muted">${usedSell ? t("只取目前最佳可售價，未覆蓋份數不估。", "Uses best bid only; uncovered shares are not valued.") : !tradable ? t("估值依最近成交價，實際派付以開獎結果為準。", "Uses last trade price; the payout depends on the result.") : t("估值依最近成交價，實際可售價可能不同。", "Uses last trade price; actual sell price may differ.")}</small>`}
    <div class="oact"><button data-a="open:${j}:${x}">${t("查看題目", "View question")}</button>${tradable && f ? `<button class="sell-btn" data-a="exit:${j}:${x}">${t(`賣出 ${side(x)}`, `Sell ${side(x)}`)}</button>` : ""}</div></div></details>`;
  };
  const hidden = !g.listed && g.code !== "held" ? t("已隱藏，保留持倉", "Hidden, position kept") : "",
    st = (g.code === "open" ? "" : " " + stChip(m)) + (hidden ? ` · ${hidden}` : "");
  return `<article class="pgroup">${line(0)}${line(1)}
  ${
    unpaidWin
      ? `<div class="receivable">${row(t("派付狀態", "Payout status"), t(...PAY_SL[pi.state]), pi.state === "failed" ? "down" : "")}${row(t("應得派付", "Total due"), coin(money(pi.due)))}${row(t("待入帳派付", "Pending payout"), coin(money(pi.owed)), "warn")}<small class="muted">${t("未入帳前不計入可用餘額與已實現損益。", "Excluded from available balance and realized P&L until credited.")}</small><button data-a="mytab:settle">${t("查看結算進度", "See settlement")}${I("arrow")}</button></div>`
      : both ? `<p class="inline-note">${I("info")}<span>${t(`兩邊不會互相抵銷。每對開獎時固定派付 ${coin(num(faceOf(m)))}。`, `The two sides do not cancel out. Each pair pays ${coin(num(faceOf(m)))} at settlement.`)}${tradable ? t("要提早退出請分別賣出。", " To exit earlier, sell each side.") : ""}</span></p>` : ""
  }
  </article>`;
}
function posMarkets() {
  return s.ms.filter((m) => {
    if (!m.paid) return !!(m.pos[u][0] || m.pos[u][1]);
    const pi = payoutInfo(m);
    return pi.state !== "paid" && pi.due > 0;
  });
}
function posTab() {
  const ms = posMarkets();
  return ms.length
    ? `<div class="plist">${ms.map(posCard).join("")}</div>`
    : emptyBox(t("目前沒有持倉。", "No open positions."), `<button data-a="nav:home">${t("去看市場", "Browse markets")}</button>`);
}
function ordersTab() {
  const ms = s.ms.filter((m) => m.orders.some((o) => o.u === u));
  const open = ms
    .map((m) => {
      const os = m.orders.filter((o) => o.u === u);
      return `<article class="panel"><header class="ph"><div><small>${stChip(m)}</small><b${pLang()}>${title(m.id)}</b></div><button data-a="cancelAll:${m.id}">${t("撤銷本題全部", "Cancel all here")}</button></header>
    ${os
      .map((o) => {
        const filledQ = orderFilledQty(m, o.n, u),
          origQ = o.qty0 ?? o.origQty ?? o.q + filledQ,
          unk = !!(pendingCancel && pendingCancel.mid === m.id && pendingCancel.n === o.n);
        return `<div class="orow"><div><b>#${oid(o.n)}</b> ${o.sell ? t("賣出", "Sell") : t("買入", "Buy")} ${tag(o.d)}${unk ? `<span class="st st-pending">${t("待查", "Pending check")}</span>` : ""}<span>${t("限價", "Limit")} ${quote(o.p, o)} · ${t(`已成交 ${filledQ} / ${origQ}`, `filled ${filledQ} / ${origQ}`)} · ${t("剩", "left")} ${o.q} ${sh()}${o.time ? " · " + fmtCompact(o.time) : ""}</span><small>${o.sell ? t(`鎖定 ${o.q} 份`, `${o.q} shares locked`) : t(`已扣款 ${coin(money(orderCharge(o)))}`, `${coin(money(orderCharge(o)))} charged`)} · ${o.exp ? t(`有效至 ${fmtMs(o.exp)}`, `expires ${fmtMs(o.exp)}`) : t("保留至交易截止", "rests until close")}</small></div>
      <div class="oact">${filledQ > 0 ? `<button data-a="fq:${o.n}">${t("看成交", "Fills")}</button>` : ""}<button data-a="edit:${m.id}:${o.n}" ${unk ? "disabled" : ""}>${t("修改", "Edit")}</button><button data-a="cancel:${m.id}:${o.n}" ${unk ? "disabled" : ""}>${t("撤單", "Cancel")}</button></div></div>`;
      })
      .join("")}</article>`;
    })
    .join("");
  const ended = s.ms.flatMap((m) => (m.canceled || []).filter((o) => o.u === u).map((o) => ({ m, ...o }))).sort((a, b) => b.time - a.time);
  const hist = new Map();
  for (const m of s.ms)
    for (const f of m.fills)
      for (const l of legs(f, u)) {
        const on = l.role === "taker" ? f.seq : f.makerOrder ?? null;
        if (on == null) continue;
        const k = m.id + ":" + on,
          h = hist.get(k) || { m, n: on, d: l.x, sell: l.sell, q: 0, cost: 0 };
        h.q += l.q;
        h.cost += l.principal;
        hist.set(k, h);
      }
  const past = [...hist.values()].sort((a, b) => b.n - a.n);
  // Not in the book yet: no queue position, cannot fill, cannot be canceled (R1222.9).
  const h = pendingHold,
    waiting = h ? `<div class="panel list pend-debit"><div class="orow"><div><b>#${esc(h.ref)}</b> ${h.sell ? t("賣出", "Sell") : t("買入", "Buy")} ${tag(h.d)}<span class="st st-pending">${h.status === "timeout" ? t("待查", "Pending check") : t("扣款確認中", "Confirming charge")}</span><span${pLang()}>${title(h.i)}</span><small>${t("限價", "Limit")} ${quote(h.p, s.ms[h.i])} × ${h.q} ${sh()} · ${t("還沒排隊，也不會成交", "Not queued yet and cannot fill")}</small></div><div class="oact"><button type="button" data-a="checkHold">${t("查單確認", "Check status")}</button></div></div></div>` : "";
  return `<h2 class="sec">${t("目前委託", "Open orders")}</h2>${waiting}${open || waiting || `<p class="muted">${t("沒有未成交的委託。", "No open orders.")}</p>`}
  <h2 class="sec">${t("已成交的委託", "Orders with fills")}</h2>${
    past.length
      ? `<div class="panel list">${past.map((h) => `<div class="orow"><div><b>#${oid(h.n)}</b> ${h.sell ? t("賣出", "Sell") : t("買入", "Buy")} ${tag(h.d)}<span${pLang()}>${title(h.m.id)}</span><small>${t(`成交 ${h.q} 份 · 均價 ${avgPct(h.cost, h.q, h.m)}`, `${h.q} filled · avg ${avgPct(h.cost, h.q, h.m)}`)}</small></div><div class="oact"><button data-a="fq:${h.n}">${t("看成交", "Fills")}</button></div></div>`).join("")}</div>`
      : `<p class="muted">${t("尚無成交的委託。", "No filled orders yet.")}</p>`
  }${ended.length ? `<h2 class="sec">${t("已撤銷的委託", "Canceled orders")}</h2><div class="panel list ended">${ended.map((o) => `<div class="orow"><div><b>#${oid(o.n)}</b> ${o.sell ? t("賣出", "Sell") : t("買入", "Buy")} ${tag(o.d)}<span${pLang()}>${title(o.m.id)}</span><small>${why(o.why)} · ${fmtMs(o.time)}</small><small>${t(`限價 ${coin(px(o.p, o))} · 撤銷 ${o.q} / ${o.qty0} 份`, `Limit ${coin(px(o.p, o))} · ${o.q} / ${o.qty0} canceled`)} · ${o.sell ? t(`解除鎖定 ${o.q} 份`, `${o.q} shares unlocked`) : o.refundPending ? `<span class="warn-text">${t(`退款處理中 ${coin(money(o.refund))}，尚未加回餘額`, `Refund of ${coin(money(o.refund))} in progress, not in balance yet`)}</span>` : t(`退回 ${coin(money(o.refund))}`, `${coin(money(o.refund))} refunded`)}</small></div></div>`).join("")}</div>` : ""}`;
}
function fillRows() {
  const out = [];
  for (const m of s.ms) {
    [...m.fills].reverse().forEach((f) => {
      for (const l of legs(f, u))
        out.push({
          id: fillRefId(f, u),
          on: l.role === "taker" ? f.seq : f.makerOrder ?? null,
          m,
          f,
          ...l,
          net: l.sell ? l.principal - l.fee : -(l.principal + l.fee),
          time: f.time,
          seq: f.seq,
        });
    });
  }
  return out.sort((a, b) => b.seq - a.seq);
}
function matchFillQuery(r, raw) {
  const q = raw.trim();
  if (!q) return true;
  const ql = q.toLowerCase().replace(/^#/, "");
  const orderMatch = ql.match(/^(?:[a-z]+-)?o?(\d+)$/i);
  if (orderMatch) return r.on != null && String(r.on) === orderMatch[1];
  return r.id.toLowerCase().includes(ql);
}
function fillsHTML() {
  const rows = fillRows().filter((r) => matchFillQuery(r, fillQuery));
  if (!rows.length)
    return `<p class="muted">${fillQuery.trim() ? t("查無此委託號或成交號。", "No fills match this order or fill ID.") : t("尚無成交紀錄。", "No fills yet.")}</p>`;
  return `<div class="tbl-wrap"><table class="tbl"><caption class="sr-only">${t("成交明細", "Fill history")}</caption><thead><tr><th scope="col">${t("成交號", "Fill ID")}</th><th scope="col">${t("委託號", "Order")}</th><th scope="col">${t("時間", "Time")}</th><th scope="col">${t("市場", "Market")}</th><th scope="col">${t("方向", "Side")}</th><th scope="col">${t("單價", "Price")}</th><th scope="col">${t("份數", "Shares")}</th><th scope="col">${t("角色", "Role")}</th><th scope="col">${t("手續費", "Fee")}</th></tr></thead><tbody>${rows
    .map((r) =>
      `<tr><td data-l="${t("成交號", "Fill ID")}">${esc(r.id)}</td><td data-l="${t("委託號", "Order")}">${r.on != null ? "#" + oid(r.on) : "—"}</td><td data-l="${t("時間", "Time")}">${fmt(r.time)}</td><td data-l="${t("市場", "Market")}"${pLang()}>${title(r.m.id)}</td><td data-l="${t("方向", "Side")}">${r.sell ? t("賣出", "Sell") : t("買入", "Buy")} ${tag(r.x)}</td><td data-l="${t("單價", "Price")}">${quote(r.p, r)} ${flagTag(r.m, r.f)}</td><td data-l="${t("份數", "Shares")}">${r.q}</td><td data-l="${t("角色", "Role")}">${r.role === "taker" ? t("吃單", "Taker") : t("掛單", "Maker")}</td><td data-l="${t("手續費", "Fee")}">${coin(money(r.fee))}</td></tr>`,
    )
    .join("")}</tbody></table></div>`;
}
function fillsTab() {
  return `<div class="search-inline"><label class="search slim">${I("search")}<input id="fq" type="search" value="${esc(fillQuery)}" placeholder="${t("查委託號（如 A-O1）或成交號（如 F5-1-1）", "Order (e.g. A-O1) or fill ID (e.g. F5-1-1)")}" aria-label="${t("按委託號或成交號查詢", "Find by order or fill ID")}"></label>${fillQuery.trim() ? `<button type="button" class="clear-inline" data-a="clearFq">${t("清除", "Clear")}</button>` : ""}</div><div id="fills">${fillsHTML()}</div>`;
}
function settleMarkets() {
  return s.ms.filter((m) => {
    const g = gateOf(m);
    return (g.code === "pending" || g.code === "settled" || !!m.paid || closed(s, m)) && hasActivity(m, u);
  });
}
function settleTab() {
  const ms = settleMarkets();
  if (!ms.length)
    return emptyBox(t("尚無已截止的參與市場。", "No closed markets you joined yet."));
  return `<div class="cards">${ms
    .map((m) => {
      const b = basis(m),
        g = gateOf(m),
        paid = m.paid,
        pi = payoutInfo(m),
        showRetry = !!(paid && pi.state !== "paid" && pi.due > 0),
        creditAt = paid ? paid.creditedAt?.[u] || paid.at : null,
        batch = paid?.amounts?.[u] || 0; // corrections have their own line below
      const step = (cls, ic, h, p) =>
        `<li class="${cls}"><i>${I(ic)}</i><div><b>${h}</b><small>${p}</small></div></li>`;
      const payStep = !paid
        ? step("wait", "clock", t("派付", "Payout"), t("尚未開始", "Not started"))
        : showRetry && pi.state === "failed"
          ? step("fail", "alert", t("派付", "Payout"), t(`派付失敗 · 待入帳 ${coin(money(pi.owed))}，待補派`, `Failed · ${coin(money(pi.owed))} pending retry`))
          : showRetry
            ? step("warn", "alert", t("派付", "Payout"), t(`入帳待查 · 待入帳 ${coin(money(pi.owed))}`, `Unknown · ${coin(money(pi.owed))} pending check`))
            : step("done", "check", t("派付", "Payout"), !batch ? t("已結算（無應得）", "Settled (no payout due)") : t(`已入帳 ${coin(money(batch))}${creditAt ? " · " + fmtMs(creditAt) : ""}`, `${coin(money(batch))} credited${creditAt ? " · " + fmtMs(creditAt) : ""}`));
      const totalPnl = b.realized + b.settle;
      return `<article class="pcard"><header><div><small${pLang()}>${topic(m.id)}${!g.listed ? ` · ${t("已隱藏，保留紀錄", "Hidden, history kept")}` : ""}</small><button class="q-title"${pLang()} data-a="open:${m.id}:0">${title(m.id)}</button></div>${stChip(m)}</header>
    <ol class="tl">${step("done", "check", t("交易截止", "Trading closed"), fmtMs(g.close))}${step(paid ? "done" : "wait", paid ? "check" : "clock", t("官方結果", "Official result"), paid ? (currentResult(m) === -1 ? t("正式作廢", "Voided") : side(currentResult(m))) : s.ops?.markets?.[m.id]?.missed ? t("逾時未收到結果，重新查詢中", "Result overdue; fetching it again") : t("待官方結果", "Waiting for official result"))}${payStep}${step(fixing(m) || pi.claim ? "warn" : paid && !showRetry ? "done" : "wait", fixing(m) || pi.claim ? "alert" : paid && !showRetry ? "check" : "clock", t("更正紀錄", "Corrections"), fixText(m))}</ol>
    ${showRetry ? row(t("應得派付", "Total due"), coin(money(pi.due))) + row(t("待入帳派付", "Pending payout"), coin(money(pi.owed)), "warn") + row(t("派付狀態", "Payout status"), t(...PAY_SL[pi.state]), pi.state === "failed" ? "down" : "") : ""}
    ${paid && !showRetry ? row(t("累計實際派付", "Actually credited"), coin(money(pi.paid))) : pi.paid > 0 ? row(t("已入帳部分", "Credited so far"), coin(money(pi.paid))) : ""}
    ${pi.refund ? row(t("退還手續費", "Fee refund"), coin(money(pi.refund))) : ""}
    ${paid && !showRetry ? row(t("本題損益（含費）", "P&L incl. fees"), coin(signed(totalPnl)), pnlCls(totalPnl)) : ""}
    <div class="oact"><button data-a="walletM:${m.id}">${t("帳變紀錄", "Account ledger")}</button></div></article>`;
    })
    .join("")}</div>`;
}
function refValueDisplay(S) {
  if (S.allUnpriced)
    return `<b>—</b><em>${t(`${S.unpriced} 個部位無參考價`, `${S.unpriced} unpriced`)}</em>`;
  if (S.partUnpriced)
    return `<b>${coin(money(S.value))}</b><em>${t("部分未估", "Partially unpriced")}</em>`;
  return `<b>${coin(money(S.value))}</b>`;
}
function unrealPnlDisplay(S) {
  if (S.allUnpriced)
    return `<b class="flat">—</b><em>${t(`${S.unpriced} 個部位無參考價`, `${S.unpriced} unpriced`)}</em>`;
  if (S.partUnpriced)
    return `<b class="${pnlCls(S.unreal)}">${coin(signed(S.unreal))}</b><em>${t("部分未估", "Partially unpriced")}</em>`;
  return `<b class="${pnlCls(S.unreal)}">${coin(signed(S.unreal))}</b>`;
}
function my() {
  if (guest) return loginBox();
  const S = summary(),
    n = {
      pos: posMarkets().reduce((a, m) => a + !!m.pos[u][0] + !!m.pos[u][1], 0),
      orders: s.ms.reduce((a, m) => a + m.orders.filter((o) => o.u === u).length, 0),
      fills: fillRows().length,
      settle: settleMarkets().length,
    };
  return `<h1 class="sr-only">${t("我的交易", "My trades")}</h1>
  <section class="my-hero"><small>${t("持倉參考估值", "Reference value")}</small><div class="big">${refValueDisplay(S)}</div>
  <p><span>${t("未實現損益", "Unrealized P&L")}</span> ${unrealPnlDisplay(S)}</p>
  ${S.receivable > 0 ? `<p class="recv"><span>${t("待入帳派付", "Pending payout")}</span> <b>${coin(money(S.receivable))}</b><em>${t("未計入餘額", "Not in balance")}</em></p>` : ""}
  <details data-k="mysum"><summary>${t("餘額與估值方式", "Balance and valuation")}</summary>
  ${row(t("錢包餘額", "Balance"), coin(moneyDown(S.av)))}${row(t("掛單已扣款", "In open orders"), coin(money(S.res)))}${S.refunding ? row(t("退款處理中", "Refunds in progress"), coin(money(S.refunding)), "warn") : ""}${row(t("已實現損益", "Realized P&L"), coin(signed(S.realized)), pnlCls(S.realized))}
  <div class="valbar"><span>${t("估值方式", "Valuation")}</span>${seg([["last", t("最近成交價", "Last trade")], ["sell", t("可售試算", "Sell estimate")]], valMode(), "val:", "sm")}${tip(t("估值說明", "Valuation note"), t("估值不計入錢包餘額，切換只影響顯示。", "Not part of your wallet balance; display only."))}</div></details></section>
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
const why = (code) => (WHY[code] ? t(...WHY[code]) : esc(code || ""));
const entryName = (type) => t(type, { 下單: "Order charge", 退款: "Refund", 賣出: "Sold", 派付: "Payout", 補派: "Correction credit", 追回: "Returned overpayment" }[type] || type);
function wallet() {
  if (guest) return loginBox();
  const S = summary(),
    // The same entries the back office shows, so both sides can be checked line by line.
    rows = s.ledger.filter((e) => e.u === u && (walletMarket == null || e.market === walletMarket));
  const pendingPayouts = s.ms.filter((m) => {
    const pi = payoutInfo(m);
    return pi.has && pi.due > 0 && (pi.state === "failed" || pi.state === "unknown");
  });
  return `<section class="wallet"><h1 class="sr-only">${t("錢包", "Wallet")}</h1><div class="wtop"><div><small>${t("錢包餘額（現金）", "Wallet balance (cash)")}</small><b>${coin(moneyDown(S.av))}</b></div><button class="primary" data-a="deposit">${t("充值", "Deposit")}</button></div>
  <div class="sum"><div><small>${t("掛單已扣款", "In open orders")}</small><b>${coin(money(S.res))}</b></div><div><small>${t("持倉參考估值", "Position value")}</small>${refValueDisplay(S)}</div>${S.receivable > 0 ? `<div class="recv"><small>${t("待入帳派付", "Pending payout")}</small><b>${coin(money(S.receivable))}</b></div>` : ""}</div>
  ${pendingPayouts.length ? `<p class="err">${I("alert")}<span>${t(`有 ${pendingPayouts.length} 筆結算派付失敗或待查，未入帳金額不計入餘額。`, `${pendingPayouts.length} payout(s) failed or pending check; uncredited amounts are excluded.`)}</span></p>` : ""}
  <p class="inline-note">${I("info")}<span>${t("下單時先從錢包扣款，未用或撤單的金額會退回。每次扣款和退款各記一筆，用委託號可以對起來。", "Orders are charged to your wallet on submit; unused or canceled amounts are refunded. Each charge and refund has its own entry with the order number.")}</span></p>
  <div class="ph"><h2 class="sec">${t("預測市場帳變", "Prediction Market ledger")}</h2>${walletMarket != null ? `<div class="wallet-filter"><span${pLang()}>${title(walletMarket)}</span><button type="button" data-a="clearWalletM">${t("顯示全部", "Show all")}</button></div>` : ""}</div>
  ${
    rows.length
      ? `<div class="tbl-wrap"><table class="tbl"><caption class="sr-only">${t("預測市場帳變明細", "Prediction Market ledger entries")}</caption><thead><tr><th scope="col">${t("時間", "Time")}</th><th scope="col">${t("項目", "Item")}</th><th scope="col">${t("市場", "Market")}</th><th scope="col">${t("金額", "Amount")}</th><th scope="col">${t("變動後餘額", "Balance after")}</th></tr></thead><tbody>${rows.map((r) => `<tr><td data-l="${t("時間", "Time")}">${fmtMs(r.time)}</td><td data-l="${t("項目", "Item")}"><span>${entryName(r.type)}${r.order ? ` #${oid(r.order)}` : ""}${r.why ? `<small class="muted"> ${why(r.why)}${r.caseId ? ` · ${esc(r.caseId)}` : ""}</small>` : ""}</span></td><td data-l="${t("市場", "Market")}"${pLang()}>${title(r.market)}</td><td data-l="${t("金額", "Amount")}" class="${pnlCls(r.delta)}">${coin(signed(r.delta))}</td><td data-l="${t("變動後餘額", "Balance after")}">${coin(money(r.after))}</td></tr>`).join("")}</tbody></table></div>`
      : `<p class="muted">${t("還沒有帳變。", "No ledger entries yet.")}</p>`
  }</section>`;
}

// ---------- account -> 投注紀錄 -> 預測市場 (read-only) ----------
function accountBetsRows() {
  return fillRows();
}
function accountBetsHTML() {
  if (betCat === "games") {
    return emptyBox(
      t("目前沒有站台遊戲紀錄。此原型未載入其他遊戲資料。", "No site game records. No other game data is loaded in this prototype."),
    );
  }
  const qv = acctQuery.trim().toLowerCase();
  const rows = accountBetsRows().filter((r) => {
    if (!qv) return true;
    const c = C[r.m.id];
    return [r.id, r.on != null ? oid(r.on) : "", title(r.m.id), c.title, c.en, c.cn, side(r.x), r.sell ? "sell 賣出 卖出" : "buy 買入 买入"]
      .join(" ")
      .toLowerCase()
      .includes(qv);
  });
  if (!rows.length) {
    return emptyBox(
      qv
        ? t("查無符合條件的成交紀錄。", "No fills match this filter.")
        : t("目前沒有預測市場成交紀錄。", "No prediction market fills yet."),
    );
  }
  return `<div class="tbl-wrap"><table class="tbl"><caption class="sr-only">${t("預測市場投注紀錄", "Prediction Market betting records")}</caption><thead><tr><th scope="col">${t("單號", "ID")}</th><th scope="col">${t("類型", "Type")}</th><th scope="col">${t("市場", "Market")}</th><th scope="col">${t("單價", "Price")}</th><th scope="col">${t("份數", "Qty")}</th><th scope="col">${t("手續費", "Fee")}</th><th scope="col">${t("淨額", "Net")}</th><th scope="col">${t("時間", "Time")}</th></tr></thead><tbody>${rows
    .map(
      (r) => `<tr>
      <td data-l="${t("單號", "ID")}"><code>${esc(r.id)}</code>${r.on != null ? `<br><button class="order-link" data-a="fq:${r.on}">${t("原委託", "Order")} ${oid(r.on)}</button>` : ""}</td>
      <td data-l="${t("類型", "Type")}">${r.sell ? t("賣出", "Sell") : t("買入", "Buy")} ${tag(r.x)} <small class="muted">${r.role === "taker" ? t("吃單", "Taker") : t("掛單", "Maker")}</small></td>
      <td data-l="${t("市場", "Market")}"${pLang()}>${title(r.m.id)}</td>
      <td data-l="${t("單價", "Price")}">${quote(r.p, r)}</td>
      <td data-l="${t("份數", "Qty")}">${r.q}</td>
      <td data-l="${t("手續費", "Fee")}">${coin(money(r.fee))}</td>
      <td data-l="${t("淨額", "Net")}" class="${pnlCls(r.net)}">${coin(signed(r.net))}</td>
      <td data-l="${t("時間", "Time")}">${fmtCompact(r.time)}</td></tr>`,
    )
    .join("")}</tbody></table></div>`;
}
function account() {
  if (guest) return loginBox();
  const meLabel = u ? t("會員乙", "Blair") : t("會員甲", "Alex");
  const pmCount = accountBetsRows().length;
  return `<section class="acct">
  <header class="acct-head">
    <div><small class="muted">${t("帳戶", "Account")}</small><h1>${meLabel}</h1></div>
    <div class="acct-drills">
      <button type="button" data-a="mytab:pos">${I("layers")}<span>${t("持倉", "Positions")}</span></button>
      <button type="button" data-a="nav:wallet">${I("wallet")}<span>${t("帳變", "Ledger")}</span></button>
      <button type="button" data-a="mytab:settle">${I("receipt")}<span>${t("結算", "Settlement")}</span></button>
    </div>
  </header>
  <div class="acct-sec">
    <div class="ph"><h2>${t("投注紀錄", "Betting records")}</h2><span class="ro-pill">${t("唯讀 · 僅本人", "Read-only · Self only")}</span></div>
    ${seg([["pm", t("預測市場", "Prediction Market") + ` (${pmCount})`], ["games", t("站台遊戲", "Games")]], betCat, "betcat:", "sm")}
    ${betCat === "pm" ? `<label class="search slim">${I("search")}<input id="acct-fq" type="search" value="${esc(acctQuery)}" placeholder="${t("搜尋單號、市場或方向", "Search ID, market or side")}" aria-label="${t("搜尋預測市場投注紀錄", "Search prediction market records")}"></label>` : ""}
    <div id="acct-bets">${accountBetsHTML()}</div>
  </div></section>`;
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
    b: ["每題分 YES 和 NO 兩側，各有報價。60% 表示每份付一份總值的 60%，不是勝率。點價格會開啟下單區並預選方向，不會直接送出。", "Each question has a YES side and a NO side, each with its own price. 60% means a share costs 60% of its face value; it is not a win probability. Tapping a price opens the order form with that side selected. Nothing is submitted."],
    go: () => {
      const j = page === "trade" && stateOf(s.ms[i]) === "open" ? i : firstOpen();
      if (j != null) pick(j, d, false, true);
      sheet = true;
    },
    spot: ".sides",
  },
  {
    h: ["買入", "Buy"],
    b: ["快速交易：輸入含手續費的金額，以確認時的最佳價為上限，買不到的部分立即撤銷。限價委託：自訂 1% 至 99% 的價格，未成交部分預設保留到交易截止。送出前會看到費用與猜對、猜錯、作廢三種結果。", "Quick trade: enter a fee-inclusive amount; the price is capped at the best price when you confirm and anything unfilled is canceled. Limit order: set a price from 1% to 99%; the unfilled part rests until close. Before submitting you see the fee and the outcome if right, wrong or voided."],
    go: () => {
      if (page === "trade") pick(i, d, false);
    },
    spot: ".ticket",
  },
  {
    h: ["提早賣出", "Sell before close"],
    b: ["截止前可把份額賣給本站其他會員。沒有買方就無法立即賣出，可以掛單等候。同一題同時持有 YES 和 NO 不會互相抵銷，每對開獎時固定派付一份總值。", "Before close you can sell shares to other members. With no buyer you cannot sell right away, but you can list a limit order. Holding both YES and NO does not cancel out; each pair pays one face value at settlement."],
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
    b: ["交易截止後，官方結果核對完成就自動派付：猜對每份領一份總值，猜錯為 0。市場正式作廢時，每份按總值的 50% 派付並退手續費，仍可能有盈虧。進度在我的交易的結算頁。", "After close and once the official result is verified, payouts are automatic: the face value per correct share, 0 otherwise. If a market is formally voided, each share pays 50% of face value and fees are refunded, which can still mean a gain or loss. Track progress under My trades › Settlement."],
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
  renderKeep({ keepScroll: false });
  if (dl.open && dl.dataset.kind !== "coach") dl.close();
  dl.dataset.kind = "coach";
  dl.className = "coach";
  dl.removeAttribute("aria-label");
  dl.setAttribute("aria-labelledby", "coach-title");
  dl.innerHTML = `<div class="coach-h"><span>${I("help")}${t("操作說明", "How it works")} · ${guide + 1} / ${steps.length}</span><button data-a="guide:close" aria-label="${t("略過導覽", "Skip guide")}">${I("x")}</button></div>
  <h2 id="coach-title">${t(...g.h)}</h2><p>${t(...g.b)}</p>
  <div class="dots">${steps.map((_, k) => `<i class="${k === guide ? "on" : ""}"></i>`).join("")}</div>
  <div class="actions"><button data-a="guide:close">${t("略過", "Skip")}</button>${guide ? `<button data-a="guide:prev">${t("上一步", "Back")}</button>` : ""}<button class="primary" data-a="guide:next">${guide === steps.length - 1 ? t("完成", "Done") : t("下一步", "Next")}</button></div>`;
  if (!dl.open) dl.show();
  spot(true);
}
function modal(html) {
  const dl = $("dialog");
  opener = document.activeElement?.closest?.("[data-a]")?.dataset.a || document.activeElement?.id || null;
  guide = -1;
  if (dl.open) dl.close();
  spot();
  dl.dataset.kind = "modal";
  dl.className = "";
  dl.removeAttribute("aria-label");
  dl.setAttribute("aria-labelledby", "dlg-title");
  dl.innerHTML = html;
  dl.showModal();
}
const dlg = (h, body, actions, cl = "") =>
  `<form method="dialog" class="dlg ${cl}"><header><h2 id="dlg-title">${h}</h2><button value="x" class="icon-btn" aria-label="${t("關閉", "Close")}">${I("x")}</button></header><div class="dlg-body"><div id="dlg-live-msg" class="dlg-live-msg" tabindex="-1" role="status"></div>${body}</div><div class="actions">${actions}</div></form>`;
const closeBtn = (l) => `<button value="x">${l || t("返回", "Back")}</button>`;

// Paged public trade history for this site (kept small: newest first, 20 at a time).
let histN = 20;
function history_(more = false) {
  histN = more ? histN + 20 : 20;
  const m = s.ms[i], fs = m.fills,
    rows = fs.slice(0, histN);
  modal(dlg(
    t("成交紀錄", "Trade history"),
    `<p class="dlg-sub"${pLang()}>${title(i)}</p>${rows.length ? `<ul class="trades">${rows.map((f) => `<li>${tag(f.d)}<b>${quote(f.p, f)}</b><span>× ${f.q} ${sh()}</span>${flagTag(m, f)}<small>${fmt(f.time)}</small></li>`).join("")}</ul>` : `<p class="muted">${t("尚無成交。", "No trades yet.")}</p>`}`,
    (fs.length > histN ? `<button type="button" data-a="histmore">${t("較早紀錄", "Older")}</button>` : "") + closeBtn(t("關閉", "Close")),
  ));
}
// ---------- actions ----------
const show = (x) => {
  const dl = $("dialog");
  if (dl?.open && dl.dataset.kind === "modal") {
    const box = $("#dlg-live-msg");
    if (box) {
      box.className = "dlg-live-msg info";
      box.textContent = x;
      return;
    }
  }
  clearTimeout(notice);
  $("output").textContent = x;
  notice = setTimeout(() => ($("output").textContent = ""), 4800);
};
function captureHome() {
  if (page === "lobby") lobbyY = window.scrollY;
  if (page === "home") {
    homeState = {
      scrollY: window.scrollY,
      shown,
      layout: layout ? [...layout] : null,
    };
  }
}
function saveCurrentNavState() {
  captureHome();
  try {
    history.replaceState(navState(), "", location.search);
  } catch {}
}
let navPushNext = false;
function go(p, opts = {}) {
  if (!opts.fromPop) saveCurrentNavState();
  const prevPage = page;
  if (p === "my" && page !== "my") myFrom = page;
  sheet = menuOpen = false;
  page = p;
  result = null;
  ticketMsg = null;
  if (p !== "wallet") walletMarket = null;
  if (p === "home" && opts.restoreHome && homeState) {
    shown = homeState.shown;
    layout = homeState.layout ? [...homeState.layout] : null;
  } else if (p === "home" && !opts.restoreHome) {
    layout = null;
  }
  if (p !== prevPage && !opts.fromPop) navPushNext = true;
  if (!opts.restoreHome && !opts.fromPop) scrollTo(0, 0);
}
function marketSig(st, idx, who, sideIdx) {
  const m = st.ms[idx];
  const g = marketGate(st, m);
  return JSON.stringify({
    code: g.code,
    rev: m.source.revision,
    orders: m.orders,
    fillsLen: m.fills.length,
    paid: m.paid,
    adj: [m.adjust, m.final, openCase(st, m), m.terms, m.riskMinutes, siteLimits(st), st.ops?.cfg?.marketLimits?.[idx]],
    av: who >= 0 ? available(st, who) : 0,
    fr: who >= 0 ? free(m, who, sideIdx) : 0,
  });
}
function commit(fn) {
  if (offline) throw Error("offline");
  s = read();
  const msg = fn();
  if (!audit(s)) throw Error("audit");
  localStorage.setItem(key(), JSON.stringify(s));
  return msg;
}
function login() {
  guest = false;
  u = 1;
  layout = null;
  if (page === "trade") {
    if (!budgetEdited && mode === "quick" && !sell) budget = defaultBudget();
    result = null;
    ticketMsg = null;
  }
  show(t("已以會員乙登入（合成）。已保留輸入條件，請核對後再送出。", "Logged in as Blair (synthetic). Your inputs are kept; review before submitting."));
}
function renderConfirmModal(pl, sim) {
  return dlg(
    t("確認委託", "Confirm order"),
    `<p class="dlg-sub"${pLang()}>${title(i)}</p><p class="dlg-tag"><span class="act-tag">${sell ? I("trayOut") + t("賣出", "Sell") : I("trayIn") + t("買入", "Buy")}</span> ${tag(d)} · ${pl.mode === "quick" ? t("快速交易", "Quick trade") : t("限價委託", "Limit order")}</p><div id="dlg-preview">${previewRows(pl, sim, false, pl.mode)}</div><p class="fine" id="dlg-quote"></p><p class="fine">${t("試算依目前委託計算，不保證成交。已成交部分不可撤銷。", "Estimates use current orders and are not guaranteed. Filled shares are final.")}</p>`,
    closeBtn(t("返回修改", "Back")) +
      `<button type="button" class="primary" data-a="send" ${offline ? "disabled" : ""}>${t("送出委託", "Submit order")}</button>`,
    sell ? "act-sell" : "act-buy",
  );
}
// A quote is good for QUOTE_MS. After that only a recalculation can re-enable submit.
let quoteTimer = null;
function quoteClock() {
  clearInterval(quoteTimer);
  const tick = () => {
    const box = $("#dlg-quote");
    if (!box || !pending || !$("dialog").open) return clearInterval(quoteTimer);
    const left = Math.max(0, Math.ceil((pending.until - Date.now()) / 1000));
    box.textContent = pending.invalid ? "" : t(`試算 ${left} 秒內有效`, `Estimate valid for ${left}s`);
    if (left || pending.invalid) return;
    clearInterval(quoteTimer);
    updateOpenConfirmModal("expired");
    box.textContent = "";
  };
  tick();
  quoteTimer = setInterval(tick, 500);
}
function updateOpenConfirmModal(reason) {
  const dl = $("dialog");
  if (!dl?.open || dl.dataset.kind !== "modal" || !pending) return false;
  const p = pending,
    m = s.ms[p.i],
    gm = gateOf(m),
    newSig = marketSig(s, p.i, u, p.d);
  // Row (a): unrelated market / no effect on this market or user balance/shares
  if (reason === "storage" && newSig === p.sig) {
    return true;
  }
  const msgEl = $("#dlg-live-msg"),
    prevEl = $("#dlg-preview"),
    actEl = dl.querySelector(".actions"),
    sendBtn = dl.querySelector('[data-a="send"]'),
    sendHadFocus = document.activeElement === sendBtn;

  const setInvalid = (text, allowRecalc) => {
    p.invalid = true;
    if (msgEl) {
      msgEl.className = "dlg-live-msg warn";
      msgEl.textContent = text;
    }
    if (actEl) {
      actEl.innerHTML = allowRecalc
        ? closeBtn(t("返回修改", "Back")) +
          `<button type="button" data-a="recalc">${I("refresh")}${t("重新試算", "Recalculate")}</button>` +
          `<button type="button" class="primary" data-a="send" disabled>${t("送出委託", "Submit order")}</button>`
        : closeBtn(t("返回", "Back"));
    }
    if (sendHadFocus && msgEl) msgEl.focus();
  };

  if (reason === "offline" || offline) {
    setInvalid(t("連線中斷，已暫停送單，恢復後請重新試算。", "Connection lost. Submitting paused; recalculate after reconnecting."), false);
    return true;
  }
  if (pendingHold && pendingHold.i === p.i) {
    setInvalid(
      t("此市場有一筆送單待查確認，已暫停送出以防重複下單。", "An order is awaiting confirmation on this market. Submit is disabled to prevent duplicates."),
      false,
    );
    return true;
  }
  if (!canTrade(gm)) {
    setInvalid(
      t(`市場狀態已變更為「${label(gm.code)}」，目前不可下單。`, `Market is now ${label(gm.code)}. Ordering is closed.`),
      false,
    );
    return true;
  }
  if (reason === "expired" || Date.now() >= p.until) {
    setInvalid(t("試算已過期，請重新試算後再送出。", "This estimate expired. Recalculate before submitting."), true);
    return true;
  }
  const blocked = ruleError(s, p.i, u, p.d, p.sell, p);
  if (blocked) {
    setInvalid(blocked, false);
    return true;
  }
  if (reason === "online" || reason === "visibility") {
    setInvalid(
      reason === "online"
        ? t("已重新連線，市場與餘額可能已變動，請先重新試算。", "Back online. Market or balance may have changed; recalculate before submitting.")
        : t("切回視窗後市場可能已變動，請先重新試算。", "Market may have updated while away. Recalculate before submitting."),
      true,
    );
    return true;
  }
  if (m.source.revision !== p.rev) {
    setInvalid(t("市場規則或版本已更新，請重新試算。", "Market revision updated. Please recalculate."), true);
    return true;
  }
  // S1 (P0-07): Once p.invalid is true, ONLY clicking recalc may clear it or re-enable submit.
  if (p.invalid) {
    p.sig = newSig;
    if (sendBtn) sendBtn.disabled = true;
    return true;
  }
  try {
    const z = structuredClone(s);
    const r = order(z, p.i, u, p.d, p.sell, p.p, p.q, p.ioc, p.amt);
    if (!audit(z)) throw Error("audit");
    const sim = { r, move: z.cash[u] - s.cash[u] };
    // Quick / IOC order with zero fill at original cap is invalidated (Row c)
    if ((p.mode === "quick" || p.ioc) && r.q === 0) {
      const latest = p.sell ? bid(m, p.d) : ask(m, p.d);
      const capDiff = latest
        ? t(`（原界價 ${p.p}% → 最新 ${latest}%）`, ` (was ${p.p}% → now ${latest}%)`)
        : "";
      setInvalid(
        t(`報價已超出原保護價，暫無可成交份數${capDiff}，請重新試算。`, `Price moved beyond original cap${capDiff}. Recalculate to proceed.`),
        !!latest,
      );
      return true;
    }
    // Row (b): still valid — update estimate in place, keep original cap/qty/budget & submit enabled!
    p.sig = newSig;
    p.invalid = false;
    if (prevEl) prevEl.innerHTML = previewRows(p, sim, false, p.mode);
    if (msgEl) {
      msgEl.className = "dlg-live-msg info";
      msgEl.textContent = t("報價已更新，原設定條件仍有效，試算已同步更新。", "Book updated. Your original terms still hold; estimate refreshed.");
    }
    if (sendBtn) sendBtn.disabled = offline;
    return true;
  } catch (e) {
    setInvalid(
      e.message === "balance"
        ? t("錢包餘額或可售份數已不足，請重新試算。", "Wallet balance or shares are no longer sufficient. Recalculate.")
        : t("市場條件已變動，請重新試算。", "Market conditions changed. Please recalculate."),
      true,
    );
    return true;
  }
}
function act(a) {
  const [k, x, y, z] = a.split(":"),
    j = +x,
    m = s.ms[j];
  let restoreHomeScroll = null,
    isNavAction = false,
    scrollTicketMsg = false;
  if (k === "jump") {
    $("#cat-" + x)?.scrollIntoView({ block: "start", behavior: "smooth" });
    return;
  } else if (k === "fold") {
    mini = !mini;
    renderKeep({ keepScroll: true, focusAct: "fold" });
    return;
  } else if (k === "menu") {
    menuOpen = x !== "close" && !DESK.matches;
    renderKeep({ keepScroll: true, skipFocus: true });
    $(menuOpen ? ".r-close" : ".s-menu")?.focus({ preventScroll: true });
    return;
  } else if (k === "pmback") {
    // Fixed hierarchy, so it also works when a question or list was opened by URL.
    if (inSheet()) {
      if (sheetPushed) return history.back();
      sheet = false;
      scrollTo(0, 0);
    } else if (page === "trade" || (page === "my" && myFrom === "home")) {
      go("home", { restoreHome: !!homeState });
      restoreHomeScroll = homeState?.scrollY ?? 0;
    } else if (page === "my" && myFrom !== "lobby") {
      go(myFrom);
    } else {
      go("lobby");
      restoreHomeScroll = lobbyY;
    }
    isNavAction = true;
  } else if (k === "nav") {
    if ($("dialog").open && $("dialog").dataset.kind === "modal") $("dialog").close();
    const returningHome = x === "home" && page === "trade" && homeState;
    go(x, { restoreHome: !!returningHome });
    if (returningHome) restoreHomeScroll = homeState.scrollY;
    isNavAction = true;
  } else if (k === "sn") {
    if ($("dialog").open && $("dialog").dataset.kind === "modal") $("dialog").close();
    if (x === "home") {
      go("lobby");
      isNavAction = true;
    } else if (x === "market") {
      go("home");
      isNavAction = true;
    } else if (x === "wallet") {
      go("wallet");
      isNavAction = true;
    } else if (x === "account") {
      go("account");
      isNavAction = true;
    } else
      return show(t("此原型只示範預測市場，其他入口沿用站台原頁。", "This prototype covers the Prediction Market only; other entries use existing site pages."));
  } else if (k === "betcat") {
    betCat = x === "games" ? "games" : "pm";
  } else if (k === "adv") {
    advOpen = !advOpen;
  } else if (k === "sample") {
    const q = new URLSearchParams({ ...(sampleOn ? {} : { state: "my-all" }), site, user: "beta", lang, view: "my" });
    location.assign("?" + q);
    return;
  } else if (k === "theme") {
    pref.theme = isLight() ? "dark" : "light";
    savePref();
    renderKeep({ keepScroll: true, focusAct: "theme" });
    return;
  } else if (k === "demo") {
    demoOpen = x === "close" ? false : !demoOpen;
    renderKeep({ keepScroll: true, focusElId: demoOpen ? "user" : "demo-fab" });
    if (demoOpen && !$("#user")) $("#demo-panel")?.focus();
    return;
  } else if (k === "cat") (cat = x || ""), (sub = ""), (layout = null);
  else if (k === "sub") (sub = x || ""), (layout = null);
  else if (k === "status") {
    status = x;
    favOnly = false;
    layout = null;
  } else if (k === "fav") {
    if (guest) return loginPrompt(t("登入後才能收藏題目。", "Log in to keep favorites."));
    favOnly = !favOnly;
    layout = null;
  } else if (k === "clear") {
    cat = sub = query = rawQuery = "";
    favOnly = false;
    status = "open";
    sort = "smart";
    layout = null;
  } else if (k === "retryLoad") {
    s = read();
    loadState = "ready";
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
    saveCurrentNavState();
    sheetPushed = page === "trade" && z === "t";
    sheet = z === "t";
    pick(j, +y, false, true);
    navPushNext = true;
    isNavAction = true;
    scrollTo(0, 0);
  } else if (k === "exit") {
    saveCurrentNavState();
    mode = "quick";
    sheetPushed = page === "trade";
    sheet = true;
    pick(j, +y, true);
    navPushNext = true;
    isNavAction = true;
    scrollTo(0, 0);
  } else if (k === "buy" || k === "sell") {
    pick(i, d, k === "sell");
  } else if (k === "side") {
    // P1-08 & M5: YES <-> NO keeps qty & ioc, refreshes price only; repopulate default sell qty if switching from 0-share side
    d = j;
    result = null;
    ticketMsg = null;
    const cm = s.ms[i],
      q = sell ? bid(cm, d) : ask(cm, d);
    price = q ? String(q) : "";
    if (sell) {
      const fq = freeQ(cm, d);
      if (fq < 1) qty = "";
      else if (!qty || +qty < 1) qty = "1";
    }
  } else if (k === "mode") {
    mode = x;
    result = null;
    ticketMsg = null;
    if (x === "limit" && !price) {
      const q = sell ? bid(s.ms[i], d) : ask(s.ms[i], d);
      price = q ? String(q) : "";
    }
  } else if (k === "amt") {
    budget = x;
    budgetEdited = true;
    result = null;
    ticketMsg = null;
  } else if (k === "pct") {
    const f = freeQ(s.ms[i], d);
    const nq = pctQty(f, j);
    if (nq < 1) return;
    qty = String(nq);
    result = null;
    ticketMsg = null;
  } else if (k === "more") shown += 20;
  else if (k === "history") return history_();
  else if (k === "histmore") return history_(true);
  else if (k === "mytab") {
    if ($("dialog").open && $("dialog").dataset.kind === "modal") $("dialog").close();
    if (page !== "my") {
      saveCurrentNavState();
      navPushNext = true;
      myFrom = page;
      sheet = false;
    }
    page = "my";
    myTab = x;
    isNavAction = true;
    scrollTo(0, 0);
  } else if (k === "fq") {
    if ($("dialog").open && $("dialog").dataset.kind === "modal") $("dialog").close();
    if (page !== "my") {
      saveCurrentNavState();
      navPushNext = true;
      myFrom = page;
      sheet = false;
    }
    page = "my";
    myTab = "fills";
    fillQuery = /^\d+$/.test(x) ? oid(+x) : x;
    isNavAction = true;
    scrollTo(0, 0);
  } else if (k === "clearFq") {
    fillQuery = "";
  } else if (k === "walletM") {
    if ($("dialog").open && $("dialog").dataset.kind === "modal") $("dialog").close();
    if (page !== "wallet") {
      saveCurrentNavState();
      navPushNext = true;
    }
    walletMarket = j;
    page = "wallet";
    isNavAction = true;
    scrollTo(0, 0);
  } else if (k === "clearWalletM") {
    walletMarket = null;
  } else if (k === "val") {
    pref.val = x;
    savePref();
  } else if (k === "login") {
    menuOpen = false;
    $("dialog").open && $("dialog").dataset.kind === "modal" && $("dialog").close();
    login();
  } else if (k === "deposit")
    return show(t("充值沿用站台錢包頁，原型未串接。", "Deposits use the site wallet page; not connected in this prototype."));
  else if (k === "checkHold") {
    s = read();
    if (pendingHold) {
      const h = pendingHold,
        ref = String(h.ref || ""),
        cm = s.ms[h.i],
        foundOrder = ref
          ? cm.orders.find((o) => o.u === u && (o.clientRef === ref || o.ref === ref || oid(o.n) === ref))
          : null,
        foundFill = ref
          ? cm.fills.find((f) => (f.taker === u || f.maker === u) && (f.clientRef === ref || f.ref === ref || fillRefId(f, u) === ref))
          : null;
      if (foundOrder || foundFill) {
        pendingHold = null;
        ticketMsg = {
          i: h.i,
          kind: "info",
          text: t(`查單完成：參考單 #${h.ref} 已確認寫入，請於我的交易查看。`, `Lookup complete: #${h.ref} is confirmed. Check My trades.`),
        };
      } else {
        pendingHold = { ...h, status: "timeout" };
        ticketMsg = {
          i: h.i,
          kind: "err",
          text: t(`參考單 #${h.ref} 尚未回傳結果，防重複送出鎖定中。`, `Reference #${h.ref} has no response yet; re-submit stays locked.`),
        };
      }
    }
  } else if (k === "guide") {
    demoOpen = false;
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
    if (pendingHold && pendingHold.i === i) return;
    const pl = plan();
    if (pl.err) return preview();
    const sim = simulate(pl);
    pending = {
      ...pl,
      i,
      d,
      sell,
      mode,
      rev: s.ms[i].source.revision,
      sig: marketSig(s, i, u, d),
      until: Date.now() + QUOTE_MS,
      invalid: false,
    };
    modal(renderConfirmModal(pending, sim));
    return quoteClock();
  } else if (k === "recalc") {
    s = read();
    if (!pending) return;
    const oldP = pending.p;
    const pl = plan();
    const dl = $("dialog");
    if (pl.err) {
      const msgEl = $("#dlg-live-msg");
      if (msgEl) {
        msgEl.className = "dlg-live-msg warn";
        msgEl.textContent = pl.err.replace(/<[^>]+>/g, "");
      }
      return;
    }
    try {
      const sim = simulate(pl);
      pending = {
        ...pl,
        i,
        d,
        sell,
        mode,
        rev: s.ms[i].source.revision,
        sig: marketSig(s, i, u, d),
        until: Date.now() + QUOTE_MS,
        invalid: false,
      };
      quoteClock();
      const prevEl = $("#dlg-preview"),
        actEl = dl.querySelector(".actions"),
        msgEl = $("#dlg-live-msg");
      if (prevEl) prevEl.innerHTML = previewRows(pending, sim, false, pending.mode);
      if (actEl) {
        actEl.innerHTML =
          closeBtn(t("返回修改", "Back")) +
          `<button type="button" class="primary" data-a="send" ${offline || (!sim.r.q && !sim.r.left) ? "disabled" : ""}>${t("送出委託", "Submit order")}</button>`;
      }
      if (msgEl) {
        msgEl.className = "dlg-live-msg info";
        const capNote =
          oldP !== pending.p
            ? t(`（界價 ${oldP}% → ${pending.p}%）`, ` (cap ${oldP}% → ${pending.p}%)`)
            : "";
        msgEl.textContent = t(`已按最新報價重新試算${capNote}，請再次確認後送出。`, `Recalculated with latest book${capNote}. Review and tap submit.`);
      }
    } catch (e) {
      const msgEl = $("#dlg-live-msg");
      if (msgEl) {
        msgEl.className = "dlg-live-msg warn";
        msgEl.textContent =
          e.message === "balance"
            ? t("錢包餘額或可售份數不足。", "Insufficient balance or shares.")
            : t("輸入不符合交易規則。", "Order violates trading rules.");
      }
    }
    return;
  } else if (k === "cancel") {
    // P0-05: confirmation dialog before single-order cancel
    const o = m.orders.find((o) => o.n === +y && o.u === u);
    if (!o) {
      s = read();
      show(t("這筆委託已成交或已撤銷，清單已更新。", "That order already filled or was canceled. The list is updated."));
      renderKeep({ keepScroll: true });
      return;
    }
    return modal(
      dlg(
        t("確認撤銷委託", "Confirm cancel order"),
        `<p class="dlg-sub"${pLang()}>${title(j)}</p>
        ${row(t("委託單號", "Order"), `#${oid(o.n)} · ${o.sell ? t("賣出", "Sell") : t("買入", "Buy")} ${side(o.d)}`)}
        ${row(t("限價與剩餘", "Limit & remaining"), `${quote(o.p, o)} · ${o.q} ${sh()}`)}
        ${row(o.sell ? t("預計解除鎖定", "Shares unlocked") : t("預計退回錢包", "Refund to wallet"), o.sell ? `${o.q} ${sh()}` : coin(money(orderCharge(o))), "strong")}
        ${offline ? `<p class="err">${I("wifi")}${t("連線中斷，暫時無法撤單。", "Offline. Canceling is paused.")}</p>` : ""}
        <p class="fine">${t("撤銷後無法恢復原排隊順序，已成交部分不受影響。", "Queue priority cannot be restored after canceling. Filled shares are unaffected.")}</p>`,
        closeBtn(t("保留原單", "Keep order")) +
          `<button type="button" class="primary" data-a="doCancel:${j}:${o.n}" ${offline ? "disabled" : ""}>${t("確認撤銷", "Confirm cancel")}</button>`,
      ),
    );
  } else if (k === "edit") {
    // P0-06: confirmation dialog before cancelling live order to edit
    const o = m.orders.find((o) => o.n === +y && o.u === u);
    if (!o) {
      const filled = orderFilledQty(m, +y, u);
      if (filled > 0) {
        return modal(
          dlg(
            t("原單已全部成交", "Order already filled"),
            `<p class="dlg-sub"${pLang()}>${title(j)}</p><p>${t(`原單 #${oid(+y)} 已全部成交（共 ${filled} 份），無法修改或重掛。`, `Order #${oid(+y)} is already fully filled (${filled} sh) and cannot be edited or re-listed.`)}</p>`,
            closeBtn(t("關閉", "Close")) + `<button type="button" class="primary" data-a="fq:${+y}">${t("看成交", "View fills")}</button>`,
          ),
        );
      }
      s = read();
      show(t("這筆委託已撤銷，清單已更新。", "That order was already canceled. The list is updated."));
      renderKeep({ keepScroll: true });
      return;
    }
    const relText = o.sell
      ? t(`解除鎖定 ${o.q} 份`, `unlock ${o.q} sh`)
      : t(`退回 ${coin(money(orderCharge(o)))}`, `refund ${coin(money(orderCharge(o)))}`);
    return modal(
      dlg(
        t("確認修改委託", "Confirm edit order"),
        `<p class="dlg-sub"${pLang()}>${title(j)}</p>
        <p>${t(`修改會先撤銷 #${oid(o.n)}（剩 ${o.q} 份，${relText}），重新送出後會重新排隊。`, `Editing cancels #${oid(o.n)} (${o.q} sh left, ${relText}) first. Re-submitting resets queue priority.`)}</p>
        ${offline ? `<p class="err">${I("wifi")}${t("連線中斷，暫時無法撤單修改。", "Offline. Editing is paused.")}</p>` : ""}
        <p class="fine">${t("若原單在撤銷前剛好成交，將不自動重掛。", "If the order fills before cancellation completes, no replacement order is prefilled.")}</p>`,
        closeBtn(t("保留原單", "Keep order")) +
          `<button type="button" class="primary" data-a="doEdit:${j}:${o.n}:${o.q}" ${offline ? "disabled" : ""}>${t("撤銷並修改", "Cancel & edit")}</button>`,
      ),
    );
  } else if (k === "cancelAll") {
    const os = m.orders.filter((o) => o.u === u),
      rel = os.filter((o) => !o.sell).reduce((a, o) => a + orderCharge(o), 0),
      lock = os.filter((o) => o.sell).reduce((a, o) => a + o.q, 0);
    return modal(
      dlg(
        t("撤銷本題全部委託", "Cancel all orders here"),
        `<p class="dlg-sub"${pLang()}>${title(j)}</p>${row(t("範圍", "Scope"), t(`${os.length} 筆未成交委託`, `${os.length} open orders`))}${row(t("預計退回錢包", "Refund to wallet"), coin(money(rel)))}${row(t("預計解除鎖定", "Shares unlocked"), `${lock} ${sh()}`)}${offline ? `<p class="err">${I("wifi")}${t("連線中斷，暫時無法撤單。", "Offline. Canceling is paused.")}</p>` : ""}<p class="fine">${t("已成交部分不受影響，送出後逐筆回報。", "Filled parts are unaffected; results report per order.")}</p>`,
        closeBtn(t("保留原單", "Keep orders")) + `<button type="button" class="primary" data-a="doCancelAll:${j}" ${offline ? "disabled" : ""}>${t("確認撤銷", "Cancel orders")}</button>`,
      ),
    );
  } else if (k === "back") {
    $("dialog").close();
    return;
  } else if (k === "reset") {
    // P2-13: styled <dialog> instead of native window.confirm()
    return modal(
      dlg(
        t("重設本站示範", "Reset site demo"),
        `<p>${t("將清除本站的合成委託、成交、持倉與篩選狀態，恢復初始示範資料。", "This clears local synthetic orders, fills, positions and filters for this site.")}</p>`,
        closeBtn(t("取消", "Cancel")) + `<button type="button" class="primary" data-a="doReset">${t("確認重設", "Reset demo")}</button>`,
      ),
    );
  } else if (k === "doReset") {
    if (sampleOn) return location.reload(); // the sample is rebuilt on every load
    s = keepIndex(loadCatalog(initial(site)));
    localStorage.setItem(key(), JSON.stringify(s));
    cat = sub = query = rawQuery = "";
    favOnly = false;
    status = "open";
    sort = "smart";
    advOpen = false;
    layout = null;
    homeState = null;
    result = null;
    ticketMsg = null;
    pending = null;
    pendingHold = null;
    pendingCancel = null;
    budgetEdited = false;
    budget = defaultBudget();
    if (page !== "lobby") page = "home";
    demoOpen = false;
    if ($("dialog").open) $("dialog").close();
    show(t("已重設本站示範資料", "Site demo reset"));
  } else {
    // State-changing actions: re-read latest storage, validate, and apply safely.
    let msg = t("已更新", "Updated"),
      report = null,
      editRaceModal = null;
    msg = commit(() => {
      const cm = s.ms[j];
      if (k === "send") {
        if (pendingHold && pendingHold.i === i) throw Error("hold");
        const p = pending;
        if (!p || p.invalid || p.i !== i || p.d !== d || p.sell !== sell) throw Error("stale");
        const gm = gateOf(s.ms[i]);
        if (!canTrade(gm)) throw Error("gate");
        if (Date.now() >= p.until) throw Error("quote");
        const blocked = ruleError(s, i, u, d, sell, p);
        if (blocked) throw Object.assign(Error("rule"), { text: blocked });
        if (p.rev != null && s.ms[i].source.revision !== p.rev) throw Error("stale");
        const r = order(s, i, u, d, sell, p.p, p.q, p.ioc, p.amt);
        result = { i, r, q: p.q, left: r.left, sl: sell, p: p.p };
        ticketMsg = null;
        pending = null;
        scrollTicketMsg = true;
        return r.q === p.q
          ? t(`已全部成交 ${r.q} 份`, `Filled ${r.q} shares`)
          : r.q
            ? t(`已成交 ${r.q} 份，其餘${r.left ? "掛單中" : "已撤銷"}`, `Filled ${r.q}; the rest is ${r.left ? "resting" : "canceled"}`)
            : r.left
              ? t("已掛單，等待本站會員成交", "Order placed and resting")
              : t("未成交，委託已撤銷", "Not filled; order canceled");
      }
      if (k === "doCancel" || k === "doEdit") {
        const orderN = +y;
        const expectedQ = Number(a.split(":")[3]);
        const o = cm.orders.find((o) => o.n === orderN && o.u === u);
        if (o && o.cancelState === "unknown") {
          pendingCancel = { mid: j, n: o.n };
          throw Error("cancel_unknown");
        }
        if (!o) {
          if (k === "doEdit") {
            const filled = orderFilledQty(cm, orderN, u);
            if (filled > 0) {
              editRaceModal = {
                h: t("原單已全部成交", "Order already filled"),
                body: `<p class="dlg-sub"${pLang()}>${title(j)}</p><p>${t(`原單 #${oid(orderN)} 已全部成交（共 ${filled} 份），無法修改或重掛。`, `Order #${oid(orderN)} is already fully filled (${filled} sh) and cannot be edited or re-listed.`)}</p>`,
                actions: closeBtn(t("關閉", "Close")) + `<button type="button" class="primary" data-a="fq:${orderN}">${t("看成交", "View fills")}</button>`,
              };
              return t(`原單 #${oid(orderN)} 已全部成交`, `Order #${oid(orderN)} already filled`);
            }
          }
          throw Error("gone");
        }
        const filledBefore = orderFilledQty(cm, o.n, u);
        cancelOrders(s, cm, (v) => v === o, "user");
        if (k === "doEdit") {
          const gm = gateOf(cm);
          if (canTrade(gm)) {
            sheet = true;
            sheetPushed = false;
            pick(j, o.d, o.sell);
            mode = "limit";
            price = String(o.p);
            qty = String(o.q);
            const partlyFilled = filledBefore > 0 || (Number.isFinite(expectedQ) && o.q < expectedQ);
            const infoMsg = partlyFilled
              ? t(
                  `原單 #${oid(o.n)} 已先成交 ${filledBefore || expectedQ - o.q} 份，已撤銷剩餘 ${o.q} 份並帶入剩餘數量，請核對後重新送出。`,
                  `Order #${oid(o.n)} partly filled (${filledBefore || expectedQ - o.q} sh). Remaining ${o.q} sh canceled and prefilled; review before submitting.`,
                )
              : t(
                  `原單 #${oid(o.n)} 已撤銷，請核對新條件後重新送出。`,
                  `Order #${oid(o.n)} canceled. Review terms and re-submit.`,
                );
            ticketMsg = { i: j, kind: "info", text: infoMsg };
            scrollTicketMsg = true;
            navPushNext = true;
            isNavAction = true;
            return infoMsg;
          }
          return t(`原單 #${oid(o.n)} 已撤銷（市場目前不可重掛）。`, `Order #${oid(o.n)} canceled (market cannot accept new orders).`);
        }
        return o.sell
          ? t(`已撤銷 #${oid(o.n)}，解除鎖定 ${o.q} 份`, `Canceled #${oid(o.n)}; ${o.q} shares unlocked`)
          : t(`已撤銷 #${oid(o.n)}，退回 ${coin(money(orderCharge(o)))}`, `Canceled #${oid(o.n)}; ${coin(money(orderCharge(o)))} refunded`);
      }
      if (k === "doCancelAll") {
        const os = cm.orders.filter((o) => o.u === u);
        cancelOrders(s, cm, (o) => o.u === u, "user");
        report = os.map((o) =>
          row(`#${oid(o.n)} ${o.sell ? t("賣出", "Sell") : t("買入", "Buy")} ${side(o.d)}`, `${I("check")}${t("已撤銷", "Canceled")} · ${o.sell ? `${o.q} ${sh()}` : coin(money(orderCharge(o)))}`),
        );
        return t(`已撤銷 ${os.length} 筆委託`, `${os.length} orders canceled`);
      }
      throw Error("unknown");
    });
    if (editRaceModal) {
      renderKeep({ keepScroll: true });
      modal(dlg(editRaceModal.h, editRaceModal.body, editRaceModal.actions));
      return;
    }
    if (report) {
      renderKeep({ keepScroll: true });
      modal(
        dlg(
          t("撤銷結果", "Cancel results"),
          `<p class="dlg-notice" role="status">${I("check")}${esc(msg)}</p>${report.join("")}`,
          closeBtn(t("關閉", "Close")),
        ),
      );
      return;
    }
    if ($("dialog").open && $("dialog").dataset.kind === "modal") $("dialog").close();
    if (k !== "send" && k !== "doEdit") show(msg);
  }
  renderKeep({
    keepScroll: !isNavAction,
    scrollY: restoreHomeScroll,
    pushUrl: navPushNext,
  });
  if (k === "doCancel" && (!document.activeElement || document.activeElement === document.body)) {
    ($('.mybody [data-a^="cancel:"]') || $('[data-a="mytab:orders"]') || $("#mytabs button"))?.focus({ preventScroll: true });
  }
  navPushNext = false;
  if (scrollTicketMsg) {
    $("#ticket-msg")?.scrollIntoView({ block: "nearest", behavior: "auto" });
  }
}
function loginPrompt(msg) {
  modal(
    dlg(
      t("需要登入", "Log in required"),
      `<p>${msg}</p><p class="fine">${t("登入後回到這一題並保留輸入條件，不會自動送單。", "After logging in you return to this question with your inputs kept. Nothing is submitted for you.")}</p>`,
      closeBtn() + `<button type="button" class="primary" data-a="login">${I("login")}${t("登入（合成）", "Log in (synthetic)")}</button>`,
    ),
  );
}
function safe(a) {
  try {
    act(a);
  } catch (e) {
    const isCancelAction = a.startsWith("doCancel") || a.startsWith("cancel") || a.startsWith("doEdit");
    const errText =
      e.message === "offline"
        ? isCancelAction
          ? t("連線中斷，暫時無法撤單。", "Offline. Canceling is paused.")
          : t("連線中斷，送單已暫停。輸入已保留。", "Offline. Submitting is paused; your input is kept.")
        : e.message === "rule"
          ? e.text
        : e.message === "quote"
          ? t("試算已過期，請重新預覽後再送出。", "The estimate expired. Review the order again before submitting.")
        : e.message === "hold"
          ? t("此市場有待查確認的委託，請先查單後再送出。", "An order is awaiting confirmation on this market. Check status first.")
        : e.message === "cancel_unknown"
          ? t("撤單狀態待查，已暫時鎖定該筆操作，請勿重複送出。", "Cancel status unknown. Actions on this order are paused until confirmed.")
          : e.message === "gate"
            ? t("市場狀態已變更，目前不允許此操作。", "Market state changed; this action is no longer allowed.")
            : e.message === "gone"
              ? t("這筆委託已成交或已撤銷，清單已更新。", "That order already filled or was canceled. The list is updated.")
              : e.message === "balance"
                ? t("餘額或可售份數不足，請重新核對。", "Not enough balance or shares. Please check again.")
                : t("市場或餘額有變動，請重新核對後再送出。", "The market or your balance changed. Check again before submitting.");
    if ($("dialog").open && $("dialog").dataset.kind === "modal") $("dialog").close();
    s = read();
    pending = null;
    if (page === "trade" && (a === "send" || a === "review")) {
      ticketMsg = { i, kind: "err", text: errText };
      renderKeep({ keepScroll: true });
      $("#ticket-msg")?.scrollIntoView({ block: "nearest", behavior: "auto" });
      return;
    }
    renderKeep({ keepScroll: true });
    show(errText);
  }
}

// ---------- render & history ----------
function navState() {
  return {
    page,
    i,
    d,
    sell,
    myTab,
    walletMarket,
    homeScrollY: homeState?.scrollY ?? 0,
    lobbyY,
    sheet,
    sheetPushed,
    myFrom,
    draft:
      page === "trade"
        ? { mode, price, qty, ioc, budget, budgetEdited }
        : null,
  };
}
function syncUrl(push = false) {
  const p = new URLSearchParams(location.search);
  p.set("site", site);
  p.set("user", guest ? "guest" : u ? "beta" : "alpha");
  p.set("lang", lang);
  if (page === "trade") {
    p.set("m", i);
    p.set("side", side(d));
    if (sheet) p.set("ticket", "1");
    else p.delete("ticket");
    p.delete("view");
  } else {
    p.delete("m");
    p.delete("side");
    p.delete("ticket");
    if (page === "lobby") p.delete("view");
    else p.set("view", page === "home" ? "market" : page);
  }
  const urlStr = "?" + p;
  if (push) history.pushState(navState(), "", urlStr);
  else history.replaceState(navState(), "", urlStr);
}
function render(pushUrl = false) {
  document.documentElement.lang = lang;
  const onSite = inSite();
  document.documentElement.classList.toggle("light", isLight() && !onSite); // the live site is dark only
  document.documentElement.classList.toggle("site", onSite);
  document.documentElement.classList.toggle("menu-open", menuOpen);
  document.documentElement.classList.toggle("rail-min", mini);
  document.documentElement.classList.toggle("has-buybar", page === "trade" && !inSheet() && canTrade(gateOf(s.ms[i])));
  document.title = (page === "lobby" ? "NGSS" : t("預測市場", "Prediction Market")) + " · " + site;
  const view =
    page === "trade"
      ? trade()
      : page === "my"
        ? my()
        : page === "wallet"
          ? wallet()
          : page === "account"
            ? account()
            : page === "lobby"
              ? lobby()
              : home();
  $("#app").innerHTML =
    siteRail(siteCtx()) +
    (onSite ? siteTop(siteCtx()) : pmBar()) +
    `<main class="main"><div class="main-in">${offline ? `<div class="offline" role="alert">${I("wifi")}${t("連線中斷。輸入已保留，送單暫停；恢復後會重新核對市場、餘額與報價。", "You are offline. Input is kept and submitting is paused; market, balance and prices are checked again on reconnect.")}</div>` : ""}<div class="view">${view}</div>${footer()}</div></main>` +
    (onSite ? siteBottom(siteCtx()) : "") +
    demoFab() +
    demo();
  preview();
  spot();
  syncUrl(pushUrl);
}
// P0-01 / P0-02 / P0-03: single state-preserving render helper used across all update paths.
function renderKeep(opts = {}) {
  const dl = $("dialog"),
    modalOpen = !!(dl?.open && dl.dataset.kind === "modal"),
    active = document.activeElement,
    focusId = opts.focusElId || (active && active.id ? active.id : null),
    focusAct = opts.focusAct || (!focusId ? active?.closest?.("[data-a]")?.dataset?.a || null : null),
    ss = active?.selectionStart,
    se = active?.selectionEnd,
    y = opts.scrollY != null ? opts.scrollY : window.scrollY,
    // keep both opened and closed sections: some (full rules) start open
    details = [...document.querySelectorAll("#app details[data-k]")].map((x) => [x.dataset.k, x.open]),
    catScroll = $(".cat-row")?.scrollLeft ?? 0,
    subScroll = $(".chips.sub")?.scrollLeft ?? 0,
    tabs2Scroll = $(".tabs2")?.scrollLeft ?? 0,
    ticketEl = $(".ticket-body") || $(".d-ticket"),
    ticketScroll = ticketEl ? ticketEl.scrollTop : 0;

  // S4: If #q is replaced while composing, reset composing so IME never gets stuck
  composing = false;
  render(!!opts.pushUrl);

  for (const [dk, isOpen] of details) {
    document.querySelector(`#app details[data-k="${CSS.escape(dk)}"]`)?.toggleAttribute("open", isOpen);
  }
  const catEl = $(".cat-row");
  if (catEl && catScroll) catEl.scrollLeft = catScroll;
  const subEl = $(".chips.sub");
  if (subEl && subScroll) subEl.scrollLeft = subScroll;
  const t2El = $(".tabs2");
  if (t2El && tabs2Scroll) t2El.scrollLeft = tabs2Scroll;
  const newTicketEl = $(".ticket-body") || $(".d-ticket");
  if (newTicketEl && ticketScroll && opts.keepScroll !== false) newTicketEl.scrollTop = ticketScroll;

  if (opts.scrollY != null) {
    window.scrollTo(0, opts.scrollY);
  } else if (opts.keepScroll !== false) {
    window.scrollTo(0, y);
  }

  if (!modalOpen && !opts.skipFocus) {
    const target =
      (focusId && document.getElementById(focusId)) ||
      (focusAct && document.querySelector(`#app [data-a="${CSS.escape(focusAct)}"]`));
    if (target && !target.disabled) {
      target.focus({ preventScroll: true });
      if (focusId && ss != null) {
        try {
          target.setSelectionRange(ss, se);
        } catch {}
      }
    }
  }
}

document.addEventListener(
  "toggle",
  (e) => {
    if (e.target?.matches?.("details.pv-more")) {
      pvDetailsOpen = e.target.open;
    }
  },
  true,
);
document.addEventListener("compositionstart", (e) => {
  if (e.target?.id === "q") composing = true;
});
document.addEventListener("compositionend", (e) => {
  if (e.target?.id === "q") {
    composing = false;
    clearTimeout(searchTimer);
    rawQuery = e.target.value;
    query = rawQuery.trim();
    layout = null;
    const list = $("#list");
    if (list) list.innerHTML = listHTML();
  }
});
document.onclick = (e) => {
  const el = e.target.closest("[data-a]");
  if (el && !el.disabled) return safe(el.dataset.a);
  if (demoOpen && !e.target.closest(".demo-wrap") && !e.target.closest("#demo-fab")) {
    demoOpen = false;
    renderKeep({ keepScroll: true });
  }
};
document.oninput = (e) => {
  const id = e.target.id;
  if (["amt", "qty", "price", "ioc"].includes(id)) {
    if (id === "amt") {
      budget = e.target.value;
      budgetEdited = true;
    }
    if (id === "qty") qty = e.target.value;
    if (id === "price") price = e.target.value;
    if (id === "ioc") ioc = e.target.checked;
    // Clear previous inline result/error on next edit (P1-11)
    if (result || ticketMsg) {
      result = null;
      ticketMsg = null;
      const tm = $("#ticket-msg");
      if (tm) tm.innerHTML = "";
    }
    // Sync quick/pct aria-pressed without full re-render
    if (id === "amt") {
      for (const b of document.querySelectorAll('.quick button[data-a^="amt:"]')) {
        b.setAttribute("aria-pressed", String(+budget === Number(b.dataset.a.slice(4))));
      }
    } else if (id === "qty" && sell && mode === "quick") {
      const fq = freeQ(s.ms[i], d);
      for (const b of document.querySelectorAll('.quick button[data-a^="pct:"]')) {
        const pct = Number(b.dataset.a.slice(4));
        const tq = pctQty(fq, pct);
        b.setAttribute("aria-pressed", String(tq >= 1 && Number(qty) === tq));
      }
    }
    preview();
  } else if (id === "q") {
    // P1-16, P2-05, S4: always keep rawQuery synced; IME guard + 180ms debounce
    rawQuery = e.target.value;
    if (e.isComposing || composing) return;
    clearTimeout(searchTimer);
    const val = rawQuery.trim();
    searchTimer = setTimeout(() => {
      query = val;
      layout = null;
      const list = $("#list");
      if (list) list.innerHTML = listHTML();
    }, 180);
  } else if (id === "fq") {
    fillQuery = e.target.value;
    const fills = $("#fills");
    if (fills) fills.innerHTML = fillsHTML();
    const wrap = e.target.closest(".search-inline");
    if (wrap) {
      const existing = wrap.querySelector('[data-a="clearFq"]');
      if (fillQuery.trim() && !existing) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "clear-inline";
        btn.dataset.a = "clearFq";
        btn.textContent = t("清除", "Clear");
        wrap.appendChild(btn);
      } else if (!fillQuery.trim() && existing) {
        existing.remove();
      }
    }
  } else if (id === "acct-fq") {
    acctQuery = e.target.value;
    const ab = $("#acct-bets");
    if (ab) ab.innerHTML = accountBetsHTML();
  }
};
document.onchange = (e) => {
  const a = e.target,
    v = a.value;
  if (a.id === "site") {
    site = siteId(v);
    s = read();
    if (page !== "lobby") page = "home";
    cat = sub = query = rawQuery = "";
    favOnly = false;
    status = "open";
    layout = null;
    homeState = null;
    result = ticketMsg = pending = null;
    budgetEdited = false;
    budget = defaultBudget();
  } else if (a.id === "user") {
    guest = v === "guest";
    if (!guest) u = +v;
    favOnly = false;
    layout = null;
    result = ticketMsg = pending = null;
    if (page === "trade") {
      if (!budgetEdited && mode === "quick" && !sell) budget = defaultBudget();
    } else {
      budgetEdited = false;
      budget = defaultBudget();
    }
  } else if (["lang", "rail-lang"].includes(a.id)) lang = LANGS.includes(v) ? v : "zh-TW";
  else if (a.id === "ordtype") return safe("mode:" + v);
  else if (a.id === "sort") {
    sort = v;
    layout = null;
  } else if (a.id === "status") {
    if (!v) return;
    status = v;
    favOnly = false;
    layout = null;
  } else return;
  renderKeep({ keepScroll: true, focusElId: a.id });
};
document.addEventListener("keydown", (e) => {
  if (e.target?.id === "q") {
    if (e.key === "Enter" && !e.isComposing && !composing) {
      clearTimeout(searchTimer);
      rawQuery = e.target.value;
      query = rawQuery.trim();
      layout = null;
      const list = $("#list");
      if (list) list.innerHTML = listHTML();
      return;
    }
    if (e.key === "Escape" && e.target.value) {
      e.preventDefault();
      e.stopPropagation();
      clearTimeout(searchTimer);
      e.target.value = "";
      rawQuery = "";
      query = "";
      layout = null;
      const list = $("#list");
      if (list) list.innerHTML = listHTML();
      return;
    }
  }
  if (e.key === "Escape") {
    if (menuOpen && !$("dialog").open) safe("menu:close");
    else if (guide >= 0) safe("guide:close");
    else if (demoOpen) {
      e.preventDefault();
      safe("demo:close");
    }
    return;
  }
  if (e.key === "Tab" && (demoOpen || (menuOpen && !$("dialog").open))) {
    const wrap = $(menuOpen ? ".rail" : ".demo-wrap");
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
  pending = null;
  if (dl.dataset.kind === "coach") {
    guide = -1;
    spot();
  } else if (opener) {
    const byId = document.getElementById(opener);
    const byAct = !byId ? document.querySelector(`[data-a="${CSS.escape(opener)}"]`) : null;
    const fallback = !byId && !byAct
      ? document.querySelector('.mybody [data-a^="cancel:"]') ||
        document.querySelector('[data-a="mytab:orders"]') ||
        document.querySelector('#app main button:not(:disabled)')
      : null;
    (byId || byAct || fallback)?.focus({ preventScroll: true });
    opener = null;
  }
});
DESK.addEventListener("change", () => page === "trade" && renderKeep({ keepScroll: true }));
window.addEventListener("popstate", (e) => {
  if (dl.open) dl.close();
  demoOpen = menuOpen = false;
  guide = -1;
  const st = e.state;
  const up = new URLSearchParams(location.search);
  const nextPage =
    st?.page || pageOf(up);
  sheet = st ? !!st.sheet : up.has("ticket");
  sheetPushed = !!st?.sheetPushed;
  if (st?.myFrom) myFrom = st.myFrom;
  if (nextPage === "trade") {
    const nextI = st?.i ?? Math.min(Math.max(Math.trunc(Number(up.get("m"))) || 0, 0), C.length - 1);
    const nextD = st?.d ?? (up.get("side") === "NO" ? 1 : 0);
    const nextSell = !!st?.sell;
    // S5 (P0-04): restore per-market draft if saved in history state; never carry another market's limit price
    if (st && st.page === "trade" && st.i === nextI && st.draft) {
      i = nextI;
      d = nextD;
      sell = nextSell;
      page = "trade";
      mode = st.draft.mode;
      price = st.draft.price;
      qty = st.draft.qty;
      ioc = st.draft.ioc;
      budget = st.draft.budget;
      budgetEdited = st.draft.budgetEdited;
      result = null;
      ticketMsg = null;
    } else {
      pick(nextI, nextD, nextSell, true);
    }
    renderKeep({ keepScroll: false, scrollY: 0 });
  } else if (nextPage === "my") {
    page = "my";
    if (st?.myTab) myTab = st.myTab;
    renderKeep({ keepScroll: false, scrollY: 0 });
  } else if (nextPage === "wallet") {
    page = "wallet";
    walletMarket = st?.walletMarket ?? null;
    renderKeep({ keepScroll: false, scrollY: 0 });
  } else if (nextPage === "account") {
    page = "account";
    renderKeep({ keepScroll: false, scrollY: 0 });
  } else if (nextPage === "lobby") {
    page = "lobby";
    lobbyY = st?.lobbyY ?? lobbyY;
    renderKeep({ keepScroll: false, scrollY: lobbyY });
  } else {
    page = "home";
    if (homeState) {
      shown = homeState.shown;
      layout = homeState.layout ? [...homeState.layout] : null;
    }
    const targetY = homeState?.scrollY ?? st?.homeScrollY ?? 0;
    renderKeep({ keepScroll: false, scrollY: targetY });
    requestAnimationFrame(() => window.scrollTo(0, targetY));
  }
});
window.addEventListener("storage", (e) => {
  if (e.key === PK) {
    try {
      Object.assign(pref, JSON.parse(e.newValue) || {});
    } catch {}
    renderKeep({ keepScroll: true });
    return;
  }
  if (e.key !== key()) return;
  refresh("storage");
});
// In-place live refresh using renderKeep() + 3-row confirm modal matrix (P0-01, P0-07).
function refresh(reason = "storage") {
  s = read();
  pruneOrphanScopeFilters();
  const hasModalConfirm = dl.open && dl.dataset.kind === "modal" && pending;
  if (hasModalConfirm) {
    updateOpenConfirmModal(reason);
    renderKeep({ keepScroll: true, skipFocus: true });
    return;
  }
  pending = null;
  // S4: Avoid destroying #q mid-IME composition on background storage updates
  if (reason === "storage" && page === "home" && composing && document.activeElement?.id === "q") {
    const list = $("#list");
    if (list) list.innerHTML = listHTML();
    return;
  }
  renderKeep({ keepScroll: true });
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refresh("visibility");
});
addEventListener("offline", () => {
  offline = true;
  if (dl.open && dl.dataset.kind === "modal" && pending) {
    updateOpenConfirmModal("offline");
    renderKeep({ keepScroll: true, skipFocus: true });
    return;
  }
  renderKeep({ keepScroll: true });
});
addEventListener("online", () => {
  offline = false;
  s = read();
  if (dl.open && dl.dataset.kind === "modal" && pending) {
    updateOpenConfirmModal("online");
    renderKeep({ keepScroll: true, skipFocus: true });
    return;
  }
  renderKeep({ keepScroll: true });
  show(t("已重新連線。市場與餘額已更新，請重新確認試算。", "Back online. Market and balance refreshed; review your order again."));
});

// Expose minimal test/integration hooks for loading/error & PENDING_HOLD states (P1-05, P1-12).
window.__pm5SetLoadState = (st) => {
  loadState = st === "loading" || st === "error" ? st : "ready";
  renderKeep({ keepScroll: true });
};
window.__pm5PendingHold = (info) => {
  pendingHold = info || null;
  if (dl.open && dl.dataset.kind === "modal" && pending && pendingHold && pendingHold.i === pending.i) {
    updateOpenConfirmModal("hold");
    renderKeep({ keepScroll: true, skipFocus: true });
    return;
  }
  renderKeep({ keepScroll: true });
};
window.__pm5PendingCancel = (info) => {
  pendingCancel = info || null;
  renderKeep({ keepScroll: true });
};

// S6 (P0-04): Manual scroll restoration so browser Back lands at saved scrollY.
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
// P0-09: initialize budget via defaultBudget() on boot (including ?m= deep links).
budget = defaultBudget();
// A deep link opens the ticket exactly like a card tap: no seller means a limit order.
if (page === "trade") pick(i, d, false, true);
render(false);
if (!pref.guided && params.has("guide")) {
  guide = 0;
  showGuide();
}
if (mapId) import("./pm5-map.js").then((x) => x.run(mapId, key(), site));
