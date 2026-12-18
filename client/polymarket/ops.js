import { report, bindReport, clearReport } from "./reports.js";
import { post } from "./pm5-book.js";
import {
  catalog as C,
  U,
  block,
  initial,
  available,
  free,
  publish,
  closed,
  advance,
  settle,
  audit,
} from "./pm5-book.js";

/* =========================================================================
 * PM-V5 Tenant Backoffice (ADMIN ONLY)
 * Shared state key: pm5.3-{site} (A / B), synced via localStorage storage event.
 * Uses pm5-book.js unchanged. No tenant inventory / market-making supply UI.
 * Synthetic prototype — no external provider, wallet, or network calls.
 * ========================================================================= */

const $ = (sel) => document.querySelector(sel);
const params = new URLSearchParams(location.search);

const MEMBERS = [
  { id: 0, code: "M-1001", name: "會員甲", masked: "M-1***1", note: "合成會員" },
  { id: 1, code: "M-1002", name: "會員乙", masked: "M-1***2", note: "合成會員" },
  { id: 2, code: "M-1003", name: "會員丙", masked: "M-1***3", note: "合成對手" },
];

const OPERATORS = [
  { id: "op_a", name: "張專員", role: "營運提交人" },
  { id: "op_b", name: "陳經理", role: "覆核主管" },
];

const WALKTHROUGH = [
  {
    title: "1 / 5　站點隔離與合成環境",
    page: "events",
    text: "右下角「演示工具」收著覆核角色、明暗主題、異常模擬和重設。站點由網址 ?site= 決定，資料存在本機，與玩家端即時同步。首期只做同站會員互撮，不設租戶庫存。",
  },
  {
    title: "2 / 5　來源題庫選題與發布預覽",
    page: "tree",
    text: "左側選取分類樹，勾選合格場次後點「預覽發布」。缺截止時間、重複選項或特殊事件會標示原因並禁選；支援立即與站點時間排程發布。",
  },
  {
    title: "3 / 5　已選事件監控、同步與補開獎",
    page: "events",
    text: "異常與待辦場次自動置頂。可從右下角演示工具推進截止或模擬漏接，再實測「同步三方數據」（只核對不派付）、「補開獎」、「補派」與 D1 只轉讓下架。",
  },
  {
    title: "4 / 5　雙人覆核與營運風控設定",
    page: "reviews",
    text: "08A 正式作廢與 08B 派付後改判須由不同人員提交與覆核，提交本人無法核准。到「營運與風控設定」可調整費率、快捷金額、D3 即時降限與佣金／洗碼開關。",
  },
  {
    title: "5 / 5　注單明細與財務雙向查核",
    page: "bets",
    text: "「注單明細」列出與玩家端共用的逐筆成交（D4）並可追單立案；「財務報表」核對帳平狀態、手續費、履約款、06.6 分潤試算與全站對帳差異。",
  },
];

// ---- Helpers ----
const esc = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const sideLabel = (d) => (d === 0 ? "YES" : d === 1 ? "NO" : "作廢");
const cash = (micro) => +(micro / U).toFixed(6);
const cashFixed = (micro) => (micro / U).toFixed(2);
const px = (cents) => (cents / 100).toFixed(2);
const key = (st = site) => "pm5.3-" + st;

function fmt(ts, tz = s.zone) {
  if (!ts) return "—";
  const d = typeof ts === "number" ? new Date(ts) : new Date(ts);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZoneName: "shortOffset",
  }).format(d);
}

function fmtShort(ts, tz = s.zone) {
  if (!ts) return "—";
  const d = typeof ts === "number" ? new Date(ts) : new Date(ts);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: tz,
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
}

function defaultOps(baseState) {
  const markets = {};
  for (const m of baseState.ms) {
    markets[m.id] = {
      mode: "normal", // normal | transfer_only | paused | conflict | retro_close
      pauseReason: "",
      pauseSeverity: "tech", // tech | major
      tradeCloseOverride: null,
      officialEndOverride: null,
      version: 1,
      ruleSnapshot: {
        feeModel: "curve",
        feeK: 0.04,
        feeR: 0.02,
        faceValue: 1,
        publishedAt: baseState.now,
      },
      lastSyncSummary: m.sync ? "最近同步無異動" : "尚未手動同步",
      pendingSyncChange: null, // null | "copy" | "extend" | "rule_change"
      payoutStates: {}, // { [u]: "paid" | "failed" | "unknown" }
      draftV2: null,
      retroCloseInfo: null,
      corrections: [],
    };
  }
  return {
    cfg: {
      feeModel: "curve",
      feeK: 0.04,
      feeR: 0.02,
      faceValue: 1,
      quickAmounts: [10, 50, 100, 200],
      limits: {
        maxOrderAmount: 500,
        maxOrderShares: 1000,
        maxPosition: 2000,
        maxOpenBuy: 1000,
        maxOpenOrders: 20,
        dailyBuyLimit: 2000,
      },
      marketLimits: {},
      toggles: {
        affiliate: false,
        validBet: false,
        validBetCoef: "",
        rebate: false,
        rebateCoef: "",
      },
      revShareRate: 0.15,
      jumpAlertMode: "B",
      resumeMode: "B",
      reserveBalance: 500,
      reserveFloor: 200,
    },
    markets,
    schedules: [],
    reviews: [],
    tickets: [],
    auditLog: [],
  };
}

function hydrate(raw) {
  const base = raw || initial(site);
  const def = defaultOps(base);
  if (!base.ops) {
    base.ops = def;
  } else {
    base.ops.cfg = {
      ...def.cfg,
      ...(base.ops.cfg || {}),
      limits: { ...def.cfg.limits, ...(base.ops.cfg?.limits || {}) },
      toggles: { ...def.cfg.toggles, ...(base.ops.cfg?.toggles || {}) },
      marketLimits: { ...(base.ops.cfg?.marketLimits || {}) },
    };
    base.ops.markets = base.ops.markets || {};
    for (const m of base.ms) {
      base.ops.markets[m.id] = {
        ...def.markets[m.id],
        ...(base.ops.markets[m.id] || {}),
      };
    }
    base.ops.schedules = Array.isArray(base.ops.schedules) ? base.ops.schedules : [];
    base.ops.reviews = Array.isArray(base.ops.reviews) ? base.ops.reviews : [];
    base.ops.tickets = Array.isArray(base.ops.tickets) ? base.ops.tickets : [];
    base.ops.auditLog = Array.isArray(base.ops.auditLog) ? base.ops.auditLog : [];
  }
  return base;
}

// ---- App UI State ----
let site = params.get("site") === "B" ? "B" : "A";
let lastRaw = localStorage.getItem(key());
let s = hydrate(lastRaw ? JSON.parse(lastRaw) : null);

let page = "events"; // events | tree | reviews | settings | log | help | bets | finance
let actorId = "op_a";
let walkthroughOpen = false;
let fabOpen = false;
let walkthroughStep = 0;
let toastTimer = null;

// Filters & Selections
const ui = {
  evTab: "all", // all | anomaly | open | transfer | paused | pending | settled
  evSearch: "",
  evCat: "",
  evSort: "anomaly", // anomaly | close | volume | pot
  evChecked: new Set(),

  treeNode: "ALL", // ALL | g:體育 | s:體育/足球 | e:體育/足球/港灣盃決賽
  treeSearch: "",
  treeStatus: "all", // all | eligible | active | blocked
  treePagingComplete: true,
  planned: new Set(),
  publishMode: "now", // now | schedule
  scheduleAt: "2027-01-01T20:30",

  reviewTab: "queue", // queue | void | correct | tickets
  reviewMarketId: 0,
  correctWinner: 0,
  reviewReason: "",

  betTab: "fills", // fills | orders
  betSearch: "",
  betMember: "all",
  betMarket: "all",
  betSide: "all",
  betMasked: true,

  finTab: "markets", // markets | ledger | crosscheck
  finMember: "all",

  logCat: "all",
  logSearch: "",

  calcPrice: 60,
  calcQty: 100,
  draftFeeModel: null,
  selectedMarketLimitId: 0,
};

// Apply saved theme
if (localStorage.getItem("pm5.3-theme") === "light") {
  document.documentElement.classList.add("light");
}

function currentActor() {
  return OPERATORS.find((o) => o.id === actorId) || OPERATORS[0];
}

function getStatusEl() {
  return $("output[role=status]") || $("output");
}

function show(msg) {
  const el = getStatusEl();
  if (!el) return;
  clearTimeout(toastTimer);
  el.textContent = msg;
  toastTimer = setTimeout(() => {
    if (el.textContent === msg) el.textContent = "";
  }, 5200);
}

function reloadFromStorage() {
  lastRaw = localStorage.getItem(key());
  s = hydrate(lastRaw ? JSON.parse(lastRaw) : null);
  ui.evChecked.clear();
  ui.planned.clear();
}

function commit(mutator, toastMsg, logInfo = null) {
  const latestRaw = localStorage.getItem(key());
  if (latestRaw !== lastRaw) {
    reloadFromStorage();
    closeDialog();
    render();
    show("偵測到本站資料已在其他分頁更新，已載入最新狀態，請核對後再操作。");
    return false;
  }
  const clone = structuredClone(s);
  try {
    const extraMsg = mutator(clone);
    for (const m of clone.ms) {
      const mode=clone.ops.markets[m.id].mode;
      m.transferOnly=mode==="transfer_only";
      m.paused=!["normal","transfer_only"].includes(mode);
    }
    if (!audit(clone)) {
      throw new Error("帳本不變式檢查未通過（總額或可用餘額異常），已中止寫入。");
    }
    const finalMsg = typeof extraMsg === "string" && extraMsg ? extraMsg : toastMsg;
    const actor = currentActor();
    if (logInfo || finalMsg) {
      const cat = logInfo?.cat || "系統";
      const target = logInfo?.target || `站點 ${site}`;
      const detail = logInfo?.detail || finalMsg;
      clone.ops.auditLog.unshift({
        time: clone.now,
        actor: actor.name,
        role: actor.role,
        cat,
        target,
        detail,
      });
      clone.log.unshift(`${fmt(clone.now, clone.zone)} · [${actor.name}] ${detail}`);
    }
    const serialized = JSON.stringify(clone);
    localStorage.setItem(key(), serialized);
    lastRaw = serialized;
    s = clone;
    if (finalMsg) show(finalMsg);
    render();
    return true;
  } catch (err) {
    show(err?.message || "操作未完成，請確認場次狀態與餘額。");
    return false;
  }
}

// ---- Market Status & Metrics Derivation ----
function getMeta(m) {
  return s.ops.markets[m.id];
}

function marketCloseTs(m) {
  const meta = getMeta(m);
  if (meta?.tradeCloseOverride) return Date.parse(meta.tradeCloseOverride);
  return C[m.id].endDate ? Date.parse(C[m.id].endDate) : NaN;
}

function marketOfficialEndTs(m) {
  const meta = getMeta(m);
  if (meta?.officialEndOverride) return Date.parse(meta.officialEndOverride);
  return C[m.id].endDate ? Date.parse(C[m.id].endDate) : NaN;
}

function isClosedEffective(m) {
  return closed(s, m) || (Number.isFinite(marketCloseTs(m)) && s.now >= marketCloseTs(m));
}

function hasFailedPayout(m) {
  const ps = getMeta(m)?.payoutStates || {};
  return Object.values(ps).some((st) => st === "failed" || st === "unknown");
}

function marketStatus(m) {
  const meta = getMeta(m);
  if (m.paid?.void) {
    return { code: "voided", label: "已作廢結算", cls: "purple", anomaly: false, priority: 6 };
  }
  if (m.paid) {
    if (hasFailedPayout(m)) {
      return { code: "payout_issue", label: "派付待補查", cls: "danger", anomaly: true, priority: 0 };
    }
    if (meta.corrections.length) {
      return { code: "corrected", label: `已更正 v${meta.corrections.length + 1}`, cls: "purple", anomaly: false, priority: 5 };
    }
    return { code: "settled", label: `已結算 · ${sideLabel(m.paid.d)}`, cls: "good", anomaly: false, priority: 7 };
  }
  if (meta.mode === "conflict") {
    return { code: "conflict", label: "結果衝突隔離", cls: "danger", anomaly: true, priority: 0 };
  }
  if (meta.mode === "retro_close") {
    return { code: "retro_close", label: "追溯提前截止待查", cls: "danger", anomaly: true, priority: 1 };
  }
  if (isClosedEffective(m)) {
    return { code: "pending", label: "待補開獎", cls: "warn", anomaly: true, priority: 1 };
  }
  if (meta.mode === "paused") {
    return { code: "paused", label: "異常停盤", cls: "danger", anomaly: true, priority: 2 };
  }
  if (meta.mode === "transfer_only") {
    return { code: "transfer", label: "只轉讓（已停開倉）", cls: "warn", anomaly: true, priority: 3 };
  }
  return { code: "open", label: "交易中", cls: "good", anomaly: false, priority: 4 };
}

function marketVolumeShares(m) {
  return m.fills.reduce((sum, f) => sum + f.q, 0);
}

function marketVolumeMicro(m) {
  return m.fills.reduce((sum, f) => sum + f.q * f.p * 10000, 0);
}

function marketFeesMicro(m) {
  return m.fills.reduce((sum, f) => sum + f.f, 0);
}

function totalPositions(m) {
  return m.pos.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1]], [0, 0]);
}

function countPendingTodos() {
  const marketAnomalies = s.ms.filter((m) => m.on && marketStatus(m).anomaly).length;
  const pendingReviews = s.ops.reviews.filter((r) => r.status === "pending").length;
  return { marketAnomalies, pendingReviews, total: marketAnomalies + pendingReviews };
}

function buildFillRows() {
  // D4: Each member fill side listed individually, linked to fillId & original order seq.
  const rows = [];
  for (const m of s.ms) {
    const meta = getMeta(m);
    const c = C[m.id];
    m.fills.forEach((f, idx) => {
      const fillId = f.ref;
      // Taker side
      if (f.taker < 3) {
        const principal = f.q * f.p * 10000;
        rows.push({
          fillId,
          orderId: `${site}-O${f.seq}`,
          seq: f.seq,
          marketId: m.id,
          marketTitle: c.title,
          event: c.event,
          version: meta.version,
          u: f.taker,
          side: f.d,
          sell: f.sell,
          role: "Taker",
          p: f.p,
          q: f.q,
          principal,
          fee: f.f,
          netCash: f.sell ? principal - f.f : -(principal + f.f),
          time: f.time,
          status: m.paid ? (m.paid.void ? "市場已作廢" : "市場已結算") : isClosedEffective(m) ? "待開獎" : "已成交",
          suspect: meta.retroCloseInfo?.suspectFillSeqs?.includes(f.seq) || false,
        });
      }
      // Maker side
      if (f.maker < 3) {
        const makerPrice = f.d === f.makerSide ? f.p : 100 - f.p;
        const principal = f.q * makerPrice * 10000;
        rows.push({
          fillId,
          orderId: `${site}-O${f.makerOrder}`,
          seq: f.seq,
          marketId: m.id,
          marketTitle: c.title,
          event: c.event,
          version: meta.version,
          u: f.maker,
          side: f.makerSide,
          sell: f.makerSell,
          role: "Maker",
          p: makerPrice,
          q: f.q,
          principal,
          fee: 0,
          netCash: f.makerSell ? principal : -principal,
          time: f.time,
          status: m.paid ? (m.paid.void ? "市場已作廢" : "市場已結算") : isClosedEffective(m) ? "待開獎" : "已成交",
          suspect: meta.retroCloseInfo?.suspectFillSeqs?.includes(f.seq) || false,
        });
      }
    });
  }
  return rows.sort((a, b) => b.time - a.time || b.seq - a.seq);
}

function buildLedgerRows() {
  const rows = [];
  for (const m of s.ms) {
    const c = C[m.id];
    // Open order reserves (not actual revenue/expense)
    for (const o of m.orders) {
      if (o.u >= 3) continue;
      if (!o.sell) {
        rows.push({
          time: s.now,
          u: o.u,
          marketId: m.id,
          marketTitle: c.title,
          type: "買單保留（未扣款）",
          kind: "reserve",
          amount: -(o.p * 10000 * o.q),
          ref: `${site}-O${o.n}`,
        });
      }
    }
    // Fills
    for (const f of m.fills) {
      if (f.taker < 3) {
        const principal = f.q * f.p * 10000;
        rows.push({
          time: f.time,
          u: f.taker,
          marketId: m.id,
          marketTitle: c.title,
          type: f.sell ? "轉售賣出（Taker）" : "買入成交（Taker）",
          kind: "trade",
          amount: f.sell ? principal : -principal,
          ref: `${site}-O${f.seq}`,
        });
        if (f.f > 0) {
          rows.push({
            time: f.time,
            u: f.taker,
            marketId: m.id,
            marketTitle: c.title,
            type: "吃單手續費",
            kind: "fee",
            amount: -f.f,
            ref: `${site}-O${f.seq}`,
          });
        }
      }
      if (f.maker < 3) {
        const mp = f.d === f.makerSide ? f.p : 100 - f.p;
        const principal = f.q * mp * 10000;
        rows.push({
          time: f.time,
          u: f.maker,
          marketId: m.id,
          marketTitle: c.title,
          type: f.makerSell ? "掛單賣出（Maker）" : "掛單買入（Maker）",
          kind: "trade",
          amount: f.makerSell ? principal : -principal,
          ref: `${site}-O${f.makerOrder}`,
        });
      }
    }
    // Merges
    if (m.merged) {
      m.merged.forEach((mq, u) => {
        if (u < 3 && mq > 0) {
          rows.push({
            time: s.now,
            u,
            marketId: m.id,
            marketTitle: c.title,
            type: "完整持倉合併（無費）",
            kind: "merge",
            amount: mq * U,
            ref: `${site}-M${m.id}-MERGE`,
          });
        }
      });
    }
    // Settlement & Void
    if (m.paid) {
      m.paid.amounts.forEach((amt, u) => {
        if (u < 3 && amt > 0) {
          rows.push({
            time: m.paid.at || s.now,
            u,
            marketId: m.id,
            marketTitle: c.title,
            type: m.paid.void ? "作廢結算（50% 面值）" : `結算派付（${sideLabel(m.paid.d)}）`,
            kind: "payout",
            amount: amt,
            ref: `${site}-M${m.id}-PAY-${u}`,
          });
        }
      });
      if (m.paid.feeRefunds) {
        m.paid.feeRefunds.forEach((rf, u) => {
          if (u < 3 && rf > 0) {
            rows.push({
              time: m.paid.at || s.now,
              u,
              marketId: m.id,
              marketTitle: c.title,
              type: "作廢退還原手續費",
              kind: "refund",
              amount: rf,
              ref: `${site}-M${m.id}-RF-${u}`,
            });
          }
        });
      }
    }
  }
  return rows.sort((a, b) => b.time - a.time);
}

// ---- Dialog Helpers ----
function openDialog(title, bodyHtml, footHtml) {
  const dlg = $("dialog");
  if (!dlg) return;
  dlg.innerHTML = `
    <div class="dlg-head">
      <h2>${title}</h2>
      <button class="btn sm" data-a="dlg-close" aria-label="關閉">✕</button>
    </div>
    <div class="dlg-body">${bodyHtml}</div>
    <div class="dlg-foot">${footHtml || `<button class="btn" data-a="dlg-close">關閉</button>`}</div>
  `;
  if (!dlg.open) dlg.showModal();
}

function closeDialog() {
  const dlg = $("dialog");
  if (dlg?.open) dlg.close();
}

// ---- Shell & Navigation ----
function pageMeta() {
  const map = {
    events: ["預測市場", "已選事件"],
    tree: ["預測市場", "來源題庫"],
    reviews: ["預測市場", "覆核與異常"],
    settings: ["預測市場", "營運與風控設定"],
    log: ["預測市場", "操作紀錄"],
    help: ["預測市場", "操作說明"],
    betsSite: ["遊戲管理","投注記錄"],
    ledgerSite: ["財務管理","帳變記錄"],
    gamesSite: ["報表統計","遊戲統計"],
    dailySite: ["報表統計","營運統計"],
    bets: ["預測市場", "預測市場注單明細"],
    finance: ["預測市場", "預測市場財務與對帳"],
  };
  return map[page] || ["預測市場", "已選事件"];
}

function renderSidebar() {
  const todos = countPendingTodos();
  const navBtn = (id, label, badge = 0, badgeWarn = false) =>
    `<button class="menu-link ${page === id ? "selected" : ""}" data-a="nav:${id}">
      <span>${label}</span>
      ${badge ? `<span class="menu-badge ${badgeWarn ? "warn" : ""}">${badge}</span>` : ""}
    </button>`;

  return `
    <aside class="platform-menu" aria-label="租戶後台主選單">
      <div class="menu-brand">
        <span class="brand-mark">PM</span>
        <div>
          NGSS3 租戶後台
          <small>預測市場模組</small>
        </div>
      </div>
      <nav class="menu-nav">
        <details class="menu-group" open>
          <summary>
            <span class="menu-group-title">預測市場</span>
            ${todos.total ? `<span class="menu-badge">${todos.total}</span>` : ""}
          </summary>
          <div class="menu-children">
            ${navBtn("events", "已選事件", todos.marketAnomalies, true)}
            ${navBtn("tree", "來源題庫", ui.planned.size, false)}
            ${navBtn("reviews", "覆核與異常", todos.pendingReviews, false)}
            ${navBtn("settings", "營運與風控設定")}
            ${navBtn("bets","注單明細")}
            ${navBtn("finance","財務與對帳")}
            ${navBtn("log","操作紀錄")}
            ${navBtn("help","操作說明")}
          </div>
        </details>
        <details class="menu-group" open><summary>遊戲管理</summary><div class="menu-children">${navBtn("betsSite","投注記錄")}</div></details>
        <details class="menu-group" open><summary>財務管理</summary><div class="menu-children">${navBtn("ledgerSite","帳變記錄")}</div></details>
        <details class="menu-group" open><summary>報表統計</summary><div class="menu-children">${navBtn("gamesSite","遊戲統計")}${navBtn("dailySite","營運統計")}</div></details>
      </nav>
    </aside>
  `;
}

const visited=new Map();
function renderTopHeader() {
  const [groupLabel, pageLabel] = pageMeta();
  visited.set(page,pageLabel);
  return `
    <header class="platform-header">
      <div class="header-left">
        <div class="breadcrumb">
          <span>${groupLabel}</span>
          <span>/</span>
          <strong>${pageLabel}</strong>
        </div>
      </div>
    </header>
    <nav class="visited" aria-label="已開頁籤">${[...visited].map(([id,label])=>`<button data-a="nav:${id}" class="${id===page?'active':''}">${label}</button>`).join("")}</nav>
  `;
}

function renderDemoFab() {
  const onMarkets = s.ms.filter((m) => m.on);
  const hasOpen = onMarkets.some((m) => !isClosedEffective(m));
  const canConflict = onMarkets.some((m) => isClosedEffective(m) && !m.paid);
  const canFail = onMarkets.some((m) => m.paid && !hasFailedPayout(m));
  const isLight = document.documentElement.classList.contains("light");
  const sim = (a, label, on, cls = "") =>
    `<button class="btn sm ${cls}" data-a="${a}" ${on ? "" : "disabled"}>${label}</button>`;
  return `
    <div class="demo-fab">
      ${fabOpen ? `
      <section class="demo-panel" id="demo-panel" role="dialog" aria-modal="false" aria-labelledby="demo-panel-title">
        <header class="demo-panel-head">
          <div>
            <strong id="demo-panel-title">演示工具</strong>
            <small>本機合成資料，未接正式供應商、錢包與權限</small>
          </div>
          <button class="icon-btn" data-a="fab" aria-label="收合演示工具">✕</button>
        </header>
        <div class="demo-panel-body">
          <label class="demo-field">
            <span>覆核演練角色</span>
            <select id="actor" class="header-select" title="切換操作人員以驗證 08A／08B 雙人覆核">
              ${OPERATORS.map((o) => `<option value="${o.id}" ${actorId === o.id ? "selected" : ""}>${o.name}（${o.role}）</option>`).join("")}
            </select>
          </label>
          <div class="demo-group">
            <span class="demo-group-title">截止與異常模擬</span>
            <div class="demo-grid">
              ${sim("sim-time", "截止並接收正式結果", hasOpen, "primary")}
              ${sim("sim-miss", "截止並模擬漏接結果", hasOpen, "warn")}
              ${sim("sim-rule-change", "模擬三方題意異動", hasOpen)}
              ${sim("sim-retro-close", "模擬追溯提前截止（D2）", onMarkets.length > 0)}
              ${sim("sim-conflict", "模擬結果衝突隔離", canConflict)}
              ${sim("sim-payout-fail", "模擬派付部分失敗（S02）", canFail)}
            </div>
          </div>
          <div class="demo-group">
            <span class="demo-group-title">頁面</span>
            <div class="demo-row">
              <button class="btn sm ${walkthroughOpen ? "active" : ""}" data-a="walk-toggle">${walkthroughOpen ? "收合操作導覽" : "操作導覽"}</button>
              <button class="btn sm" data-a="theme-toggle">${isLight ? "切換深色" : "切換淺色"}</button>
              <button class="btn sm danger" data-a="reset">重設本站</button>
            </div>
            <div class="demo-row">
              <a class="demo-link" target="_blank" href="../../client/polymarket/self.html?site=${site}">玩家端 ↗</a>
              <a class="demo-link" target="_blank" href="../../client/polymarket/team.html">團隊手冊 ↗</a>
            </div>
          </div>
        </div>
      </section>` : ""}
      <button class="demo-fab-btn ${fabOpen ? "open" : ""}" data-a="fab" aria-expanded="${fabOpen}" aria-controls="demo-panel" aria-label="${fabOpen ? "收合演示工具" : "展開演示工具"}">
        <span aria-hidden="true">${fabOpen ? "✕" : "⚙"}</span><b>演示</b>
      </button>
    </div>
  `;
}

function renderWalkthroughBar() {
  if (!walkthroughOpen) return "";
  const step = WALKTHROUGH[walkthroughStep];
  return `
    <section class="walkthrough-bar" aria-label="互動操作導覽">
      <div class="walkthrough-top">
        <div class="walkthrough-steps">
          ${WALKTHROUGH.map(
            (w, idx) =>
              `<button class="step-chip ${idx === walkthroughStep ? "current" : ""}" data-a="walk-go:${idx}">步驟 ${idx + 1}</button>`,
          ).join("")}
        </div>
        <button class="btn sm" data-a="walk-toggle">收合導覽</button>
      </div>
      <div class="walkthrough-body">
        <div class="walkthrough-copy">
          <strong>${step.title}</strong>
          <p>${step.text}</p>
        </div>
        <div class="page-actions">
          <button class="btn sm" data-a="nav:${step.page}">前往對應頁面</button>
          <button class="btn sm" data-a="walk-prev" ${walkthroughStep === 0 ? "disabled" : ""}>上一步</button>
          <button class="btn sm primary" data-a="walk-next">
            ${walkthroughStep === WALKTHROUGH.length - 1 ? "完成導覽" : "下一步"}
          </button>
        </div>
      </div>
    </section>
  `;
}

// ---- PAGE 1: 已選事件 (Selected Events) ----
function renderEventsPage() {
  const onMarkets = s.ms.filter((m) => m.on);
  const counts = {
    all: onMarkets.length,
    anomaly: onMarkets.filter((m) => marketStatus(m).anomaly).length,
    open: onMarkets.filter((m) => marketStatus(m).code === "open").length,
    transfer: onMarkets.filter((m) => marketStatus(m).code === "transfer").length,
    paused: onMarkets.filter((m) => ["paused", "conflict", "retro_close"].includes(marketStatus(m).code)).length,
    pending: onMarkets.filter((m) => ["pending", "payout_issue"].includes(marketStatus(m).code)).length,
    settled: onMarkets.filter((m) => ["settled", "voided", "corrected"].includes(marketStatus(m).code)).length,
  };

  const filtered = onMarkets
    .filter((m) => {
      const st = marketStatus(m);
      if (ui.evTab === "anomaly" && !st.anomaly) return false;
      if (ui.evTab === "open" && st.code !== "open") return false;
      if (ui.evTab === "transfer" && st.code !== "transfer") return false;
      if (ui.evTab === "paused" && !["paused", "conflict", "retro_close"].includes(st.code)) return false;
      if (ui.evTab === "pending" && !["pending", "payout_issue"].includes(st.code)) return false;
      if (ui.evTab === "settled" && !["settled", "voided", "corrected"].includes(st.code)) return false;
      const c = C[m.id];
      if (ui.evCat && c.group !== ui.evCat) return false;
      if (ui.evSearch) {
        const hay = `${c.group} ${c.sub} ${c.event} ${c.title} ${c.en} M${m.id}`.toLowerCase();
        if (!hay.includes(ui.evSearch.toLowerCase())) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const sa = marketStatus(a);
      const sb = marketStatus(b);
      if (ui.evSort === "anomaly" && sa.priority !== sb.priority) return sa.priority - sb.priority;
      if (ui.evSort === "volume") return marketVolumeShares(b) - marketVolumeShares(a);
      if (ui.evSort === "pot") return b.pot - a.pot;
      return marketCloseTs(a) - marketCloseTs(b);
    });

  // Group by event, pinning events with anomalies to top
  const groupsMap = new Map();
  for (const m of filtered) {
    const ev = C[m.id].event;
    if (!groupsMap.has(ev)) groupsMap.set(ev, []);
    groupsMap.get(ev).push(m);
  }
  const eventGroups = [...groupsMap.entries()].sort(([, aList], [, bList]) => {
    const pa = Math.min(...aList.map((m) => marketStatus(m).priority));
    const pb = Math.min(...bList.map((m) => marketStatus(m).priority));
    return pa - pb;
  });

  const totalPot = onMarkets.reduce((acc, m) => acc + m.pot, 0);
  const totalOpenOrders = onMarkets.reduce((acc, m) => acc + m.orders.length, 0);
  const hasOpenMarkets = onMarkets.some((m) => !isClosedEffective(m));
  const pendingSchedules = s.ops.schedules.filter((sc) => sc.status === "pending");

  const tabs = [
    ["all", "全部已選", counts.all],
    ["anomaly", "異常／待辦置頂", counts.anomaly],
    ["open", "交易中", counts.open],
    ["transfer", "只轉讓（D1）", counts.transfer],
    ["paused", "停盤／隔離", counts.paused],
    ["pending", "待補開獎／補派", counts.pending],
    ["settled", "已結算／作廢", counts.settled],
  ];

  const checkedCount = [...ui.evChecked].filter((id) => s.ms[id]?.on).length;

  return `
    <div class="page-head">
      <div>
        <h1>已選事件</h1>
        <p>本站獨立營運列表。異常場次置頂顯示；租戶不可修改價格、賠率或官方結果。</p>
      </div>
      <div class="page-actions">
        <button class="btn" data-a="batch-sync-preview" ${!checkedCount ? "disabled" : ""}>批量同步（${checkedCount}）</button>
        <button class="btn warn" data-a="batch-retry-preview" ${!checkedCount ? "disabled" : ""}>批量補開獎（${checkedCount}）</button>
        <button class="btn primary" data-a="nav:tree">＋ 新增場次</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card ${counts.anomaly ? "alert" : "good"}">
        <div class="kpi-label"><span>異常／待辦場次</span><span class="tag ${counts.anomaly ? "danger" : "good"}">${counts.anomaly ? "需處理" : "正常"}</span></div>
        <div class="kpi-val">${counts.anomaly}</div>
        <div class="kpi-sub">含待補開獎、停盤、衝突與補派異常</div>
      </div>
      <div class="kpi-card info">
        <div class="kpi-label"><span>交易中場次</span><span class="tag blue">同站互撮</span></div>
        <div class="kpi-val">${counts.open} / ${counts.all}</div>
        <div class="kpi-sub">掛單筆數 ${totalOpenOrders} 筆（無造市池）</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>鎖定履約款</span><span class="tag">非營收</span></div>
        <div class="kpi-val">${cashFixed(totalPot)} U</div>
        <div class="kpi-sub">會員互補開倉足額保留，結算或合併釋放</div>
      </div>
      <div class="kpi-card ${audit(s) ? "good" : "alert"}">
        <div class="kpi-label"><span>淨實收手續費</span><span class="tag ${audit(s) ? "good" : "danger"}">${audit(s) ? "帳平" : "待查"}</span></div>
        <div class="kpi-val">${cashFixed(s.fees)} U</div>
        <div class="kpi-sub">僅向吃單方（Taker）計費，掛單免費</div>
      </div>
    </div>

    ${
      pendingSchedules.length
        ? `<div class="callout info">
            <strong>待執行排程發布（${pendingSchedules.length} 筆）：</strong>
            ${pendingSchedules
              .map(
                (sc) =>
                  `<span>預定 ${esc(sc.runAt)} 發布 ${sc.marketIds.length} 場 <button class="btn sm" data-a="sched-run:${sc.id}">立即重驗執行</button> <button class="btn sm" data-a="sched-del:${sc.id}">取消</button></span>`,
              )
              .join("　")}
          </div>`
        : ""
    }

    <div class="panel">
      <div class="tabs" role="tablist">
        ${tabs
          .map(
            ([id, label, cnt]) =>
              `<button class="tab-btn ${ui.evTab === id ? "active" : ""}" data-a="ev-tab:${id}" role="tab" aria-selected="${ui.evTab === id}">
                ${label} <span class="tab-count">${cnt}</span>
              </button>`,
          )
          .join("")}
      </div>
      <div class="toolbar">
        <div class="toolbar-group">
          <input id="evSearch" type="search" placeholder="搜尋事件、題目或場次編號" value="${esc(ui.evSearch)}" style="width:230px">
          <select id="evCat" aria-label="篩選分類">
            <option value="">全部分類</option>
            ${[...new Set(C.map((x) => x.group))]
              .map((g) => `<option value="${g}" ${ui.evCat === g ? "selected" : ""}>${g}</option>`)
              .join("")}
          </select>
          <select id="evSort" aria-label="排序方式">
            <option value="anomaly" ${ui.evSort === "anomaly" ? "selected" : ""}>排序：異常置頂優先</option>
            <option value="close" ${ui.evSort === "close" ? "selected" : ""}>排序：交易截止近至遠</option>
            <option value="volume" ${ui.evSort === "volume" ? "selected" : ""}>排序：成交量高至低</option>
            <option value="pot" ${ui.evSort === "pot" ? "selected" : ""}>排序：履約款高至低</option>
          </select>
        </div>
        <div class="toolbar-group">
          <button class="btn sm" data-a="ev-sel-all">全選篩選結果</button>
          <button class="btn sm" data-a="ev-sel-clear" ${!checkedCount ? "disabled" : ""}>清除勾選</button>
        </div>
      </div>

      <div class="panel-body">
        ${
          eventGroups.length === 0
            ? `<div class="empty-box">目前篩選條件下無符合場次。可清除條件或前往「來源題庫」發布新場次。</div>`
            : eventGroups
                .map(([evName, list]) => {
                  const hasAnom = list.some((m) => marketStatus(m).anomaly);
                  return `
                    <details class="event-group ${hasAnom ? "has-anomaly" : ""}" open>
                      <summary>
                        <div class="event-group-left">
                          <strong>${esc(evName)}</strong>
                          <span class="tag">${esc(C[list[0].id].group)} / ${esc(C[list[0].id].sub)}</span>
                          <span class="text-muted">${list.length} 場</span>
                          ${hasAnom ? `<span class="tag danger">含待辦異常</span>` : ""}
                        </div>
                        <span class="text-muted num">事件履約合計 ${cashFixed(list.reduce((a, m) => a + m.pot, 0))} U</span>
                      </summary>
                      <div class="table-wrap">
                        <table class="el-table">
                          <thead>
                            <tr>
                              <th style="width:36px">選</th>
                              <th>場次題目／版本</th>
                              <th>狀態</th>
                              <th>交易截止 ／ 官方開獎</th>
                              <th>成交 ／ 掛單 ／ 履約</th>
                              <th>最近同步</th>
                              <th>營運與異常操作</th>
                            </tr>
                          </thead>
                          <tbody>
                            ${list.map((m) => renderMarketRow(m)).join("")}
                          </tbody>
                        </table>
                      </div>
                    </details>
                  `;
                })
                .join("")
        }
      </div>
    </div>

  `;
}

function renderMarketRow(m) {
  const c = C[m.id];
  const meta = getMeta(m);
  const st = marketStatus(m);
  const closedNow = isClosedEffective(m);
  const posSum = totalPositions(m);

  // Qualification rules for sync / retry resolution / retry payout / unlist / pause
  const canRetryRes = closedNow && !m.paid && meta.mode !== "conflict";
  const retryResTip = m.paid
    ? "已完成結算，不可重複補開獎"
    : meta.mode === "conflict"
      ? "結果衝突已隔離，請先在「覆核與異常」解除隔離"
      : !closedNow
        ? "尚未到達截止時間"
        : "重取官方正式結果（按選項 ID 對應）並派付";

  const needRetryPay = hasFailedPayout(m);
  const retryPayTip = !m.paid
    ? "尚未產生結算派付批次"
    : needRetryPay
      ? "對未成功或未知帳戶依原識別碼查補，已成功帳戶跳過"
      : "所有帳戶已確認入帳，無待補派項目";

  const canUnlistOrTransfer = !closedNow && !m.paid && meta.mode !== "transfer_only";
  const unlistLabel = m.pot > 0 ? "下架（轉只轉讓 D1）" : "一般下架";

  const canPause = !closedNow && !m.paid && meta.mode !== "paused";
  const canResume = !closedNow && !m.paid && (meta.mode === "paused" || meta.mode === "transfer_only");

  return `
    <tr class="${st.cls === "danger" ? "row-alert" : st.cls === "warn" ? "row-warn" : ""}">
      <td>
        <input type="checkbox" data-ev-check="${m.id}" ${ui.evChecked.has(m.id) ? "checked" : ""} aria-label="選取 ${esc(c.title)}">
      </td>
      <td class="wrap">
        <strong>${esc(c.title)}</strong>
        <span class="sub-text">M${m.id} · v${meta.version} · ${esc(c.en)}</span>
        <span class="sub-text">選項：${c.options.map((o) => `${o.outcome} #${o.id}`).join(" / ")}</span>
        ${meta.draftV2 ? `<span class="tag blue" style="margin-top:4px">已建 v2 改題草稿（與原倉隔離）</span>` : ""}
        ${meta.pendingSyncChange === "rule_change" ? `<span class="tag danger" style="margin-top:4px">偵測到待同步題意異動</span>` : ""}
      </td>
      <td class="nowrap">
        <span class="tag ${st.cls}">${st.label}</span>
        ${meta.pauseReason ? `<span class="sub-text">${esc(meta.pauseReason)}</span>` : ""}
        ${meta.retroCloseInfo ? `<span class="sub-text">隔離 ${meta.retroCloseInfo.suspectFillSeqs.length} 筆可疑成交</span>` : ""}
      </td>
      <td class="nowrap">
        <div>截止：${fmtShort(marketCloseTs(m))}</div>
        <span class="sub-text">開獎：${fmtShort(marketOfficialEndTs(m))}</span>
      </td>
      <td class="nowrap">
        <div>成交 ${marketVolumeShares(m)} 份（${m.fills.length} 筆）</div>
        <span class="sub-text">掛單 ${m.orders.length} 筆 · 履約 ${cashFixed(m.pot)} U · 持倉 Y:${posSum[0]} / N:${posSum[1]}</span>
      </td>
      <td class="wrap" style="min-width:130px;max-width:190px">
        <div>${m.sync ? fmtShort(m.sync) : "尚未同步"}</div>
        <span class="sub-text">${esc(meta.lastSyncSummary)}</span>
      </td>
      <td>
        <div class="action-cell">
          <button class="btn sm" data-a="sync:${m.id}" title="同步三方數據（只核對異動，不觸發派付）">同步三方</button>
          <button class="btn sm ${canRetryRes ? "primary" : ""}" data-a="retry-res:${m.id}" ${!canRetryRes ? "disabled" : ""} title="${esc(retryResTip)}">補開獎</button>
          <button class="btn sm ${needRetryPay ? "warn" : ""}" data-a="retry-pay:${m.id}" ${!needRetryPay ? "disabled" : ""} title="${esc(retryPayTip)}">補派</button>
          ${
            canPause
              ? `<button class="btn sm danger" data-a="pause-dlg:${m.id}">異常停盤</button>`
              : canResume
                ? `<button class="btn sm success" data-a="resume-dlg:${m.id}">覆核復盤</button>`
                : ""
          }
          ${
            canUnlistOrTransfer
              ? `<button class="btn sm" data-a="unlist-dlg:${m.id}">${unlistLabel}</button>`
              : ""
          }
          <button class="btn sm ghost" data-a="inspect-market:${m.id}">明細</button>
        </div>
      </td>
    </tr>
  `;
}

// ---- PAGE 2: 來源題庫 (Source Tree + Preview Publish) ----
function renderTreePage() {
  // Build group -> sub -> event tree
  const treeData = new Map();
  C.forEach((c, id) => {
    if (!treeData.has(c.group)) treeData.set(c.group, new Map());
    const subMap = treeData.get(c.group);
    if (!subMap.has(c.sub)) subMap.set(c.sub, new Map());
    const evMap = subMap.get(c.sub);
    if (!evMap.has(c.event)) evMap.set(c.event, []);
    evMap.get(c.event).push(id);
  });

  function marketBlockReason(id) {
    const c = C[id];
    const b = block(c);
    if (b) return b;
    if (s.ms[id].on) return "本站已開放";
    if (closed(s, s.ms[id])) return "已過截止時間";
    return "";
  }

  const matchedIds = C.map((_, id) => id).filter((id) => {
    const c = C[id];
    if (ui.treeNode.startsWith("g:") && c.group !== ui.treeNode.slice(2)) return false;
    if (ui.treeNode.startsWith("s:") && `${c.group}/${c.sub}` !== ui.treeNode.slice(2)) return false;
    if (ui.treeNode.startsWith("e:") && `${c.group}/${c.sub}/${c.event}` !== ui.treeNode.slice(2)) return false;
    const reason = marketBlockReason(id);
    if (ui.treeStatus === "eligible" && reason) return false;
    if (ui.treeStatus === "active" && !s.ms[id].on) return false;
    if (ui.treeStatus === "blocked" && (!reason || s.ms[id].on)) return false;
    if (ui.treeSearch) {
      const hay = `${c.group} ${c.sub} ${c.event} ${c.title} ${c.en}`.toLowerCase();
      if (!hay.includes(ui.treeSearch.toLowerCase())) return false;
    }
    return true;
  });

  const eligibleInFilter = matchedIds.filter((id) => !marketBlockReason(id));
  const allEligibleSelected = eligibleInFilter.length > 0 && eligibleInFilter.every((id) => ui.planned.has(id));
  const cfg = s.ops.cfg;
  const plannedArr = [...ui.planned].filter((id) => !marketBlockReason(id));

  return `
    <div class="page-head">
      <div>
        <h1>來源題庫與上架預覽</h1>
        <p>僅列合成範例題庫（完整廠商題庫待確認）。不合格、特殊事件與缺截止場次保留顯示並說明禁選原因；首期無租戶庫存投入選項。</p>
      </div>
      <div class="page-actions">
        <label class="toggle" title="依 PM-V5 13.3，來源分頁不完整時須禁用跨頁全選">
          <input type="checkbox" id="pagingComplete" ${ui.treePagingComplete ? "checked" : ""}>
          <span class="switch-track"></span>
          <span>來源分頁完整（${ui.treePagingComplete ? "可跨頁全選" : "分頁未完整・禁用全選"}）</span>
        </label>
      </div>
    </div>

    <div class="tree-workspace">
      <div class="panel">
        <div class="panel-head"><h2>來源分類樹</h2></div>
        <div class="panel-body" style="padding:10px">
          <div class="tree-node">
            <button class="tree-btn ${ui.treeNode === "ALL" ? "active" : ""}" data-a="tree-node:ALL">
              <span>全部來源題目</span><span class="tag">${C.length}</span>
            </button>
            ${[...treeData.entries()]
              .map(([g, subMap]) => {
                const gCount = [...subMap.values()].flatMap((evM) => [...evM.values()].flat()).length;
                return `
                  <button class="tree-btn ${ui.treeNode === "g:" + g ? "active" : ""}" data-a="tree-node:g:${esc(g)}">
                    <span>${esc(g)}</span><span class="text-muted">${gCount}</span>
                  </button>
                  ${[...subMap.entries()]
                    .map(([sub, evMap]) => {
                      const sCount = [...evMap.values()].flat().length;
                      const sKey = `s:${g}/${sub}`;
                      return `
                        <button class="tree-btn lvl-1 ${ui.treeNode === sKey ? "active" : ""}" data-a="tree-node:${esc(sKey)}">
                          <span>${esc(sub)}</span><span class="text-muted">${sCount}</span>
                        </button>
                        ${[...evMap.entries()]
                          .map(([ev, ids]) => {
                            const eKey = `e:${g}/${sub}/${ev}`;
                            return `
                              <button class="tree-btn lvl-2 ${ui.treeNode === eKey ? "active" : ""}" data-a="tree-node:${esc(eKey)}">
                                <span>${esc(ev)}</span><span>${ids.length}</span>
                              </button>
                            `;
                          })
                          .join("")}
                      `;
                    })
                    .join("")}
                `;
              })
              .join("")}
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="toolbar">
          <div class="toolbar-group">
            <input id="treeSearch" type="search" placeholder="搜尋題目、聯賽或事件" value="${esc(ui.treeSearch)}" style="width:210px">
            <select id="treeStatus" aria-label="篩選場次狀態">
              <option value="all" ${ui.treeStatus === "all" ? "selected" : ""}>全部狀態（${C.length}）</option>
              <option value="eligible" ${ui.treeStatus === "eligible" ? "selected" : ""}>可選場次</option>
              <option value="active" ${ui.treeStatus === "active" ? "selected" : ""}>本站已開放</option>
              <option value="blocked" ${ui.treeStatus === "blocked" ? "selected" : ""}>不合格／禁選</option>
            </select>
          </div>
          <div class="toolbar-group">
            <button class="btn sm ${allEligibleSelected ? "active" : ""}" data-a="tree-select-all" ${!ui.treePagingComplete || !eligibleInFilter.length ? "disabled" : ""} title="${!ui.treePagingComplete ? "分頁不完整時禁止跨頁全選" : "全選目前篩選範圍內全部合格場次"}">
              ${allEligibleSelected ? "取消全選合格項" : `全選合格項（${eligibleInFilter.length}）`}
            </button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="el-table">
            <thead>
              <tr>
                <th style="width:36px">選</th>
                <th>事件與題目（官方二元題）</th>
                <th>官方截止（${s.zone}）</th>
                <th>選項識別映射</th>
                <th>選取資格</th>
              </tr>
            </thead>
            <tbody>
              ${
                matchedIds.length === 0
                  ? `<tr><td colspan="5"><div class="empty-box">目前條件下無來源場次。</div></td></tr>`
                  : matchedIds
                      .map((id) => {
                        const c = C[id];
                        const why = marketBlockReason(id);
                        const checked = ui.planned.has(id);
                        return `
                          <tr class="${why && !s.ms[id].on ? "row-warn" : ""}">
                            <td>
                              <input type="checkbox" data-pick="${id}" ${why ? "disabled" : ""} ${checked ? "checked" : ""} aria-label="勾選 ${esc(c.title)}">
                            </td>
                            <td class="wrap">
                              <strong>${esc(c.title)}</strong>
                              <span class="sub-text">${esc(c.group)} / ${esc(c.sub)} · ${esc(c.event)} · ${esc(c.en)}</span>
                            </td>
                            <td class="nowrap">${c.endDate ? fmt(c.endDate) : "<span class='text-danger'>缺結束時間</span>"}</td>
                            <td class="nowrap"><code>${c.options.map((o) => `${o.outcome}#${o.id}`).join(" / ")}</code></td>
                            <td class="nowrap">
                              ${
                                !why
                                  ? `<span class="tag good">合格可選</span>`
                                  : s.ms[id].on
                                    ? `<span class="tag blue">${why}</span>`
                                    : `<span class="tag danger">禁選：${why}</span>`
                              }
                            </td>
                          </tr>
                        `;
                      })
                      .join("")
              }
            </tbody>
          </table>
        </div>
      </div>

      <aside class="panel drawer-sticky">
        <div class="panel-head">
          <h2>待發布抽屜</h2>
          <span class="tag blue">${plannedArr.length} 場</span>
        </div>
        <div class="panel-body" style="display:grid;gap:12px">
          ${
            plannedArr.length === 0
              ? `<div class="empty-box" style="padding:16px">請從左側勾選合格場次加入待發布清單。後續供應商新增題目不會自動開放。</div>`
              : `<div class="drawer-list">
                  ${plannedArr
                    .map(
                      (id) => `
                        <div class="drawer-item">
                          <div>
                            <strong>${esc(C[id].title)}</strong>
                            <span class="sub-text">${esc(C[id].event)} · ${fmtShort(C[id].endDate)}</span>
                          </div>
                          <button class="btn sm" data-a="drop:${id}">移除</button>
                        </div>
                      `,
                    )
                    .join("")}
                </div>`
          }

          <div class="callout">
            <strong>新發布規則快照（鎖定至結案）：</strong>
            <div>面值 <strong>${cfg.faceValue} U</strong> · 費率：${cfg.feeModel === "curve" ? `價格曲線 k=${cfg.feeK}` : `固定比例 r=${cfg.feeR}`}</div>
            <div>撮合方式：同站會員互撮（無租戶庫存／無造市池）</div>
          </div>

          <div class="field">
            <label>發布時機</label>
            <select id="publishMode">
              <option value="now" ${ui.publishMode === "now" ? "selected" : ""}>立即發布（單人預覽確認）</option>
              <option value="schedule" ${ui.publishMode === "schedule" ? "selected" : ""}>排程發布（依站點時區執行重驗）</option>
            </select>
          </div>

          ${
            ui.publishMode === "schedule"
              ? `<div class="field">
                  <label>排程時間（${s.zone}）</label>
                  <input id="scheduleAt" type="datetime-local" value="${esc(ui.scheduleAt)}">
                </div>`
              : ""
          }

          <button class="btn primary" data-a="publish-preview" ${!plannedArr.length ? "disabled" : ""}>
            ${ui.publishMode === "schedule" ? "預覽並建立排程" : "預覽並確認發布"}
          </button>
        </div>
      </aside>
    </div>
  `;
}

// ---- PAGE 3: 覆核與異常 (Dual Review 08A/08B + D2 + Support Tickets) ----
function renderReviewsPage() {
  const actor = currentActor();
  const pendingCount = s.ops.reviews.filter((r) => r.status === "pending").length;
  const closedUnpaid = s.ms.filter((m) => m.on && isClosedEffective(m) && !m.paid);
  const settledNormal = s.ms.filter((m) => m.on && m.paid);
  const conflicted = s.ms.filter((m) => m.on && getMeta(m).mode === "conflict");
  const retroMarkets = s.ms.filter((m) => m.on && getMeta(m).retroCloseInfo);

  return `
    <div class="page-head">
      <div>
        <h1>覆核與異常處置</h1>
        <p>08A 正式作廢與 08B 派付後改判強制雙人覆核（提交人不可覆核自己的申請）。目前操作身分：<strong>${actor.name}（${actor.role}）</strong>。</p>
      </div>
      <div class="page-actions">
        <button class="btn sm" data-a="switch-actor">快速切換覆核身分（目前：${actor.name}）</button>
      </div>
    </div>

    ${
      conflicted.length || retroMarkets.length
        ? `<div class="callout danger">
            <strong>目前隔離案件：</strong>
            ${conflicted
              .map(
                (m) =>
                  `<div>• [結果衝突] ${esc(C[m.id].title)} — 已隔離，停止自動派付。<button class="btn sm" data-a="resolve-conflict:${m.id}">確認官方唯一結果並解除隔離</button></div>`,
              )
              .join("")}
            ${retroMarkets
              .map((m) => {
                const info = getMeta(m).retroCloseInfo;
                return `<div>• [D2 追溯提前截止] ${esc(C[m.id].title)} — 截止由 ${fmtShort(info.oldClose)} 追溯至 ${fmtShort(info.newClose)}，隔離 ${info.suspectFillSeqs.length} 筆成交（狀態：${info.status === "pending" ? "待核對" : info.status === "validated" ? "已判定有效" : "已轉差額更正"}）。
                  ${
                    info.status === "pending"
                      ? `<button class="btn sm" data-a="d2-resolve:${m.id}:validated">依原約認定有效並解隔</button>
                         <button class="btn sm warn" data-a="d2-resolve:${m.id}:adjusted">標記轉差額更正（不回滾原單）</button>`
                      : ""
                  }
                </div>`;
              })
              .join("")}
          </div>`
        : ""
    }

    <div class="panel">
      <div class="tabs">
        <button class="tab-btn ${ui.reviewTab === "queue" ? "active" : ""}" data-a="rev-tab:queue">雙人覆核佇列 <span class="tab-count">${pendingCount}</span></button>
        <button class="tab-btn ${ui.reviewTab === "void" ? "active" : ""}" data-a="rev-tab:void">發起 08A 正式作廢</button>
        <button class="tab-btn ${ui.reviewTab === "correct" ? "active" : ""}" data-a="rev-tab:correct">發起 08B 派付後改判</button>
        <button class="tab-btn ${ui.reviewTab === "tickets" ? "active" : ""}" data-a="rev-tab:tickets">客服申訴與追款案件 <span class="tab-count">${s.ops.tickets.length}</span></button>
      </div>
      <div class="panel-body">
        ${
          ui.reviewTab === "queue"
            ? renderReviewQueue(actor)
            : ui.reviewTab === "void"
              ? renderVoidSubmitForm(closedUnpaid)
              : ui.reviewTab === "correct"
                ? renderCorrectionSubmitForm(settledNormal)
                : renderTicketsTab()
        }
      </div>
    </div>
  `;
}

function renderReviewQueue(actor) {
  if (!s.ops.reviews.length) {
    return `<div class="empty-box">目前尚無作廢或改判覆核單。可於上方分頁發起申請，再切換右上角角色由第二人覆核。</div>`;
  }
  return `
    <div class="table-wrap">
      <table class="el-table">
        <thead>
          <tr>
            <th>覆核編號</th>
            <th>類型</th>
            <th>目標場次</th>
            <th>提交人 ／ 時間</th>
            <th>試算摘要</th>
            <th>狀態</th>
            <th>覆核操作</th>
          </tr>
        </thead>
        <tbody>
          ${s.ops.reviews
            .map((r) => {
              const isSelf = r.submitter === actor.name;
              const isPending = r.status === "pending";
              return `
                <tr class="${isPending ? "row-warn" : ""}">
                  <td><code>${r.id}</code></td>
                  <td><span class="tag ${r.type === "void" ? "purple" : "warn"}">${r.type === "void" ? "08A 正式作廢" : "08B 改判更正"}</span></td>
                  <td class="wrap">
                    <strong>${esc(C[r.marketId].title)}</strong>
                    <span class="sub-text">原因：${esc(r.reason)}</span>
                  </td>
                  <td class="nowrap">
                    <div>${esc(r.submitter)}</div>
                    <span class="sub-text">${fmtShort(r.createdAt)}</span>
                  </td>
                  <td class="wrap">${esc(r.summary)}</td>
                  <td class="nowrap">
                    <span class="tag ${r.status === "approved" ? "good" : r.status === "rejected" ? "danger" : "warn"}">
                      ${r.status === "approved" ? "已核准執行" : r.status === "rejected" ? "已駁回" : "待第二人覆核"}
                    </span>
                    ${r.reviewer ? `<span class="sub-text">覆核：${esc(r.reviewer)}</span>` : ""}
                  </td>
                  <td>
                    <div class="action-cell">
                      ${
                        isPending
                          ? `<button class="btn sm primary" data-a="rev-approve:${r.id}" ${isSelf ? "disabled" : ""} title="${isSelf ? "提交本人不可覆核自己的申請，請切換至另一名有權人員" : "核准並依快照執行"}">核准執行</button>
                             <button class="btn sm danger" data-a="rev-reject:${r.id}" ${isSelf ? "disabled" : ""}>駁回</button>`
                          : `<button class="btn sm ghost" data-a="rev-detail:${r.id}">查看明細</button>`
                      }
                    </div>
                  </td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function calcVoidPreview(m) {
  const perUser = [0, 1, 2].map((u) => {
    const shares = m.pos[u][0] + m.pos[u][1];
    const principal = shares * (U / 2);
    const feeRefund = m.fills.filter((f) => f.taker === u).reduce((sum, f) => sum + f.f, 0);
    return { u, yes: m.pos[u][0], no: m.pos[u][1], principal, feeRefund };
  });
  const totalPrincipal = perUser.reduce((a, x) => a + x.principal, 0);
  const totalFeeRefund = perUser.reduce((a, x) => a + x.feeRefund, 0);
  return { perUser, totalPrincipal, totalFeeRefund };
}

function renderVoidSubmitForm(closedUnpaid) {
  if (!closedUnpaid.length) {
    return `<div class="callout">目前沒有「已截止且尚未派付」的場次可供發起 08A 作廢結算。可先從右下角演示工具按「截止並模擬漏接結果」，產生未結算場次。</div>`;
  }
  const target = closedUnpaid.find((m) => m.id === ui.reviewMarketId) || closedUnpaid[0];
  ui.reviewMarketId = target.id;
  const pv = calcVoidPreview(target);

  return `
    <div style="display:grid;gap:14px">
      <div class="callout warn">
        <strong>08A 正式作廢結算規則：</strong>僅適用於尚未派付、且原約明示允許作廢之場次。現有 YES／NO 每份按面值 50%（0.50 U）支付，另按原收費流水退還全場實收手續費（含已退出或合併者）。已合併份額不重建。須第二人覆核通過方執行。
      </div>
      <div class="form-grid">
        <div class="field">
          <label>選擇待作廢場次</label>
          <select id="revMarket">
            ${closedUnpaid.map((m) => `<option value="${m.id}" ${m.id === target.id ? "selected" : ""}>M${m.id} · ${esc(C[m.id].title)}（履約 ${cashFixed(m.pot)} U）</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>正式作廢依據與備註（必填）</label>
          <input id="revReason" type="text" placeholder="例：官方公告賽事取消，依原約正式作廢" value="${esc(ui.reviewReason)}">
        </div>
      </div>

      <div class="table-wrap">
        <table class="el-table">
          <thead>
            <tr><th>會員</th><th>現持 YES / NO</th><th>作廢結算本金（每份 0.50 U）</th><th>退還原手續費</th><th>合計入帳</th></tr>
          </thead>
          <tbody>
            ${pv.perUser
              .map(
                (r) => `
                  <tr>
                    <td>${MEMBERS[r.u].name}（${MEMBERS[r.u].code}）</td>
                    <td>${r.yes} / ${r.no}</td>
                    <td>${cashFixed(r.principal)} U</td>
                    <td>${cashFixed(r.feeRefund)} U</td>
                    <td><strong>${cashFixed(r.principal + r.feeRefund)} U</strong></td>
                  </tr>
                `,
              )
              .join("")}
          </tbody>
        </table>
      </div>

      <div class="kv-row">
        <span>本金派付合計（須等於履約款 ${cashFixed(target.pot)} U） ／ 原收費退款合計</span>
        <strong>${cashFixed(pv.totalPrincipal)} U ／ ${cashFixed(pv.totalFeeRefund)} U</strong>
      </div>

      <div>
        <button class="btn primary" data-a="submit-void:${target.id}">提交 08A 作廢覆核單（由 ${currentActor().name} 提交）</button>
      </div>
    </div>
  `;
}

function calcCorrectionPreview(m, newWinner) {
  // newWinner: 0 (YES), 1 (NO), -1 (VOID 50%)
  const items = [0, 1, 2].map((u) => {
    const owed =
      newWinner === -1
        ? (m.pos[u][0] + m.pos[u][1]) * (U / 2)
        : m.pos[u][newWinner] * U;
    const prevBase = m.paid?.amounts?.[u] || 0;
    const prevAdj = getMeta(m).corrections.reduce((sum, corr) => {
      const hit = corr.items.find((x) => x.u === u);
      return sum + (hit ? hit.advanceFromReserve - hit.recovered : 0);
    }, 0);
    const netPaid = prevBase + prevAdj;
    const diff = owed - netPaid;
    return {
      u,
      owed,
      netPaid,
      diff,
      advanceFromReserve: diff > 0 ? diff : 0,
      pendingRecovery: diff < 0 ? -diff : 0,
    };
  });
  const totalReserveNeeded = items.reduce((a, x) => a + x.advanceFromReserve, 0);
  const totalPendingRecovery = items.reduce((a, x) => a + x.pendingRecovery, 0);
  return { items, totalReserveNeeded, totalPendingRecovery };
}

function renderCorrectionSubmitForm(settledMarkets) {
  if (!settledMarkets.length) {
    return `<div class="callout">目前沒有已派付場次可發起 08B 派付後改判。可先在「已選事件」按「截止並接收正式結果」完成一場結算。</div>`;
  }
  const target = settledMarkets.find((m) => m.id === ui.reviewMarketId) || settledMarkets[0];
  ui.reviewMarketId = target.id;
  const pv = calcCorrectionPreview(target, ui.correctWinner);
  const reserveMicro = Math.round(s.ops.cfg.reserveBalance * U);
  const reserveShort = pv.totalReserveNeeded > reserveMicro;

  return `
    <div style="display:grid;gap:14px">
      <div class="callout warn">
        <strong>08B 派付後改判更正規則（含 D5）：</strong>多領帳戶建立待追回案件，絕不自動追扣或產生負餘額；應補派由租戶更正預備款先行墊付。預備款不足時須暫停整批更正並先補足。已作廢退費改回正常時不重收原退費。
      </div>
      <div class="form-grid three">
        <div class="field">
          <label>選擇已派付場次</label>
          <select id="revMarket">
            ${settledMarkets.map((m) => `<option value="${m.id}" ${m.id === target.id ? "selected" : ""}>M${m.id} · ${esc(C[m.id].title)}（原：${sideLabel(m.paid.d)}）</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>官方最新有效結果</label>
          <select id="correctWinner">
            <option value="0" ${ui.correctWinner === 0 ? "selected" : ""}>改判 YES 勝（每份 1.00 U）</option>
            <option value="1" ${ui.correctWinner === 1 ? "selected" : ""}>改判 NO 勝（每份 1.00 U）</option>
            <option value="-1" ${ui.correctWinner === -1 ? "selected" : ""}>改判正式作廢（每份 0.50 U）</option>
          </select>
        </div>
        <div class="field">
          <label>官方更正憑證與原因（必填）</label>
          <input id="revReason" type="text" placeholder="例：供應商修訂版 v2 正式裁決更正" value="${esc(ui.reviewReason)}">
        </div>
      </div>

      <div class="table-wrap">
        <table class="el-table">
          <thead>
            <tr><th>會員</th><th>最新應得本金</th><th>累計已實收淨額</th><th>差額</th><th>處置方式</th></tr>
          </thead>
          <tbody>
            ${pv.items
              .map(
                (r) => `
                  <tr>
                    <td>${MEMBERS[r.u].name}（${MEMBERS[r.u].code}）</td>
                    <td>${cashFixed(r.owed)} U</td>
                    <td>${cashFixed(r.netPaid)} U</td>
                    <td class="${r.diff > 0 ? "text-good" : r.diff < 0 ? "text-danger" : ""}"><strong>${r.diff > 0 ? "+" : ""}${cashFixed(r.diff)} U</strong></td>
                    <td>${r.diff > 0 ? "由更正預備款墊付補派" : r.diff < 0 ? "立待追回案件（不自扣）" : "無差額"}</td>
                  </tr>
                `,
              )
              .join("")}
          </tbody>
        </table>
      </div>

      <div class="callout ${reserveShort ? "danger" : "info"}">
        本次須由更正預備款墊付 <strong>${cashFixed(pv.totalReserveNeeded)} U</strong>；目前預備款餘額 <strong>${s.ops.cfg.reserveBalance.toFixed(2)} U</strong>；產生待追回案件 <strong>${cashFixed(pv.totalPendingRecovery)} U</strong>。
        ${reserveShort ? " <strong>預備款不足，將阻塞執行，請先至「營運與風控設定」補足。</strong>" : ""}
      </div>

      <div>
        <button class="btn primary" data-a="submit-correct:${target.id}" ${reserveShort ? "disabled" : ""}>提交 08B 改判覆核單（由 ${currentActor().name} 提交）</button>
      </div>
    </div>
  `;
}

function renderTicketsTab() {
  const corrCases = [];
  for (const m of s.ms) {
    for (const corr of getMeta(m).corrections) {
      for (const item of corr.items) {
        if (item.pendingRecovery > 0) {
          corrCases.push({ marketId: m.id, corrId: corr.id, ...item });
        }
      }
    }
  }
  return `
    <div style="display:grid;gap:14px">
      <div class="callout info">
        <strong>權限邊界（14.4 B）：</strong>租戶客服可依會員或單號串聯委託、成交、帳變與申訴；系統商跨站支援僅能取得「去識別參考碼」，不可直接跨站查詢會員身分。
      </div>
      ${
        corrCases.length
          ? `<div class="panel">
              <div class="panel-head"><h3>08B 待追回差額案件（不自扣、不產負餘額）</h3></div>
              <div class="table-wrap">
                <table class="el-table">
                  <thead><tr><th>案件／場次</th><th>會員</th><th>待追回</th><th>已實際追回</th><th>狀態（D5）</th><th>操作</th></tr></thead>
                  <tbody>
                    ${corrCases
                      .map(
                        (c) => `
                          <tr>
                            <td><code>${c.corrId}</code> · ${esc(C[c.marketId].title)}</td>
                            <td>${MEMBERS[c.u].name}（${MEMBERS[c.u].code}）</td>
                            <td class="text-danger">${cashFixed(c.pendingRecovery - c.recovered)} U</td>
                            <td class="text-good">${cashFixed(c.recovered)} U</td>
                            <td><span class="tag ${c.negotiated ? "purple" : "warn"}">${c.negotiated ? "協商／分期中（轉人工覆核）" : c.recovered >= c.pendingRecovery ? "已全額回補" : "待處理"}</span></td>
                            <td>
                              <div class="action-cell">
                                <button class="btn sm" data-a="recover-case:${c.marketId}:${c.corrId}:${c.u}" ${c.recovered >= c.pendingRecovery ? "disabled" : ""}>登錄部分追回（回補預備款）</button>
                                <button class="btn sm" data-a="flag-negotiate:${c.marketId}:${c.corrId}:${c.u}" ${c.negotiated ? "disabled" : ""}>標記協商／分期（D5）</button>
                              </div>
                            </td>
                          </tr>
                        `,
                      )
                      .join("")}
                  </tbody>
                </table>
              </div>
            </div>`
          : ""
      }
      <div class="panel">
        <div class="panel-head">
          <h3>客服申訴與追單案件</h3>
          <button class="btn sm" data-a="nav:bets">前往注單頁依單號追查立案</button>
        </div>
        ${
          s.ops.tickets.length === 0
            ? `<div class="empty-box">尚無申訴案件。於「注單明細」點選任意成交單即可追查全程並建立客服案件。</div>`
            : `<div class="table-wrap">
                <table class="el-table">
                  <thead><tr><th>案件號</th><th>時間</th><th>會員（租戶視角）</th><th>去識別碼（給系統商）</th><th>關聯場次／單號</th><th>摘要</th><th>狀態</th></tr></thead>
                  <tbody>
                    ${s.ops.tickets
                      .map(
                        (tk) => `
                          <tr>
                            <td><code>${tk.id}</code></td>
                            <td class="nowrap">${fmtShort(tk.createdAt)}</td>
                            <td>${MEMBERS[tk.memberId]?.name || "—"}（${MEMBERS[tk.memberId]?.code || "—"}）</td>
                            <td><code>${tk.deidRef}</code></td>
                            <td>M${tk.marketId} · <code>${tk.orderSeq}</code></td>
                            <td class="wrap">${esc(tk.summary)}</td>
                            <td><span class="tag blue">${esc(tk.status)}</span></td>
                          </tr>
                        `,
                      )
                      .join("")}
                  </tbody>
                </table>
              </div>`
        }
      </div>
    </div>
  `;
}

// ---- PAGE 4: 營運與風控設定 (Settings & Risk) ----
function renderSettingsPage() {
  const cfg = s.ops.cfg;
  const activeFeeModel = ui.draftFeeModel || cfg.feeModel;
  const p = Math.min(99, Math.max(1, Number(ui.calcPrice) || 60));
  const q = Math.max(1, Number(ui.calcQty) || 100);
  const F = Number(cfg.faceValue) || 1;
  const unitPrice = (F * p) / 100;
  const curveFee = q * F * cfg.feeK * (p / 100) * (1 - p / 100);
  const fixedFee = q * unitPrice * cfg.feeR;
  const activeFee = activeFeeModel === "curve" ? curveFee : fixedFee;
  const netFeesU = s.fees / U;

  const onMarkets = s.ms.filter((m) => m.on);
  const selMId = onMarkets.some((m) => m.id === ui.selectedMarketLimitId)
    ? ui.selectedMarketLimitId
    : onMarkets[0]?.id ?? 0;
  ui.selectedMarketLimitId = selMId;
  const mLim = cfg.marketLimits[selMId] || {};

  return `
    <div class="page-head">
      <div>
        <h1>營運與風控設定</h1>
        <p>正式規格只允許新發布場次採用新費率與面值。本機只示範設定與試算，撮合固定面值 1 U、曲線費率 k = 0.04。盤中調低限額將依 D3 立即重驗原掛單，保留舊單並撤銷超額餘單。</p>
      </div>
    </div>

    <div class="settings-grid">
      <section class="panel">
        <div class="panel-head">
          <h2>收費公式與面值（13.11 / 15.8）</h2>
          <span class="tag blue">僅影響新發布場次</span>
        </div>
        <div class="panel-body" style="display:grid;gap:14px">
          <div class="form-grid">
            <div class="field">
              <label>收費模式（僅吃單方 Taker 付費）</label>
              <select id="cfgFeeModel">
                <option value="curve" ${activeFeeModel === "curve" ? "selected" : ""}>價格曲線（預設）q × F × k × p × (1 − p)</option>
                <option value="fixed" ${activeFeeModel === "fixed" ? "selected" : ""}>固定比例 q × F × p × r</option>
              </select>
            </div>
            <div class="field">
              <label>每份面值 F（U，須精確支援 F/100 與 F/2）</label>
              <input id="cfgFaceValue" type="number" step="0.5" min="1" value="${cfg.faceValue}">
            </div>
            <div class="field">
              <label>曲線係數 k（試算基準 0.04）</label>
              <input id="cfgFeeK" type="number" step="0.005" min="0" max="0.2" value="${cfg.feeK}" ${activeFeeModel !== "curve" ? "disabled" : ""}>
            </div>
            <div class="field">
              <label>固定費率 r（例 0.02 = 2%）</label>
              <input id="cfgFeeR" type="number" step="0.005" min="0" max="0.1" value="${cfg.feeR}" ${activeFeeModel !== "fixed" ? "disabled" : ""}>
            </div>
          </div>

          <div class="callout">
            <strong>費率實例試算（累計四捨五入補差）：</strong>
            <div class="toolbar-group" style="margin-top:8px">
              <label>價位（1–99 分）<input id="calcPrice" type="number" min="1" max="99" value="${p}" style="width:78px;margin-left:6px"></label>
              <label>成交份數<input id="calcQty" type="number" min="1" value="${q}" style="width:90px;margin-left:6px"></label>
            </div>
            <div style="margin-top:8px" class="num">
              成交本金 <strong>${(q * unitPrice).toFixed(2)} U</strong> ·
              目前方案預估吃單費 <strong>${activeFee.toFixed(4)} U</strong>（取整 ${activeFee.toFixed(2)} U）·
              掛單方（Maker）費 <strong>0.00 U</strong>
            </div>
          </div>

          <div class="field">
            <label>買入快捷金額（四個遞增數值，含費上限，超單筆限額將禁用）</label>
            <div class="form-grid four">
              ${cfg.quickAmounts
                .map(
                  (v, idx) =>
                    `<input id="cfgQuick${idx}" type="number" min="1" step="1" value="${v}" aria-label="快捷金額 ${idx + 1}">`,
                )
                .join("")}
            </div>
          </div>

          <div>
            <button class="btn primary" data-a="save-fee-cfg">儲存費率與快捷金額</button>
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <h2>交易限額與 D3 即時降限</h2>
          <span class="tag warn">調低立即重驗原掛單</span>
        </div>
        <div class="panel-body" style="display:grid;gap:14px">
          <div class="form-grid three">
            <div class="field">
              <label>單筆金額上限 (U)</label>
              <input id="limOrderAmt" type="number" min="1" value="${cfg.limits.maxOrderAmount}">
            </div>
            <div class="field">
              <label>單筆份數上限</label>
              <input id="limOrderShares" type="number" min="1" value="${cfg.limits.maxOrderShares}">
            </div>
            <div class="field">
              <label>每人每場持倉上限</label>
              <input id="limPos" type="number" min="1" value="${cfg.limits.maxPosition}">
            </div>
            <div class="field">
              <label>每人未成交買單總額 (U)</label>
              <input id="limOpenBuy" type="number" min="1" value="${cfg.limits.maxOpenBuy}">
            </div>
            <div class="field">
              <label>每人掛單筆數上限</label>
              <input id="limOpenOrders" type="number" min="1" value="${cfg.limits.maxOpenOrders}">
            </div>
            <div class="field">
              <label>跨市場每日累計買入 (U)</label>
              <input id="limDailyBuy" type="number" min="1" value="${cfg.limits.dailyBuyLimit}">
            </div>
          </div>
          <div class="field-hint">
            每日累計 = 當日成交買入本金 + 未成交買單預占本金；撤餘釋放，賣出不回補。站點零時重占額度，舊單優先，超額整單撤銷。
          </div>
          <div>
            <button class="btn primary" data-a="save-limits">儲存站點限額並執行 D3 重驗</button>
          </div>

          <hr style="border:0;border-top:1px solid var(--border);margin:2px 0">
          <div class="field">
            <label>單場限額下調（僅可低於站點預設，調低立即觸發 D3 撤超額餘單）</label>
            <div class="form-grid three">
              <select id="selMarketLimit">
                ${onMarkets.map((m) => `<option value="${m.id}" ${m.id === selMId ? "selected" : ""}>M${m.id} · ${esc(C[m.id].title)}</option>`).join("") || `<option value="0">無已上場次</option>`}
              </select>
              <input id="mLimOrderAmt" type="number" min="1" max="${cfg.limits.maxOrderAmount}" placeholder="單筆金額上限 (≤${cfg.limits.maxOrderAmount})" value="${mLim.maxOrderAmount ?? ""}">
              <input id="mLimOpenBuy" type="number" min="1" max="${cfg.limits.maxOpenBuy}" placeholder="未成交買單上限 (≤${cfg.limits.maxOpenBuy})" value="${mLim.maxOpenBuy ?? ""}">
            </div>
          </div>
          <div>
            <button class="btn warn sm" data-a="save-market-limit" ${!onMarkets.length ? "disabled" : ""}>套用此場下調限額（觸發 D3）</button>
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <h2>佣金、有效投注與洗碼開關（13.16–13.18）</h2>
          <span class="tag">預設全關</span>
        </div>
        <div class="panel-body" style="display:grid;gap:12px">
          <div class="callout warn">
            預設不計入代理佣金、有效投注、洗碼、VIP、會員經驗及活動任務。納入全站注單明細不等同自動計入洗碼。開啟前須完成風險確認並設定核定係數。
          </div>

          <div class="switch-row">
            <div>
              <strong>代理佣金納入</strong>
              <small>按扣退費與沖正後的淨手續費計算（目前本站淨費 ${netFeesU.toFixed(2)} U）。警示：反覆交易可能放大佣金或誘發關聯套利。</small>
            </div>
            <button class="btn sm ${cfg.toggles.affiliate ? "success" : ""}" data-a="toggle-biz:affiliate">
              ${cfg.toggles.affiliate ? "已開啟（點此關閉）" : "已關閉（風險確認後開啟）"}
            </button>
          </div>

          <div class="switch-row">
            <div>
              <strong>有效投注折算</strong>
              <small>淨實付手續費 × 核定係數。未設係數禁止開啟。</small>
              <div class="toolbar-group" style="margin-top:6px">
                <input id="coefValidBet" type="number" step="0.1" min="0.1" placeholder="輸入核定係數（例 1.0）" value="${esc(cfg.toggles.validBetCoef)}" style="width:160px">
                ${cfg.toggles.validBetCoef ? `<span class="text-muted num">目前試算：${(netFeesU * Number(cfg.toggles.validBetCoef || 0)).toFixed(2)} U</span>` : ""}
              </div>
            </div>
            <button class="btn sm ${cfg.toggles.validBet ? "success" : ""}" data-a="toggle-biz:validBet">
              ${cfg.toggles.validBet ? "已開啟" : "已關閉"}
            </button>
          </div>

          <div class="switch-row">
            <div>
              <strong>洗碼折算</strong>
              <small>淨實付手續費 × 核定係數。警示：同一資金反覆轉售可能放大流水或提早滿足提款門檻。</small>
              <div class="toolbar-group" style="margin-top:6px">
                <input id="coefRebate" type="number" step="0.1" min="0.1" placeholder="輸入核定係數（例 0.8）" value="${esc(cfg.toggles.rebateCoef)}" style="width:160px">
                ${cfg.toggles.rebateCoef ? `<span class="text-muted num">目前試算：${(netFeesU * Number(cfg.toggles.rebateCoef || 0)).toFixed(2)} U</span>` : ""}
              </div>
            </div>
            <button class="btn sm ${cfg.toggles.rebate ? "success" : ""}" data-a="toggle-biz:rebate">
              ${cfg.toggles.rebate ? "已開啟" : "已關閉"}
            </button>
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <h2>交易安全策略與更正預備款（14.11 / 14.14 / 15.11）</h2>
        </div>
        <div class="panel-body" style="display:grid;gap:14px">
          <div class="form-grid">
            <div class="field">
              <label>14.11 盤中異常跳價策略</label>
              <select id="cfgJumpMode" disabled>
                <option value="B" selected>首期 B：單純跳價先告警，資料失效立即停盤</option>
              </select>
              <span class="field-hint">多指標自動停撮（14.11 A）屬後續回放校準項目，首期不啟用。</span>
            </div>
            <div class="field">
              <label>14.14 停盤復盤策略</label>
              <select id="cfgResumeMode">
                <option value="B" ${cfg.resumeMode === "B" ? "selected" : ""}>預設 B：每次停盤皆須人員覆核復盤</option>
                <option value="A" ${cfg.resumeMode === "A" ? "selected" : ""}>選配 A：一般技術異常通過檢查可自動復盤，重大異常仍須人工</option>
              </select>
              <span class="field-hint">兩種模式皆不復活已撤銷之舊掛單。</span>
            </div>
          </div>

          <div class="callout ${cfg.reserveBalance < cfg.reserveFloor ? "danger" : "good"}">
            <div class="kv-row">
              <span>租戶更正預備款餘額（08B 墊付專戶，與履約款分帳）</span>
              <strong>${cfg.reserveBalance.toFixed(2)} U</strong>
            </div>
            <div class="kv-row">
              <span>最低預備款告警門檻</span>
              <strong>${cfg.reserveFloor.toFixed(2)} U ${cfg.reserveBalance < cfg.reserveFloor ? "（低於門檻，請補足）" : "（充足）"}</strong>
            </div>
          </div>

          <div class="form-grid">
            <div class="field">
              <label>告警門檻 (U)</label>
              <input id="cfgReserveFloor" type="number" min="0" value="${cfg.reserveFloor}">
            </div>
            <div class="field">
              <label>人工補足預備款 (U)</label>
              <div class="toolbar-group">
                <input id="reserveTopup" type="number" min="1" value="200" style="width:120px">
                <button class="btn sm" data-a="topup-reserve">人工補足</button>
              </div>
            </div>
          </div>

          <div>
            <button class="btn primary" data-a="save-safety-cfg">儲存安全策略與門檻</button>
          </div>
        </div>
      </section>
    </div>
  `;
}

// ---- PAGE 5: 操作紀錄 (Audit Log) ----
function renderLogPage() {
  const cats = ["全部", "發布／下架", "同步／結算", "風控／設定", "覆核／異常", "系統"];
  const list = s.ops.auditLog.filter((item) => {
    if (ui.logCat !== "all" && item.cat !== ui.logCat) return false;
    if (ui.logSearch) {
      const hay = `${item.actor} ${item.cat} ${item.target} ${item.detail}`.toLowerCase();
      if (!hay.includes(ui.logSearch.toLowerCase())) return false;
    }
    return true;
  });

  return `
    <div class="page-head">
      <div>
        <h1>操作紀錄</h1>
        <p>記錄本站的上架發布、同步、補開獎、停復盤、設定修改與雙人覆核歷程，供稽核與爭議追溯。</p>
      </div>
    </div>

    <div class="panel">
      <div class="toolbar">
        <div class="toolbar-group">
          <input id="logSearch" type="search" placeholder="搜尋操作人、場次或內容" value="${esc(ui.logSearch)}" style="width:230px">
          <select id="logCat" aria-label="篩選操作類型">
            ${cats.map((c, idx) => `<option value="${idx === 0 ? "all" : c}" ${(idx === 0 ? "all" : c) === ui.logCat ? "selected" : ""}>${c}</option>`).join("")}
          </select>
        </div>
        <span class="text-muted">共 ${list.length} 筆結構化紀錄（共享簡訊 ${s.log.length} 筆）</span>
      </div>
      <div class="table-wrap">
        <table class="el-table">
          <thead>
            <tr><th>站點時間</th><th>操作人員 ／ 角色</th><th>類型</th><th>目標對象</th><th>異動內容</th></tr>
          </thead>
          <tbody>
            ${
              list.length === 0
                ? `<tr><td colspan="5"><div class="empty-box">尚無符合條件的操作紀錄。執行發布、同步、設定變更或推進演示時鐘後會即時記入。</div></td></tr>`
                : list
                    .map(
                      (row) => `
                        <tr>
                          <td class="nowrap">${fmt(row.time)}</td>
                          <td class="nowrap"><strong>${esc(row.actor)}</strong><span class="sub-text">${esc(row.role)}</span></td>
                          <td class="nowrap"><span class="tag">${esc(row.cat)}</span></td>
                          <td class="nowrap">${esc(row.target)}</td>
                          <td class="wrap">${esc(row.detail)}</td>
                        </tr>
                      `,
                    )
                    .join("")
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ---- PAGE 6: 操作說明 (Help & Walkthrough) ----
function renderHelpPage() {
  return `
    <div class="page-head">
      <div>
        <h1>操作說明與驗收指引</h1>
        <p>本頁對照 PM-V5 正式規則與本機合成模擬範圍，協助產品、營運與 QA 依步驟演練。</p>
      </div>
      <div class="page-actions">
        <button class="btn primary" data-a="walk-start">開啟頂部互動步驟導覽</button>
        <a class="btn" href="../../client/polymarket/self.html?site=${site}">開啟玩家端（同站同步測試）↗</a>
        <a class="btn" href="../../client/polymarket/team.html">團隊手冊 ↗</a>
      </div>
    </div>

    <div class="callout warn">
      <strong>合成模擬邊界：</strong>本原型以瀏覽器 <code>localStorage</code>（鍵名 <code>pm5.3-${site}</code>）與合成時鐘運作，未串接真實供應商與主錢包。開新分頁開啟玩家端下單後，本頁會自動透過 <code>storage</code> 事件同步更新注單與財務報表。
    </div>

    <div class="help-grid">
      <article class="help-card">
        <h3>首期範圍與不開項目</h3>
        <ul>
          <li>僅開放官方二元題（YES／NO），各站獨立互撮，不跨站。</li>
          <li>不提供租戶庫存投入、造市池或模擬深度。</li>
          <li>租戶只負責選題、設定費率限額與處理例外，不可修改市場價格、賠率或官方結果。</li>
        </ul>
      </article>
      <article class="help-card">
        <h3>來源樹選題與同步原則</h3>
        <ul>
          <li>缺截止時間、重複選項 ID、特殊事件均保留顯示但禁選。</li>
          <li>分頁不完整時禁用跨頁全選，防漏選或誤上。</li>
          <li>「同步三方數據」只核對異動不觸發派付；題意變更會暫停原場並另建 v2 草稿。</li>
        </ul>
      </article>
      <article class="help-card">
        <h3>D1–D5 例外規則實測入口</h3>
        <ul>
          <li><strong>D1 只轉讓：</strong>有持倉時點「下架（轉只轉讓）」即撤清餘單並停止開倉。</li>
          <li><strong>D2 追溯提前截止：</strong>點演示區按鈕可隔離可疑成交並人工核定。</li>
          <li><strong>D3 盤中降限：</strong>在設定頁調低限額，舊單保留、超額餘單撤銷。</li>
          <li><strong>D4／D5：</strong>注單頁採逐筆成交；08B 追款可標記協商／分期轉人工覆核。</li>
        </ul>
      </article>
      <article class="help-card">
        <h3>08A 作廢與 08B 改判雙人覆核</h3>
        <ul>
          <li>在「覆核與異常」以「張專員」提交作廢或改判申請。</li>
          <li>切至右上角「陳經理（覆核主管）」方能按核准，驗證防本人自審。</li>
          <li>作廢按每份 50% 結算並退還原手續費；改判多領立待追回案，不自動扣款。</li>
        </ul>
      </article>
    </div>
  `;
}

// ---- PAGE 7: 注單明細 (Bet / Fill & Order Records) ----
function getFilteredFills() {
  return buildFillRows().filter((r) => {
    if (ui.betMember !== "all" && String(r.u) !== ui.betMember) return false;
    if (ui.betMarket !== "all" && String(r.marketId) !== ui.betMarket) return false;
    if (ui.betSide !== "all" && String(r.side) !== ui.betSide) return false;
    if (ui.betSearch) {
      const hay = `${r.fillId} ${r.orderId} ${r.marketTitle} ${MEMBERS[r.u]?.name} ${MEMBERS[r.u]?.code}`.toLowerCase();
      if (!hay.includes(ui.betSearch.toLowerCase())) return false;
    }
    return true;
  });
}

function renderBetsPage() {
  const filteredFills = getFilteredFills();

  const openOrders = [];
  for (const m of s.ms) {
    for (const o of m.orders) {
      if (o.u >= 3) continue;
      if (ui.betMember !== "all" && String(o.u) !== ui.betMember) continue;
      if (ui.betMarket !== "all" && String(m.id) !== ui.betMarket) continue;
      if (ui.betSide !== "all" && String(o.d) !== ui.betSide) continue;
      const orderId = `${site}-O${o.n}`;
      if (ui.betSearch) {
        const hay = `${orderId} ${C[m.id].title} ${MEMBERS[o.u]?.name} ${MEMBERS[o.u]?.code}`.toLowerCase();
        if (!hay.includes(ui.betSearch.toLowerCase())) continue;
      }
      openOrders.push({ orderId, marketId: m.id, marketTitle: C[m.id].title, ...o });
    }
  }

  const totalPrincipal = filteredFills.reduce((a, r) => a + r.principal, 0);
  const totalFee = filteredFills.reduce((a, r) => a + r.fee, 0);
  const validBetCoef = s.ops.cfg.toggles.validBet ? Number(s.ops.cfg.toggles.validBetCoef || 0) : 0;

  return `
    <div class="page-head">
      <div>
        <h1>預測市場注單明細</h1>
        <p>採 D4 逐筆會員成交明細口徑，直接讀取本站與玩家端共用的委託及成交資料；合併與結算另依市場持倉關聯，不重複分攤至單筆成交。</p>
      </div>
      <div class="page-actions">
        <button class="btn sm" data-a="toggle-mask">${ui.betMasked ? "目前：遮罩匯出／檢視（預設）" : "目前：已授權明碼檢視"}</button>
        <button class="btn sm primary" data-a="export-bets">匯出 CSV（${ui.betMasked ? "遮罩" : "授權明碼"}）</button>
      </div>
    </div>

    <div class="callout info">
      <strong>現站表頭核對提示（15.14 Open）：</strong>此表為預測市場對接全站注單之基準欄位；正式映射前仍須核對 NGSS3 原站注單表頭定義。目前有效投注開關為 <strong>${s.ops.cfg.toggles.validBet ? `開啟（係數 ${validBetCoef}）` : "關閉（預設 0）"}</strong>。
    </div>

    <div class="panel">
      <div class="tabs">
        <button class="tab-btn ${ui.betTab === "fills" ? "active" : ""}" data-a="bet-tab:fills">逐筆成交明細（D4 注單）<span class="tab-count">${filteredFills.length}</span></button>
        <button class="tab-btn ${ui.betTab === "orders" ? "active" : ""}" data-a="bet-tab:orders">未成交掛單（不計入成交）<span class="tab-count">${openOrders.length}</span></button>
      </div>
      <div class="toolbar">
        <div class="toolbar-group">
          <input id="betSearch" type="search" placeholder="搜尋成交號、委託號、會員或題目" value="${esc(ui.betSearch)}" style="width:240px">
          <select id="betMember" aria-label="篩選會員">
            <option value="all">全部會員</option>
            ${MEMBERS.map((mb) => `<option value="${mb.id}" ${ui.betMember === String(mb.id) ? "selected" : ""}>${mb.name}（${mb.code}）</option>`).join("")}
          </select>
          <select id="betMarket" aria-label="篩選場次">
            <option value="all">全部場次</option>
            ${s.ms.map((m) => `<option value="${m.id}" ${ui.betMarket === String(m.id) ? "selected" : ""}>M${m.id} · ${esc(C[m.id].title)}</option>`).join("")}
          </select>
          <select id="betSide" aria-label="篩選方向">
            <option value="all">全部選項</option>
            <option value="0" ${ui.betSide === "0" ? "selected" : ""}>YES</option>
            <option value="1" ${ui.betSide === "1" ? "selected" : ""}>NO</option>
          </select>
        </div>
        <span class="text-muted num">
          篩選成交本金 ${cashFixed(totalPrincipal)} U · 手續費 ${cashFixed(totalFee)} U
        </span>
      </div>

      ${
        ui.betTab === "fills"
          ? `<div class="table-wrap">
              <table class="el-table">
                <thead>
                  <tr>
                    <th>成交號 ／ 原委託號</th>
                    <th>成交時間</th>
                    <th>會員</th>
                    <th>場次與版本</th>
                    <th>方向 ／ 角色</th>
                    <th>單價 × 份數</th>
                    <th>成交本金</th>
                    <th>實收費</th>
                    <th>有效投注</th>
                    <th>狀態</th>
                    <th>追單</th>
                  </tr>
                </thead>
                <tbody>
                  ${
                    filteredFills.length === 0
                      ? `<tr><td colspan="11"><div class="empty-box">尚無成交紀錄。可至玩家端下單撮合，本頁會自動即時同步顯示。</div></td></tr>`
                      : filteredFills
                          .map((r) => {
                            const mb = MEMBERS[r.u];
                            const memberDisplay = ui.betMasked ? `${mb.name} (${mb.masked})` : `${mb.name} (${mb.code})`;
                            const vb = validBetCoef ? (r.fee / U) * validBetCoef : 0;
                            return `
                              <tr class="${r.suspect ? "row-alert" : ""}">
                                <td class="nowrap"><code>${r.fillId}</code><span class="sub-text">原單 ${r.orderId}</span></td>
                                <td class="nowrap">${fmtShort(r.time)}</td>
                                <td class="nowrap">${memberDisplay}</td>
                                <td class="wrap"><strong>${esc(r.marketTitle)}</strong><span class="sub-text">M${r.marketId} · v${r.version}</span></td>
                                <td class="nowrap">
                                  <span class="tag ${r.side === 0 ? "good" : "danger"}">${sideLabel(r.side)} ${r.sell ? "賣出" : "買入"}</span>
                                  <span class="tag">${r.role}</span>
                                </td>
                                <td class="nowrap">${px(r.p)} U × ${r.q}</td>
                                <td class="nowrap">${cashFixed(r.principal)} U</td>
                                <td class="nowrap">${cashFixed(r.fee)} U</td>
                                <td class="nowrap">${vb.toFixed(2)} U</td>
                                <td class="nowrap">
                                  <span class="tag">${r.status}</span>
                                  ${r.suspect ? `<span class="tag danger">D2 可疑隔離</span>` : ""}
                                </td>
                                <td><button class="btn sm ghost" data-a="trace-order:${r.marketId}:${r.seq}:${r.u}">追查</button></td>
                              </tr>
                            `;
                          })
                          .join("")
                  }
                </tbody>
              </table>
            </div>`
          : `<div class="table-wrap">
              <table class="el-table">
                <thead>
                  <tr><th>委託號</th><th>會員</th><th>場次</th><th>掛單方向</th><th>限價 × 剩餘份數</th><th>預占保留款／鎖定份額</th><th>操作</th></tr>
                </thead>
                <tbody>
                  ${
                    openOrders.length === 0
                      ? `<tr><td colspan="7"><div class="empty-box">目前無未成交掛單。</div></td></tr>`
                      : openOrders
                          .map((o) => {
                            const mb = MEMBERS[o.u];
                            return `
                              <tr>
                                <td><code>${o.orderId}</code></td>
                                <td>${ui.betMasked ? `${mb.name} (${mb.masked})` : `${mb.name} (${mb.code})`}</td>
                                <td class="wrap">${esc(o.marketTitle)}</td>
                                <td><span class="tag ${o.d === 0 ? "good" : "danger"}">${o.sell ? "掛賣" : "掛買"} ${sideLabel(o.d)}</span></td>
                                <td>${px(o.p)} U × ${o.q}</td>
                                <td>${o.sell ? `鎖定 ${o.q} 份` : `保留 ${cashFixed(o.p * 10000 * o.q)} U`}</td>
                                <td><button class="btn sm ghost" data-a="trace-order:${o.marketId}:${o.n}:${o.u}">追查</button></td>
                              </tr>
                            `;
                          })
                          .join("")
                  }
                </tbody>
              </table>
            </div>`
      }
    </div>
  `;
}

// ---- PAGE 8: 財務報表 (Finance & Reconciliation) ----
function renderFinancePage() {
  const totalPot = s.ms.reduce((a, m) => a + m.pot, 0);
  const totalPayout = s.ms.reduce((a, m) => a + (m.paid ? m.paid.amounts.reduce((x, y) => x + y, 0) : 0), 0);
  const totalFeeRefund = s.ms.reduce(
    (a, m) => a + (m.paid?.feeRefunds ? m.paid.feeRefunds.reduce((x, y) => x + y, 0) : 0),
    0,
  );
  const grossFees = s.fees + totalFeeRefund;
  const revShareTrial = (s.fees / U) * s.ops.cfg.revShareRate;
  const auditOk = audit(s);

  const memberCashSum = [0, 1, 2].reduce((a, u) => a + s.cash[u], 0);
  const memberReservedSum = [0, 1, 2].reduce((a, u) => a + (s.cash[u] - available(s, u)), 0);
  const ledgerRows = buildLedgerRows().filter((r) => ui.finMember === "all" || String(r.u) === ui.finMember);

  // Unique market trade volume (each fillId counted once per backend.md §5)
  const uniqueVolumeMicro = s.ms.reduce((a, m) => a + marketVolumeMicro(m), 0);
  const uniqueShares = s.ms.reduce((a, m) => a + marketVolumeShares(m), 0);

  return `
    <div class="page-head">
      <div>
        <h1>預測市場財務與對帳報表</h1>
        <p>日切依站點時區零時（${s.zone}）。履約款獨立保留、不計入平台營收；06.6 系統商分潤僅保留試算，合約未確認前不自動分帳。</p>
      </div>
      <div class="page-actions">
        <button class="btn sm primary" data-a="export-finance">匯出財務明細 CSV</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card ${auditOk ? "good" : "alert"}">
        <div class="kpi-label"><span>帳本總額核對</span><span class="tag ${auditOk ? "good" : "danger"}">${auditOk ? "帳平 0 差" : "異常待查"}</span></div>
        <div class="kpi-val">${auditOk ? "通過" : "未通過"}</div>
        <div class="kpi-sub">合成帳本總池 4,000.00 U 逐戶驗證</div>
      </div>
      <div class="kpi-card info">
        <div class="kpi-label"><span>淨實收手續費</span><span class="tag blue">毛收 ${cashFixed(grossFees)}</span></div>
        <div class="kpi-val">${cashFixed(s.fees)} U</div>
        <div class="kpi-sub">已扣作廢退費 ${cashFixed(totalFeeRefund)} U</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>鎖定履約款</span><span class="tag">非營收</span></div>
        <div class="kpi-val">${cashFixed(totalPot)} U</div>
        <div class="kpi-sub">已結算派付累計 ${cashFixed(totalPayout)} U</div>
      </div>
      <div class="kpi-card warn">
        <div class="kpi-label"><span>更正預備款</span><span class="tag warn">08B 專戶</span></div>
        <div class="kpi-val">${s.ops.cfg.reserveBalance.toFixed(2)} U</div>
        <div class="kpi-sub">告警門檻 ${s.ops.cfg.reserveFloor.toFixed(2)} U</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>06.6 分潤試算</span><span class="tag warn">僅試算</span></div>
        <div class="kpi-val">${revShareTrial.toFixed(2)} U</div>
        <div class="kpi-sub">按淨費 × ${(s.ops.cfg.revShareRate * 100).toFixed(0)}%，不自動扣款分帳</div>
      </div>
    </div>

    <div class="panel">
      <div class="tabs">
        <button class="tab-btn ${ui.finTab === "markets" ? "active" : ""}" data-a="fin-tab:markets">逐場財務與對帳</button>
        <button class="tab-btn ${ui.finTab === "ledger" ? "active" : ""}" data-a="fin-tab:ledger">會員帳變明細（保留／實收支分列）</button>
        <button class="tab-btn ${ui.finTab === "crosscheck" ? "active" : ""}" data-a="fin-tab:crosscheck">15.14 全站雙向查核與現站映射</button>
      </div>

      ${
        ui.finTab === "markets"
          ? `<div class="table-wrap">
              <table class="el-table">
                <thead>
                  <tr>
                    <th>場次</th>
                    <th>狀態</th>
                    <th>單邊成交量（不重算）</th>
                    <th>吃單手續費</th>
                    <th>作廢退費</th>
                    <th>目前履約款</th>
                    <th>累計派付</th>
                    <th>逐場不變式核對</th>
                  </tr>
                </thead>
                <tbody>
                  ${s.ms
                    .filter((m) => m.on || m.fills.length || m.paid)
                    .map((m) => {
                      const pos = totalPositions(m);
                      const invOk = m.paid ? m.pot === 0 : pos[0] * U === m.pot && pos[1] * U === m.pot;
                      const mRefund = m.paid?.feeRefunds ? m.paid.feeRefunds.reduce((a, b) => a + b, 0) : 0;
                      const mPaid = m.paid ? m.paid.amounts.reduce((a, b) => a + b, 0) : 0;
                      const st = marketStatus(m);
                      return `
                        <tr>
                          <td class="wrap"><strong>${esc(C[m.id].title)}</strong><span class="sub-text">M${m.id} · ${esc(C[m.id].event)}</span></td>
                          <td><span class="tag ${st.cls}">${st.label}</span></td>
                          <td class="nowrap">${marketVolumeShares(m)} 份 ／ ${cashFixed(marketVolumeMicro(m))} U</td>
                          <td class="nowrap">${cashFixed(marketFeesMicro(m))} U</td>
                          <td class="nowrap">${cashFixed(mRefund)} U</td>
                          <td class="nowrap">${cashFixed(m.pot)} U</td>
                          <td class="nowrap">${cashFixed(mPaid)} U</td>
                          <td class="nowrap"><span class="tag ${invOk ? "good" : "danger"}">${invOk ? "Y/N 持倉與履約一致" : "帳差待查"}</span></td>
                        </tr>
                      `;
                    })
                    .join("")}
                </tbody>
              </table>
            </div>`
          : ui.finTab === "ledger"
            ? `<div>
                <div class="toolbar">
                  <div class="toolbar-group">
                    <select id="finMember" aria-label="篩選會員帳變">
                      <option value="all">全部會員</option>
                      ${MEMBERS.map((mb) => `<option value="${mb.id}" ${ui.finMember === String(mb.id) ? "selected" : ""}>${mb.name}（可用 ${cashFixed(available(s, mb.id))} U / 保留 ${cashFixed(s.cash[mb.id] - available(s, mb.id))} U）</option>`).join("")}
                    </select>
                  </div>
                  <span class="text-muted num">三名合成會員現金合計 ${cashFixed(memberCashSum)} U（其中買單保留 ${cashFixed(memberReservedSum)} U）</span>
                </div>
                <div class="table-wrap">
                  <table class="el-table">
                    <thead><tr><th>時間</th><th>會員</th><th>場次</th><th>帳變類別</th><th>金額變動</th><th>關聯參考號</th></tr></thead>
                    <tbody>
                      ${
                        ledgerRows.length === 0
                          ? `<tr><td colspan="6"><div class="empty-box">尚無帳變紀錄。</div></td></tr>`
                          : ledgerRows
                              .map(
                                (r) => `
                                  <tr>
                                    <td class="nowrap">${fmtShort(r.time)}</td>
                                    <td class="nowrap">${MEMBERS[r.u]?.name}（${MEMBERS[r.u]?.code}）</td>
                                    <td class="wrap">${esc(r.marketTitle)}</td>
                                    <td class="nowrap"><span class="tag ${r.kind === "reserve" ? "warn" : r.kind === "payout" || r.kind === "refund" ? "good" : ""}">${r.type}</span></td>
                                    <td class="nowrap ${r.amount > 0 ? "text-good" : r.amount < 0 ? "text-danger" : ""}"><strong>${r.amount > 0 ? "+" : ""}${cashFixed(r.amount)} U</strong></td>
                                    <td><code>${r.ref}</code></td>
                                  </tr>
                                `,
                              )
                              .join("")
                      }
                    </tbody>
                  </table>
                </div>
              </div>`
            : `<div class="panel-body" style="display:grid;gap:14px">
                <div class="split-2">
                  <div class="callout ${auditOk ? "good" : "danger"}">
                    <strong>模組明細 vs 全站合計雙向查核（15.14）</strong>
                    <div class="kv-list" style="margin-top:8px">
                      <div class="kv-row"><span>單邊市場成交量（fillId 不重複計）</span><strong>${uniqueShares} 份 ／ ${cashFixed(uniqueVolumeMicro)} U</strong></div>
                      <div class="kv-row"><span>全站注單明細（含買賣雙側流水）</span><strong>${buildFillRows().length} 筆</strong></div>
                      <div class="kv-row"><span>平台淨實收手續費（納入全站收入）</span><strong>${cashFixed(s.fees)} U</strong></div>
                      <div class="kv-row"><span>履約款（獨立託管，不計營收）</span><strong>${cashFixed(totalPot)} U</strong></div>
                      <div class="kv-row"><span>合併與結算派付（依持倉關聯，不複製至單筆成交）</span><strong>${cashFixed(totalPayout)} U</strong></div>
                    </div>
                  </div>
                  <div class="callout warn">
                    <strong>現站 NGSS3 表格映射狀態（Open 待核對）</strong>
                    <ul style="margin:8px 0 0;padding-left:18px;display:grid;gap:5px">
                      <li><strong>全站注單表頭：</strong>待核對原站單列粒度與有效投注欄名。</li>
                      <li><strong>全站財務報表：</strong>待核對跨期沖正與履約款排除欄位。</li>
                      <li><strong>帳變與敏感匯出：</strong>待核對既有角色權限碼與稽核留存年限。</li>
                      <li><strong>合成帳本備註：</strong>合成池含 3 名會員與 1 組未動用保留槽（1,000 U），首期不開租戶庫存。</li>
                    </ul>
                  </div>
                </div>
              </div>`
      }
    </div>
  `;
}

// ---- Modals / Dialog Actions ----
function openPublishPreviewDialog() {
  const validIds = [...ui.planned].filter((id) => !block(C[id]) && !s.ms[id].on && !closed(s, s.ms[id]));
  const excludedIds = [...ui.planned].filter((id) => !validIds.includes(id));
  const cfg = s.ops.cfg;
  const isSched = ui.publishMode === "schedule";

  openDialog(
    isSched ? "排程發布預覽與確認" : "發布場次預覽與確認",
    `
      <div class="callout info">
        具發布權限者可單人預覽確認發布。執行時將再次驗證截止時間、選項識別與站點範圍；本次不包含租戶庫存投入。
      </div>
      <div class="kv-list">
        <div class="kv-row"><span>執行時區</span><strong>${s.zone}</strong></div>
        <div class="kv-row"><span>發布模式</span><strong>${isSched ? `排程發布（${esc(ui.scheduleAt)}）` : "立即發布"}</strong></div>
        <div class="kv-row"><span>鎖定費率與面值</span><strong>面值 ${cfg.faceValue} U · ${cfg.feeModel === "curve" ? `曲線 k=${cfg.feeK}` : `固定 r=${cfg.feeR}`}</strong></div>
      </div>
      <div>
        <strong>合格待發布場次（${validIds.length} 場）：</strong>
        <ul style="margin:6px 0 0;padding-left:18px">
          ${validIds.map((id) => `<li>M${id} · ${esc(C[id].title)}（截止 ${fmt(C[id].endDate)}）</li>`).join("")}
        </ul>
      </div>
      ${
        excludedIds.length
          ? `<div class="callout warn"><strong>已自動排除異動或不合格項（${excludedIds.length}）：</strong>${excludedIds.map((id) => esc(C[id].title)).join("、")}</div>`
          : ""
      }
    `,
    `
      <button class="btn" data-a="dlg-close">返回調整</button>
      <button class="btn primary" data-a="publish-confirm" ${!validIds.length ? "disabled" : ""}>
        ${isSched ? "確認建立排程" : `確認發布（${validIds.length} 場）`}
      </button>
    `,
  );
}

function openBatchSyncPreview() {
  const ids = [...ui.evChecked].filter((id) => s.ms[id]?.on);
  openDialog(
    `批量同步三方數據預覽（${ids.length} 場）`,
    `
      <div class="callout info">同步只核對三方題目、規則與截止異動，不觸發自動派付。若發現已成交場次題意改變，將自動停盤保留原約並另建 v2 草稿。</div>
      <ul style="margin:0;padding-left:18px">
        ${ids.map((id) => `<li>M${id} · ${esc(C[id].title)}（目前：${marketStatus(s.ms[id]).label}）</li>`).join("")}
      </ul>
    `,
    `
      <button class="btn" data-a="dlg-close">取消</button>
      <button class="btn primary" data-a="batch-sync-confirm">確認執行批量同步</button>
    `,
  );
}

function openBatchRetryPreview() {
  const ids = [...ui.evChecked].filter((id) => s.ms[id]?.on);
  const eligible = [];
  const excluded = [];
  for (const id of ids) {
    const m = s.ms[id];
    const meta = getMeta(m);
    if (m.paid) excluded.push({ id, why: "已結算，避免重複派付" });
    else if (meta.mode === "conflict") excluded.push({ id, why: "結果衝突隔離中" });
    else if (!isClosedEffective(m)) excluded.push({ id, why: "尚未截止" });
    else eligible.push(id);
  }

  openDialog(
    "批量補開獎預覽與二次確認",
    `
      <div class="callout warn">補開獎只會重取官方正式結果並按選項 ID 結算，租戶不可改勝方或金額。</div>
      <div>
        <strong>合格可補開獎（${eligible.length} 場）：</strong>
        ${
          eligible.length
            ? `<ul style="margin:6px 0 0;padding-left:18px">${eligible.map((id) => `<li>M${id} · ${esc(C[id].title)}（履約 ${cashFixed(s.ms[id].pot)} U）</li>`).join("")}</ul>`
            : `<p class="text-muted">無合格場次。</p>`
        }
      </div>
      ${
        excluded.length
          ? `<div class="callout"><strong>排除清單（${excluded.length} 場）：</strong><ul style="margin:6px 0 0;padding-left:18px">${excluded.map((x) => `<li>M${x.id} · ${esc(C[x.id].title)} — ${x.why}</li>`).join("")}</ul></div>`
          : ""
      }
    `,
    `
      <button class="btn" data-a="dlg-close">取消</button>
      <button class="btn primary" data-a="batch-retry-confirm" ${!eligible.length ? "disabled" : ""}>二次確認並執行補開獎</button>
    `,
  );
}

function openMarketInspectDialog(id) {
  const m = s.ms[id];
  const c = C[id];
  const meta = getMeta(m);
  const st = marketStatus(m);
  const pos = totalPositions(m);
  openDialog(
    `場次明細 · M${id}`,
    `
      <div class="kv-list">
        <div class="kv-row"><span>題目（繁中 ／ 原文）</span><strong>${esc(c.title)}<span class="sub-text">${esc(c.en)}</span></strong></div>
        <div class="kv-row"><span>事件與分類</span><strong>${esc(c.group)} / ${esc(c.sub)} · ${esc(c.event)}</strong></div>
        <div class="kv-row"><span>目前狀態 ／ 版本</span><strong><span class="tag ${st.cls}">${st.label}</span> v${meta.version}</strong></div>
        <div class="kv-row"><span>交易截止 ／ 官方開獎</span><strong>${fmt(marketCloseTs(m))} ／ ${fmt(marketOfficialEndTs(m))}</strong></div>
        <div class="kv-row"><span>選項映射 ID</span><strong><code>${c.options.map((o) => `${o.outcome}#${o.id}`).join(" / ")}</code></strong></div>
        <div class="kv-row"><span>鎖定履約款 ／ 持倉</span><strong>${cashFixed(m.pot)} U（YES ${pos[0]} ／ NO ${pos[1]}）</strong></div>
        <div class="kv-row"><span>累計成交 ／ 掛單</span><strong>${marketVolumeShares(m)} 份（${m.fills.length} 筆） ／ 掛單 ${m.orders.length} 筆</strong></div>
        <div class="kv-row"><span>發布鎖定費率</span><strong>面值 ${meta.ruleSnapshot.faceValue} U · ${meta.ruleSnapshot.feeModel === "curve" ? `曲線 k=${meta.ruleSnapshot.feeK}` : `固定 r=${meta.ruleSnapshot.feeR}`}</strong></div>
      </div>
      <div>
        <strong>會員持倉分布（合成帳戶）：</strong>
        <div class="table-wrap" style="margin-top:6px">
          <table class="el-table">
            <thead><tr><th>會員</th><th>YES 持有（鎖定）</th><th>NO 持有（鎖定）</th><th>結算派付狀態</th></tr></thead>
            <tbody>
              ${MEMBERS.map((mb) => {
                const yLock = m.pos[mb.id][0] - free(m, mb.id, 0);
                const nLock = m.pos[mb.id][1] - free(m, mb.id, 1);
                const pState = meta.payoutStates[mb.id];
                return `
                  <tr>
                    <td>${mb.name}（${mb.code}）</td>
                    <td>${m.pos[mb.id][0]}（鎖 ${yLock}）</td>
                    <td>${m.pos[mb.id][1]}（鎖 ${nLock}）</td>
                    <td>${m.paid ? `${cashFixed(m.paid.amounts[mb.id])} U ${pState ? `[${pState === "failed" ? "失敗待補" : pState === "unknown" ? "狀態未知待查" : "已入帳"}]` : "[已入帳]"}` : "未結算"}</td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `,
    `<button class="btn" data-a="dlg-close">關閉</button>`,
  );
}

function openOrderTraceDialog(marketId, seq, u) {
  const m = s.ms[marketId];
  const mb = MEMBERS[u];
  const fills = m.fills.filter((f) => f.seq === seq && (f.taker === u || f.maker === u));
  const openOrder = m.orders.find((o) => o.n === seq && o.u === u);
  const deidRef = `DEID-${site}-M${marketId}-O${seq}-${(u + 7) * 13}`;

  openDialog(
    `客服追單詳情 · ${site}-O${seq}`,
    `
      <div class="callout info">
        <strong>14.4 跨站支援邊界：</strong>下方租戶完整資料僅限本站客服查閱；若需升級系統商技術排查，請只提供去識別參考碼 <code>${deidRef}</code>。
      </div>
      <div class="kv-list">
        <div class="kv-row"><span>會員身分（租戶視角）</span><strong>${mb.name}（${mb.code}）</strong></div>
        <div class="kv-row"><span>場次</span><strong>M${marketId} · ${esc(C[marketId].title)}</strong></div>
        <div class="kv-row"><span>目前持倉（YES / NO）</span><strong>${m.pos[u][0]} / ${m.pos[u][1]}</strong></div>
        <div class="kv-row"><span>剩餘未成交掛單</span><strong>${openOrder ? `${openOrder.sell ? "賣" : "買"} ${sideLabel(openOrder.d)} ${openOrder.q} 份 @ ${px(openOrder.p)} U` : "無剩餘掛單"}</strong></div>
        <div class="kv-row"><span>結算狀態</span><strong>${m.paid ? `${m.paid.void ? "已作廢結算" : `已派付 (${sideLabel(m.paid.d)})`} · 本金 ${cashFixed(m.paid.amounts[u])} U` : marketStatus(m).label}</strong></div>
      </div>
      <div>
        <strong>關聯成交明細（${fills.length} 筆）：</strong>
        ${
          fills.length
            ? `<ul style="margin:6px 0 0;padding-left:18px">${fills
                .map((f) => {
                  const isTaker = f.taker === u;
                  const pVal = isTaker || f.makerSide === f.d ? f.p : 100 - f.p;
                  return `<li>${fmtShort(f.time)} · ${isTaker ? "Taker" : "Maker"} ${sideLabel(isTaker ? f.d : f.makerSide)} ${f.q} 份 @ ${px(pVal)} U（費 ${cashFixed(isTaker ? f.f : 0)} U）</li>`;
                })
                .join("")}</ul>`
            : `<p class="text-muted">此單目前尚未產生成交。</p>`
        }
      </div>
      <div class="field">
        <label>建立客服申訴案件備註</label>
        <input id="ticketSummary" type="text" placeholder="例：會員詢問成交費率或結算差額明細">
      </div>
    `,
    `
      <button class="btn" data-a="dlg-close">關閉</button>
      <button class="btn primary" data-a="create-ticket:${marketId}:${seq}:${u}:${deidRef}">建立客服申訴案件</button>
    `,
  );
}

// ---- CSV Export ----
function downloadCsv(filename, headers, rows) {
  const csv = [headers, ...rows]
    .map((line) => line.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ---- Main Render ----
function render() {
  const app = $("#app");
  if (!app) return;
  document.documentElement.lang = "zh-TW";

  let bodyHtml = "";
  if (page === "events") bodyHtml = renderEventsPage();
  else if (page === "tree") bodyHtml = renderTreePage();
  else if (page === "reviews") bodyHtml = renderReviewsPage();
  else if (page === "settings") bodyHtml = renderSettingsPage();
  else if (page === "log") bodyHtml = renderLogPage();
  else if (page === "help") bodyHtml = renderHelpPage();
  else if (page === "bets") bodyHtml = renderBetsPage();
  else if (page === "finance") bodyHtml = renderFinancePage();

  if(page.endsWith("Site")) bodyHtml=report(page,s,buildFillRows(),MEMBERS,fmt,esc);
  app.innerHTML = `
    <div class="ops-shell">
      ${renderSidebar()}
      <div class="admin-main">
        ${renderTopHeader()}
        <main class="ops-content">
          ${renderWalkthroughBar()}
          ${bodyHtml}
        </main>
      </div>
    </div>
    ${renderDemoFab()}
  `;
  bindReport(render);
}

// ---- Actions Dispatcher ----
function handleAction(actionStr) {
  const parts = actionStr.split(":");
  const cmd = parts[0];

  if (cmd === "dlg-close") {
    closeDialog();
    return;
  }

  if (cmd === "nav") {
    clearReport();
    page = parts[1];
    window.scrollTo(0,0);
    render();
    return;
  }

  if (cmd === "theme-toggle") {
    const isLight = document.documentElement.classList.toggle("light");
    localStorage.setItem("pm5.3-theme", isLight ? "light" : "dark");
    render();
    return;
  }

  if (cmd === "switch-actor") {
    actorId = actorId === "op_a" ? "op_b" : "op_a";
    show(`已切換操作角色為：${currentActor().name}（${currentActor().role}）`);
    render();
    return;
  }

  if (cmd === "fab") {
    fabOpen = !fabOpen;
    render();
    $(fabOpen ? "#actor" : ".demo-fab-btn")?.focus();
    return;
  }

  if (cmd === "walk-toggle") {
    walkthroughOpen = !walkthroughOpen;
    render();
    return;
  }
  if (cmd === "walk-start") {
    walkthroughOpen = true;
    walkthroughStep = 0;
    page = WALKTHROUGH[0].page;
    render();
    return;
  }
  if (cmd === "walk-go") {
    walkthroughStep = Number(parts[1]) || 0;
    render();
    return;
  }
  if (cmd === "walk-prev") {
    walkthroughStep = Math.max(0, walkthroughStep - 1);
    render();
    return;
  }
  if (cmd === "walk-next") {
    if (walkthroughStep >= WALKTHROUGH.length - 1) {
      walkthroughOpen = false;
      show("後台操作導覽已完成。要重看，請從右下角演示工具開啟。");
    } else {
      walkthroughStep += 1;
      page = WALKTHROUGH[walkthroughStep].page;
    }
    render();
    return;
  }

  // Filters & tabs (UI only)
  if (cmd === "ev-tab") {
    ui.evTab = parts[1];
    render();
    return;
  }
  if (cmd === "ev-sel-all") {
    s.ms.filter((m) => m.on).forEach((m) => ui.evChecked.add(m.id));
    render();
    return;
  }
  if (cmd === "ev-sel-clear") {
    ui.evChecked.clear();
    render();
    return;
  }
  if (cmd === "tree-node") {
    ui.treeNode = parts.slice(1).join(":");
    render();
    return;
  }
  if (cmd === "tree-select-all") {
    if (!ui.treePagingComplete) {
      show("來源分頁不完整，已依規則禁用跨頁全選。");
      return;
    }
    const eligible = C.map((_, id) => id).filter((id) => {
      const c = C[id];
      if (ui.treeNode.startsWith("g:") && c.group !== ui.treeNode.slice(2)) return false;
      if (ui.treeNode.startsWith("s:") && `${c.group}/${c.sub}` !== ui.treeNode.slice(2)) return false;
      if (ui.treeNode.startsWith("e:") && `${c.group}/${c.sub}/${c.event}` !== ui.treeNode.slice(2)) return false;
      if (ui.treeSearch && !`${c.group} ${c.sub} ${c.event} ${c.title} ${c.en}`.toLowerCase().includes(ui.treeSearch.toLowerCase())) return false;
      return !block(c) && !s.ms[id].on && !closed(s, s.ms[id]);
    });
    const allIn = eligible.length > 0 && eligible.every((id) => ui.planned.has(id));
    eligible.forEach((id) => (allIn ? ui.planned.delete(id) : ui.planned.add(id)));
    render();
    return;
  }
  if (cmd === "drop") {
    ui.planned.delete(Number(parts[1]));
    render();
    return;
  }
  if (cmd === "rev-tab") {
    ui.reviewTab = parts[1];
    render();
    return;
  }
  if (cmd === "bet-tab") {
    ui.betTab = parts[1];
    render();
    return;
  }
  if (cmd === "fin-tab") {
    ui.finTab = parts[1];
    render();
    return;
  }

  // Dialog openers
  if (cmd === "publish-preview") {
    openPublishPreviewDialog();
    return;
  }
  if (cmd === "batch-sync-preview") {
    openBatchSyncPreview();
    return;
  }
  if (cmd === "batch-retry-preview") {
    openBatchRetryPreview();
    return;
  }
  if (cmd === "inspect-market") {
    openMarketInspectDialog(Number(parts[1]));
    return;
  }
  if (cmd === "trace-order") {
    openOrderTraceDialog(Number(parts[1]), Number(parts[2]), Number(parts[3]));
    return;
  }

  // Publish confirm (immediate or scheduled)
  if (cmd === "publish-confirm") {
    const ids = [...ui.planned].filter((id) => !block(C[id]) && !s.ms[id].on && !closed(s, s.ms[id]));
    if (!ids.length) {
      closeDialog();
      show("無合格待發布場次。");
      return;
    }
    if (ui.publishMode === "schedule") {
      if (!ui.scheduleAt) {
        show("請先選擇排程時間。");
        return;
      }
      commit(
        (z) => {
          z.ops.schedules.unshift({
            id: "SCH-" + Date.now().toString(36).slice(-4).toUpperCase(),
            marketIds: ids,
            runAt: ui.scheduleAt.replace("T", " "),
            createdAt: z.now,
            status: "pending",
          });
          ui.planned.clear();
          page = "events";
        },
        `已建立排程發布（${ids.length} 場），執行時將再次檢核。`,
        { cat: "發布／下架", target: `${ids.length} 場`, detail: `建立排程發布 ${ids.map((i) => C[i].title).join("、")}` },
      );
      closeDialog();
      return;
    }
    commit(
      (z) => {
        const cfg = z.ops.cfg;
        for (const id of ids) {
          publish(z, id, true, 0); // budget ALWAYS 0 — no tenant inventory
          z.ops.markets[id].ruleSnapshot = {
            feeModel: cfg.feeModel,
            feeK: cfg.feeK,
            feeR: cfg.feeR,
            faceValue: cfg.faceValue,
            publishedAt: z.now,
          };
          z.ops.markets[id].mode = "normal";
        }
        ui.planned.clear();
        page = "events";
      },
      `已發布 ${ids.length} 場：${ids.map((id) => C[id].title).join("、")}`,
      { cat: "發布／下架", target: `${ids.length} 場`, detail: `立即發布 ${ids.map((i) => C[i].title).join("、")}` },
    );
    closeDialog();
    return;
  }

  if (cmd === "sched-run") {
    const scId = parts[1];
    commit(
      (z) => {
        const sc = z.ops.schedules.find((x) => x.id === scId && x.status === "pending");
        if (!sc) throw new Error("找不到待執行排程");
        const ok = [];
        const skipped = [];
        for (const id of sc.marketIds) {
          if (!block(C[id]) && !z.ms[id].on && !closed(z, z.ms[id])) {
            publish(z, id, true, 0);
            ok.push(C[id].title);
          } else {
            skipped.push(C[id].title);
          }
        }
        sc.status = "executed";
        return `排程重驗完成：成功發布 ${ok.length} 場${skipped.length ? `，排除 ${skipped.length} 場` : ""}。`;
      },
      "",
      { cat: "發布／下架", target: scId, detail: `執行排程 ${scId}（重驗後發布）` },
    );
    return;
  }

  if (cmd === "sched-del") {
    const scId = parts[1];
    commit(
      (z) => {
        const sc = z.ops.schedules.find((x) => x.id === scId);
        if (sc) sc.status = "cancelled";
      },
      `已取消排程 ${scId}`,
      { cat: "發布／下架", target: scId, detail: `取消排程發布 ${scId}` },
    );
    return;
  }

  // Sync single & batch
  if (cmd === "sync") {
    const id = Number(parts[1]);
    commit(
      (z) => {
        const m = z.ms[id];
        const meta = z.ops.markets[id];
        m.sync = z.now;
        if (meta.pendingSyncChange === "rule_change") {
          meta.pendingSyncChange = null;
          meta.mode = "paused";
          meta.pauseSeverity = "major";
          meta.pauseReason = "三方題意異動，原場停盤並建 v2 草稿";
          m.orders = [];
          meta.draftV2 = {
            createdAt: z.now,
            reason: "供應商修訂判定條件",
            oldTitle: C[id].title,
            newTitle: C[id].title + "（新版判定草稿）",
          };
          meta.lastSyncSummary = "偵測題意異動：已停盤撤餘並另建 v2 草稿";
          return `${C[id].title}：偵測題意變更，已暫停原場、撤銷餘單並另建 v2 草稿（不共用原倉，未派付）。`;
        }
        meta.lastSyncSummary = "同步完成：題目與截止無異動（未派付）";
        return `${C[id].title}：同步完成，題目及截止時間無異動，未觸發派付。`;
      },
      "",
      { cat: "同步／結算", target: `M${id}`, detail: `同步三方數據：${C[id].title}` },
    );
    return;
  }

  if (cmd === "batch-sync-confirm") {
    const ids = [...ui.evChecked].filter((id) => s.ms[id]?.on);
    commit(
      (z) => {
        let changed = 0;
        for (const id of ids) {
          const m = z.ms[id];
          const meta = z.ops.markets[id];
          m.sync = z.now;
          if (meta.pendingSyncChange === "rule_change") {
            meta.pendingSyncChange = null;
            meta.mode = "paused";
            meta.pauseSeverity = "major";
            meta.pauseReason = "批量同步偵測題意異動";
            m.orders = [];
            meta.draftV2 = { createdAt: z.now, reason: "供應商修訂", oldTitle: C[id].title, newTitle: C[id].title + "（v2 草稿）" };
            meta.lastSyncSummary = "已停盤並建 v2 草稿";
            changed += 1;
          } else {
            meta.lastSyncSummary = "批量同步無異動";
          }
        }
        return `批量同步完成：共 ${ids.length} 場（異動停盤 ${changed} 場，未觸發派付）。`;
      },
      "",
      { cat: "同步／結算", target: `批量 ${ids.length} 場`, detail: `批量同步三方數據（${ids.length} 場）` },
    );
    closeDialog();
    return;
  }

  // Retry resolution (single & batch)
  if (cmd === "retry-res") {
    const id = Number(parts[1]);
    commit(
      (z) => {
        const m = z.ms[id];
        if (z.ops.markets[id].mode === "conflict") throw new Error("結果衝突隔離中，請先解除隔離");
        const ok = settle(z, m, C[id].result);
        if (!ok) throw new Error("該場已結算或尚無官方結果");
        m.paid.at = z.now;
        z.ops.markets[id].payoutStates = { 0: "paid", 1: "paid", 2: "paid" };
        return `${C[id].title}：已依官方選項 ID（${C[id].result}）補開獎，勝方 ${sideLabel(m.paid.d)}。`;
      },
      "",
      { cat: "同步／結算", target: `M${id}`, detail: `補開獎並結算：${C[id].title}` },
    );
    return;
  }

  if (cmd === "batch-retry-confirm") {
    const ids = [...ui.evChecked].filter((id) => s.ms[id]?.on);
    commit(
      (z) => {
        let done = 0;
        let skip = 0;
        for (const id of ids) {
          const m = z.ms[id];
          if (!m.paid && isClosedEffective(m) && z.ops.markets[id].mode !== "conflict") {
            settle(z, m, C[id].result);
            m.paid.at = z.now;
            z.ops.markets[id].payoutStates = { 0: "paid", 1: "paid", 2: "paid" };
            done += 1;
          } else {
            skip += 1;
          }
        }
        return `批量補開獎完成：成功結算 ${done} 場，略過 ${skip} 場。`;
      },
      "",
      { cat: "同步／結算", target: `批量 ${ids.length} 場`, detail: `批量補開獎執行` },
    );
    closeDialog();
    return;
  }

  // Retry payout (S02 idempotent retry)
  if (cmd === "retry-pay") {
    const id = Number(parts[1]);
    const m = s.ms[id];
    const ps = getMeta(m).payoutStates;
    const failedList = MEMBERS.filter((mb) => ps[mb.id] === "failed" || ps[mb.id] === "unknown");
    openDialog(
      `補派查單與執行 · M${id}`,
      `
        <div class="callout info">
          依 S02 補派規則：已入帳帳戶自動跳過；失敗帳戶沿用原唯一派付識別補派；狀態未知先自動查原單，防重複入帳。
        </div>
        <div class="table-wrap">
          <table class="el-table">
            <thead><tr><th>會員</th><th>唯一派付識別</th><th>應派本金</th><th>目前狀態</th></tr></thead>
            <tbody>
              ${MEMBERS.map((mb) => {
                const st = ps[mb.id] || "paid";
                return `
                  <tr>
                    <td>${mb.name}（${mb.code}）</td>
                    <td><code>${site}-M${id}-PAY-${mb.id}</code></td>
                    <td>${cashFixed(m.paid.amounts[mb.id])} U</td>
                    <td><span class="tag ${st === "paid" ? "good" : st === "failed" ? "danger" : "warn"}">${st === "paid" ? "已入帳（跳過）" : st === "failed" ? "確認失敗（可補派）" : "狀態未知（先查原單）"}</span></td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      `,
      `
        <button class="btn" data-a="dlg-close">關閉</button>
        <button class="btn primary" data-a="retry-pay-confirm:${id}" ${!failedList.length ? "disabled" : ""}>依原識別查補（${failedList.length} 戶）</button>
      `,
    );
    return;
  }

  if (cmd === "retry-pay-confirm") {
    const id = Number(parts[1]);
    commit(
      (z) => {
        const ps = z.ops.markets[id].payoutStates;
        let retried = 0;
        let checked = 0;
        for (const u of [0, 1, 2]) {
          if (ps[u] === "failed") {
            ps[u] = "paid";
            retried += 1;
          } else if (ps[u] === "unknown") {
            ps[u] = "paid";
            checked += 1;
          }
        }
        return `補派對帳完成：查單確認 ${checked} 戶、補派成功 ${retried} 戶，已成功帳戶已自動跳過。`;
      },
      "",
      { cat: "同步／結算", target: `M${id}`, detail: `執行補派查單並完成逐戶對帳` },
    );
    closeDialog();
    return;
  }

  // Unlist / D1 Transfer-only
  if (cmd === "unlist-dlg") {
    const id = Number(parts[1]);
    const m = s.ms[id];
    const hasPos = m.pot > 0;
    const openBuyRes = m.orders.filter((o) => !o.sell).reduce((a, o) => a + o.p * 10000 * o.q, 0);
    openDialog(
      hasPos ? `一般下架 → 轉為只轉讓（D1）· M${id}` : `一般下架確認 · M${id}`,
      hasPos
        ? `
          <div class="callout warn">
            此場次尚有持倉（履約款 ${cashFixed(m.pot)} U），依 <strong>D1 規則</strong>無法直接移除，將切換為「只轉讓（停止新開倉）」：
            <ul style="margin:6px 0 0;padding-left:18px">
              <li>切換時立即撤銷目前全部 ${m.orders.length} 筆未成交餘單，釋放買單保留款 ${cashFixed(openBuyRes)} U。</li>
              <li>持有人可重新掛售，新買單只能即時承接現有賣單且不留買單。</li>
            </ul>
          </div>
        `
        : `<p>此場次目前無持倉${m.orders.length ? `，將先撤銷 ${m.orders.length} 筆掛單後` : "，將直接"}從本站下架，不再對玩家顯示。</p>`,
      `
        <button class="btn" data-a="dlg-close">取消</button>
        <button class="btn warn" data-a="unlist-confirm:${id}">${hasPos ? "確認切換為只轉讓（D1）" : "確認下架"}</button>
      `,
    );
    return;
  }

  if (cmd === "unlist-confirm") {
    const id = Number(parts[1]);
    commit(
      (z) => {
        const m = z.ms[id];
        const canceled = m.orders.length;
        m.orders = [];
        if (m.pot > 0) {
          z.ops.markets[id].mode = "transfer_only";
          z.ops.markets[id].pauseReason = "有持倉一般下架，僅限既有份額轉讓";
          return `${C[id].title}：已切為只轉讓模式（D1），撤銷 ${canceled} 筆餘單並解鎖資金。`;
        }
        publish(z, id, false, 0);
        return `${C[id].title}：已完成一般下架${canceled ? `（撤銷 ${canceled} 筆掛單）` : ""}。`;
      },
      "",
      { cat: "發布／下架", target: `M${id}`, detail: `執行下架／D1 只轉讓切換：${C[id].title}` },
    );
    closeDialog();
    return;
  }

  // Pause & Resume
  if (cmd === "pause-dlg") {
    const id = Number(parts[1]);
    const m = s.ms[id];
    openDialog(
      `異常停盤確認 · M${id}`,
      `
        <div class="callout danger">停盤後將立即停止撮合、撤銷全部 ${m.orders.length} 筆未成交餘單並釋放保留款；既有成交、持倉與履約款完整保留。</div>
        <div class="field">
          <label>異常等級（影響 14.14 復盤權限）</label>
          <select id="pauseSeverity">
            <option value="tech">一般技術異常（訊號延遲／短暫中斷）</option>
            <option value="major">重大業務異常（賽況爭議／題意待查，強制人工覆核）</option>
          </select>
        </div>
        <div class="field">
          <label>停盤原因</label>
          <input id="pauseReason" type="text" value="來源訊號異常，營運手動停盤">
        </div>
      `,
      `
        <button class="btn" data-a="dlg-close">取消</button>
        <button class="btn danger-solid" data-a="pause-confirm:${id}">確認異常停盤並撤餘</button>
      `,
    );
    return;
  }

  if (cmd === "pause-confirm") {
    const id = Number(parts[1]);
    const severity = $("#pauseSeverity")?.value || "tech";
    const reason = $("#pauseReason")?.value?.trim() || "營運手動停盤";
    commit(
      (z) => {
        const m = z.ms[id];
        const canceled = m.orders.length;
        m.orders = [];
        z.ops.markets[id].mode = "paused";
        z.ops.markets[id].pauseSeverity = severity;
        z.ops.markets[id].pauseReason = reason;
        return `${C[id].title}：已異常停盤並撤銷 ${canceled} 筆餘單。`;
      },
      "",
      { cat: "風控／設定", target: `M${id}`, detail: `異常停盤（${severity === "major" ? "重大異常" : "技術異常"}）：${reason}` },
    );
    closeDialog();
    return;
  }

  if (cmd === "resume-dlg") {
    const id = Number(parts[1]);
    const meta = getMeta(s.ms[id]);
    const modeNote =
      s.ops.cfg.resumeMode === "A" && meta.pauseSeverity === "tech"
        ? "目前為 14.14 選配 A（一般技術異常通過檢查可自動復盤，亦可由人員手動復盤）。"
        : "目前依 14.14 預設 B 須由營運人員檢查原約與資料有效後手動覆核復盤。";
    openDialog(
      `覆核復盤確認 · M${id}`,
      `
        <div class="callout info">${modeNote} 復盤後不會恢復已撤銷之舊掛單。</div>
        <p>確認場次 <strong>${esc(C[id].title)}</strong> 尚未到達截止、原權利與判定條件不變且資料來源恢復正常？</p>
      `,
      `
        <button class="btn" data-a="dlg-close">取消</button>
        <button class="btn success" data-a="resume-confirm:${id}">確認復盤開放交易</button>
      `,
    );
    return;
  }

  if (cmd === "resume-confirm") {
    const id = Number(parts[1]);
    commit(
      (z) => {
        if (isClosedEffective(z.ms[id])) throw new Error("已到達截止時間，不可復盤");
        z.ops.markets[id].mode = "normal";
        z.ops.markets[id].pauseReason = "";
        return `${C[id].title}：已覆核復盤（舊掛單未復活）。`;
      },
      "",
      { cat: "風控／設定", target: `M${id}`, detail: `覆核復盤：${C[id].title}` },
    );
    closeDialog();
    return;
  }

  // Demo Clock & Synthetic Anomaly Injectors
  if (cmd === "sim-time" || cmd === "sim-miss") {
    commit(
      (z) => {
        const nextTs = Math.min(
          ...z.ms
            .filter((v) => v.on && !closed(z, v))
            .map((v) => Date.parse(C[v.id].endDate)),
        );
        if (!Number.isFinite(nextTs)) throw new Error("已無未截止的開放場次");
        advance(z, nextTs);
        let settledCnt = 0;
        if (cmd === "sim-time") {
          for (const v of z.ms) {
            if (
              v.on &&
              closed(z, v) &&
              !v.paid &&
              !["conflict", "retro_close"].includes(z.ops.markets[v.id].mode) &&
              Date.parse(C[v.id].endDate) === z.now
            ) {
              settle(z, v, C[v.id].result);
              v.paid.at = z.now;
              z.ops.markets[v.id].payoutStates = { 0: "paid", 1: "paid", 2: "paid" };
              settledCnt += 1;
            }
          }
        }
        return cmd === "sim-time"
          ? `演示時鐘已推進至 ${fmt(z.now, z.zone)}，完成 ${settledCnt} 場自動結算。`
          : `演示時鐘已推進至 ${fmt(z.now, z.zone)}，已模擬漏接官方結果，請至待補開獎處置。`;
      },
      "",
      { cat: "系統", target: "演示時鐘", detail: cmd === "sim-time" ? "推進截止並自動接收結果" : "推進截止並模擬漏接結果" },
    );
    return;
  }

  if (cmd === "sim-rule-change") {
    commit(
      (z) => {
        const target = z.ms.find((m) => m.on && !closed(z, m));
        if (!target) throw new Error("目前無交易中場次可模擬題意異動");
        z.ops.markets[target.id].pendingSyncChange = "rule_change";
        return `已對「${C[target.id].title}」注入合成題意異動，請點該列「同步三方」觀察停盤與建 v2 草稿。`;
      },
      "",
      { cat: "系統", target: "合成異常", detail: "注入三方題意異動事件" },
    );
    return;
  }

  if (cmd === "sim-retro-close") {
    commit(
      (z) => {
        const target = z.ms.find((m) => m.on && m.fills.length > 0) || z.ms.find((m) => m.on);
        if (!target) throw new Error("無已選場次");
        const oldClose = Date.parse(C[target.id].endDate);
        const newClose = z.now - 15 * 60 * 1000;
        const suspectSeqs = target.fills.map((f) => f.seq);
        target.orders = [];
        z.ops.markets[target.id].mode = "retro_close";
        z.ops.markets[target.id].pauseReason = "D2 追溯提前截止隔離中";
        z.ops.markets[target.id].retroCloseInfo = {
          oldClose,
          newClose,
          suspectFillSeqs: suspectSeqs,
          status: "pending",
        };
        return `已模擬 D2 追溯提前截止：「${C[target.id].title}」隔離 ${suspectSeqs.length} 筆成交，請至「覆核與異常」核對。`;
      },
      "",
      { cat: "覆核／異常", target: "D2 追溯截止", detail: "模擬官方追溯提前截止並隔離可疑成交" },
    );
    return;
  }

  if (cmd === "sim-conflict") {
    commit(
      (z) => {
        const target = z.ms.find((m) => m.on && isClosedEffective(m) && !m.paid);
        if (!target) throw new Error("請先模擬漏接產生待開獎場次");
        z.ops.markets[target.id].mode = "conflict";
        z.ops.markets[target.id].pauseReason = "三方回傳結果與原選項映射衝突";
        return `已對「${C[target.id].title}」注入結果衝突並隔離，補開獎已鎖定，請至「覆核與異常」處置。`;
      },
      "",
      { cat: "覆核／異常", target: "結果衝突", detail: "模擬結果衝突並隔離受影響場次" },
    );
    return;
  }

  if (cmd === "sim-payout-fail") {
    commit(
      (z) => {
        const target = z.ms.find((m) => m.on && m.paid && !hasFailedPayout(m));
        if (!target) throw new Error("目前無已派付場次可模擬部分失敗");
        z.ops.markets[target.id].payoutStates = { 0: "paid", 1: "failed", 2: "unknown" };
        return `已對「${C[target.id].title}」模擬 1 戶失敗、1 戶狀態未知（S02），請點該列「補派」驗收防重查補。`;
      },
      "",
      { cat: "覆核／異常", target: "S02 補派", detail: "模擬部分帳戶派付失敗與未知狀態" },
    );
    return;
  }

  // Conflict & D2 resolution
  if (cmd === "resolve-conflict") {
    const id = Number(parts[1]);
    commit(
      (z) => {
        z.ops.markets[id].mode = "normal";
        z.ops.markets[id].pauseReason = "";
        return `${C[id].title}：已核對官方唯一結果並解除衝突隔離，現可執行補開獎。`;
      },
      "",
      { cat: "覆核／異常", target: `M${id}`, detail: `解除結果衝突隔離：${C[id].title}` },
    );
    return;
  }

  if (cmd === "d2-resolve") {
    const id = Number(parts[1]);
    const decision = parts[2];
    commit(
      (z) => {
        const meta = z.ops.markets[id];
        if (!meta.retroCloseInfo) return;
        meta.retroCloseInfo.status = decision;
        if (decision === "validated") {
          meta.mode = "normal";
          meta.pauseReason = "";
          return `${C[id].title}：D2 可疑成交已依原約認定有效並解除隔離。`;
        }
        return `${C[id].title}：已標記轉差額更正（保留原流水，不直接回滾錢包）。`;
      },
      "",
      { cat: "覆核／異常", target: `M${id}`, detail: `D2 追溯提前截止處置：${decision === "validated" ? "認定有效" : "轉差額更正"}` },
    );
    return;
  }

  // 08A Void & 08B Correction Submit + Dual Review Approve/Reject
  if (cmd === "submit-void") {
    const id = Number(parts[1]);
    const reason = $("#revReason")?.value?.trim();
    if (!reason) {
      show("請填寫正式作廢依據與備註。");
      return;
    }
    const pv = calcVoidPreview(s.ms[id]);
    commit(
      (z) => {
        const revId = "REV-" + Date.now().toString(36).slice(-4).toUpperCase();
        z.ops.reviews.unshift({
          id: revId,
          type: "void",
          marketId: id,
          submitter: currentActor().name,
          createdAt: z.now,
          status: "pending",
          reviewer: null,
          decidedAt: null,
          reason,
          summary: `每份 0.50 U 結算（本金 ${cashFixed(pv.totalPrincipal)} U）+ 退原手續費 ${cashFixed(pv.totalFeeRefund)} U`,
          payload: pv,
        });
        ui.reviewReason = "";
        ui.reviewTab = "queue";
      },
      "已提交 08A 作廢覆核單，請切換至第二名具權限人員覆核。",
      { cat: "覆核／異常", target: `M${id}`, detail: `提交 08A 正式作廢申請：${reason}` },
    );
    return;
  }

  if (cmd === "submit-correct") {
    const id = Number(parts[1]);
    const reason = $("#revReason")?.value?.trim();
    if (!reason) {
      show("請填寫官方更正憑證與原因。");
      return;
    }
    const pv = calcCorrectionPreview(s.ms[id], ui.correctWinner);
    commit(
      (z) => {
        const revId = "REV-" + Date.now().toString(36).slice(-4).toUpperCase();
        z.ops.reviews.unshift({
          id: revId,
          type: "correct",
          marketId: id,
          submitter: currentActor().name,
          createdAt: z.now,
          status: "pending",
          reviewer: null,
          decidedAt: null,
          reason,
          summary: `改判 ${sideLabel(ui.correctWinner)} · 預備款墊付 ${cashFixed(pv.totalReserveNeeded)} U · 待追回 ${cashFixed(pv.totalPendingRecovery)} U`,
          payload: { newWinner: ui.correctWinner, ...pv },
        });
        ui.reviewReason = "";
        ui.reviewTab = "queue";
      },
      "已提交 08B 改判覆核單，請切換至第二名具權限人員覆核。",
      { cat: "覆核／異常", target: `M${id}`, detail: `提交 08B 改判申請（目標：${sideLabel(ui.correctWinner)}）：${reason}` },
    );
    return;
  }

  if (cmd === "rev-approve") {
    const revId = parts[1];
    const actor = currentActor();
    commit(
      (z) => {
        const r = z.ops.reviews.find((x) => x.id === revId && x.status === "pending");
        if (!r) throw new Error("找不到待覆核項目");
        if (r.submitter === actor.name) throw new Error("不可覆核自己提交的申請，請切換操作人員");
        const m = z.ms[r.marketId];
        if (r.type === "void") {
          if (m.paid) throw new Error("該場已完成派付，不可套用 08A 直接作廢");
          const principalArr = [0, 0, 0, 0];
          const feeArr = [0, 0, 0, 0];
          for (let u = 0; u < 4; u++) {
            principalArr[u] = (m.pos[u][0] + m.pos[u][1]) * (U / 2);
            feeArr[u] = m.fills.filter((f) => f.taker === u).reduce((sum, f) => sum + f.f, 0);
            post(z,m,u,"作廢返還",principalArr[u],"P"+m.id);
            post(z,m,u,"退費",feeArr[u],"P"+m.id);
          }
          const totalRefund = feeArr.reduce((a, b) => a + b, 0);
          z.fees -= totalRefund;
          m.pot = 0;
          m.orders = [];
          m.paid = {
            id: "VOID",
            d: -1,
            void: true,
            amounts: principalArr,
            feeRefunds: feeArr,
            at: z.now,
          };
          z.ops.markets[r.marketId].mode = "normal";
          z.ops.markets[r.marketId].payoutStates = { 0: "paid", 1: "paid", 2: "paid" };
        } else {
          // 08B post-payout correction
          const neededU = r.payload.totalReserveNeeded / U;
          if (neededU > z.ops.cfg.reserveBalance) {
            throw new Error("更正預備款不足，已暫停此更正批次，請先補足預備款");
          }
          z.ops.cfg.reserveBalance = +(z.ops.cfg.reserveBalance - neededU).toFixed(2);
          z.ops.markets[r.marketId].corrections.unshift({
            id: "CORR-" + Date.now().toString(36).slice(-4).toUpperCase(),
            newWinner: r.payload.newWinner,
            at: z.now,
            reviewer: actor.name,
            items: r.payload.items.map((it) => ({
              ...it,
              recovered: 0,
              negotiated: false,
            })),
          });
        }
        r.status = "approved";
        r.reviewer = actor.name;
        r.decidedAt = z.now;
        return `已由 ${actor.name} 核准並執行 ${r.id}。`;
      },
      "",
      { cat: "覆核／異常", target: revId, detail: `第二人覆核核准並執行 ${revId}` },
    );
    return;
  }

  if (cmd === "rev-reject") {
    const revId = parts[1];
    const actor = currentActor();
    commit(
      (z) => {
        const r = z.ops.reviews.find((x) => x.id === revId && x.status === "pending");
        if (!r) throw new Error("找不到待覆核項目");
        if (r.submitter === actor.name) throw new Error("不可由提交本人駁回或核准");
        r.status = "rejected";
        r.reviewer = actor.name;
        r.decidedAt = z.now;
      },
      `已駁回覆核單 ${revId}`,
      { cat: "覆核／異常", target: revId, detail: `第二人駁回覆核申請 ${revId}` },
    );
    return;
  }

  if (cmd === "rev-detail") {
    const r = s.ops.reviews.find((x) => x.id === parts[1]);
    if (!r) return;
    openDialog(
      `覆核明細 · ${r.id}`,
      `
        <div class="kv-list">
          <div class="kv-row"><span>類型</span><strong>${r.type === "void" ? "08A 正式作廢" : "08B 改判更正"}</strong></div>
          <div class="kv-row"><span>場次</span><strong>M${r.marketId} · ${esc(C[r.marketId].title)}</strong></div>
          <div class="kv-row"><span>提交人 ／ 覆核人</span><strong>${esc(r.submitter)} ／ ${esc(r.reviewer || "尚未覆核")}</strong></div>
          <div class="kv-row"><span>原因</span><strong>${esc(r.reason)}</strong></div>
          <div class="kv-row"><span>試算摘要</span><strong>${esc(r.summary)}</strong></div>
        </div>
      `,
      `<button class="btn" data-a="dlg-close">關閉</button>`,
    );
    return;
  }

  // D5 Recovery & Negotiation
  if (cmd === "recover-case") {
    const [, mId, corrId, uStr] = parts;
    const u = Number(uStr);
    commit(
      (z) => {
        const corr = z.ops.markets[Number(mId)].corrections.find((x) => x.id === corrId);
        const item = corr?.items.find((x) => x.u === u);
        if (!item) return;
        const remain = item.pendingRecovery - item.recovered;
        const step = Math.min(remain, 30 * U);
        item.recovered += step;
        z.ops.cfg.reserveBalance = +(z.ops.cfg.reserveBalance + step / U).toFixed(2);
        return `已登錄 ${MEMBERS[u].name} 實際追回 ${cashFixed(step)} U，並回補至更正預備款。`;
      },
      "",
      { cat: "覆核／異常", target: corrId, detail: `登錄 08B 追回款回補預備款（${MEMBERS[u].code}）` },
    );
    return;
  }

  if (cmd === "flag-negotiate") {
    const [, mId, corrId, uStr] = parts;
    const u = Number(uStr);
    commit(
      (z) => {
        const corr = z.ops.markets[Number(mId)].corrections.find((x) => x.id === corrId);
        const item = corr?.items.find((x) => x.u === u);
        if (item) item.negotiated = true;
      },
      `已標記 ${MEMBERS[u].name} 為協商／分期案件，依 D5 後續改判轉人工覆核不自動關案。`,
      { cat: "覆核／異常", target: corrId, detail: `標記 D5 協商／分期人工覆核（${MEMBERS[u].code}）` },
    );
    return;
  }

  // Create customer service ticket
  if (cmd === "create-ticket") {
    const [, mId, seq, uStr, deidRef] = parts;
    const summary = $("#ticketSummary")?.value?.trim() || "會員查詢成交與結算明細";
    commit(
      (z) => {
        const tkId = "CS-" + Date.now().toString(36).slice(-4).toUpperCase();
        z.ops.tickets.unshift({
          id: tkId,
          createdAt: z.now,
          memberId: Number(uStr),
          marketId: Number(mId),
          orderSeq: `${site}-O${seq}`,
          status: "處理中",
          summary,
          deidRef,
        });
      },
      "已建立客服申訴案件並生成去識別參考碼。",
      { cat: "覆核／異常", target: `${site}-O${seq}`, detail: `建立客服案件：${summary}` },
    );
    closeDialog();
    return;
  }

  // Settings saves
  if (cmd === "save-fee-cfg") {
    const feeModel = $("#cfgFeeModel").value;
    const faceValue = Number($("#cfgFaceValue").value);
    const feeK = Number($("#cfgFeeK").value);
    const feeR = Number($("#cfgFeeR").value);
    const quick = [0, 1, 2, 3].map((idx) => Number($(`#cfgQuick${idx}`).value));

    // Precision check: F/100 and F/2 must be exact multiples of 0.01 (15.8)
    const fCents = Math.round(faceValue * 100);
    if (!Number.isFinite(faceValue) || faceValue <= 0 || Math.abs(faceValue * 100 - fCents) > 1e-6 || fCents % 100 !== 0) {
      show("面值須能讓 1% 最小報價與半面值在 0.01 U 精確表示（請填 1 U 以上整數）。");
      return;
    }
    if (quick.some((v) => !Number.isFinite(v) || v <= 0) || !(quick[0] < quick[1] && quick[1] < quick[2] && quick[2] < quick[3])) {
      show("四個快捷金額須為嚴格遞增的正數。");
      return;
    }
    commit(
      (z) => {
        z.ops.cfg.feeModel = feeModel;
        z.ops.cfg.faceValue = faceValue;
        z.ops.cfg.feeK = feeK;
        z.ops.cfg.feeR = feeR;
        z.ops.cfg.quickAmounts = quick;
        ui.draftFeeModel = null;
      },
      "已儲存費率與快捷金額（新費率與面值僅套用於新發布場次）。",
      { cat: "風控／設定", target: "費率與快捷金額", detail: `更新費率 ${feeModel}（F=${faceValue}, k=${feeK}, r=${feeR}）, 快捷 [${quick.join(",")}]` },
    );
    return;
  }

  if (cmd === "save-limits") {
    const nextLim = {
      maxOrderAmount: Number($("#limOrderAmt").value),
      maxOrderShares: Number($("#limOrderShares").value),
      maxPosition: Number($("#limPos").value),
      maxOpenBuy: Number($("#limOpenBuy").value),
      maxOpenOrders: Number($("#limOpenOrders").value),
      dailyBuyLimit: Number($("#limDailyBuy").value),
    };
    if (Object.values(nextLim).some((v) => !Number.isFinite(v) || v < 1)) {
      show("所有限額須為大於 0 的數字。");
      return;
    }
    commit(
      (z) => {
        z.ops.cfg.limits = nextLim;
        // D3: immediately re-validate existing open buy orders (oldest first, cancel excess)
        const canceledOrders = [];
        for (const u of [0, 1, 2]) {
          const allOpenBuys = [];
          for (const m of z.ms) {
            for (const o of m.orders) {
              if (o.u === u && !o.sell) allOpenBuys.push({ m, o });
            }
          }
          allOpenBuys.sort((a, b) => a.o.n - b.o.n);
          let usedReserve = 0;
          let count = 0;
          for (const { m, o } of allOpenBuys) {
            const ordAmt = (o.p * 10000 * o.q) / U;
            const exceeds =
              ordAmt > nextLim.maxOrderAmount ||
              o.q > nextLim.maxOrderShares ||
              usedReserve + ordAmt > nextLim.maxOpenBuy ||
              count + 1 > nextLim.maxOpenOrders;
            if (exceeds) {
              m.orders = m.orders.filter((x) => x.n !== o.n);
              canceledOrders.push(`${site}-O${o.n}`);
            } else {
              usedReserve += ordAmt;
              count += 1;
            }
          }
        }
        return canceledOrders.length
          ? `已儲存限額並依 D3 撤銷 ${canceledOrders.length} 筆超額舊買單（${canceledOrders.join("、")}），既有持倉未受影響。`
          : "已儲存站點限額，現有掛單均符合新限額。";
      },
      "",
      { cat: "風控／設定", target: "站點限額", detail: `更新站點交易限額並執行 D3 重驗` },
    );
    return;
  }

  if (cmd === "save-market-limit") {
    const mId = Number($("#selMarketLimit").value);
    const mOrd = $("#mLimOrderAmt").value ? Number($("#mLimOrderAmt").value) : null;
    const mBuy = $("#mLimOpenBuy").value ? Number($("#mLimOpenBuy").value) : null;
    const lim = s.ops.cfg.limits;
    if ((mOrd && mOrd > lim.maxOrderAmount) || (mBuy && mBuy > lim.maxOpenBuy)) {
      show("單場限額只能低於或等於站點預設限額。");
      return;
    }
    commit(
      (z) => {
        z.ops.cfg.marketLimits[mId] = { maxOrderAmount: mOrd, maxOpenBuy: mBuy };
        const m = z.ms[mId];
        let canceled = 0;
        if (m) {
          for (const u of [0, 1, 2]) {
            const buys = m.orders.filter((o) => o.u === u && !o.sell).sort((a, b) => a.n - b.n);
            let sum = 0;
            for (const o of buys) {
              const amt = (o.p * 10000 * o.q) / U;
              if ((mOrd && amt > mOrd) || (mBuy && sum + amt > mBuy)) {
                m.orders = m.orders.filter((x) => x.n !== o.n);
                canceled += 1;
              } else {
                sum += amt;
              }
            }
          }
        }
        return `已套用 M${mId} 單場下調限額${canceled ? `，依 D3 撤銷 ${canceled} 筆超額買單` : "，無超額掛單"}。`;
      },
      "",
      { cat: "風控／設定", target: `M${mId}`, detail: `設定單場下調限額（單筆≤${mOrd ?? "預設"}，未成交買單≤${mBuy ?? "預設"}）` },
    );
    return;
  }

  if (cmd === "toggle-biz") {
    const field = parts[1];
    const currentlyOn = s.ops.cfg.toggles[field];
    const vbCoef = $("#coefValidBet")?.value?.trim() || "";
    const rbCoef = $("#coefRebate")?.value?.trim() || "";

    if (currentlyOn) {
      commit(
        (z) => {
          z.ops.cfg.toggles[field] = false;
        },
        "已關閉此項納入開關。",
        { cat: "風控／設定", target: field, detail: `關閉營運納入開關：${field}` },
      );
      return;
    }

    if (field === "validBet" && (!vbCoef || Number(vbCoef) <= 0)) {
      show("請先填寫大於 0 的有效投注核定係數，再開啟開關。");
      return;
    }
    if (field === "rebate" && (!rbCoef || Number(rbCoef) <= 0)) {
      show("請先填寫大於 0 的洗碼核定係數，再開啟開關。");
      return;
    }

    const labelMap = { affiliate: "代理佣金", validBet: "有效投注", rebate: "洗碼" };
    const riskCopy =
      field === "affiliate"
        ? "開啟代理佣金後，反覆交易可能放大佣金、誘發刷量或關聯帳戶套利。系統按扣退費與沖正後的淨手續費計算。"
        : "開啟有效投注或洗碼後，同一資金反覆轉售可能放大流水、取得返利或提早滿足提款條件。系統以淨實付手續費乘核定係數折算。";

    openDialog(
      `風險確認：開啟「${labelMap[field]}」`,
      `
        <div class="callout danger">${riskCopy}</div>
        <div class="kv-row"><span>目前本站淨實收手續費試算基礎</span><strong>${cashFixed(s.fees)} U</strong></div>
        ${field !== "affiliate" ? `<div class="kv-row"><span>核定折算係數</span><strong>${field === "validBet" ? vbCoef : rbCoef}</strong></div>` : ""}
      `,
      `
        <button class="btn" data-a="dlg-close">取消（維持關閉）</button>
        <button class="btn warn" data-a="toggle-biz-confirm:${field}:${encodeURIComponent(field === "validBet" ? vbCoef : rbCoef)}">確認已評估風險並開啟</button>
      `,
    );
    return;
  }

  if (cmd === "toggle-biz-confirm") {
    const field = parts[1];
    const coef = decodeURIComponent(parts[2] || "");
    commit(
      (z) => {
        z.ops.cfg.toggles[field] = true;
        if (field === "validBet") z.ops.cfg.toggles.validBetCoef = coef;
        if (field === "rebate") z.ops.cfg.toggles.rebateCoef = coef;
      },
      "已完成風險確認並開啟該項設定。",
      { cat: "風控／設定", target: field, detail: `風險確認後開啟 ${field}${coef ? `（係數 ${coef}）` : ""}` },
    );
    closeDialog();
    return;
  }

  if (cmd === "topup-reserve") {
    const amt = Number($("#reserveTopup")?.value);
    if (!Number.isFinite(amt) || amt <= 0) {
      show("請輸入大於 0 的補足金額。");
      return;
    }
    commit(
      (z) => {
        z.ops.cfg.reserveBalance = +(z.ops.cfg.reserveBalance + amt).toFixed(2);
      },
      `已人工補足更正預備款 +${amt.toFixed(2)} U。`,
      { cat: "風控／設定", target: "更正預備款", detail: `人工補足更正預備款 +${amt.toFixed(2)} U` },
    );
    return;
  }

  if (cmd === "save-safety-cfg") {
    const resumeMode = $("#cfgResumeMode").value;
    const floor = Number($("#cfgReserveFloor").value);
    if (!Number.isFinite(floor) || floor < 0) {
      show("請輸入有效的預備款門檻。");
      return;
    }
    commit(
      (z) => {
        z.ops.cfg.resumeMode = resumeMode;
        z.ops.cfg.reserveFloor = floor;
      },
      "已儲存安全復盤策略與預備款告警門檻。",
      { cat: "風控／設定", target: "安全策略", detail: `更新 14.14 復盤策略為 ${resumeMode}、預備款門檻 ${floor} U` },
    );
    return;
  }

  // Bet Masking & Exports
  if (cmd === "toggle-mask") {
    if (ui.betMasked) {
      openDialog(
        "授權明碼檢視與匯出確認（15.15）",
        `<div class="callout warn">依資料合規規則，預設採遮罩檢視與匯出。切換為明碼將記入操作稽核日誌。</div>`,
        `
          <button class="btn" data-a="dlg-close">維持遮罩</button>
          <button class="btn primary" data-a="unmask-confirm">授權切換明碼並留痕</button>
        `,
      );
      return;
    }
    ui.betMasked = true;
    show("已切回預設遮罩檢視。");
    render();
    return;
  }

  if (cmd === "unmask-confirm") {
    ui.betMasked = false;
    commit(
      () => {},
      "已授權切換為明碼檢視並記錄留痕。",
      { cat: "系統", target: "注單明碼授權", detail: "授權開啟注單明碼檢視與匯出（15.15）" },
    );
    closeDialog();
    return;
  }

  if (cmd === "export-bets") {
    const rows = getFilteredFills();
    downloadCsv(
      `pm5-bets-site-${site}-${ui.betMasked ? "masked" : "unmasked"}.csv`,
      ["成交號", "原委託號", "站點", "時間", "會員", "場次", "選項", "買賣", "角色", "單價(U)", "份數", "本金(U)", "手續費(U)", "狀態"],
      rows.map((r) => [
        r.fillId,
        r.orderId,
        site,
        fmt(r.time),
        ui.betMasked ? MEMBERS[r.u]?.masked : MEMBERS[r.u]?.code,
        r.marketTitle,
        sideLabel(r.side),
        r.sell ? "賣出" : "買入",
        r.role,
        px(r.p),
        r.q,
        cashFixed(r.principal),
        cashFixed(r.fee),
        r.status,
      ]),
    );
    commit(
      () => {},
      `已匯出 ${rows.length} 筆注單明細（${ui.betMasked ? "遮罩版" : "授權明碼版"}）。`,
      { cat: "系統", target: "注單匯出", detail: `匯出注單 CSV（${rows.length} 筆，${ui.betMasked ? "遮罩" : "明碼"}）` },
    );
    return;
  }

  if (cmd === "export-finance") {
    const ms = s.ms.filter((m) => m.on || m.fills.length || m.paid);
    downloadCsv(
      `pm5-finance-site-${site}.csv`,
      ["站點", "場次ID", "題目", "狀態", "單邊成交份數", "單邊成交額(U)", "吃單手續費(U)", "履約款(U)", "派付總額(U)"],
      ms.map((m) => [
        site,
        `M${m.id}`,
        C[m.id].title,
        marketStatus(m).label,
        marketVolumeShares(m),
        cashFixed(marketVolumeMicro(m)),
        cashFixed(marketFeesMicro(m)),
        cashFixed(m.pot),
        cashFixed(m.paid ? m.paid.amounts.reduce((a, b) => a + b, 0) : 0),
      ]),
    );
    commit(
      () => {},
      "已匯出逐場財務與對帳報表 CSV。",
      { cat: "系統", target: "財務匯出", detail: `匯出站點 ${site} 逐場財務報表 CSV` },
    );
    return;
  }

  // Reset Site Demo
  if (cmd === "reset") {
    openDialog(
      `重設本站合成示範資料？`,
      `<p>將把 <code>pm5.3-${site}</code> 恢復為初始狀態（與玩家端同步重置），所有操作紀錄、模擬交易與設定將清除。</p>`,
      `
        <button class="btn" data-a="dlg-close">取消</button>
        <button class="btn danger-solid" data-a="reset-confirm">確認重設本站</button>
      `,
    );
    return;
  }

  if (cmd === "reset-confirm") {
    const fresh = hydrate(initial(site));
    const raw = JSON.stringify(fresh);
    localStorage.setItem(key(), raw);
    lastRaw = raw;
    s = fresh;
    ui.evChecked.clear();
    ui.planned.clear();
    closeDialog();
    show(`已重設本站合成示範資料。`);
    render();
  }
}

// ---- Global Event Wiring ----
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-a]");
  if (!el || el.disabled) return;
  handleAction(el.dataset.a);
});

document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset?.evCheck !== undefined) {
    const id = Number(t.dataset.evCheck);
    if (t.checked) ui.evChecked.add(id);
    else ui.evChecked.delete(id);
    render();
    return;
  }
  if (t.dataset?.pick !== undefined) {
    const id = Number(t.dataset.pick);
    if (t.checked) ui.planned.add(id);
    else ui.planned.delete(id);
    render();
    return;
  }
  if (t.id === "actor") {
    actorId = t.value;
    show(`目前操作角色：${currentActor().name}（${currentActor().role}）`);
    render();
    return;
  }
  if (t.id === "evCat") { ui.evCat = t.value; render(); return; }
  if (t.id === "evSort") { ui.evSort = t.value; render(); return; }
  if (t.id === "treeStatus") { ui.treeStatus = t.value; render(); return; }
  if (t.id === "pagingComplete") { ui.treePagingComplete = t.checked; render(); return; }
  if (t.id === "publishMode") { ui.publishMode = t.value; render(); return; }
  if (t.id === "scheduleAt") { ui.scheduleAt = t.value; return; }
  if (t.id === "revMarket") { ui.reviewMarketId = Number(t.value); render(); return; }
  if (t.id === "correctWinner") { ui.correctWinner = Number(t.value); render(); return; }
  if (t.id === "betMember") { ui.betMember = t.value; render(); return; }
  if (t.id === "betMarket") { ui.betMarket = t.value; render(); return; }
  if (t.id === "betSide") { ui.betSide = t.value; render(); return; }
  if (t.id === "finMember") { ui.finMember = t.value; render(); return; }
  if (t.id === "logCat") { ui.logCat = t.value; render(); return; }
  if (t.id === "cfgFeeModel") {
    ui.draftFeeModel = t.value;
    render();
    return;
  }
  if (t.id === "selMarketLimit") {
    ui.selectedMarketLimitId = Number(t.value);
    render();
  }
});

document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "evSearch") {
    ui.evSearch = t.value;
    const pos = t.selectionStart;
    render();
    const inp = $("#evSearch");
    if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
  } else if (t.id === "treeSearch") {
    ui.treeSearch = t.value;
    const pos = t.selectionStart;
    render();
    const inp = $("#treeSearch");
    if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
  } else if (t.id === "betSearch") {
    ui.betSearch = t.value;
    const pos = t.selectionStart;
    render();
    const inp = $("#betSearch");
    if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
  } else if (t.id === "logSearch") {
    ui.logSearch = t.value;
    const pos = t.selectionStart;
    render();
    const inp = $("#logSearch");
    if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
  } else if (t.id === "revReason") {
    ui.reviewReason = t.value;
  } else if (t.id === "calcPrice" || t.id === "calcQty") {
    ui.calcPrice = Number($("#calcPrice")?.value || 60);
    ui.calcQty = Number($("#calcQty")?.value || 100);
    render();
    const focused = $(`#${t.id}`);
    if (focused) focused.focus();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && fabOpen && !document.querySelector("dialog[open]")) {
    fabOpen = false;
    render();
    $(".demo-fab-btn")?.focus();
  }
});

window.addEventListener("storage", (e) => {
  if (e.key === key()) {
    reloadFromStorage();
    closeDialog();
    render();
    show(`已同步本站最新委託、成交與帳本狀態。`);
  }
});

render();
