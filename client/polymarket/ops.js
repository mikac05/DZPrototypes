import { report, bindReport, clearReport, refText } from "./reports.js";
import { AREAS, entryOn, defaultAreas, areaList, areasPage, areaForm, areaError, areaFilter, areaTab } from "./home-areas.js";
import { toZhCN, applyZhCN } from "./zh-cn.js";
import { positionSummary, memberLeg, marketAccounting, post, marketGate, closeAt, setDisplay, setHold, localInstant, scheduleDisplay, runSchedules, updateSource, retryPayout, quarantined, openCase, addQuestion, syncCatalog, cancelOrders, orderCharge, marketFlows, depth, WHY, TERMS, siteId, siteUnit, currencyOf, faceOf, amountOf, termsOf, toWallet } from "./pm5-book.js";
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
  order,
  fee,
} from "./pm5-book.js";
import { CASE_KIND, autoCase, raiseCase, noteCase, releaseCase, closeCase, adoptResult, adjust, credited, reference, entitlement, heldFill, currentResult, enforceLimits, newDay, defaultLimits } from "./pm5-rules.js";

/* =========================================================================
 * PM-V5 Tenant Backoffice (ADMIN ONLY)
 * Shared state key: pm5.7-{site} (A / B / C), synced via localStorage storage event.
 * Uses the shared PM-V5 trading gate. No tenant inventory / market-making supply UI.
 * Synthetic prototype — no external provider, wallet, or network calls.
 * ========================================================================= */

const $ = (sel) => document.querySelector(sel);
const params = new URLSearchParams(location.search);
let lang = params.get("lang") === "zh-CN" ? "zh-CN" : "zh-TW";
const syncLangUrl = () => {
  const p = new URLSearchParams(location.search);
  if (lang === "zh-CN") p.set("lang", "zh-CN");
  else p.delete("lang");
  const qs = p.toString();
  history.replaceState(null, "", qs ? "?" + qs : location.pathname);
};

const MEMBERS = [
  { id: 0, code: "M-1001", name: "會員甲", masked: "M-1***1", note: "合成會員" },
  { id: 1, code: "M-1002", name: "會員乙", masked: "M-1***2", note: "合成會員" },
  { id: 2, code: "M-1003", name: "會員丙", masked: "M-1***3", note: "合成對手" },
];

// Every action needs its own permission; no second person signs off (R1222.1).
const OPERATOR = { id: "op_a", name: "張專員", role: "營運人員" };

const WALKTHROUGH = [
  {
    title: "1 / 5　站點隔離與合成環境",
    page: "events",
    text: "右下角「演示工具」收著官方通知模擬、明暗主題、異常模擬和重設。站點由網址 ?site= 決定，資料存在本機，與玩家端即時同步。首期只做同站會員互撮，不設租戶庫存。",
  },
  {
    title: "2 / 5　來源題庫選題與發布預覽",
    page: "tree",
    text: "勾選合格題目後選擇立即或預約展示。可預先展示未開盤題目，開盤與截止依來源資料生效。",
  },
  {
    title: "3 / 5　已選事件監控、同步與補開獎",
    page: "events",
    text: "異常與待辦場次自動置頂。可從右下角演示工具推進截止或模擬漏接，再實測「同步三方數據」（只核對不派付）、「補開獎」、「補派」與關閉展示。",
  },
  {
    title: "4 / 5　異常案件與營運風控設定",
    page: "reviews",
    text: "先在演示工具模擬官方通知，再到「異常與更正」打開案件。人員核對後採用官方結果、人工調帳、加備註或結案，每一步都留紀錄。到「營運與風控設定」可調整一份總值、費率、快捷金額、限額與佣金開關。",
  },
  {
    title: "5 / 5　查成交與對帳",
    page: "bets",
    text: "「成交明細」查原單與建立客服案件。「投注紀錄」的預測市場分頁只列實際成交。「財務與對帳」分列履約收支、會員交易損益和租戶手續費。",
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
const memberLabel = (u) => { const x = MEMBERS[u]; return x ? `${x.name}（${ui.betMasked ? x.masked : x.code}）` : `會員 ${u + 1}`; };
const cash = (micro) => +(micro / U).toFixed(6);
const cashFixed = (micro) => cash(micro).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:4});
const cur = () => currencyOf(s);
const num = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 4 });
const two = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const px = (p, x) => two((p * faceOf(x)) / 100);
const quote = (p, x) => `${p}%（${px(p, x)} ${cur()}）`;
// Best price a buyer sees who has no order of their own here.
const bestAsk = (m, x) => depth(m, -1, x, false)[0]?.p;
// ?state=reviews opens the page with example cases on separate storage, rebuilt on every load, like the member screen map.
const SAMPLE = params.get("state") === "reviews";
const key = (st = site) => (SAMPLE ? "pm5.7-map-reviews-" : "pm5.7-") + st;

function fmt(ts, tz = s.zone) {
  if (!ts) return "—";
  const d = typeof ts === "number" ? new Date(ts) : new Date(ts);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(lang === "zh-CN" ? "zh-CN" : "zh-TW", {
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
  return new Intl.DateTimeFormat(lang === "zh-CN" ? "zh-CN" : "zh-TW", {
    timeZone: tz,
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
}

function defaultOps(baseState) {
  const { face } = siteUnit(baseState);
  const markets = {};
  for (const m of baseState.ms) {
    markets[m.id] = {
      mode: "normal", // normal | paused
      pauseReason: "",
      pauseSeverity: "tech", // tech | major
      version: 1,
      lastSyncSummary: m.sync ? "最近同步無異動" : "尚未手動同步",
      payoutStates: {}, // { [u]: "paid" | "failed" | "unknown" }
    };
  }
  return {
    cfg: {
      feeModel: "curve",
      feeK: 0.04,
      feeR: 0.02,
      faceValue: face,
      quickAmounts: [10, 50, 100, 200].map((v) => v * face),
      limits: defaultLimits(face),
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
      reserveBalance: 500 * face,
      reserveFloor: 200 * face,
    },
    markets,
    homeAreas: defaultAreas(),
    schedules: [],
    tickets: [],
    auditLog: [],
    timeline: [],
    auditSeq: 0,
    batchSeq: 0,
    lastSupplierSync: null,
    lastSupplierSyncSummary: "",
  };
}

function hydrate(raw) {
  const base = raw || initial(site);
  syncCatalog(base);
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
    base.ops.homeAreas = Array.isArray(base.ops.homeAreas) ? base.ops.homeAreas : defaultAreas();
    base.ops.schedules = Array.isArray(base.ops.schedules) ? base.ops.schedules : [];
    base.ops.tickets = Array.isArray(base.ops.tickets) ? base.ops.tickets : [];
    base.ops.auditLog = Array.isArray(base.ops.auditLog) ? base.ops.auditLog : [];
    base.ops.timeline = Array.isArray(base.ops.timeline) ? base.ops.timeline : [];
    base.ops.auditSeq = Number.isSafeInteger(base.ops.auditSeq) ? base.ops.auditSeq : base.ops.auditLog.length;
    base.ops.batchSeq = Number.isSafeInteger(base.ops.batchSeq) ? base.ops.batchSeq : 0;
    base.ops.lastSupplierSync = base.ops.lastSupplierSync ?? null;
    base.ops.lastSupplierSyncSummary = base.ops.lastSupplierSyncSummary || "";
  }
  return base;
}

// ---- App UI State ----
let site = siteId(params.get("site"));
let lastRaw = localStorage.getItem(key());
let s = hydrate(lastRaw ? JSON.parse(lastRaw) : null);
if(runSchedules(s).length) {
  lastRaw=JSON.stringify(s);
  localStorage.setItem(key(),lastRaw);
}

const routes = new Set(["tree","events","reviews","log","settings","help","bets","finance","homeAreas","betsSite","ledgerSite","gamesSite","dailySite"]);
let page = SAMPLE ? "reviews" : routes.has(params.get("page")) ? params.get("page") : "events"; // events | tree | reviews | settings | log | help | bets | finance
let walkthroughOpen = false;
let fabOpen = false;
let walkthroughStep = 0;
let toastTimer = null;

// Filters & Selections
const ui = {
  evTab: "all", // all | anomaly | open | held | paused | pending | settled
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
  scheduleAt: new Date(s.now + 1800000).toLocaleString("sv-SE", { timeZone: s.zone }).slice(0, 16).replace(" ", "T"),

  reviewTab: "todo", // todo | done
  revSearch: "",
  revDay: "", // site day, empty for all

  betTab: "fills", // fills | orders
  betSearch: "",
  betMember: "all",
  betMarket: "all",
  betSide: "all",
  betMasked: true,

  finTab: "markets", // markets | ledger | crosscheck
  finMember: "all",
  finDay: "", // site day, empty for the running total

  logStart: "",
  logEnd: "",
  logActor: "",
  logOp: "",
  logBiz: "",

  calcPrice: 60,
  calcQty: 100,
  draftFeeModel: null,
  cfgTab: "price",
  selectedMarketLimitId: 0,
};

// Apply saved theme
if (localStorage.getItem("pm5.7-theme") === "light") {
  document.documentElement.classList.add("light");
}

function currentActor() {
  return OPERATOR;
}

function getStatusEl() {
  return $("output[role=status]") || $("output");
}

function show(msg) {
  const el = getStatusEl();
  if (!el) return;
  const text = lang === "zh-CN" ? toZhCN(msg) : msg;
  clearTimeout(toastTimer);
  el.textContent = text;
  toastTimer = setTimeout(() => {
    if (el.textContent === text) el.textContent = "";
  }, 5200);
}

function reloadFromStorage() {
  lastRaw = localStorage.getItem(key());
  s = hydrate(lastRaw ? JSON.parse(lastRaw) : null);
  ui.evChecked.clear();
  ui.planned.clear();
}

function marketBiz(state, id) {
  return `M${id}-v${state.ops?.markets?.[id]?.version || 1}`;
}

function nextAuditId(state) {
  state.ops.auditSeq = (state.ops.auditSeq ?? state.ops.auditLog.length) + 1;
  return `LOG-${String(state.ops.auditSeq).padStart(6, "0")}`;
}

function nextBatchId(state) {
  state.ops.batchSeq = (state.ops.batchSeq ?? 0) + 1;
  return `B-${String(state.ops.batchSeq).padStart(4, "0")}`;
}

function pushTimeline(state, mid, source, text, ref = "") {
  if (!Number.isInteger(mid)) return;
  state.ops.timeline ??= [];
  state.ops.timeline.unshift({
    time: state.now,
    mid,
    source,
    text,
    ref: ref || "",
  });
}

function writeAudit(state, entry, actor = currentActor()) {
  if (!entry) return;
  const row = {
    id: nextAuditId(state),
    time: state.now,
    actor: actor.name,
    role: actor.role,
    module: entry.module || "預測市場",
    op: entry.op || entry.cat || "操作",
    biz: entry.biz || entry.target || "—",
    ip: entry.ip || "10.0.*.*",
    ipLoc: entry.ipLoc || "內網",
    result: entry.result || "成功",
    detail: entry.detail || "",
    before: entry.before ?? null,
    after: entry.after ?? null,
    batchId: entry.batchId || null,
    caseId: entry.caseId || null,
    refCode: entry.refCode || null,
    reason: entry.reason || null,
  };
  state.ops.auditLog.unshift(row);
  state.log.unshift(`${fmt(state.now, state.zone)} · [${row.actor}] ${row.op} ${row.biz}${row.detail ? " · " + row.detail : ""}`);
}

function logRejected(entry) {
  const clone = structuredClone(s);
  writeAudit(clone, { ...entry, result: "拒絕" });
  const serialized = JSON.stringify(clone);
  localStorage.setItem(key(), serialized);
  lastRaw = serialized;
  s = clone;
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
      const meta = clone.ops.markets[m.id];
      m.paused = !!m.hold || meta.mode==="paused";
      if(m.paused || closed(clone,m)) cancelOrders(clone,m,()=>true,closed(clone,m)?"closed":"halt");
      meta.payoutStates=m.paid?.states || meta.payoutStates;
    }
    if (!audit(clone)) { // commit all mutations together
      throw new Error("帳本不變式檢查未通過（總額或錢包餘額異常），已中止寫入。");
    }
    const finalMsg = typeof extraMsg === "string" && extraMsg ? extraMsg : toastMsg;
    if (logInfo) {
      const resolved = typeof logInfo === "function" ? logInfo(clone, finalMsg) : logInfo;
      if (Array.isArray(resolved)) {
        for (const entry of [...resolved].reverse()) writeAudit(clone, entry);
      } else if (resolved) {
        writeAudit(clone, { ...resolved, detail: resolved.detail || finalMsg });
      }
    }
    const serialized = JSON.stringify(clone);
    localStorage.setItem(key(), serialized);
    lastRaw = serialized;
    s = clone;
    if (finalMsg) show(finalMsg);
    render();
    return true;
  } catch (err) {
    syncCatalog(s);
    show(err?.message || "操作未完成，請確認場次狀態與餘額。");
    return false;
  }
}

// ---- Market Status & Metrics Derivation ----
function getMeta(m) {
  return s.ops.markets[m.id];
}

const marketCloseTs = m => closeAt(s,m);
const marketOfficialEndTs = m => m.source.officialEnd;
const isClosedEffective = m => closed(s,m);
const hasFailedPayout = m => !!m.paid?.states?.some(x=>x==="failed" || x==="unknown");
function canResolve(state,m) {
  const meta=state.ops.markets[m.id];
  return (m.on || m.fills.length>0) && !m.paid && closed(state,m) && state.now>=m.source.officialEnd && m.source.fresh &&
    !quarantined(state,m);
}
const known = (m) => m.on || m.fills.length > 0;
const officialD = (m) => ["YES","NO"].indexOf(m.optionMap.find(o=>o.id===C[m.id].result)?.outcome);
function marketStatus(m) {
  const meta=getMeta(m), gate=marketGate(s,m);
  const tag=(code,label,cls,priority=5,reason="")=>({code,label,cls,priority,reason,anomaly:priority<3});
  const c=openCase(s,m), unknown=m.paid?.states?.includes("unknown");
  if(c && !unknown) return tag("case",caseWaits(c)?"異常待處理":"案件待結案",caseWaits(c)?"danger":"warn",caseWaits(c)?0:2,CASE_KIND[c.kind]+"，請到「異常與更正」處理");
  if(m.paid && currentResult(m)===-1) return tag("voided","已作廢","purple",8,m.final?"已依官方更正調整":"");
  if(hasFailedPayout(m)) return tag("payout_issue",unknown?"入帳待查":"派付失敗","danger",0,"先查原單，已入帳者跳過");
  if(m.paid) return tag("settled","已結算 · "+sideLabel(currentResult(m)),"good",8,m.final?"已依官方更正調整":"");
  if(m.questionChanged && gate.code!=="pending") return tag("paused","停止交易","blue",6,"題意變更，依原規則等待開獎");
  if(gate.code==="pending") {
    if(!m.source.fresh) return tag("pending","來源待核對","danger",1,"重查來源後才能派付");
    if(s.now<m.source.officialEnd) return tag("pending","等待開獎","blue",6,"預計 "+fmtShort(m.source.officialEnd));
    if(canResolve(s,m) && meta.blockedResult) return tag("pending","待重新核對","warn",1,"原阻擋已解除，請重查結果");
    if(canResolve(s,m) && meta.missed) return tag("pending","待補開獎","warn",1,"到期未取得結果");
    return tag("pending","結果核對中","blue",6);
  }
  if(gate.code==="paused" || gate.code==="unverified") return tag("paused",gate.issue || "暫停交易","warn",1,meta.pauseReason || "請核對來源");
  if(gate.code==="held") return tag("held","持有至結算","purple",4,"重新開啟展示前不能買賣");
  if(gate.code==="preopen") return tag("preopen","尚未開盤","blue",5,fmtShort(gate.start)+" 開放");
  if(!m.on) return tag("off","未展示","",9);
  return tag("open","交易中","good",4);
}
function pendingSchedule(id) {
  return s.ops.schedules.find(sc=>sc.status==="pending" && sc.marketIds.includes(id));
}
function blockReason(id) {
  const m=s.ms[id];
  return block(C[id]) || (m.on?"已選事件":pendingSchedule(id)?"已預約":closed(s,m)?"已截止":
    m.source.enabled!==true||m.source.closed!==false||!m.source.fresh||!closeAt(s,m)?"來源待核對":"");
}

function marketVolumeShares(m) {
  return m.fills.reduce((sum, f) => sum + f.q, 0);
}

function marketVolumeMicro(m) {
  return m.fills.reduce((sum, f) => sum + amountOf(f.p, f.q, f), 0);
}

function marketFeesMicro(m) {
  return m.fills.reduce((sum, f) => sum + f.f, 0);
}

function totalPositions(m) {
  return m.pos.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1]], [0, 0]);
}

function countPendingTodos() {
  const marketAnomalies = s.ms.filter(m=>(m.on||m.fills.length)&&marketStatus(m).anomaly).length;
  const pendingReviews = (s.cases || []).filter((c) => !c.closedAt).length;
  // One market is one task, even when both pages list it.
  const total = s.ms.filter((m) => openCase(s, m) || (known(m) && marketStatus(m).anomaly)).length;
  return { marketAnomalies, pendingReviews, total };
}

function buildFillRows() {
  const rows=[];
  for(const m of s.ms) for(const f of m.fills) for(const u of [f.maker,f.taker]) {
    const l=memberLeg(f,u), c=C[m.id], meta=getMeta(m);
    const state=m.paid?.states?.[u];
    rows.push({...l,u,side:l.x,marketId:m.id,marketTitle:c.title,event:c.event,version:meta.version,
      fillId:f.ref+"-"+u, tradeId:f.ref, orderId:site+"-O"+l.seq, role:u===f.maker?"Maker":"Taker",
      time:f.time, status:state==="failed"?"派付失敗":state==="unknown"?"入帳待查":
        m.paid?(currentResult(m)===-1?"已作廢":m.final||m.adjust?"已更正":"已結算"):closed(s,m)?"待開獎":"已成交",
      suspect:heldFill(s,m,f)});
  }
  return rows.sort((a,b)=>b.time-a.time || b.seq-a.seq);
}

function buildLedgerRows(){
  // The same entries as 財務管理 → 帳變紀錄 and the member wallet.
  return s.ledger.map(e=>({time:e.time,u:e.u,marketId:e.market,marketTitle:C[e.market].title,
    type:e.type,why:WHY[e.why]?.[0]||"",amount:e.delta,after:e.after,ref:refText(e)}));
}

// ---- Dialog Helpers ----
function openDialog(title, bodyHtml, footHtml) {
  const dlg = $("dialog");
  if (!dlg) return;
  dlg.classList.remove("market-side", "wide");
  dlg.innerHTML = `
    <div class="dlg-head">
      <h2>${title}</h2>
      <button class="btn sm" data-a="dlg-close" aria-label="關閉">✕</button>
    </div>
    <div class="dlg-body">${bodyHtml}</div>
    <div class="dlg-foot">${footHtml || `<button class="btn" data-a="dlg-close">關閉</button>`}</div>
  `;
  if (lang === "zh-CN") applyZhCN(dlg);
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
    reviews: ["預測市場", "異常與更正"],
    settings: ["預測市場", "營運與風控設定"],
    log: ["系統管理", "操作日誌"],
    help: ["預測市場", "操作說明"],
    homeAreas: ["遊戲管理","所有遊戲"],
    betsSite: ["遊戲管理","投注紀錄"],
    ledgerSite: ["財務管理","帳變紀錄"],
    gamesSite: ["報表統計","遊戲統計"],
    dailySite: ["報表統計","營運統計"],
    bets: ["預測市場", "成交明細"],
    finance: ["預測市場", "財務與對帳"],
  };
  return map[page] || ["預測市場", "已選事件"];
}

function renderSidebar() {
  const todos = countPendingTodos();
  const navBtn = (id, label, badge = 0, badgeWarn = false, tag = "") =>
    `<button class="menu-link ${page === id ? "selected" : ""}" data-a="nav:${id}">
      <span>${label}</span>
      ${tag ? `<span class="demo-nav-tag">${esc(tag)}</span>` : badge ? `<span class="menu-badge ${badgeWarn ? "warn" : ""}">${badge}</span>` : ""}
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
            ${navBtn("reviews", "異常與更正", todos.pendingReviews, false)}
            ${navBtn("settings", "營運與風控設定")}
            ${navBtn("bets","成交明細")}
            ${navBtn("finance","財務與對帳")}
            ${navBtn("help","操作說明",0,false,"DEMO")}
          </div>
        </details>
        <details class="menu-group" open><summary>遊戲管理</summary><div class="menu-children">${navBtn("homeAreas","所有遊戲")}${navBtn("betsSite","投注紀錄")}</div></details>
        <details class="menu-group" open><summary>財務管理</summary><div class="menu-children">${navBtn("ledgerSite","帳變紀錄")}</div></details>
        <details class="menu-group" open><summary>報表統計</summary><div class="menu-children">${navBtn("gamesSite","遊戲統計")}${navBtn("dailySite","營運統計")}</div></details>
        <details class="menu-group" open><summary>系統管理</summary><div class="menu-children">${navBtn("log","操作日誌")}</div></details>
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
      <div class="header-right">
        <select id="ops-lang" class="header-select" data-no-i18n aria-label="${lang === "zh-CN" ? "语言" : "語言"}">
          <option value="zh-TW" ${lang === "zh-TW" ? "selected" : ""}>繁體中文</option>
          <option value="zh-CN" ${lang === "zh-CN" ? "selected" : ""}>简体中文</option>
        </select>
      </div>
    </header>
    <nav class="visited" aria-label="已開頁籤">${[...visited].map(([id,label])=>`<button data-a="nav:${id}" class="${id===page?'active':''}">${label}</button>`).join("")}</nav>
  `;
}

function renderDemoFab() {
  const onMarkets = s.ms.filter(m=>m.on||m.fills.length);
  const hasOpen = onMarkets.some(m=>!m.paid && s.now<m.source.officialEnd);
  const canConflict = onMarkets.some((m) => isClosedEffective(m) && !m.paid);
  const canFail = onMarkets.some(m => !m.paid && !getMeta(m).missed && !m.paused && m.pot>0 && m.pos.some(pos=>pos[m.optionMap.find(o=>o.id===C[m.id].result)?.outcome==="NO"?1:0]>0));
  const isLight = document.documentElement.classList.contains("light");
  const noticeMarkets = onMarkets.filter((m) => closed(s, m));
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
          <div class="demo-group">
            <strong>演示時間　${fmt(s.now)}</strong>
            <div class="demo-grid">
              <button class="btn sm" data-a="clock-step:30">前進 30 分鐘</button>
              <button class="btn sm" data-a="clock-next" ${s.ops.schedules.some(sc=>sc.status==="pending")?"":"disabled"}>到下一個預約</button>
            </div>
            <label class="demo-field">來源狀態模擬
              <select id="demoMarket">${s.ms.filter(m=>!block(C[m.id]) && !m.paid).map(m=>`<option value="${m.id}" ${ui.sourceMarket===m.id?"selected":""}>${esc(C[m.id].title)}</option>`).join("")}</select>
            </label>
            <div class="demo-grid">${[["disabled","停用"],["closed","關閉並進行中"],["missing","缺交易開始"],["featured","切換精選"],["stale","中斷更新"],["restore","來源恢復"]].map(([id,label])=>`<button class="btn sm" data-a="source:${id}">${label}</button>`).join("")}</div>
            <small>來源恢復後須人工確認復盤。展示設定不會解除停盤。</small>
          </div>
          <div class="demo-group">
            <span class="demo-group-title">官方通知模擬（作廢或更正結果）</span>
            <label class="demo-field">場次
              <select id="noticeMarket">${noticeMarkets.map(m=>`<option value="${m.id}" ${ui.noticeMarket===m.id?"selected":""}>${esc(C[m.id].title)}</option>`).join("")||'<option value="">尚無已截止場次</option>'}</select>
            </label>
            <div class="demo-grid">
              ${sim("notice:0","更正為 YES",noticeMarkets.some(m=>m.paid))}
              ${sim("notice:1","更正為 NO",noticeMarkets.some(m=>m.paid))}
              ${sim("notice:-1","正式作廢",noticeMarkets.length>0)}
            </div>
            <small>後台只能讀取官方結果，不能自行選擇勝方。</small>
          </div>
          <div class="demo-group">
            <span class="demo-group-title">截止與異常模擬</span>
            <div class="demo-grid">
              ${sim("sim-time", "截止並接收正式結果", hasOpen, "primary")}
              ${sim("sim-miss", "截止並模擬漏接結果", hasOpen, "warn")}
              ${sim("sim-rule-change", "模擬題意變更", hasOpen)}
              ${sim("sim-retro-close", "模擬截止提前", onMarkets.length > 0)}
              ${sim("sim-conflict", "模擬派付前結果改變", canConflict)}
              ${sim("sim-payout-fail", "截止並模擬派付失敗", canFail)}
              ${sim("sim-payout-unknown", "截止並模擬入帳未知", canFail)}
            </div>
            <a class="demo-link" href="${sampleUrl()}">異常與更正範例</a>
          </div>
          <div class="demo-group">
            <label><input type="checkbox" id="pagingComplete" ${ui.treePagingComplete?"checked":""}> 模擬來源分頁完整</label>
            <span class="demo-group-title">頁面</span>
            <div class="demo-row">
              <button class="btn sm ${walkthroughOpen ? "active" : ""}" data-a="walk-toggle">${walkthroughOpen ? "收合操作導覽" : "操作導覽"}</button>
              <button class="btn sm" data-a="theme-toggle">${isLight ? "切換深色" : "切換淺色"}</button>
              <button class="btn sm danger" data-a="reset">重設本站</button>
            </div>
            <div class="demo-row">
              <a class="demo-link" target="_blank" href="../../client/polymarket/self.html?site=${site}&lang=${lang}">玩家端 ↗</a>
              <a class="demo-link" target="_blank" href="../../client/polymarket/team.html?lang=${lang}">團隊手冊 ↗</a>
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
function eventRows() {
  const query=ui.evSearch.trim().toLowerCase();
  return s.ms.filter(m=>m.on || pendingSchedule(m.id) || m.wasShown).map(m=>{
    const c=C[m.id], sc=pendingSchedule(m.id);
    const st=sc?{code:"scheduled",label:"已預約",cls:"blue",priority:3}:marketStatus(m);
    const group=st.code==="case"?(m.paid?"settled":closed(s,m)?"pending":"paused"):
      st.code==="payout_issue"?"pending":st.code==="voided"?"settled":st.code;
    return {m,c,sc,st,group};
  }).filter(({m,c})=>(!ui.evCat||ui.evCat===c.group) &&
    [c.title,c.en,c.group,c.event,c.eventId,"M"+m.id,...c.options.map(o=>o.id)].join(" ").toLowerCase().includes(query))
    .sort((a,b)=>{
      if(ui.evSort==="anomaly" && a.st.priority!==b.st.priority) return a.st.priority-b.st.priority;
      if(ui.evSort==="volume") return marketVolumeShares(b.m)-marketVolumeShares(a.m);
      if(ui.evSort==="pot") return b.m.pot-a.m.pot;
      return marketCloseTs(a.m)-marketCloseTs(b.m);
    });
}
const inTab=(r,k)=>k==="all" || (k==="anomaly"?r.st.anomaly:r.group===k);
const tip=(name,desc)=>`<button type="button" class="help-dot" aria-label="${esc(name)}" data-explain="${esc(desc)}">?</button>`;
function renderEventsPage() {
  const rows=eventRows(), shown=rows.filter(r=>inTab(r,ui.evTab));
  const selectable=shown.filter(r=>r.m.on);
  for(const id of ui.evChecked) if(!selectable.some(r=>r.m.id===id)) ui.evChecked.delete(id);
  const count=ui.evChecked.size;
  const tabs=[["all","全部"],["anomaly","待處理"],["scheduled","已預約"],["preopen","尚未開盤"],["open","交易中"],["held","持有至結算"],["paused","暫停"],["pending","待結果／派付"],["settled","已結算"],["off","未展示"]];
  const skipped=s.ops.schedules.filter(sc=>sc.status==="skipped");
  const groups=new Map();
  for(const row of shown){
    const key=row.c.eventId||"m"+row.m.id;
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  return `<div class="page-head events-head">
    <div><h1>已選事件</h1><span class="text-muted">站點 ${site}　·　${esc(s.zone)}　·　${fmtShort(s.now)}${s.ops.lastSupplierSync ? `　·　上次同步 ${fmtShort(s.ops.lastSupplierSync)}` : ""}</span></div>
    <div class="page-actions">
      <button class="btn" data-a="sync-api-preview" title="手動核對並同步供應商 API 提供的題庫與場次內容（不觸發派付）">↻ 同步供應商 API</button>
      <button class="btn primary" data-a="nav:tree">＋ 新增場次</button>
    </div>
  </div>
  ${skipped.map(sc=>`<div class="callout warn">預約未執行　${sc.results.filter(x=>x.reason).map(x=>esc(C[x.id].title)+" · "+esc(x.reason)).join("、")} <button class="btn sm" data-a="nav:tree">回題庫重選</button> <button class="btn sm" data-a="sched-ack:${sc.id}">知道了</button></div>`).join("")}
  <section class="panel events-panel">
    <div class="tabs" aria-label="場次狀態">${tabs.map(([id,name])=>{
      const n=rows.filter(r=>inTab(r,id)).length;
      if(!n && id!==ui.evTab && !["all","anomaly","scheduled","open","held","settled"].includes(id))return "";
      return `<button data-a="ev-tab:${id}" aria-pressed="${ui.evTab===id}" class="tab-btn ${ui.evTab===id?"active":""}">${name} <span class="tab-count ${id==="anomaly"&&n?"needs-work":""}">${n}</span></button>`;
    }).join("")}</div>
    <div class="toolbar">
      <div class="toolbar-group">
        <input id="evSearch" type="search" aria-label="搜尋事件或題目" placeholder="搜尋事件、題目、來源編號" value="${esc(ui.evSearch)}">
        <select id="evCat" aria-label="分類"><option value="">全部分類</option>${[...new Set(C.map(c=>c.group))].map(g=>`<option value="${esc(g)}" ${ui.evCat===g?"selected":""}>${esc(g)}</option>`).join("")}</select>
        <select id="evSort" aria-label="排序">${[["anomaly","待處理優先"],["close","截止時間"],["volume","成交量"],["pot","履約款"]].map(([key,label])=>`<option value="${key}" ${ui.evSort===key?"selected":""}>${label}</option>`).join("")}</select>
      </div>
      <div class="toolbar-group">${count?`<span>已選 ${count} 題</span><button class="btn sm" data-a="batch-sync-preview">批量同步</button><button class="btn sm" data-a="batch-retry-preview">批量補開獎</button><button class="btn sm" data-a="ev-sel-clear">取消選取</button>`:`<button class="btn sm" data-a="ev-sel-all" ${!selectable.length?"disabled":""}>全選可操作場次</button>`}</div>
    </div>
    <div class="table-wrap"><table class="el-table event-list">
      <thead><tr><th></th><th>事件／題目</th><th>一般展示 ${tip("一般展示","關閉後移出會員列表並撤銷掛單。有人持有的題目改為「持有至結算」，重新開啟前不能買賣。")}</th><th>目前狀態</th><th>最佳買價 ${tip("最佳買價","會員現在買 1 份的最低價，占一份總值的比例。兩邊分開報價，相加不一定是 100%。沒有賣方時顯示 —。")}</th><th>交易截止 ${tip("交易截止","由官方資料決定。活動時間、交易時段及開獎時間可從題目查看。")}</th><th>操作</th></tr></thead>
      ${[...groups.values()].map(list=>`<tbody>
        <tr class="event-group-title"><td colspan="7"><strong>${esc(list[0].c.event)}</strong><span>${esc(list[0].c.group)} / ${esc(list[0].c.sub)}　·　${list.length} 題</span></td></tr>
        ${list.map(renderMarketRow).join("")}</tbody>`).join("")}
    </table></div>${shown.length?"":`<div class="empty-box">沒有符合條件的場次。<button class="btn sm" data-a="ev-clear">重設篩選</button></div>`}
  </section>`;
}
function renderMarketRow({m,c,sc,st}) {
  const id=m.id, meta=getMeta(m), done=closed(s,m)||!!m.paid;
  const btn=(act,label,kind="")=>`<button class="btn sm ${kind}" data-a="${act}:${id}">${label}</button>`;
  const displayed=m.visible;
  const toggle=`<button role="switch" aria-checked="${displayed}" class="display-control" aria-label="${esc(c.title)} 一般展示" data-a="${displayed?"unlist-dlg":"relist"}:${id}" ${done?"disabled":""}><i></i>${displayed?"開啟":"關閉"}</button>`;
  let primary=btn("inspect-market","明細","ghost");
  if(sc) primary=btn("schedule-view","管理預約","primary");
  else if(hasFailedPayout(m) && (!quarantined(s,m) || m.paid.states.includes("unknown"))) primary=btn("retry-pay",m.paid.states.includes("unknown")?"查原單":"補派","primary");
  else if(canResolve(s,m) && (meta.missed||meta.blockedResult)) primary=btn("retry-res","補開獎","primary");
  else if(openCase(s,m)) primary=`<button class="btn sm primary" data-a="case-open:${openCase(s,m).id}">處理案件</button>`;
  else if(!done && m.paused && !marketGate(s,m).issue && !m.questionChanged) primary=btn("resume-dlg","覆核復盤","primary");
  else if(st.anomaly) primary=btn("inspect-market","查看原因","primary");
  else if(st.code==="held") primary=btn("inspect-market","查看持倉","ghost");
  const active=displayed && !m.paused && !done && !sc;
  return `<tr data-market="${id}">
    <td>${m.on?`<input type="checkbox" data-ev-check="${id}" aria-label="選取 ${esc(c.title)}" ${ui.evChecked.has(id)?"checked":""}>`:""}</td>
    <td><button class="subject-link" data-a="inspect-market:${id}">${esc(c.title)}</button>
      ${m.fills.length||m.orders.length?`<span class="sub-text">成交 ${marketVolumeShares(m)} 份　·　掛單 ${m.orders.length} 筆</span>`:""}</td>
    <td>${sc?`<span class="tag blue">預約 ${fmtShort(sc.runAt)}</span>`:toggle}</td>
    <td><span class="tag ${st.cls}">${st.label}</span>${st.reason?`<span class="sub-text">${esc(st.reason)}</span>`:""}</td>
    <td class="quotes">${active?quoteCell(m):"—"}</td>
    <td class="num">${fmtShort(marketCloseTs(m))}</td>
    <td><div class="row-actions">${primary}${active?btn("pause-dlg","停止撮合並撤銷掛單","danger"):""}${m.on?`<button class="btn sm more-btn" data-a="more:${id}" aria-label="${esc(c.title)} 更多操作">⋯</button>`:""}</div></td></tr>`;
}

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

  const marketBlockReason = blockReason;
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
  const plannedArr = [...ui.planned].filter((id) => !marketBlockReason(id));

  return `
    <div class="page-head">
      <div>
        <h1>來源題庫</h1>
        <p>勾選題目，再選擇展示時間。活動及交易時段依來源資料決定。${s.ops.lastSupplierSync ? `　·　上次同步 ${fmtShort(s.ops.lastSupplierSync)}` : ""}</p>
      </div>
      <div class="page-actions">
        <button class="btn" data-a="sync-api-preview" title="手動核對並同步供應商 API 提供的題庫與場次內容（不觸發派付）">↻ 同步供應商 API</button>
        <button class="btn" data-a="nav:events">返回已選事件</button>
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
                <th>事件與題目</th>
                <th>交易截止</th>
                <th>選取資格</th>
              </tr>
            </thead>
            <tbody>
              ${
                matchedIds.length === 0
                  ? `<tr><td colspan="4"><div class="empty-box">目前條件下無來源場次。</div></td></tr>`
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
                              <button class="subject-link" data-a="inspect-market:${id}">${esc(c.title)}</button>
                              <span class="sub-text">${esc(c.event)}</span>
                            </td>
                            <td class="nowrap">${marketCloseTs(s.ms[id]) ? fmtShort(marketCloseTs(s.ms[id])) : "<span class='text-danger'>待確認</span>"}</td>
                            <td class="nowrap">
                              ${
                                !why
                                  ? `<span class="tag good">合格可選</span>`
                                  : s.ms[id].on
                                    ? `<span class="tag blue">${why}</span>`
                                    : `<span class="tag ${pendingSchedule(id)?"blue":"danger"}">${why}</span>`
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
          <h2>待展示場次</h2>
          <span class="tag blue">${plannedArr.length} 場</span>
        </div>
        <div class="panel-body" style="display:grid;gap:12px">
          ${
            plannedArr.length === 0
              ? `<div class="empty-box" style="padding:16px">請勾選合格題目。</div>`
              : `<div class="drawer-list">
                  ${plannedArr
                    .map(
                      (id) => `
                        <div class="drawer-item">
                          <div>
                            <strong>${esc(C[id].title)}</strong>
                            <span class="sub-text">${esc(C[id].event)} · ${fmtShort(marketCloseTs(s.ms[id]))}</span>
                          </div>
                          <button class="btn sm" data-a="drop:${id}">移除</button>
                        </div>
                      `,
                    )
                    .join("")}
                </div>`
          }

          <div class="field">
            <label>展示時間</label>
            <select id="publishMode">
              <option value="now" ${ui.publishMode === "now" ? "selected" : ""}>立即展示</option>
              <option value="schedule" ${ui.publishMode === "schedule" ? "selected" : ""}>預約展示</option>
            </select>
          </div>

          ${
            ui.publishMode === "schedule"
              ? `<div class="field">
                  <label>展示開始（${s.zone}）</label>
                  <input id="scheduleAt" type="datetime-local" value="${esc(ui.scheduleAt)}">
                </div>`
              : ""
          }

          <button class="btn primary" data-a="publish-preview" ${!plannedArr.length ? "disabled" : ""}>
            ${ui.publishMode === "schedule" ? "預覽預約" : "預覽展示"}
          </button>
        </div>
      </aside>
    </div>
  `;
}

// ---- PAGE 3: 異常與更正. One list, one detail dialog, five actions by people, one log per case. ----
const ACT = { notice: "後續通知", open: "人工開案", note: "備註", release: "解除隔離", adopt: "採用官方結果", adjust: "人工調帳", close: "結案" };
const actLabel = (c, e) => (e === c.log[0] && e.act === "notice" ? "系統開案" : ACT[e.act]);
const caseCause = (c) => c.log[0].text || c.log[0].reason; // why it was opened; later notices never replace it
const resultLabel = (d) => (d == null ? "未定" : sideLabel(d));
const caseById = (z, id) => (z.cases || []).find((c) => c.id === id);
// Waiting until a person has dealt with the latest notice and payouts are no longer held.
const caseWaits = (c) => c.hold || ["notice", "open"].includes(c.log.at(-1).act);
const caseState = (c) => (c.closedAt ? ["已結案", ""] : caseWaits(c) ? ["待處理", "danger"] : ["待結案", "warn"]);
const clearReviewFilter = () => Object.assign(ui, { revSearch: "", revDay: "" });
const reviewMatch = (c) => (!ui.revDay || siteDay(c.openedAt) === ui.revDay) &&
  `${c.id} ${marketBiz(s, c.market)} ${C[c.market].title}`.toLowerCase().includes(ui.revSearch.trim().toLowerCase());
const signedU = (n) => `${n > 0 ? "+" : ""}${cashFixed(n)} ${cur()}`;
const logText = (e) => e.act === "adopt" ? `採用官方結果：${sideLabel(e.d)}`
  : e.act === "adjust" ? e.rows.map((x) => `${memberLabel(x.u)} ${x.amount > 0 ? "補派" : "追回"} ${cashFixed(Math.abs(x.amount))} ${cur()}${x.basis ? `（${x.basis}）` : ""}`).join("；")
  : e.text;
const sampleUrl = () => `?state=reviews&site=${site}&lang=${lang}`;
function renderReviewsPage() {
  const all = s.cases || [], done = ui.reviewTab === "done", list = all.filter((c) => !!c.closedAt === done), open = all.filter((c) => !c.closedAt).length;
  const tab = (id, label, n, cls = "") => `<button class="tab-btn ${ui.reviewTab === id ? "active" : ""}" data-a="rev-tab:${id}">${label} <span class="tab-count ${cls}">${n}</span></button>`;
  return `
    <div class="page-head">
      <div>
        <h1>異常與更正</h1>
        <p>官方異動需要人判斷時，系統先停盤、暫停派付並開案，之後由人員處理。每一步都留在處理紀錄。</p>
      </div>
      <div class="page-actions">${maskButton()}<button class="btn sm primary" data-a="case-new">人工開案</button></div>
    </div>
    ${SAMPLE ? `<div class="callout info" style="margin-bottom:12px">這是範例資料，可以直接操作，重新整理就會還原，不影響一般演示。<a href="?site=${site}&lang=${lang}&page=reviews">回到一般演示</a></div>` : ""}
    <div class="panel events-panel">
      <div class="tabs">${tab("todo", "待處理", open, open ? "needs-work" : "")}${tab("done", "已結案", all.length - open)}</div>
      <div class="panel-body">${renderCases(list, done)}</div>
    </div>
  `;
}
function renderCases(list, done) {
  if (!list.length) return `<div class="empty-box">${done ? "尚無已結案的案件。" : `目前沒有待處理的案件。<a href="${sampleUrl()}">看範例</a>，或從右下角「演示」模擬官方通知與來源異常。`}</div>`;
  const days = [...new Set(list.map((c) => siteDay(c.openedAt)))].sort().reverse(), rows = list.filter(reviewMatch);
  return `<div class="toolbar review-filter"><div class="toolbar-group">
      <input id="revSearch" type="search" aria-label="搜尋場次或案件編號" placeholder="搜尋場次或案件編號" value="${esc(ui.revSearch)}" style="width:220px">
      <select id="revDay" aria-label="篩選開案日期"><option value="">全部日期</option>${days.map((d) => `<option value="${d}" ${ui.revDay === d ? "selected" : ""}>${d}</option>`).join("")}</select>
    </div></div>
    <div class="table-wrap"><table class="el-table"><thead><tr><th>案件／開案時間</th><th>場次</th><th>類型</th><th>開案原因 ${tip("開案原因", "系統開案時自動寫「欄位：原值 → 新值」。收到作廢或不同的官方結果、提前的截止時間之後已有成交、已成交的題目被修改，才會自動開案。人工開案則是人員填寫的原因。")}</th><th>狀態</th><th>最近處理</th><th>操作</th></tr></thead>
    <tbody>${rows.map(caseRow).join("") || `<tr><td colspan="7"><div class="empty-box">沒有符合條件的紀錄。</div></td></tr>`}</tbody></table></div>`;
}
function caseRow(c) {
  const later = c.log.slice(1).filter((e) => e.act === "notice"), last = c.log.findLast((e) => !["notice"].includes(e.act)), [label, cls] = caseState(c);
  return `<tr data-case="${c.id}" data-kind="${c.kind}"><td class="nowrap"><code>${c.id}</code><span class="sub-text">${fmtShort(c.openedAt)}</span></td>
    <td class="wrap"><strong>${esc(C[c.market].title)}</strong><span class="sub-text">${marketBiz(s, c.market)}</span></td>
    <td class="nowrap"><span class="tag">${CASE_KIND[c.kind]}</span></td>
    <td class="wrap">${esc(caseCause(c))}${later.length ? `<span class="sub-text">後續通知 ${later.length} 則，最新：${esc(later.at(-1).text)}</span>` : ""}</td>
    <td class="nowrap"><span class="tag ${cls}">${label}</span></td>
    <td class="nowrap">${last ? `${ACT[last.act]}<span class="sub-text">${esc(last.by)}　${fmtShort(last.at)}</span>` : "尚未處理"}</td>
    <td><button class="btn sm ${c.closedAt ? "ghost" : "primary"}" data-a="case-open:${c.id}">${c.closedAt ? "查看紀錄" : "處理"}</button></td></tr>`;
}
const factList = (rows) => `<div class="kv-list">${rows.map(([a, b]) => `<div class="kv-row"><span>${a}</span><strong>${esc(b)}</strong></div>`).join("")}</div>`;
const caseReason = () => {
  const el = $("#caseReason"), v = el?.value?.trim() || "";
  if (!v) { show("請填寫原因與依據。"); el?.focus(); }
  return v;
};
const caseReasonField = (hint, label = "原因與依據") => `<div class="field"><label>${label} <span class="text-danger">*</span></label><input id="caseReason" type="text" placeholder="${hint}"></div>`;
// Everyone who traded or holds. d previews a result that is not in effect yet.
function memberTable(m, { d = currentResult(m), input = false } = {}) {
  const seen = new Set(m.fills.flatMap((f) => [f.maker, f.taker])), preview = d !== currentResult(m);
  const people = MEMBERS.filter((x) => seen.has(x.id) || m.adjust?.credits[x.id] || m.adjust?.recovered[x.id]).map((x) => x.id);
  const money = (v) => (v == null ? "—" : `${cashFixed(v)} ${cur()}`);
  const rows = people.map((u) => {
    const owed = d == null ? null : entitlement(m, u, d), paid = m.paid?.amounts[u] || 0, fixed = credited(m, u) - paid;
    const diff = preview && m.paid ? owed - paid - fixed : reference(m, u);
    return `<tr data-member="${u}"><td class="nowrap">${memberLabel(u)}</td><td class="nowrap">${m.pos[u].join(" / ")}</td><td class="nowrap">${money(owed)}</td><td class="nowrap">${money(paid)}</td><td class="nowrap">${fixed ? signedU(fixed) : "—"}</td>
      <td class="nowrap ${diff > 0 ? "text-good" : diff < 0 ? "text-danger" : ""}"><strong>${diff == null ? "—" : diff ? signedU(diff) : `0.00 ${cur()}`}</strong></td>${input ? `
      <td><input class="adj-amount" type="number" step="0.01" aria-label="本次調帳" style="width:90px" value="${diff > 0 ? diff / U : ""}"></td><td><input class="adj-basis" type="text" aria-label="說明或同意依據" placeholder="追回必填" style="width:130px"></td>` : ""}</tr>`;
  }).join("");
  return people.length ? `<div class="table-wrap"><table class="el-table"><thead><tr><th>會員</th><th>現持 YES / NO</th><th>應得</th><th>已派付</th><th>已調帳</th><th>參考差額</th>${input ? "<th>本次調帳（${cur()}）</th><th>說明或同意依據</th>" : ""}</tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="empty-box">這場沒有會員成交。</div>`;
}
function caseFacts(c, m) {
  const late = m.fills.filter((f) => c.newClose && f.time >= c.newClose).length;
  return [["場次", `${C[m.id].title}（${marketBiz(s, m.id)}）`], ["類型／狀態", `${CASE_KIND[c.kind]}　·　${caseState(c)[0]}`], ["開案原因", caseCause(c)],
    ["目前生效結果", m.paid ? sideLabel(currentResult(m)) : "尚未派付"],
    ...(c.results.length ? [["已收到的官方結果", c.results.map((r) => `${sideLabel(r.d)}（${fmtShort(r.at)}）`).join("、")]] : []),
    ...(c.newClose ? [["新截止後的成交", `${late} 筆（${fmtShort(c.newClose)} 起）`]] : []),
    ["官方開獎", fmt(m.source.officialEnd)], ["在倉履約款", cashFixed(m.pot) + " " + cur()]];
}
function openCaseDetail(id) {
  const c = caseById(s, id), m = s.ms[c.market], early = s.now < m.source.officialEnd;
  const b = (act, label, cls = "", off = false) => `<button class="btn sm ${cls}" data-a="case-act:${act}:${id}" ${off ? "disabled" : ""}>${label}</button>`;
  const picks = [...new Set(c.results.map((r) => r.d))].filter((d) => d !== currentResult(m));
  const acts = c.closedAt ? "" : picks.map((d) => `<button class="btn sm primary" data-a="case-act:adopt:${id}:${d}" ${early ? "disabled" : ""}>採用官方結果 ${sideLabel(d)}</button>`).join("") +
    (c.hold && (m.paid || !c.results.length) ? b("release", m.paid ? "維持原結果" : "解除隔離", picks.length ? "" : "primary") : "") +
    b("adjust", "人工調帳") + b("note", "加備註") + (c.hold ? "" : b("close", "結案"));
  openDialog(`案件 ${id}`, `${factList(caseFacts(c, m))}
    ${acts ? `<div class="ops-links">${acts}<button class="btn sm" data-a="view-fills:${m.id}">查看成交明細</button></div>` : ""}
    ${picks.length && early && !c.closedAt ? `<div class="callout info">還沒到官方開獎時刻，時間到了才能採用官方結果。</div>` : ""}
    ${memberTable(m)}
    <strong>處理紀錄</strong>
    <ul class="timeline-list case-log">${c.log.toReversed().map((e) => `<li class="timeline-item"><div class="timeline-meta"><span class="tag">${actLabel(c, e)}</span><span>${esc(e.by)}</span><time>${fmt(e.at)}</time></div>
      ${logText(e) ? `<div class="timeline-text">${esc(logText(e))}</div>` : ""}${e.reason ? `<div class="timeline-text">${{ note: "", open: "開案原因：" }[e.act] ?? "原因："}${esc(e.reason)}</div>` : ""}</li>`).join("")}</ul>`,
    `<button class="btn" data-a="dlg-close">關閉</button>`);
  $("dialog").classList.add("wide");
}
const ack = (text) => `<label class="case-ack"><input id="caseAck" type="checkbox"> ${text}</label>`;
function openCaseAction(act, id, d) {
  const c = caseById(s, id), m = s.ms[c.market], left = MEMBERS.filter((x) => reference(m, x.id)), unused = c.results.length && c.results.at(-1).d !== currentResult(m);
  const [title, ok, body, hint] = {
    adopt: () => [`採用官方結果 ${sideLabel(d)}`, "確認採用", `<div class="callout info">${m.paid
      ? `確認後目前結果改為 ${sideLabel(d)}，舊批次停止補派${m.pot ? `，沒入帳的 ${cashFixed(m.pot)} ${cur()} 轉入更正預備款` : ""}。會員的差額不會自動入帳，請接著做「人工調帳」。`
      : d === -1 ? `確認後立即入帳：YES、NO 每份各付 ${px(50, m)} ${cur()}。` : `確認後立即派付：${sideLabel(d)} 每份 ${num(faceOf(m))} ${cur()}。`}${d === -1 && !m.paid?.feeRefunds ? "全場原手續費一併退回。" : ""}</div>${memberTable(m, { d })}`, "例：供應商確認修訂版為正式結果"],
    release: () => [m.paid ? "維持原結果" : "解除隔離", "確認", `<div class="callout info">${m.paid ? "結果不變，沒入帳的派付可以繼續補派。" : m.questionChanged ? "這場不再恢復交易，到開獎時依原規則的官方結果派付。" : "解除後照原流程結算。還沒截止的場次仍是停盤，要恢復交易請到「已選事件」覆核復盤。"}</div>`, "例：依原約第 3 條，通知前成交有效"],
    adjust: () => ["人工調帳", "確認調帳", `<div class="callout info">正數從更正預備款補派，負數從會員錢包追回並回補預備款。追回要先取得會員同意，並填同意依據。不調整的留空。</div>
      ${factList([["更正預備款", two(s.ops.cfg.reserveBalance) + " " + cur()]])}${memberTable(m, { input: true })}`, "例：供應商修訂版正式更正，依差額補派"],
    note: () => ["加備註", "儲存備註", "", "例：已聯絡供應商確認，等候回覆"],
    close: () => ["結案", "確認結案", `<div class="callout ${left.length || unused ? "warn" : "info"}">${unused ? `最新的官方結果 ${sideLabel(c.results.at(-1).d)} 沒有採用，結案後維持 ${sideLabel(currentResult(m))}。` : ""}${left.length
      ? `還有參考差額：${left.map((x) => `${memberLabel(x.id)} ${signedU(reference(m, x.id))}`).join("、")}。結案後，沒追回的由租戶承擔。` : ""}${left.length || unused ? "" : "結案後只能查看紀錄。之後有新異動會另開案件。"}</div>`, "例：差額已補派，會員同意返還並入帳"],
  }[act]();
  openDialog(title, `${factList([["案件", id], ["場次", C[m.id].title]])}${body}${caseReasonField(hint, act === "note" ? "備註" : "原因與依據")}
    ${["adopt", "adjust"].includes(act) ? ack("已核對結果與金額，確認後不能撤回") : ""}`,
    `<button class="btn" data-a="case-open:${id}">返回</button><button class="btn primary" data-a="case-do:${act}:${id}${d == null ? "" : ":" + d}">${ok}</button>`);
  if (["adopt", "adjust"].includes(act)) $("dialog").classList.add("wide");
}
// The only code that changes a case. The example data runs through it too.
function caseStep(z, act, id, reason, { d, rows } = {}) {
  const c = caseById(z, id), m = z.ms[c.market], meta = z.ops.markets[m.id], cfg = z.ops.cfg, who = { by: currentActor().name, reason };
  if (c.closedAt) throw Error("案件已結案，請重新整理");
  const reserve = Math.round(cfg.reserveBalance * U);
  if (act === "note") noteCase(z, m, who);
  else if (act === "close") closeCase(z, m, who);
  else if (act === "adjust") cfg.reserveBalance = adjust(z, m, rows, reserve, who) / U;
  else if (act === "adopt") cfg.reserveBalance = adoptResult(z, m, d, reserve, who) / U;
  else {
    releaseCase(z, m, who);
    if (!m.paid && z.now >= m.source.officialEnd) meta.blockedResult = true; // the result is fetched again, not assumed
  }
  const text = logText(c.log.at(-1));
  pushTimeline(z, m.id, "人員", `${ACT[act]}${text ? "：" + text : ""}`, id);
  return `${ACT[act]}已記錄${text ? `：${text}` : ""}。`;
}
function runCaseAction(act, id, d) {
  const reason = caseReason();
  if (!reason) return;
  if ($("#caseAck") && !$("#caseAck").checked) return show("請先勾選已核對結果與金額。");
  const rows = [...document.querySelectorAll("dialog [data-member]")].filter((tr) => tr.querySelector(".adj-amount")).map((tr) => ({ u: Number(tr.dataset.member),
    amount: toWallet(Number(tr.querySelector(".adj-amount").value || 0) * U), basis: tr.querySelector(".adj-basis").value.trim() }));
  const snap = (z) => { const c = caseById(z, id), m = z.ms[c.market]; return { state: caseState(c)[0], result: resultLabel(currentResult(m)), reserveU: z.ops.cfg.reserveBalance }; };
  const before = snap(s);
  if (commit((z) => caseStep(z, act, id, reason, { d, rows }), "", (z, detail) => ({ op: "異常案件 · " + ACT[act], biz: marketBiz(z, caseById(z, id).market), caseId: id, reason, before, after: snap(z), detail })))
    openCaseDetail(id);
}
// A provider change, or a person, stops the market and opens its case.
function openIssue(z, m, kind, text, opt = {}) {
  const c = raiseCase(z, m, kind, text, opt), meta = z.ops.markets[m.id];
  if (!m.paid && !closed(z, m)) Object.assign(meta, { mode: "paused", pauseReason: CASE_KIND[kind] });
  pushTimeline(z, m.id, opt.who ? "人員" : "來源", `${CASE_KIND[kind]}：${text || opt.who.reason}`, c.id);
  return c;
}
function openNewCase() {
  const list = s.ms.filter((m) => known(m) && !openCase(s, m));
  openDialog("人工開案", `<div class="callout info">開案後，這場會先停盤、撤銷掛單並暫停派付。已經派付完成的場次只建立案件。</div>
    <div class="field"><label>場次</label><select id="caseMarket">${list.map((m) => `<option value="${m.id}">${esc(C[m.id].title)}</option>`).join("")}</select></div>${caseReasonField("例：客服案件 CS-1019，會員反映結果有誤", "開案原因")}`,
    `<button class="btn" data-a="dlg-close">取消</button><button class="btn primary" data-a="case-new-save" ${list.length ? "" : "disabled"}>確認開案</button>`);
}
function saveNewCase() {
  const reason = caseReason(), mId = Number($("#caseMarket").value);
  if (!reason) return;
  let id;
  if (commit((z) => { id = openIssue(z, z.ms[mId], "manual", "", { who: { by: currentActor().name, reason } }).id; return `已開案 ${id}。`; }, "",
    (z) => ({ op: "異常案件 · 人工開案", biz: marketBiz(z, mId), caseId: id, reason }))) openCaseDetail(id);
}
// ---- PAGE 4: 營運與風控設定 (Settings & Risk) ----
const cfgTerms = () => termsOf(s.ops.cfg);
const faceLabel = (x) => `一份 ${num(faceOf(x))} ${cur()}`;
// Suggested face value: the smallest quick amount should buy about ten shares.
const suggestedFace = (quick) => Math.max(1, 10 ** Math.floor(Math.log10(Math.max(1, quick / 10)) + 1e-9));
const termsLabel = (x) => `${faceLabel(x)} · ${feeLabel(x)}`;
const feeLabel = (f) => f.model === "fixed" ? `固定 r = ${f.r}` : `曲線 k = ${f.k}`;
const SETTING_TABS = [["price", "報價與費率"], ["limits", "交易限額"], ["market", "單場調整"], ["safety", "停盤與預備款"], ["bonus", "佣金與洗碼"]];
// Reads the form as typed, so the panel on the right answers before anything is saved.
function priceDraft() {
  const v = (id, saved) => ($(id) ? $(id).value : String(saved)).trim(), cfg = s.ops.cfg;
  return {
    face: Number(v("#cfgFaceValue", cfg.faceValue)),
    quick: cfg.quickAmounts.map((q, n) => Number(v("#cfgQuick" + n, q))),
    model: ui.draftFeeModel || cfg.feeModel,
    k: Number(v("#cfgFeeK", cfg.feeK)),
    r: Number(v("#cfgFeeR", cfg.feeR)),
  };
}
function priceProblem({ face, quick, k, r }) {
  if (!Number.isInteger(face) || face < 1 || face > 1000000) return "一份總值須為 1 至 1,000,000 的整數。";
  if (quick.some((v) => !Number.isFinite(v) || v <= 0) || quick.some((v, n) => n && v <= quick[n - 1])) return "四個快捷金額須為正數，並由小到大。";
  if (quick[0] < face || s.ops.cfg.limits.maxOrderAmount < face) return "最小快捷金額和單筆金額上限都不能低於一份總值，否則會員可能買不到 1 份。";
  if (!(k >= 0 && k <= 0.2) || !(r >= 0 && r <= 0.1)) return "係數 k 須為 0 至 0.2，固定費率 r 須為 0 至 0.1。";
  if ([k, r].some((v) => +v.toFixed(4) !== v)) return "費率最多 4 位小數。";
  return "";
}
function sharesFor(amount, p, t) {
  const cost = (q) => amountOf(p, q, t) + fee(p, q, t);
  let q = Math.floor((amount * U) / cost(1));
  while (q > 0 && cost(q) > amount * U) q--;
  return { q, cost: cost(q) / U };
}
function pricePreview(d = priceDraft()) {
  const bad = priceProblem(d);
  if (bad) return `<div class="callout danger" id="faceNote" role="status">${bad}</div>`;
  const { face } = d, p = Math.min(99, Math.max(1, Math.round(ui.calcPrice) || 60)), q = Math.max(1, Math.round(ui.calcQty) || 100),
    min = sharesFor(d.quick[0], 50, d), want = suggestedFace(d.quick[0]), line = (k, v) => `<div class="kv-row"><span>${k}</span><strong class="num">${v}</strong></div>`;
  return `<div class="price-chip" aria-hidden="true"><span>YES</span><b>${p}%<small>${px(p, d)} ${cur()}</small></b></div>
    <div class="kv-list">
      ${line("買價範圍", `1%–99%，即 ${px(1, d)}–${px(99, d)} ${cur()}`)}
      ${line(`最小快捷 ${num(d.quick[0])} ${cur()}，買價 50%`, `買 ${num(min.q)} 份，用 ${two(min.cost)} ${cur()}`)}
      ${line(`${num(q)} 份的成交本金`, `${two(amountOf(p, q, d) / U)} ${cur()}`)}
      ${line("吃單方手續費", `${cashFixed(fee(p, q, d))} ${cur()}`)}
      ${line("猜對領取", `${num(q * face)} ${cur()}`)}
    </div>
    <p class="field-hint" id="faceNote" role="status">猜對每份領 ${num(face)} ${cur()}，價格每格 1%（${px(1, d)} ${cur()}）。${face === want ? "" : `依最小快捷金額，建議一份總值 ${num(want)}。`}</p>`;
}
const refreshPricePreview = () => { const el = $("#pricePreview"); if (el) { el.innerHTML = pricePreview(); if (lang === "zh-CN") applyZhCN(el); } };
// Marks a form that holds unsaved values, on its save row and on its tab.
function markDrafts() {
  for (const box of document.querySelectorAll("[data-form]")) {
    const dirty = settingInputs(box).some(isDraft);
    box.classList.toggle("dirty", dirty);
    const pane = box.closest("[data-pane]");
    document.querySelector(`[data-a="cfg-tab:${pane.dataset.pane}"]`)?.classList.toggle("dirty", !!pane.querySelector(".dirty"));
  }
}
const settingInputs = (root) => [...root.querySelectorAll("input:not([data-tool]), select:not([data-tool])")];
const savedValue = (el) => el.tagName === "SELECT" ? ([...el.options].find((o) => o.defaultSelected) || el.options[0])?.value : el.defaultValue;
const isDraft = (el) => el.value !== savedValue(el);
// A save elsewhere or a member's order redraws the page. Typed values must survive that.
function takeDrafts() {
  const box = $("#cfg");
  return box ? settingInputs(box).filter(isDraft).map((el) => [el.id, el.value]) : [];
}
function putDrafts(drafts) {
  if (!$("#cfg")) return;
  for (const [id, value] of drafts) { const el = document.getElementById(id); if (el) el.value = value; }
  refreshPricePreview();
  markDrafts();
}
function savePrice(d) {
  const { cfg } = s.ops, pick = (c) => ({ feeModel: c.feeModel, faceValue: c.faceValue, feeK: c.feeK, feeR: c.feeR, quickAmounts: [...c.quickAmounts] }),
    prev = pick(cfg), next = { feeModel: d.model, faceValue: d.face, feeK: d.k, feeR: d.r, quickAmounts: d.quick }, draft = ui.draftFeeModel;
  ui.draftFeeModel = null;
  if (!commit((z) => { Object.assign(z.ops.cfg, next); }, "已儲存。一份總值與費率只套用到之後上架的題目，快捷金額立即生效。", {
    op: "修改費率與快捷金額", biz: "cfg.fee", before: prev, after: next,
    detail: `更新費率 ${d.model}（F=${d.face}, k=${d.k}, r=${d.r}）, 快捷 [${d.quick.join(",")}]`,
  })) ui.draftFeeModel = draft;
}
const quoteCell = (m) => [0, 1].map((x) => { const p = bestAsk(m, x); return `<span class="quote ${x ? "no" : "yes"}">${sideLabel(x)} <b>${p ? p + "%" : "—"}</b></span>`; }).join("");
const saveRow = (action, label) => `<div class="save-row"><button class="btn primary" data-a="${action}">${label}</button><span class="draft-note">有未儲存的修改</span></div>`;
function renderSettingsPage() {
  const cfg = s.ops.cfg, lim = cfg.limits, model = ui.draftFeeModel || cfg.feeModel, netFeesU = s.fees / U;
  const onMarkets = s.ms.filter((m) => m.visible);
  const selMId = onMarkets.some((m) => m.id === ui.selectedMarketLimitId) ? ui.selectedMarketLimitId : onMarkets[0]?.id ?? 0;
  ui.selectedMarketLimitId = selMId;
  const mLim = cfg.marketLimits[selMId] || {}, sel = s.ms[selMId], over = !onMarkets.length || closed(s, sel);
  const pane = (id, html) => `<div data-pane="${id}" ${ui.cfgTab === id ? "" : "hidden"}>${html}</div>`;
  const panel = (title, body, form = "", note = "") => `<section class="panel" ${form ? `data-form="${form}"` : ""}><div class="panel-head"><h2>${title}</h2>${note ? `<span class="tag">${note}</span>` : ""}</div><div class="panel-body stack">${body}</div></section>`;
  const input = (id, label, value, attrs = "", hint = "") => `<div class="field"><label for="${id}">${label}</label><input id="${id}" type="number" value="${esc(value ?? "")}" ${attrs}>${hint ? `<span class="field-hint">${hint}</span>` : ""}</div>`;
  const toggle = (field, title, text, coef) => {
    const on = cfg.toggles[field], saved = cfg.toggles[field + "Coef"];
    return `<div class="switch-row"><div><strong>${title}</strong><small>${text}</small>${coef ? `
      <div class="toolbar-group" style="margin-top:6px"><label class="field-hint" for="${coef}">核定係數</label><input id="${coef}" type="number" step="0.1" min="0.1" placeholder="例 1.0" value="${esc(saved)}" style="width:110px" ${on ? "disabled" : ""}>
      ${saved ? `<span class="text-muted num">目前試算 ${two(netFeesU * Number(saved))} ${cur()}</span>` : ""}</div>` : ""}</div>
      <button role="switch" aria-checked="${on}" class="display-control" aria-label="${title}" data-a="toggle-biz:${field}"><i></i>${on ? "開啟" : "關閉"}</button></div>`;
  };

  return `
    <div class="page-head">
      <div>
        <h1>營運與風控設定</h1>
        <p>幣別 ${esc(cur())}，跟隨站點，不換算匯率。</p>
      </div>
      <div class="page-actions" id="entry-panel">
        <span>會員端側選單入口 ${tip("會員端入口", "電腦在左側選單，手機由左上選單鈕打開。關閉只隱藏入口，不停盤、不撤單。")}</span>
        <button role="switch" aria-checked="${entryOn(s)}" class="display-control" aria-label="側選單顯示預測市場" data-a="entry-switch"><i></i>${entryOn(s) ? "開啟" : "關閉"}</button>
      </div>
    </div>
    <div id="cfg">
      <div class="tabs cfg-tabs" aria-label="設定分類">${SETTING_TABS.map(([id, name]) => `<button class="tab-btn ${ui.cfgTab === id ? "active" : ""}" aria-pressed="${ui.cfgTab === id}" data-a="cfg-tab:${id}">${name}</button>`).join("")}</div>
      ${pane("price", `<div class="price-grid">
        ${panel("報價與費率", `
          <div class="field">
            <label for="cfgFaceValue">一份總值（猜對每份領取，${cur()}）</label>
            <div class="toolbar-group"><input id="cfgFaceValue" type="number" step="1" min="1" max="1000000" value="${cfg.faceValue}" style="width:130px" aria-describedby="faceNote">
            ${[1, 10, 100, 1000].map((v) => `<button type="button" class="btn sm" data-a="face:${v}">${num(v)}</button>`).join("")}</div>
            <span class="field-hint">上架時鎖定，修改只影響之後上架的題目。</span>
          </div>
          <div class="field">
            <label for="cfgQuick0">買入快捷金額（${cur()}，含手續費，由小到大）</label>
            <div class="form-grid four">${cfg.quickAmounts.map((v, n) => `<input id="cfgQuick${n}" type="number" min="1" step="1" value="${v}" aria-label="快捷金額 ${n + 1}">`).join("")}</div>
            <div class="toolbar-group"><button type="button" class="btn sm" data-a="quick-fill">依一份總值帶入（10、50、100、200 倍）</button><span class="field-hint">儲存後立即生效。</span></div>
          </div>
          <div class="form-grid">
            <div class="field">
              <label for="cfgFeeModel">收費方式（只向吃單方收取）</label>
              <select id="cfgFeeModel">
                <option value="curve" ${cfg.feeModel === "curve" ? "selected" : ""}>價格曲線（預設）</option>
                <option value="fixed" ${cfg.feeModel === "fixed" ? "selected" : ""}>固定比例</option>
              </select>
              <span class="field-hint">${model === "curve" ? "份數 × 一份總值 × k × 價格 × (1 − 價格)" : "成交本金 × r"}</span>
            </div>
            <div class="field" ${model === "curve" ? "" : "hidden"}><label for="cfgFeeK">曲線係數 k（0–0.2）</label><input id="cfgFeeK" type="number" step="0.0001" min="0" max="0.2" value="${cfg.feeK}"></div>
            <div class="field" ${model === "fixed" ? "" : "hidden"}><label for="cfgFeeR">固定費率 r（0.02 = 2%）</label><input id="cfgFeeR" type="number" step="0.0001" min="0" max="0.1" value="${cfg.feeR}"></div>
          </div>
          ${saveRow("save-fee-cfg", "儲存報價與費率")}`, "price")}
        <section class="panel"><div class="panel-head"><h2>會員看到的結果</h2><span class="tag">隨輸入更新</span></div><div class="panel-body stack">
          <div class="form-grid">
            <div class="field"><label for="calcPrice">試算買價（%）</label><input id="calcPrice" data-tool type="number" min="1" max="99" value="${ui.calcPrice}"></div>
            <div class="field"><label for="calcQty">試算份數</label><input id="calcQty" data-tool type="number" min="1" value="${ui.calcQty}"></div>
          </div>
          <div id="pricePreview">${pricePreview({ face: cfg.faceValue, quick: cfg.quickAmounts, model, k: cfg.feeK, r: cfg.feeR })}</div></div></section>
      </div>`)}
      ${pane("limits", panel("站點限額", `
          <div class="form-grid three">
            ${input("limOrderAmt", `單筆金額（${cur()}）`, lim.maxOrderAmount, 'min="1"')}
            ${input("limOpenBuy", `每人未成交買單總額（${cur()}）`, lim.maxOpenBuy, 'min="1"')}
            ${input("limDailyBuy", `每人每日累計買入（${cur()}）`, lim.dailyBuyLimit, 'min="1"', "成交買入加未成交買單的本金。撤單加回，賣出不加回。")}
            ${input("limOrderShares", "單筆份數（買單、賣單都適用）", lim.maxOrderShares, 'min="1"')}
            ${input("limPos", "每人每場持倉（份，YES、NO 分開算）", lim.maxPosition, 'min="1"')}
            ${input("limOpenOrders", "每人掛單筆數", lim.maxOpenOrders, 'min="1"')}
          </div>
          <div class="callout warn">調低後立即重新檢查掛單：先送出的優先保留，超額的整筆撤銷並退款。已有持倉不受影響。</div>
          ${saveRow("save-limits", "儲存站點限額")}`, "limits"))}
      ${pane("market", panel("單場調整", `
          <div class="field"><label for="selMarketLimit">題目</label>
            <select id="selMarketLimit" data-tool style="max-width:420px">${onMarkets.map((m) => `<option value="${m.id}" ${m.id === selMId ? "selected" : ""}>M${m.id} · ${esc(C[m.id].title)}</option>`).join("") || `<option value="0">目前沒有展示中的題目</option>`}</select></div>
          <div data-form="mlimit" class="stack"><h3>限額</h3>
            <div class="form-grid">
              ${input("mLimOrderAmt", `單筆金額（${cur()}）`, mLim.maxOrderAmount, `min="1" max="${lim.maxOrderAmount}" placeholder="沿用站點 ${num(lim.maxOrderAmount)}"`)}
              ${input("mLimOpenBuy", `每人未成交買單總額（${cur()}）`, mLim.maxOpenBuy, `min="1" max="${lim.maxOpenBuy}" placeholder="沿用站點 ${num(lim.maxOpenBuy)}"`)}
            </div>
            <span class="field-hint">只能低於站點限額，留空表示沿用。調低後超額掛單立即撤銷並退款。</span>
            <div class="save-row"><button class="btn primary" data-a="save-market-limit" ${onMarkets.length ? "" : "disabled"}>儲存單場限額</button><span class="draft-note">有未儲存的修改</span></div>
          </div>
          <div data-form="risk" class="stack split"><h3>賽中掛單效期</h3>
            ${input("riskMinutes", "開賽後掛單保留幾分鐘", onMarkets.length ? sel.riskMinutes : "", `min="1" max="1440" step="1" placeholder="留空：保留到交易截止" style="max-width:280px" ${over ? "disabled" : ""}`)}
            <span class="field-hint">用於高風險賽中題目，只影響之後送出的掛單。開賽前掛的單從開賽起算，會員送單前會看到到期時間。</span>
            <div class="save-row"><button class="btn primary" data-a="save-risk" ${over ? "disabled" : ""}>儲存效期</button><span class="draft-note">有未儲存的修改</span></div>
          </div>`))}
      ${pane("safety", `<div class="settings-grid">
        ${panel("停盤與復盤", `
          <div class="field"><label>價格異常跳動</label><p>先告警，由人員判斷。來源資料失效時立即停盤。</p></div>
          <div class="field"><label for="cfgResumeMode">停盤後如何復盤</label>
            <select id="cfgResumeMode">
              <option value="B" ${cfg.resumeMode === "B" ? "selected" : ""}>每次都由人員覆核（預設）</option>
              <option value="A" ${cfg.resumeMode === "A" ? "selected" : ""}>一般技術異常檢查通過後自動復盤，重大異常由人員覆核</option>
            </select>
            <span class="field-hint">復盤不會恢復已撤銷的掛單。</span></div>
          ${input("cfgReserveFloor", `預備款低於多少時告警（${cur()}）`, cfg.reserveFloor, 'min="0"')}
          ${saveRow("save-safety-cfg", "儲存停盤與告警設定")}`, "safety")}
        ${panel("更正預備款", `
          <div class="callout ${cfg.reserveBalance < cfg.reserveFloor ? "danger" : "good"}">
            <div class="kv-row"><span>目前餘額</span><strong>${two(cfg.reserveBalance)} ${cur()}</strong></div>
            <div class="kv-row"><span>告警門檻</span><strong>${two(cfg.reserveFloor)} ${cur()}（${cfg.reserveBalance < cfg.reserveFloor ? "餘額不足，請補足" : "充足"}）</strong></div>
          </div>
          <p class="field-hint">支付官方更正後的補派，與履約款分開記帳。</p>
          <div class="field"><label for="reserveTopup">補足金額（${cur()}）</label><div class="toolbar-group"><input id="reserveTopup" data-tool type="number" min="1" value="${200 * siteUnit(s).face}" style="width:140px"><button class="btn" data-a="topup-reserve">補足預備款</button></div></div>`)}
      </div>`)}
      ${pane("bonus", panel("佣金、有效投注與洗碼", `
          <div class="callout warn">預設都不計入，VIP、會員經驗和活動任務也不計入。同一筆資金反覆買賣會放大佣金與流水，開啟前要先確認風險。</div>
          ${toggle("affiliate", "代理佣金", `按扣除退費與沖正後的淨手續費計算，目前本站 ${two(netFeesU)} ${cur()}。`)}
          ${toggle("validBet", "有效投注", "淨實付手續費 × 核定係數。先填係數才能開啟。", "coefValidBet")}
          ${toggle("rebate", "洗碼", "淨實付手續費 × 核定係數。可能讓會員提早達到提款門檻。", "coefRebate")}`))}
    </div>
  `;
}

// ---- PAGE 5: 操作日誌 (System Management -> Operation Log) ----
function parseFilterTime(val, fallbackEnd = false) {
  if (!val) return null;
  try {
    return localInstant(val, s.zone);
  } catch {
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? (fallbackEnd ? parsed + 59999 : parsed) : null;
  }
}

function getFilteredLogs() {
  const startMs = parseFilterTime(ui.logStart, false);
  const endMs = parseFilterTime(ui.logEnd, true);
  const actorQ = ui.logActor.trim().toLowerCase();
  const opQ = ui.logOp.trim().toLowerCase();
  const bizQ = ui.logBiz.trim().toLowerCase();
  return s.ops.auditLog
    .map((row, idx) => ({ row, idx }))
    .filter(({ row }) => {
      if (startMs !== null && row.time < startMs) return false;
      if (endMs !== null && row.time > endMs) return false;
      if (actorQ && !String(row.actor || "").toLowerCase().includes(actorQ)) return false;
      const opText = String(row.op || row.cat || "");
      if (opQ && !opText.toLowerCase().includes(opQ)) return false;
      const bizText = String(row.biz || row.target || "");
      if (bizQ && !bizText.toLowerCase().includes(bizQ)) return false;
      return true;
    });
}

function renderLogPage() {
  const list = getFilteredLogs();
  return `
    <div class="page-head">
      <div>
        <h1>操作日誌</h1>
        <p>僅記錄人員操作指令；查詢與瀏覽不寫入日誌。排程、來源與系統事件見「已選事件」場次時間軸。</p>
      </div>
    </div>

    <div class="panel">
      <form class="log-filter-form" id="log-filter">
        <label class="log-filter-field">
          <span>操作時間（起）</span>
          <input id="logStart" type="datetime-local" value="${esc(ui.logStart)}">
        </label>
        <label class="log-filter-field">
          <span>操作時間（止）</span>
          <input id="logEnd" type="datetime-local" value="${esc(ui.logEnd)}">
        </label>
        <label class="log-filter-field">
          <span>操作人</span>
          <input id="logActor" type="text" placeholder="例：張專員" value="${esc(ui.logActor)}">
        </label>
        <label class="log-filter-field">
          <span>操作名稱</span>
          <input id="logOp" type="text" placeholder="例：立即展示" value="${esc(ui.logOp)}">
        </label>
        <label class="log-filter-field">
          <span>業務編號</span>
          <input id="logBiz" type="text" placeholder="例：M0-v1" value="${esc(ui.logBiz)}">
        </label>
        <div class="log-filter-actions">
          <button type="submit" class="btn primary">查詢</button>
          <button type="button" class="btn" data-a="log-reset">重置</button>
        </div>
      </form>
      <div class="table-wrap">
        <table class="el-table">
          <thead>
            <tr>
              <th>日誌編號</th>
              <th>操作人</th>
              <th>模組</th>
              <th>操作名稱</th>
              <th>業務編號</th>
              <th>操作 IP</th>
              <th>IP 屬地</th>
              <th>操作時間</th>
              <th>詳情</th>
            </tr>
          </thead>
          <tbody>
            ${
              list.length === 0
                ? `<tr><td colspan="9"><div class="empty-box">目前沒有符合條件的操作日誌。</div></td></tr>`
                : list
                    .map(({ row, idx }) => {
                      const idText = row.id || "—";
                      const modText = row.module || "預測市場";
                      const opText = row.op || row.cat || "操作";
                      const bizText = row.biz || row.target || "—";
                      const ipText = row.ip || "10.0.*.*";
                      const locText = row.ipLoc || "內網";
                      return `
                        <tr>
                          <td class="nowrap"><code>${esc(idText)}</code></td>
                          <td class="nowrap"><strong>${esc(row.actor || "—")}</strong>${row.role ? `<span class="sub-text">${esc(row.role)}</span>` : ""}</td>
                          <td class="nowrap">${esc(modText)}</td>
                          <td class="nowrap">${esc(opText)}${row.result && row.result !== "成功" ? ` <span class="tag ${row.result === "拒絕" ? "danger" : "warn"}">${esc(row.result)}</span>` : ""}</td>
                          <td class="nowrap"><code>${esc(bizText)}</code></td>
                          <td class="nowrap num">${esc(ipText)}</td>
                          <td class="nowrap">${esc(locText)}</td>
                          <td class="nowrap num">${fmt(row.time)}</td>
                          <td class="nowrap"><button class="btn sm ghost" data-a="log-detail:${idx}">詳情</button></td>
                        </tr>
                      `;
                    })
                    .join("")
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function formatLogValue(val) {
  if (val == null) return "—";
  if (typeof val === "string") return val;
  try {
    return JSON.stringify(val, null, 2);
  } catch {
    return String(val);
  }
}

function openLogDetailDialog(idx) {
  const row = s.ops.auditLog[idx];
  if (!row) return;
  const hasDiff = row.before != null || row.after != null;
  openDialog(
    `操作日誌詳情 · ${esc(row.id || "舊紀錄")}`,
    `
      <div class="kv-list">
        <div class="kv-row"><span>日誌編號</span><strong><code>${esc(row.id || "—")}</code></strong></div>
        <div class="kv-row"><span>操作人 ／ 角色</span><strong>${esc(row.actor || "—")}${row.role ? `（${esc(row.role)}）` : ""}</strong></div>
        <div class="kv-row"><span>模組 ／ 操作名稱</span><strong>${esc(row.module || "預測市場")} ／ ${esc(row.op || row.cat || "操作")}</strong></div>
        <div class="kv-row"><span>業務編號</span><strong><code>${esc(row.biz || row.target || "—")}</code></strong></div>
        <div class="kv-row"><span>結果</span><strong>${esc(row.result || "成功")}${row.refCode ? `（<code>${esc(row.refCode)}</code>）` : ""}</strong></div>
        ${row.batchId ? `<div class="kv-row"><span>批次編號</span><strong><code>${esc(row.batchId)}</code></strong></div>` : ""}
        ${row.caseId ? `<div class="kv-row"><span>關聯案件</span><strong><code>${esc(row.caseId)}</code></strong></div>` : ""}
        <div class="kv-row"><span>操作 IP ／ 屬地</span><strong class="num">${esc(row.ip || "10.0.*.*")} ／ ${esc(row.ipLoc || "內網")}</strong></div>
        <div class="kv-row"><span>操作時間</span><strong class="num">${fmt(row.time)}</strong></div>
      </div>
      ${
        hasDiff
          ? `<div class="log-diff-grid">
              <div class="log-diff-box"><strong>修改前</strong><pre class="log-json">${esc(formatLogValue(row.before))}</pre></div>
              <div class="log-diff-box"><strong>修改後</strong><pre class="log-json">${esc(formatLogValue(row.after))}</pre></div>
            </div>
            ${row.detail ? `<div class="callout">${esc(row.detail)}</div>` : ""}`
          : `<div class="log-diff-box"><strong>內容</strong><pre class="log-json">${esc(row.detail || "—")}</pre></div>`
      }
    `,
    `<button class="btn" data-a="dlg-close">關閉</button>`,
  );
}

// ---- PAGE 6: 操作說明 (Help & Walkthrough) ----
function renderHelpPage() {
  return `
    <div class="page-head">
      <div>
        <h1>操作說明與驗收指引</h1>
        <div class="demo-page-notice" role="note">僅供 Demo 演示，正式後台無此頁。</div>
        <p>本頁對照 PM-V5 正式規則與本機合成模擬範圍，協助產品、營運與 QA 依步驟演練。</p>
      </div>
      <div class="page-actions">
        <button class="btn primary" data-a="walk-start">開啟頂部互動步驟導覽</button>
        <a class="btn" href="../../client/polymarket/self.html?site=${site}&lang=${lang}">開啟玩家端（同站同步測試）↗</a>
        <a class="btn" href="../../client/polymarket/team.html?lang=${lang}">團隊手冊 ↗</a>
      </div>
    </div>

    <div class="callout warn">
      <strong>合成模擬邊界：</strong>本原型以瀏覽器 <code>localStorage</code>（鍵名 <code>pm5.7-${site}</code>）與合成時鐘運作，未串接真實供應商與主錢包。開新分頁開啟玩家端下單後，本頁會自動透過 <code>storage</code> 事件同步更新注單與財務報表。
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
          <li>「同步三方數據」只核對異動不觸發派付；題意變更時停盤，有成交就開案，沒有成交就撤單。</li>
        </ul>
      </article>
      <article class="help-card">
        <h3>例外規則怎麼測</h3>
        <ul>
          <li><strong>持有至結算：</strong>有人持有時關閉一般展示，掛單全部撤銷，持倉不能買賣，保留到開獎派付。重新開啟展示即恢復交易。</li>
          <li><strong>截止提前：</strong>點演示區按鈕會停盤並開案，由人員核對新截止後的成交。</li>
          <li><strong>盤中降限：</strong>在設定頁調低限額，舊單保留、超額餘單撤銷。</li>
          <li><strong>追款：</strong>投注紀錄逐筆列出成交；追款一律在案件內人工處理。</li>
        </ul>
      </article>
      <article class="help-card">
        <h3>作廢與改判</h3>
        <ul>
          <li>先從右下角「演示」模擬官方通知。後台不能自行選擇勝方，只能採用已收到的官方結果。</li>
          <li>到「異常與更正」打開案件，核對後填原因並確認。一人即可完成。</li>
          <li>派付前採用結果會直接派付。作廢按每份 50% 結算並退還原手續費。</li>
          <li>派付後採用新結果只更新結果，差額由人員用「人工調帳」補派或追回。追回要有會員同意依據，系統不自動扣款。</li>
          <li>案件的通知、備註、調帳與結案都留在同一份處理紀錄。</li>
        </ul>
      </article>
    </div>
  `;
}

// ---- PAGE 7: 成交明細 (Bet / Fill & Order Records) ----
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

const maskButton = () => `<button class="btn sm" data-a="toggle-mask">${ui.betMasked ? "申請檢視明碼" : "恢復遮罩"}</button>`;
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
        <h1>成交明細 ${tip("成交筆數","同一委託可分多次成交，每次列出買賣雙方各自的紀錄。市場成交量只計一次。")}</h1>
      </div>
      <div class="page-actions">
        ${maskButton()}
        ${ui.betTab==="fills"?`<button class="btn sm primary" data-a="export-bets">匯出成交 CSV（${ui.betMasked ? "遮罩" : "明碼"}）</button>`:""}
      </div>
    </div>

    <div class="panel">
      <div class="tabs">
        <button class="tab-btn ${ui.betTab === "fills" ? "active" : ""}" data-a="bet-tab:fills">逐筆成交<span class="tab-count">${filteredFills.length}</span></button>
        <button class="tab-btn ${ui.betTab === "orders" ? "active" : ""}" data-a="bet-tab:orders">未成交委託<span class="tab-count">${openOrders.length}</span></button>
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
        ${ui.betTab==="fills"?`<span class="text-muted num">會員側本金 ${cashFixed(totalPrincipal)} ${cur()} · 手續費 ${cashFixed(totalFee)} ${cur()}</span>`:""}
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
                    <th>價格 × 份數</th>
                    <th>本金（${cur()}）</th>
                    <th>手續費（${cur()}）</th>
                    ${validBetCoef ? `<th>有效投注試算（${cur()}）</th>` : ""}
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
                            const vb = validBetCoef ? (r.fee / U) * validBetCoef : 0;
                            return `
                              <tr class="${r.suspect ? "row-alert" : ""}">
                                <td class="nowrap"><code>${r.fillId}</code><span class="sub-text">原單 ${r.orderId}</span></td>
                                <td class="nowrap">${fmtShort(r.time)}</td>
                                <td class="nowrap">${memberLabel(r.u)}</td>
                                <td class="wrap"><strong>${esc(r.marketTitle)}</strong><span class="sub-text">M${r.marketId} · v${r.version}</span></td>
                                <td class="nowrap">
                                  <span class="tag ${r.side === 0 ? "good" : "danger"}">${sideLabel(r.side)} ${r.type}</span>
                                  <span class="tag">${r.role}</span>
                                </td>
                                <td class="nowrap"><strong>${r.p}%</strong> × ${num(r.q)}<span class="sub-text">每份 ${px(r.p, r)} ${cur()}</span></td>
                                <td class="nowrap num">${cashFixed(r.principal)}</td>
                                <td class="nowrap num">${cashFixed(r.fee)}</td>
                                ${validBetCoef ? `<td class="nowrap num">${two(vb)}</td>` : ""}
                                <td class="nowrap">
                                  <span class="tag">${r.status}</span>
                                  ${r.suspect ? `<span class="tag danger">案件核對中</span>` : ""}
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
                  <tr><th>委託號</th><th>會員</th><th>場次</th><th>掛單方向</th><th>限價 × 剩餘份數</th><th>掛單已扣款／鎖定份額</th><th>操作</th></tr>
                </thead>
                <tbody>
                  ${
                    openOrders.length === 0
                      ? `<tr><td colspan="7"><div class="empty-box">目前無未成交掛單。</div></td></tr>`
                      : openOrders
                          .map((o) => {
                            return `
                              <tr>
                                <td><code>${o.orderId}</code></td>
                                <td>${memberLabel(o.u)}</td>
                                <td class="wrap">${esc(o.marketTitle)}</td>
                                <td><span class="tag ${o.d === 0 ? "good" : "danger"}">${o.sell ? "掛賣" : "掛買"} ${sideLabel(o.d)}</span></td>
                                <td class="nowrap"><strong>${o.p}%</strong> × ${num(o.q)}<span class="sub-text">每份 ${px(o.p, o)} ${cur()}</span></td>
                                <td>${o.sell ? `鎖定 ${o.q} 份` : `已扣款 ${cashFixed(orderCharge(o))} ${cur()}`}</td>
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
const financeTabs={markets:"履約收支",pnl:"會員交易損益",fees:"租戶手續費",ledger:"帳變與委託扣款",crosscheck:"全站核對"};
const siteDay=t=>new Intl.DateTimeFormat("sv-SE",{timeZone:s.zone}).format(t);
const financeDays=()=>[...new Set([...s.ledger.map(e=>e.time),...s.ms.flatMap(m=>m.fills.map(f=>f.time)),s.now].map(siteDay))].sort().reverse();
function financeTable(){
  const money=v=>v==null?"—":Number.isFinite(v)?cashFixed(v).replaceAll(",",""):"待核對";
  const markets=s.ms.filter(m=>m.on||m.fills.length||m.paid);
  const title=m=>C[m.id].title, day=ui.finDay;
  const inDay=t=>!day||siteDay(t)===day, before=t=>!!day&&siteDay(t)<day;
  const add=(list,fn)=>list.reduce((a,x)=>a+fn(x),0);
  const entries=(m,test)=>add(s.ledger.filter(e=>e.market===m.id&&inDay(e.time)&&test(e)),e=>e.delta);
  const isFeeBack=e=>e.type==="退款"&&e.why==="fee";
  if(ui.finTab==="pnl"){
    const rows=[];
    // A day is the difference between the position replayed to its end and to its start.
    const upTo=(m,u,keep)=>positionSummary({fills:m.fills.filter(f=>keep(f.time))},u);
    for(const m of markets) for(const {id:u,name,masked} of MEMBERS) {
      if(ui.finMember!=="all" && Number(ui.finMember)!==u || !m.fills.some(f=>f.taker===u||f.maker===u))continue;
      const full=positionSummary(m,u), end=upTo(m,u,t=>inDay(t)||before(t)), start=upTo(m,u,before), diff=k=>end[k]-start[k];
      const paidHere=full.settlement!=null&&inDay(m.paid.creditedAt?.[u]??m.paid.at);
      const own=test=>add(s.ledger.filter(e=>e.u===u&&e.market===m.id&&inDay(e.time)&&test(e)),e=>e.delta);
      const adjusted=own(e=>["補派","追回"].includes(e.type)), refund=own(isFeeBack), settled=paidHere?full.settlement:null;
      if(day&&![diff("purchases"),diff("netSales"),adjusted,refund].some(Boolean)&&!paidHere)continue;
      rows.push([name+" · "+masked,title(m),money(diff("purchases")),money(diff("netSales")),money(diff("resale")),
        full.pending?"待入帳 "+money(full.receivable):money(settled),money(adjusted),money(refund),money(diff("resale")+(settled||0)+adjusted+refund)]);
    }
    return {headers:["會員","場次","買入本金","轉售淨收","轉售損益","結算損益","更正淨額","退費","已實現合計"],rows,
      note:"買入費計入移動平均成本。更正淨額為補派減追回。未確認的派付不計損益，也不會計成虧損。選單日時，只算當天發生的部分。"};
  }
  if(ui.finTab==="fees") return {
    headers:["場次","買方實收","賣方實收","已退費","沖正","淨實收"],
    rows:markets.map(m=>{const fs=m.fills.filter(f=>inDay(f.time)),buy=add(fs,f=>f.sell?0:f.f),sell=add(fs,f=>f.sell?f.f:0),back=entries(m,isFeeBack);
      return [title(m),money(buy),money(sell),money(back),"—",money(buy+sell-back)]}),
    note:"只收吃單方的費用。買入加收，賣出扣除。退費記在實際退回當天，沖正未接入。"};
  if(ui.finTab==="ledger")return {
    headers:["站點時間","會員","場次","類型","說明","收支","變動後餘額","關聯單號"],
    rows:buildLedgerRows().filter(r=>inDay(r.time)&&(ui.finMember==="all"||r.u===Number(ui.finMember))).map(r=>[
      fmt(r.time),MEMBERS[r.u]?.masked||"M-****",r.marketTitle,r.type,r.why||"—",money(r.amount),money(r.after),r.ref]),
    note:"與「財務管理 → 帳變紀錄」同一來源。下單先扣款，未用、撤單或到期的金額各記一筆退款。用委託號可查到同一張單的全部扣退。"};
  if(ui.finTab==="crosscheck")return {
    headers:["場次","撮合次數","市場成交份數","會員側筆數","派付","補派","追回","掛單已扣款","差額"],
    rows:markets.map(m=>{const x=marketAccounting(m),fs=m.fills.filter(f=>inDay(f.time));
      return [title(m),fs.length,add(fs,f=>f.q),fs.length*2,money(entries(m,e=>e.type==="派付")),money(entries(m,e=>e.type==="補派")),
        money(-entries(m,e=>e.type==="追回")),money(add(m.orders,orderCharge)),money(x.difference)]}),
    note:"派付、補派和追回與「報表統計」同口徑。補派一律由更正預備款支付，不在履約收支內。掛單已扣款是目前金額。"};
  return {headers:["場次","期初履約款","開倉收款","派付","轉更正預備款","期末履約款","其中待派付","差額","狀態"],
    rows:markets.map(m=>{
      const x=marketAccounting(m), flows=marketFlows(m), of=k=>add(flows.filter(f=>f.kind===k&&inDay(f.time)),f=>f.amount);
      const opening=add(flows.filter(f=>before(f.time)),f=>f.amount), closing=opening+add(flows.filter(f=>inDay(f.time)),f=>f.amount);
      const now=!day||day===siteDay(s.now);
      return [title(m),money(opening),money(of("opening")),money(-of("payouts")),money(-of("adjusted")),money(closing),
        now?money(x.awaiting):"—",now?money(closing-m.pot):money(x.difference),marketStatus(m).label];
    }),note:"期初＋開倉收款－派付－轉更正預備款＝期末。選全部時期初為零，期末應等於目前履約款。轉售不改變履約款。採用新結果時，舊批次沒入帳的錢會轉入預備款。"};
}
function renderFinancePage(){
  const {headers,rows,note}=financeTable();
  const sum=k=>s.ms.reduce((n,m)=>n+marketAccounting(m)[k],0);
  const balanced=audit(s)&&s.ms.every(m=>marketAccounting(m).difference===0)&&sum("netFees")===s.fees;
  return `<div class="page-head"><div><h1>財務與對帳</h1><p>${esc(s.zone)}　·　${ui.finDay||"本站累計"}　·　單位 ${cur()}</p></div>
    <button class="btn primary" data-a="export-finance">匯出本表 CSV</button></div>
    <div class="kpi-grid finance-summary">
      <div class="kpi-card"><div class="kpi-label">在倉履約款</div><div class="kpi-val">${cashFixed(sum("locked"))}</div></div>
      <div class="kpi-card"><div class="kpi-label">待派付</div><div class="kpi-val">${cashFixed(sum("awaiting"))}</div></div>
      <div class="kpi-card"><div class="kpi-label">淨實收手續費</div><div class="kpi-val">${cashFixed(s.fees)}</div></div>
      <div class="kpi-card"><div class="kpi-label">核對結果</div><div class="kpi-val">${balanced?"帳款相符":"差額待查"}</div></div>
    </div>
    <div class="panel">
      <div class="tabs">${Object.entries(financeTabs).map(([key,name])=>`<button class="tab-btn ${key===ui.finTab?"active":""}" data-a="fin-tab:${key}">${name}</button>`).join("")}</div>
      <div class="toolbar"><span>${financeTabs[ui.finTab]} ${tip("計算方式",note)}</span>
        <select aria-label="站點日期" id="finDay"><option value="">全部累計</option>${financeDays().map(d=>`<option value="${d}" ${ui.finDay===d?"selected":""}>${d}</option>`).join("")}</select>
        ${["pnl","ledger"].includes(ui.finTab)?`<select aria-label="會員" id="finMember"><option value="all">全部會員</option>${MEMBERS.map(x=>`<option value="${x.id}" ${ui.finMember===String(x.id)?"selected":""}>${x.name}</option>`).join("")}</select>`:""}
      </div>
      <div class="table-wrap"><table class="el-table finance-table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join("")}</tr>`).join("")||`<tr><td colspan="${headers.length}">目前沒有符合的紀錄。</td></tr>`}</tbody></table></div>
    </div>
    <details class="panel finance-extra"><summary>預備款與分潤試算</summary>
      <p>更正預備款　${num(s.ops.cfg.reserveBalance)} ${cur()}　·　告警門檻 ${num(s.ops.cfg.reserveFloor)} ${cur()}</p>
      <p>分潤試算　${cashFixed(s.fees*s.ops.cfg.revShareRate)} ${cur()}　·　淨實收 × ${s.ops.cfg.revShareRate*100}%　·　未實際扣款</p></details>`;
}

// ---- Modals / Dialog Actions ----
function openPublishPreviewDialog() {
  const validIds=[...ui.planned].filter(id=>!blockReason(id));
  if(ui.publishMode==="schedule"){
    try { scheduleDisplay(structuredClone(s),validIds,localInstant(ui.scheduleAt,s.zone)); }
    catch(e){show(e.message);return}
  }
  const excludedIds = [...ui.planned].filter((id) => !validIds.includes(id));
  const isSched = ui.publishMode === "schedule";

  openDialog(
    isSched ? "確認預約展示" : "確認立即展示",
    `
      <div class="callout info">
        展示前會再核對場次。到達交易開始時間且來源有效，會員才能下單。
      </div>
      <div class="kv-list">
        <div class="kv-row"><span>執行時區</span><strong>${s.zone}</strong></div>
        <div class="kv-row"><span>展示開始</span><strong>${isSched ? esc(ui.scheduleAt.replace("T"," ")) : "立即展示"}</strong></div>
        <div class="kv-row"><span>一份總值與費率（上架後不能改）</span><strong>${faceLabel(cfgTerms())} · ${feeLabel(cfgTerms())}</strong></div>
      </div>
      <div>
        <strong>合格待展示場次（${validIds.length} 場）：</strong>
        <ul style="margin:6px 0 0;padding-left:18px">
          ${validIds.map((id) => `<li>M${id} · ${esc(C[id].title)}<br>交易　${fmt(s.ms[id].source.start)} — ${fmt(marketCloseTs(s.ms[id]))}</li>`).join("")}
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
        ${isSched ? "確認預約" : `確認展示（${validIds.length} 場）`}
      </button>
    `,
  );
}


function syncOneMarket(z, id, opts = {}) {
  const m = z.ms[id];
  const meta = z.ops.markets[id];
  m.sync = z.now;
  if (!m.source.fresh) {
    meta.lastSyncSummary = opts.staleSummary || "來源更新中斷，保留目前保護狀態（未派付）";
    if (opts.timelineSource) {
      pushTimeline(z, id, "系統", "手動同步偵測來源更新中斷，維持目前保護狀態", opts.timelineSource);
    }
    return { stale: true };
  }
  meta.lastSyncSummary = opts.cleanSummary || "同步完成：題目與截止無異動（未派付）";
  return { stale: false };
}

function supplierCatalogSummary(state) {
  const eligibleIds = [];
  const blockedItems = [];
  for (let id = 0; id < C.length; id += 1) {
    const why = block(C[id]);
    if (why) blockedItems.push({ id, title: C[id].title, reason: why });
    else eligibleIds.push(id);
  }
  const activeIds = state.ms.filter((m) => m.on || m.fills.length).map((m) => m.id);
  const staleIds = activeIds.filter((id) => !state.ms[id].source.fresh);
  return { total: C.length, eligibleIds, blockedItems, activeIds, staleIds };
}

function openSupplierSyncPreview() {
  const sum = supplierCatalogSummary(s);
  const alerts = [];
  if (sum.staleIds.length) alerts.push(`來源更新中斷 ${sum.staleIds.length} 場`);
  openDialog(
    "手動同步供應商 API",
    `
      <div class="kv-list">
        <div class="kv-row"><span>來源題庫範圍</span><strong>${sum.total} 題（合格 ${sum.eligibleIds.length} ／ 禁選 ${sum.blockedItems.length}）</strong></div>
        <div class="kv-row"><span>本站已發布／有成交</span><strong>${sum.activeIds.length} 場</strong></div>
        <div class="kv-row"><span>上次手動同步</span><strong>${s.ops.lastSupplierSync ? `${fmt(s.ops.lastSupplierSync)} · ${esc(s.ops.lastSupplierSyncSummary)}` : "尚未手動同步"}</strong></div>
        <div class="kv-row"><span>目前來源異常</span><strong>${alerts.length ? esc(alerts.join("、")) : "無"}</strong></div>
      </div>
    `,
    `
      <button class="btn" data-a="dlg-close">取消</button>
      <button class="btn primary" data-a="sync-api-confirm">立即同步供應商 API</button>
    `,
  );
}

function openSupplierSyncResult(result) {
  const changesHtml = result.changes.length
    ? `<div class="table-wrap" style="margin-top:6px"><table class="el-table">
        <thead><tr><th>場次</th><th>變更項目</th><th>變更內容</th></tr></thead>
        <tbody>
          ${result.changes
            .map(
              (ch) => `<tr>
                <td class="wrap"><strong>M${ch.id} · ${esc(ch.title)}</strong></td>
                <td class="nowrap"><span class="tag warn">${esc(ch.label)}</span></td>
                <td class="wrap">${esc(ch.detail)}</td>
              </tr>`,
            )
            .join("")}
        </tbody>
      </table></div>`
    : `<p class="text-muted" style="margin:6px 0 0">本次同步無變更內容，所有核對項目與上次一致。</p>`;
  const blockedDetails = result.blockedItems.length
    ? `<details class="source-info" style="margin-top:6px">
        <summary>題庫禁選項目（${result.blockedItems.length} 題，維持禁選）</summary>
        <ul style="margin:6px 0 0;padding-left:18px">${result.blockedItems.map((x) => `<li>M${x.id} · ${esc(x.title)} — ${esc(x.reason)}</li>`).join("")}</ul>
      </details>`
    : "";
  openDialog(
    "供應商 API 同步完成",
    `
      <div class="kv-list">
        <div class="kv-row"><span>同步時間</span><strong>${fmt(result.at)}</strong></div>
        <div class="kv-row"><span>來源題庫核對</span><strong>${result.total} 題（合格 ${result.eligibleCount} ／ 禁選 ${result.blockedItems.length}）</strong></div>
        <div class="kv-row"><span>本站場次核對</span><strong>${result.activeCount} 場（變更 ${result.changes.length} 項）</strong></div>
      </div>
      <div style="margin-top:10px">
        <strong>變更內容（${result.changes.length}）</strong>
        ${changesHtml}
      </div>
      ${blockedDetails}
    `,
    `
      <button class="btn" data-a="nav:log">查看操作日誌</button>
      <button class="btn primary" data-a="dlg-close">完成</button>
    `,
  );
}

function openBatchSyncPreview() {
  const ids = [...ui.evChecked].filter((id) => s.ms[id]?.on);
  openDialog(
    `批量同步三方數據預覽（${ids.length} 場）`,
    `
      <div class="callout info">同步只核對三方題目、規則與截止異動，不觸發自動派付。符合開案條件的異動會自動停盤並開案。</div>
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
    else if (quarantined(s, m)) excluded.push({ id, why: "異常案件處理中" });
    else if (!canResolve(s,m) || !meta.missed) excluded.push({ id, why: "尚未到期、正常等待或待核對" });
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
            ? `<ul style="margin:6px 0 0;padding-left:18px">${eligible.map((id) => `<li>M${id} · ${esc(C[id].title)}（履約 ${cashFixed(s.ms[id].pot)} ${cur()}）</li>`).join("")}</ul>`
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

// What canceling every open order does. Shown before a market is unlisted or halted.
function cancelImpact(m) {
  const sum = (f) => m.orders.reduce((a, o) => a + f(o), 0);
  const items = [
    ["受影響掛單", m.orders.length + " 筆"],
    ["持倉會員", m.pos.filter(([y, n]) => y || n).length + " 人"],
    ["將退回錢包", cashFixed(sum(orderCharge)) + " " + cur()],
    ["解鎖份額", sum((o) => (o.sell ? o.q : 0)) + " 份"],
  ];
  return `<div class="halt-impact">${items.map(([k, v]) => `<div class="halt-impact-item"><span>${k}</span><strong>${v}</strong></div>`).join("")}</div>`;
}

function openMarketInspectDialog(id) {
  const m = s.ms[id];
  const c = C[id];
  const meta = getMeta(m);
  const st = marketStatus(m);
  const pos = totalPositions(m);
  const tl = (s.ops.timeline || []).filter((t) => t.mid === id).slice(0, 20);
  openDialog(
    esc(c.title),
    `<div class="detail-state"><span class="tag ${st.cls}">${st.label}</span>
        <span>${esc(st.reason || meta.pauseReason || (m.visible?"一般展示已開啟":"一般展示已關閉"))}</span></div>
      <div class="ops-links">
        ${openCase(s,m)?`<button class="btn primary" data-a="case-open:${openCase(s,m).id}">處理案件</button>`:""}
        ${hasFailedPayout(m)?`<button class="btn primary" data-a="retry-pay:${id}">查單與補派</button>`:""}
        ${canResolve(s,m)&&meta.missed?`<button class="btn primary" data-a="retry-res:${id}">補開獎</button>`:""}
        ${m.on?`<button class="btn" data-a="sync:${id}">同步三方數據</button>`:""}
        <button class="btn" data-a="view-fills:${id}">成交明細</button>
      </div>
      <div class="kv-list">
        ${m.visible&&!m.paused&&!closed(s,m)&&!m.paid?`<div class="kv-row"><span>最佳買價</span><strong>${[0,1].map((x)=>{const p=bestAsk(m,x);return sideLabel(x)+" "+(p?quote(p,m):"—")}).join("　")}</strong></div>`:""}
        <div class="kv-row"><span>一份總值與費率</span><strong>${m.on || m.fills.length || m.terms ? termsLabel(m.terms || TERMS) : pendingSchedule(m.id)?.terms ? termsLabel(pendingSchedule(m.id).terms) : "上架時鎖定，目前設定 " + termsLabel(cfgTerms())}</strong></div>
        <div class="kv-row"><span>活動起訖</span><strong>${fmt(m.source.eventStart)} — ${fmt(m.source.eventEnd)}</strong></div>
        <div class="kv-row"><span>交易時段</span><strong>${fmt(m.source.start)} — ${fmt(marketCloseTs(m))}</strong></div>
        <div class="kv-row"><span>官方開獎</span><strong>${fmt(marketOfficialEndTs(m))}</strong></div>
        <div class="kv-row"><span>來源更新</span><strong>${fmt(m.source.receivedAt)}　·　${m.source.fresh?"資料有效":"更新中斷"}</strong></div>
      </div>
      <details class="source-info"><summary>來源資料與版本</summary>
      <div class="flag-line">${[["已關閉","closed"],["啟用","enabled"],["進行中","ongoing"],["精選推薦","featured"]].map(([label,k])=>`<span>${label}　<b>${m.source[k]===true?"是":m.source[k]===false?"否":"未知"}</b></span>`).join("")}</div>
      <div class="kv-list">
        <div class="kv-row"><span>原題</span><strong>${esc(c.en)}</strong></div>
        <div class="kv-row"><span>來源識別</span><strong>${esc(c.eventId)} · M${id} · 修訂 ${m.source.revision}</strong></div>
        <div class="kv-row"><span>上次同步</span><strong>${fmt(m.sync)} · ${esc(meta.lastSyncSummary)}</strong></div>
        <div class="kv-row"><span>選項映射 ID</span><strong><code>${c.options.map((o) => `${o.outcome}#${o.id}`).join(" / ")}</code></strong></div>
        <div class="kv-row"><span>鎖定履約款 ／ 持倉</span><strong>${cashFixed(m.pot)} ${cur()}（YES ${pos[0]} ／ NO ${pos[1]}）</strong></div>
        <div class="kv-row"><span>累計成交 ／ 掛單</span><strong>${marketVolumeShares(m)} 份（${m.fills.length} 筆） ／ 掛單 ${m.orders.length} 筆</strong></div>
      </div>
      </details>
      <details class="source-info">
        <summary>事件時間軸（${tl.length}）</summary>
        ${
          tl.length
            ? `<ul class="timeline-list">${tl
                .map(
                  (t) => `<li class="timeline-item">
                    <span class="timeline-meta">
                      <time class="num">${fmtShort(t.time)}</time>
                      <span class="tag ${t.source === "排程" ? "blue" : t.source === "來源" ? "warn" : t.source === "演示" ? "purple" : ""}">${esc(t.source || "系統")}</span>
                      ${t.ref ? `<code>${esc(t.ref)}</code>` : ""}
                    </span>
                    <span class="timeline-text">${esc(t.text)}</span>
                  </li>`,
                )
                .join("")}</ul>`
            : `<p class="text-muted" style="margin:6px 0">尚無系統、排程或來源事件。</p>`
        }
      </details>
      <div><strong>會員持倉與派付</strong>
        <div class="table-wrap" style="margin-top:6px">
          <table class="el-table">
            <thead><tr><th>會員</th><th>YES 持有（鎖定）</th><th>NO 持有（鎖定）</th><th>結算派付狀態</th></tr></thead>
            <tbody>
              ${MEMBERS.map((mb) => {
                const yLock = m.pos[mb.id][0] - free(m, mb.id, 0);
                const nLock = m.pos[mb.id][1] - free(m, mb.id, 1);
                const pState = m.paid?.states?.[mb.id];
                const paid = m.paid?.amounts[mb.id] || 0, due=m.paid?.due?.[mb.id];
                return `
                  <tr>
                    <td>${memberLabel(mb.id)}</td>
                    <td>${m.pos[mb.id][0]}（鎖 ${yLock}）</td>
                    <td>${m.pos[mb.id][1]}（鎖 ${nLock}）</td>
                    <td>${!m.paid?"未結算":pState==="failed"||pState==="unknown"?`${pState==="failed"?"待補派":"入帳待查"} ${cashFixed(due)} ${cur()}`:paid?`已入帳 ${cashFixed(paid)} ${cur()}`:"無應派款"}</td>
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
  $("dialog").classList.add("market-side");
}

// What the member was paid at each stage. The original batch is kept next to later corrections.
function moneyTrail(m, u) {
  if (!m.paid && !m.adjust) return "";
  const of = (test) => s.ledger.filter((e) => e.u === u && e.market === m.id && test(e)).reduce((a, e) => a + e.delta, 0);
  const rows = [["派付", of((e) => e.type === "派付")], ["退手續費", of((e) => e.type === "退款" && e.why === "fee")], ["補派", of((e) => e.type === "補派")], ["追回", of((e) => e.type === "追回")]];
  return rows.filter(([k, v]) => v || k === "派付").concat([["實際淨入帳", rows.reduce((a, [, v]) => a + v, 0)]])
    .map(([k, v]) => `<div class="kv-row"><span>${k}</span><strong>${cashFixed(v)} ${cur()}</strong></div>`).join("");
}

function openOrderTraceDialog(marketId, seq, u) {
  const m = s.ms[marketId];
  const mb = MEMBERS[u];
  const fills = m.fills.filter(f=>memberLeg(f,u)?.seq===seq);
  const openOrder = m.orders.find((o) => o.n === seq && o.u === u);
  const tickets = s.ops.tickets.filter((t) => t.marketId === marketId && t.orderSeq === `${site}-O${seq}`);
  const deidRef = `DEID-${site}-M${marketId}-O${seq}-${(u + 7) * 13}`;

  openDialog(
    `客服追單詳情 · ${site}-O${seq}`,
    `
      <div class="callout info">
        轉交系統商時，請只提供去識別參考碼 <code>${deidRef}</code>。
      </div>
      <div class="kv-list">
        <div class="kv-row"><span>會員身分（租戶視角）</span><strong>${memberLabel(mb.id)}</strong></div>
        <div class="kv-row"><span>場次</span><strong>M${marketId} · ${esc(C[marketId].title)}</strong></div>
        <div class="kv-row"><span>目前持倉（YES / NO）</span><strong>${m.pos[u][0]} / ${m.pos[u][1]}</strong></div>
        <div class="kv-row"><span>剩餘未成交掛單</span><strong>${openOrder ? `${openOrder.sell ? "賣" : "買"} ${sideLabel(openOrder.d)} ${openOrder.q} 份 @ ${quote(openOrder.p, openOrder)}` : "無剩餘掛單"}</strong></div>
        <div class="kv-row"><span>結算狀態</span><strong>${marketStatus(m).label}</strong></div>
        ${moneyTrail(m, u)}
        ${tickets.map((t) => `<div class="kv-row"><span>客服案件 ${t.id}　${fmtShort(t.createdAt)}</span><strong>${esc(t.summary)}</strong></div>`).join("")}
      </div>
      <div>
        <details class="source-info"><summary>相關帳變與持倉流水</summary>
          ${s.ledger.filter(e=>e.u===u && e.market===marketId).map(e=>`<div class="kv-row"><span>${fmtShort(e.time)}　${esc(e.type)}${WHY[e.why] ? "（" + WHY[e.why][0] + "）" : ""} · ${esc(e.ref)}</span><strong>${cashFixed(e.delta)} ${cur()}</strong></div>`).join("")||"尚無已入帳款項"}
        </details>
        <strong>關聯成交明細（${fills.length} 筆）</strong>
        ${
          fills.length
            ? `<ul style="margin:6px 0 0;padding-left:18px">${fills
                .map((f) => {
                  const isTaker = f.taker === u;
                  const pVal = isTaker || f.makerSide === f.d ? f.p : 100 - f.p;
                  return `<li>${f.ref}-${u} · ${fmtShort(f.time)} · ${isTaker ? "Taker" : "Maker"} ${sideLabel(isTaker ? f.d : f.makerSide)} ${f.q} 份 @ ${quote(pVal, f)}，手續費 ${cashFixed(isTaker ? f.f : 0)} ${cur()}</li>`;
                })
                .join("")}</ul>`
            : `<p class="text-muted">此單目前尚未產生成交。</p>`
        }
      </div>
      <div class="field">
        <label>客服案件備註</label>
        <input id="ticketSummary" type="text" placeholder="例：會員詢問成交費率或結算差額明細">
      </div>
    `,
    `
      <button class="btn" data-a="dlg-close">關閉</button>
      <button class="btn primary" data-a="create-ticket:${marketId}:${seq}:${u}:${deidRef}">建立客服案件</button>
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
  document.documentElement.lang = lang;
  document.title = lang === "zh-CN" ? "市场营运 · 官方场次｜NGSS3" : "市場營運 · 官方場次｜NGSS3";

  let bodyHtml = "";
  if (page === "events") bodyHtml = renderEventsPage();
  else if (page === "tree") bodyHtml = renderTreePage();
  else if (page === "reviews") bodyHtml = renderReviewsPage();
  else if (page === "settings") bodyHtml = renderSettingsPage();
  else if (page === "log") bodyHtml = renderLogPage();
  else if (page === "help") bodyHtml = renderHelpPage();
  else if (page === "bets") bodyHtml = renderBetsPage();
  else if (page === "finance") bodyHtml = renderFinancePage();
  else if (page === "homeAreas") bodyHtml = areasPage(s, fmt, esc);

  if(page.endsWith("Site")) bodyHtml=report(page,s,buildFillRows(),MEMBERS,fmt,esc);
  const drafts = takeDrafts();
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
  if (lang === "zh-CN") applyZhCN(app);
  bindReport(render);
  putDrafts(drafts);
}

// ---- Member side menu entry ----
const ENTRY_HIDE_NOTE = `<p>會員端的側選單不再顯示「預測市場」。</p><p>市場照常交易、開獎與派付，掛單不會撤銷。會員仍可從「帳戶」查看持倉與結算。</p><p>要停止交易，請到「已選事件」停盤或關閉展示。</p>`;

// ---- Home sections ----
function saveArea(areaKey, op, change) {
  const find = (state) => {
    const a = areaList(state).find((x) => x.key === areaKey);
    return a ? { 遊戲區: AREAS[areaKey], 排序號: a.sort, 狀態: a.on ? "開啟" : "關閉", 備註: a.note } : null;
  };
  const before = find(s);
  closeDialog();
  commit((state) => { state.ops.homeAreas = change(areaList(state), state); }, `已${op.slice(0, 2)}「${AREAS[areaKey]}」遊戲區，會員首頁同步更新。`,
    (state) => ({ module: "遊戲管理", op, biz: "AREA-" + areaKey, before, after: find(state) }));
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
    clearReport();closeDialog();fabOpen=false;
    page = parts[1];
    if (page === "reviews") { ui.reviewTab = "todo"; clearReviewFilter(); }
    window.scrollTo(0,0);
    render();
    return;
  }

  if (cmd === "theme-toggle") {
    const isLight = document.documentElement.classList.toggle("light");
    localStorage.setItem("pm5.7-theme", isLight ? "light" : "dark");
    render();
    return;
  }

  if (cmd === "notice") {
    const id = Number($("#noticeMarket")?.value), d = Number(parts[1]);
    ui.noticeMarket = id;
    commit((z) => {
      const m = z.ms[id];
      if (!m || !closed(z, m)) throw new Error("請先讓場次截止");
      if (d === -1 && m.source.voidAllowed !== true) throw new Error("這場的原約沒有作廢條款。舊的演示資料請先「重設本站」");
      if (!m.paid && d !== -1) throw new Error("尚未派付的場次請用「截止並接收正式結果」");
      if (m.paid && d === (openCase(z, m)?.results.at(-1)?.d ?? currentResult(m))) throw new Error("與目前生效結果相同，不需更正");
      demoNotice(z, m, d);
      return `已收到「${C[id].title}」的官方通知：${sideLabel(d)}。請到「異常與更正」處理。`;
    }, "", null);
    return;
  }

  if (cmd === "fab") {
    fabOpen = !fabOpen;
    render();
    $(fabOpen ? "#demoMarket" : ".demo-fab-btn")?.focus();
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
    eventRows().filter(r=>inTab(r,ui.evTab)&&r.m.on).forEach(r=>ui.evChecked.add(r.m.id));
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
      if (ui.treeStatus==="blocked" || ui.treeStatus==="active") return false;
      if (ui.treeNode.startsWith("g:") && c.group !== ui.treeNode.slice(2)) return false;
      if (ui.treeNode.startsWith("s:") && `${c.group}/${c.sub}` !== ui.treeNode.slice(2)) return false;
      if (ui.treeNode.startsWith("e:") && `${c.group}/${c.sub}/${c.event}` !== ui.treeNode.slice(2)) return false;
      if (ui.treeSearch && !`${c.group} ${c.sub} ${c.event} ${c.title} ${c.en}`.toLowerCase().includes(ui.treeSearch.toLowerCase())) return false;
      return !blockReason(id);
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
    clearReviewFilter();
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
  if (cmd === "sync-api-preview") {
    openSupplierSyncPreview();
    return;
  }
  if (cmd === "sync-api-confirm") {
    let result = null;
    const ok = commit(
      (z) => {
        const sum = supplierCatalogSummary(z);
        const staleIds = [];
        const changes = [];
        const modeLabel = (mode) =>
          mode === "normal" ? "正常" : "已停盤";
        for (let id = 0; id < z.ms.length; id += 1) {
          const isActive = sum.activeIds.includes(id);
          if (isActive) {
            const m = z.ms[id];
            const prevMode = z.ops.markets[id].mode;
            const res = syncOneMarket(z, id, {
              staleSummary: "手動同步偵測來源中斷，保留目前保護狀態（未派付）",
              cleanSummary: "手動同步供應商 API：無異動（未派付）",
              timelineSource: "sync-api",
            });
            if (res.stale) {
              staleIds.push(id);
              changes.push({
                id,
                title: C[id].title,
                kind: "stale",
                label: "來源中斷",
                detail: `最後有效更新 ${fmtShort(m.source.receivedAt)}，維持${modeLabel(prevMode)}保護狀態（未自動復盤）`,
              });
            }
          } else if (!block(C[id]) && z.ms[id].source.fresh) {
            z.ms[id].sync = z.now;
            z.ops.markets[id].lastSyncSummary = "來源題庫核對無異動（未上架）";
          }
        }
        const summaryText = `題庫 ${sum.total} 題（合格 ${sum.eligibleIds.length}／禁選 ${sum.blockedItems.length}）· 場次 ${sum.activeIds.length} 場（中斷 ${staleIds.length}）`;
        z.ops.lastSupplierSync = z.now;
        z.ops.lastSupplierSyncSummary = summaryText;
        result = {
          at: z.now,
          total: sum.total,
          eligibleCount: sum.eligibleIds.length,
          blockedItems: sum.blockedItems,
          activeCount: sum.activeIds.length,
          staleIds,
          changes,
          summaryText,
        };
        return `供應商 API 同步完成：${summaryText}（未觸發派付）。`;
      },
      "",
      (z) => ({
        op: "手動同步供應商 API",
        biz: "supplier-api",
        batchId: nextBatchId(z),
        after: {
          total: result.total,
          eligible: result.eligibleCount,
          blocked: result.blockedItems.length,
          active: result.activeCount,
          stale: result.staleIds.length,
        },
        detail: result.summaryText,
      }),
    );
    if (ok && result) openSupplierSyncResult(result);
    else closeDialog();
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
  if (cmd === "log-detail") {
    openLogDetailDialog(Number(parts[1]));
    return;
  }
  if (cmd === "log-reset") {
    Object.assign(ui, { logStart: "", logEnd: "", logActor: "", logOp: "", logBiz: "" });
    render();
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
    const ids=[...ui.planned].filter(id=>!blockReason(id));
    const sched=ui.publishMode==="schedule";
    if(!ids.length) {
      logRejected({ op: sched ? "預約展示" : "立即展示", biz: sched ? "schedule" : "publish", detail: "無合格場次可展示", refCode: "NO_VALID_TARGET" });
      closeDialog();show("請重新選擇場次");return;
    }
    const beforeMap = {};
    for (const id of ids) beforeMap[id] = { on: s.ms[id].on, visible: s.ms[id].visible };
    const ok=commit(z=>{
      if(sched) scheduleDisplay(z,ids,localInstant(ui.scheduleAt,z.zone));
      else for(const id of ids) publish(z,id,true);
    },sched?"已建立預約，將於指定時間重新核對。":"已開啟展示。",(z)=>{
      const batchId = ids.length > 1 ? nextBatchId(z) : null;
      return ids.map(id=>({
        op: sched ? "預約展示" : "立即展示",
        biz: marketBiz(z, id),
        batchId,
        before: beforeMap[id],
        after: sched
          ? { on: z.ms[id].on, visible: z.ms[id].visible, scheduleAt: ui.scheduleAt + " " + z.zone }
          : { on: z.ms[id].on, visible: z.ms[id].visible },
        detail: sched ? `預約展示 ${ui.scheduleAt} ${z.zone}` : "立即展示",
      }));
    });
    closeDialog();
    if(ok) {
      ui.planned.clear();
      Object.assign(ui,{evTab:sched?"scheduled":"all",evSearch:"",evCat:"",publishMode:"now"});
      page="events";render();
    }
    return;
  }
  if(cmd==="schedule-view"){
    const id=+parts[1], sc=pendingSchedule(id);
    if(!sc) return;
    openDialog("管理預約",`<b>${esc(C[id].title)}</b><p>展示開始　${fmt(sc.runAt)}</p><p>交易開始　${fmt(s.ms[id].source.start)}</p><p>交易截止　${fmt(marketCloseTs(s.ms[id]))}</p><p>變更只影響這一題，其餘場次維持原預約。</p>`,
      `<button class="btn" data-a="dlg-close">返回</button><button class="btn warn" data-a="sched-del:${id}">取消預約</button><button class="btn primary" data-a="sched-now:${id}">改為立即展示</button>`);
    return;
  }
  if(cmd==="sched-del" || cmd==="sched-now"){
    const id=+parts[1], now=cmd==="sched-now";
    const sc = pendingSchedule(id);
    if(!sc) return;
    if(now){
      openDialog("確認提前展示？",`<p>${esc(C[id].title)} 將取消原預約並立即展示。交易開始及截止時間不變。</p>`,`<button class="btn" data-a="dlg-close">返回</button><button class="btn primary" data-a="sched-confirm:${id}">確認立即展示</button>`);
      return;
    }
    commit(z=>setDisplay(z,z.ms[id],false),"已取消預約。",z=>({
      op:"取消展示預約",
      biz:marketBiz(z,id),
      before:{scheduled:true,scheduleId:sc.id,runAt:fmt(sc.runAt)},
      after:{scheduled:false},
      detail:"取消展示預約",
    }));
    closeDialog();ui.evTab="all";render();return;
  }
  if(cmd==="sched-confirm" || cmd==="relist-confirm"){
    const id=+parts[1];
    const isSchedConfirm = cmd==="sched-confirm";
    if(isSchedConfirm&&!pendingSchedule(id)) return;
    const prev = { visible: s.ms[id].visible };
    commit(z=>{
      if(isSchedConfirm)setDisplay(z,z.ms[id],false);
      setDisplay(z,z.ms[id],true);
    },"已開啟一般展示，交易仍依官方時間與停盤限制。",z=>({
      op:isSchedConfirm?"預約改為立即展示":"開啟一般展示",
      biz:marketBiz(z,id),
      before:prev,
      after:{visible:z.ms[id].visible},
      detail:isSchedConfirm?"預約改為立即展示":"重新開啟一般展示",
    }));
    closeDialog();ui.evTab="all";render();return;
  }
  if(cmd==="sched-ack"){
    commit(z=>{const sc=z.ops.schedules.find(x=>x.id===parts[1]);if(sc?.status==="skipped")sc.status="acknowledged"},"已確認預約結果。",{
      op:"確認預約結果",
      biz:parts[1],
      before:{status:"skipped"},
      after:{status:"acknowledged"},
      detail:"確認預約未執行通知",
    });return;
  }
  if(cmd==="relist"){
    const id=+parts[1];
    openDialog("開啟一般展示？",`<p>${esc(C[id].title)}</p><p>場次將回到一般列表。${s.ms[id].paused?"目前仍停盤，需另行覆核。":"符合交易條件即可買賣，已撤銷的掛單不會恢復。"}</p>`,`<button class="btn" data-a="dlg-close">取消</button><button class="btn primary" data-a="relist-confirm:${id}">確認開啟</button>`);
    return;
  }
  if(cmd==="ev-clear"){Object.assign(ui,{evSearch:"",evTab:"all",evCat:""});render();return}
  if(cmd==="more"){
    const id=+parts[1];
    openDialog(esc(C[id].title),`<div class="ops-links">
      <button class="btn" data-a="sync:${id}">同步三方數據</button>
      <button class="btn" data-a="view-fills:${id}">成交明細</button>
      <button class="btn" data-a="inspect-market:${id}">場次明細</button></div><p class="text-muted">同步只核對來源異動，不會派付。</p>`);
    return;
  }
  if(cmd==="view-fills"){
    closeDialog();ui.betTab="fills";ui.betMarket=parts[1];ui.betSearch="";ui.betMember="all";ui.betSide="all";page="bets";render();return;
  }
  if (cmd === "sync") {
    closeDialog();
    const id = Number(parts[1]);
    const prevMode = s.ops.markets[id].mode;
    let res = { stale: false };
    commit(
      (z) => {
        res = syncOneMarket(z, id, {
          staleSummary: "來源更新中斷，保留目前保護狀態（未派付）",
          cleanSummary: "同步完成：題目與截止無異動（未派付）",
          timelineSource: "sync",
        });
        if (res.stale) {
          return `${C[id].title}：來源更新中斷，保留目前保護狀態，未觸發派付。`;
        }
        return `${C[id].title}：同步完成，題目及截止時間無異動，未觸發派付。`;
      },
      "",
      (z) => ({
        op: "同步三方數據",
        biz: marketBiz(z, id),
        before: { mode: prevMode },
        after: { mode: z.ops.markets[id].mode, stale: res.stale },
        detail: z.ops.markets[id].lastSyncSummary,
      }),
    );
    return;
  }

  if (cmd === "batch-sync-confirm") {
    const ids = [...ui.evChecked].filter((id) => s.ms[id]?.on);
    if (!ids.length) {
      logRejected({ op: "批量同步", biz: "batch-sync", detail: "無有效目標場次", refCode: "NO_VALID_TARGET" });
      closeDialog();
      show("沒有可同步的場次。");
      return;
    }
    const beforeMap = {};
    for (const id of ids) beforeMap[id] = { mode: s.ops.markets[id].mode };
    commit(
      (z) => {
        let stale = 0;
        for (const id of ids) {
          const res = syncOneMarket(z, id, {
            staleSummary: "來源更新中斷（未自動復盤）",
            cleanSummary: "批量同步無異動",
            timelineSource: "batch-sync",
          });
          if (res.stale) stale += 1;
        }
        return `批量同步完成：共 ${ids.length} 場（${stale ? `來源中斷 ${stale} 場，` : ""}未觸發派付）。`;
      },
      "",
      (z) => {
        const batchId = nextBatchId(z);
        return ids.map((id) => ({
          op: "批量同步",
          biz: marketBiz(z, id),
          batchId,
          before: beforeMap[id],
          after: { mode: z.ops.markets[id].mode },
          detail: z.ops.markets[id].lastSyncSummary,
        }));
      },
    );
    closeDialog();
    return;
  }

  // Retry resolution (single & batch)
  if (cmd === "retry-res") {
    closeDialog();
    const id = Number(parts[1]);
    commit(
      (z) => {
        const m = z.ms[id];
        if(!canResolve(z,m) || !(z.ops.markets[id].missed||z.ops.markets[id].blockedResult))throw Error("尚未達補開獎條件");
        const ok = settle(z, m, C[id].result);
        if (!ok) throw new Error("該場已結算或尚無官方結果");
        m.paid.at = z.now;
        z.ops.markets[id].payoutStates = { 0: "paid", 1: "paid", 2: "paid" };
        return `${C[id].title}：已依官方選項 ID（${C[id].result}）補開獎，勝方 ${sideLabel(m.paid.d)}。`;
      },
      "",
      (z) => ({
        op: "補開獎",
        biz: marketBiz(z, id),
        before: { paid: false },
        after: { paid: true, winner: sideLabel(z.ms[id].paid.d), resultId: C[id].result },
        detail: `補開獎並結算：${C[id].title}`,
      }),
    );
    return;
  }

  if (cmd === "batch-retry-confirm") {
    const ids = [...ui.evChecked].filter((id) => s.ms[id]?.on);
    const eligibleIds = ids.filter((id) => canResolve(s, s.ms[id]) && (s.ops.markets[id].missed || s.ops.markets[id].blockedResult));
    if (!eligibleIds.length) {
      logRejected({ op: "批量補開獎", biz: "batch-retry", detail: "無合格可補開獎場次", refCode: "NO_VALID_TARGET" });
      closeDialog();
      show("沒有合格可補開獎的場次。");
      return;
    }
    const perResult = {};
    commit(
      (z) => {
        let done = 0;
        let skip = 0;
        for (const id of ids) {
          const m = z.ms[id];
          if (canResolve(z,m) && (z.ops.markets[id].missed || z.ops.markets[id].blockedResult)) {
            settle(z, m, C[id].result);
            m.paid.at = z.now;
            z.ops.markets[id].payoutStates = { 0: "paid", 1: "paid", 2: "paid" };
            perResult[id] = { result: "成功", detail: `補開獎完成，勝方 ${sideLabel(m.paid.d)}` };
            done += 1;
          } else {
            perResult[id] = { result: "拒絕", refCode: "NOT_ELIGIBLE", detail: "未達補開獎條件，已略過" };
            skip += 1;
          }
        }
        return `批量補開獎完成：成功結算 ${done} 場，略過 ${skip} 場。`;
      },
      "",
      (z) => {
        const batchId = nextBatchId(z);
        return ids.map((id) => ({
          op: "批量補開獎",
          biz: marketBiz(z, id),
          batchId,
          result: perResult[id].result,
          refCode: perResult[id].refCode || null,
          before: { paid: perResult[id].result !== "成功" ? !!z.ms[id].paid : false },
          after: { paid: !!z.ms[id].paid, winner: z.ms[id].paid ? sideLabel(z.ms[id].paid.d) : null },
          detail: perResult[id].detail,
        }));
      },
    );
    closeDialog();
    return;
  }

  // Retry payout (S02 idempotent retry)
  if (cmd === "retry-pay") {
    const id = Number(parts[1]);
    const m = s.ms[id];
    if(!hasFailedPayout(m))return;
    const ps = m.paid.states;
    const failedList = MEMBERS.filter((mb) => ps[mb.id] === "failed" || ps[mb.id] === "unknown");
    openDialog(
      `補派查單與執行 · M${id}`,
      `
        <div class="callout info">
          待查先查原單，不重送。僅確認失敗的帳戶可沿用原識別補派。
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
                    <td><code>${esc(m.paid.refs[mb.id])}</code></td>
                    <td>${cashFixed(m.paid.due[mb.id])} ${cur()}</td>
                    <td><span class="tag ${st === "paid" ? "good" : st === "failed" ? "danger" : "warn"}">${st === "paid" ? "已入帳（跳過）" : st === "failed" ? "確認失敗（可補派）" : "入帳待查（先查原單）"}</span></td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      `,
      `
        <button class="btn" data-a="dlg-close">關閉</button>
        ${m.paid.states.includes("unknown")?`<button class="btn" data-a="lookup-empty:${id}">演示查無入帳</button>`:""}
        <button class="btn primary" data-a="retry-pay-confirm:${id}" ${!failedList.length ? "disabled" : ""}>依原識別查補（${failedList.length} 戶）</button>
      `,
    );
    return;
  }

  if(cmd==="lookup-empty"){
    const id=Number(parts[1]);
    const prevStates = [...(s.ms[id].paid?.states || [])];
    commit(z=>{
      const m=z.ms[id];
      for(const u of [0,1,2])retryPayout(z,m,u,"not_credited");
    },"原單已確認未入帳，餘額不變。請另行補派。",z=>({
      op:"查證派付原單",
      biz:marketBiz(z,id),
      before:{payoutStates:prevStates},
      after:{payoutStates:[...(z.ms[id].paid?.states || [])]},
      detail:"原單查無入帳，未重送",
    }));
    closeDialog();
    return;
  }
  if (cmd === "retry-pay-confirm") {
    const id = Number(parts[1]);
    const prevStates = [...(s.ms[id].paid?.states || [])];
    commit(
      (z) => {
        const m=z.ms[id];
        if(!hasFailedPayout(m))throw Error("已核對完成");
        const replaced=quarantined(z,m);
        if(replaced && !m.paid.states.includes("unknown"))throw Error("這場有案件處理中，先暫停補派。請到「異常與更正」處理");
        let retried=0,checked=0;
        for(const u of [0,1,2]){
          const state=m.paid.states[u];
          if(state==="failed" && retryPayout(z,m,u,"retry"))retried++;
          // Synthetic response for the original reference, never a second payment.
          if(state==="unknown" && retryPayout(z,m,u,"confirmed"))checked++;
        }
        return `原單查證 ${checked} 戶，補派成功 ${retried} 戶。已入帳者已跳過。`;
      },
      "",
      (z, msg) => ({
        op: "補派執行",
        biz: marketBiz(z, id),
        before: { payoutStates: prevStates },
        after: { payoutStates: [...(z.ms[id].paid?.states || [])] },
        detail: msg,
      }),
    );
    closeDialog();
    return;
  }

  // Unlist (a question members still hold waits for settlement)
  if (cmd==="unlist-dlg"){
    const id=+parts[1],m=s.ms[id];
    openDialog("關閉一般展示？",`<strong>${esc(C[id].title)}</strong>
      <p>題目會從會員的列表、搜尋和推薦移除，掛單全部撤銷。</p>
      ${cancelImpact(m)}
      ${m.pot?`<div class="callout warn">重新開啟前，持有人不能買賣，只能等開獎派付。持倉與 ${cashFixed(m.pot)} ${cur()} 履約款保留。</div>`:""}`,
      `<button class="btn" data-a="dlg-close">取消</button><button class="btn warn" data-a="unlist-confirm:${id}">確認關閉</button>`);
    return;
  }
  if(cmd==="unlist-confirm"){
    const id=+parts[1];
    const prev = { visible: s.ms[id].visible, orders: s.ms[id].orders.length };
    commit(z=>{
      const m=z.ms[id];setDisplay(z,m,false);
      return `已關閉一般展示，撤銷 ${prev.orders} 筆掛單。${m.pot?"持倉保留至結算。":""}${m.paused?"停盤持續中。":""}`;
    },"",(z, msg)=>({
      op:"關閉一般展示",
      biz:marketBiz(z,id),
      before:prev,
      after:{visible:z.ms[id].visible,orders:z.ms[id].orders.length},
      detail:msg,
    }));
    closeDialog();return;
  }

  // Pause (4a: 停止撮合並撤銷掛單) & Resume
  if (cmd === "pause-dlg") {
    const id = Number(parts[1]);
    const m = s.ms[id];
    openDialog(
      `停止撮合並撤銷掛單 · M${id}`,
      `
        <div class="callout danger">確認後立即停止撮合、撤銷全部未成交掛單、退回掛單已扣款並解鎖份額。既有成交、持倉與履約款保留，復盤須依設定覆核。</div>
        ${cancelImpact(m)}
        <div class="field">
          <label>異常等級（決定能否自動復盤）</label>
          <select id="pauseSeverity">
            <option value="tech">一般技術異常（訊號延遲／短暫中斷）</option>
            <option value="major">重大業務異常（賽況爭議／題意待查，強制人工覆核）</option>
          </select>
        </div>
        <div class="field">
          <label>原因 <span class="text-danger">*</span></label>
          <input id="pauseReason" type="text" required placeholder="請輸入停止撮合原因（必填）">
        </div>
      `,
      `
        <button class="btn" data-a="dlg-close">取消</button>
        <button class="btn danger-solid" data-a="pause-confirm:${id}">確認停止撮合並撤銷掛單</button>
      `,
    );
    return;
  }

  if (cmd === "pause-confirm") {
    const id = Number(parts[1]);
    const severity = $("#pauseSeverity")?.value || "tech";
    const reason = $("#pauseReason")?.value?.trim();
    if (!reason) {
      show("請填寫原因後再確認停止撮合並撤銷掛單。");
      $("#pauseReason")?.focus();
      return;
    }
    const prevM = s.ms[id];
    const prevMeta = s.ops.markets[id];
    const releasedCash = prevM.orders.reduce((a, o) => a + orderCharge(o), 0);
    const unlockedShares = prevM.orders.reduce((a, o) => a + (o.sell ? o.q : 0), 0);
    const prev = { mode: prevMeta.mode, paused: prevM.paused, orders: prevM.orders.length };
    commit(
      (z) => {
        const m = z.ms[id];
        const canceled = m.orders.length;
        setHold(z,m,true);
        z.ops.markets[id].mode = "paused";
        z.ops.markets[id].pauseSeverity = severity;
        z.ops.markets[id].pauseReason = reason;
        return `${C[id].title}：已停止撮合並撤銷 ${canceled} 筆掛單，退回 ${cashFixed(releasedCash)} ${cur()} ／ 解鎖 ${unlockedShares} 份。`;
      },
      "",
      (z) => ({
        op: "停止撮合並撤銷掛單",
        biz: marketBiz(z, id),
        reason,
        before: prev,
        after: {
          mode: "paused",
          paused: true,
          orders: 0,
          severity,
          reason,
          refundedCashU: cash(releasedCash),
          unlockedShares,
        },
        detail: `停止撮合並撤銷掛單（${severity === "major" ? "重大異常" : "技術異常"}）：${reason}`,
      }),
    );
    closeDialog();
    return;
  }

  if (cmd === "resume-dlg") {
    const id = Number(parts[1]);
    const meta = getMeta(s.ms[id]);
    const modeNote =
      s.ops.cfg.resumeMode === "A" && meta.pauseSeverity === "tech"
        ? "目前設定：一般技術異常檢查通過後自動復盤，也可由人員手動復盤。"
        : "目前設定：每次停盤都由人員確認原約與資料有效後復盤。";
    openDialog(
      `覆核復盤確認 · M${id}`,
      `
        <div class="callout info">${modeNote} 復盤後不會恢復已撤銷之舊掛單。</div>
        <p>確認場次 <strong>${esc(C[id].title)}</strong> 尚未到達截止、原權利與判定條件不變且資料來源恢復正常？</p>
        <div class="field"><label>覆核原因 <span class="text-danger">*</span></label><input id="caseReason" type="text" placeholder="例：來源恢復，題目與截止時間核對無異動"></div>
      `,
      `
        <button class="btn" data-a="dlg-close">取消</button>
        <button class="btn success" data-a="resume-confirm:${id}">確認解除停盤</button>
      `,
    );
    return;
  }

  if (cmd === "case-open") return openCaseDetail(parts[1]);
  if (cmd === "case-act") return openCaseAction(parts[1], parts[2], parts[3] == null ? undefined : Number(parts[3]));
  if (cmd === "case-do") return runCaseAction(parts[1], parts[2], parts[3] == null ? undefined : Number(parts[3]));
  if (cmd === "case-new") return openNewCase();
  if (cmd === "case-new-save") return saveNewCase();

  if (cmd === "resume-confirm") {
    const id = Number(parts[1]), reason = caseReason();
    if (!reason) return;
    const prev = { mode: s.ops.markets[id].mode, paused: s.ms[id].paused };
    const ok = commit(
      (z) => {
        const meta=z.ops.markets[id];
        if(z.ms[id].questionChanged)throw Error("題意已變更，原場不再恢復交易");
        if(meta.mode!=="paused" || quarantined(z,z.ms[id]))throw Error("請先處理這場的異常案件");
        setHold(z,z.ms[id],false);
        z.ops.markets[id].mode = "normal";
        z.ops.markets[id].pauseReason = "";
        return `${C[id].title}：已解除停盤，展示設定不變，舊掛單不會恢復。`;
      },
      "",
      (z) => ({
        op: "覆核復盤",
        biz: marketBiz(z, id),
        before: prev,
        after: { mode: "normal", paused: false },
        reason,
        detail: `覆核復盤：${C[id].title}`,
      }),
    );
    if (ok) closeDialog();
    return;
  }

  // Demo Clock & Synthetic Anomaly Injectors (never written to 操作日誌)
  if(cmd==="source"){
    const id=Number($("#demoMarket")?.value);
    const labelMap={disabled:"停用",closed:"關閉並進行中",missing:"缺交易開始",featured:"切換精選",stale:"中斷更新",restore:"來源恢復"};
    const patch={disabled:{enabled:false},closed:{closed:true,ongoing:true},missing:{start:null},
      featured:{featured:!s.ms[id]?.source.featured},stale:{fresh:false},
      restore:{enabled:true,closed:false,fresh:true,ongoing:s.now>=s.ms[id]?.source.eventStart,start:initial(site).ms[id]?.source.start ?? s.now-3600000}}[parts[1]];
    if(!patch || !s.ms[id])return;
    commit(z=>{
      const m=z.ms[id], meta=z.ops.markets[id];
      const wasHold = m.hold;
      const prevOrders = m.orders.length;
      if(!updateSource(z,m,patch,m.source.revision+1))throw Error("無法套用該筆更新");
      const issue = marketGate(z,m).issue;
      pushTimeline(z, id, "來源", `來源更新：${labelMap[parts[1]] || parts[1]}${issue ? "（" + issue + "）" : ""}`, `rev:${m.source.revision}`);
      if(m.hold && !quarantined(z,m)){
        meta.mode="paused"; meta.pauseReason=issue || "來源已恢復，請覆核";
        if (!wasHold) {
          pushTimeline(z, id, "系統", `自動停盤並撤銷 ${prevOrders} 筆掛單`, `rev:${m.source.revision}`);
        }
      }
      return C[id].title+" · "+(issue || "來源狀態已更新");
    },"",null);
    return;
  }
  if(cmd==="clock-step" || cmd==="clock-next" || ["sim-time","sim-miss","sim-payout-fail","sim-payout-unknown"].includes(cmd)){
    const fail=cmd.startsWith("sim-payout");
    commit(z=>{
      const pending=z.ms.filter(m=>(m.on||m.fills.length)&&!m.paid);
      const faultTarget=fail?pending.find(m=>m.pot>0 && !m.paused && !z.ops.markets[m.id].missed && m.source.officialEnd>=z.now):null;
      if(fail&&!faultTarget)throw Error("請先在未開獎的場次成交，再模擬派付。");
      const upcoming=pending.map(m=>m.source.officialEnd).filter(at=>at>z.now);
      const at=cmd==="clock-step"?z.now+30*60000:cmd==="clock-next"?
        Math.min(...z.ops.schedules.filter(sc=>sc.status==="pending").map(sc=>sc.runAt)):
        fail?faultTarget.source.officialEnd:Math.min(...upcoming);
      if(!Number.isFinite(at)) throw Error("沒有可推進的時間");
      const before=z.now, schedules=advance(z,at);
      const dropped=newDay(z,before)?enforceLimits(z,z.ops.cfg.limits,z.ops.cfg.marketLimits,"day").length:0;
      let paid=0,missed=0,issues=0;
      for(const m of z.ms){
        const meta=z.ops.markets[m.id];
        if((!m.on && !m.fills.length) || m.paid || !closed(z,m) || z.now<m.source.officialEnd || meta.missed) continue;
        if(!canResolve(z,m)){
          meta.blockedResult=true;
          pushTimeline(z, m.id, "系統", "已到期但受阻，暫停自動結算", "blocked");
          missed++;continue;
        }
        if(meta.blockedResult){missed++;continue}
        if(cmd==="sim-miss"){
          meta.missed=true;
          pushTimeline(z, m.id, "演示", "模擬漏接官方結果", "sim-miss");
          missed++;continue;
        }
        const faults={};
        if(m===faultTarget){
          const side=["YES","NO"].indexOf(m.optionMap.find(o=>o.id===C[m.id].result)?.outcome);
          const winners=m.pos.flatMap((pos,u)=>pos[side]?[u]:[]);
          if(!winners.length) throw Error("本場無應派帳戶");
          faults[winners[0]]=cmd==="sim-payout-unknown"?"unknown":"failed";
          if(winners.length>1) faults[winners[1]]=cmd==="sim-payout-unknown"?"failed":"unknown";
        }
        if(settle(z,m,C[m.id].result,faults)){
          if(hasFailedPayout(m)){
            pushTimeline(z, m.id, "系統", "自動結算派付異常（含失敗或待查帳戶）", C[m.id].result);
            issues++;
          } else {
            pushTimeline(z, m.id, "系統", `自動結算並派付完成（勝方 ${sideLabel(m.paid.d)}）`, C[m.id].result);
            paid++;
          }
        }
      }
      return [fmtShort(z.now),dropped?`跨日重算額度，撤銷 ${dropped} 筆超額掛單`:"",schedules.length?"重驗預約 "+schedules.length+" 筆":"",
        paid?"完成結算 "+paid+" 場":"",missed?"待核對 "+missed+" 場":"",issues?"派付待處理 "+issues+" 場":""].filter(Boolean).join(" · ");
    },"",null);
    return;
  }

  if (cmd === "sim-rule-change") {
    commit(
      (z) => {
        const usable = (m) => m.on && !closed(z, m) && !m.questionChanged;
        const target = z.ms.find((m) => usable(m) && m.fills.length > 0) || z.ms.find(usable);
        if (!target) throw new Error("目前無交易中場次可模擬題意異動");
        return `已對「${C[target.id].title}」模擬題意變更，${demoRuleChange(z, target) ? "已停盤並開案，請到「異常與更正」處理。" : "沒有成交，只停盤不開案。"}`;
      },
      "",
      null,
    );
    return;
  }

  if (cmd === "sim-retro-close") {
    commit(
      (z) => {
        const target = z.ms.find((m) => m.on && !m.paid && !closed(z,m) && m.fills.length > 0) || z.ms.find((m) => m.on && !m.paid && !closed(z,m));
        if (!target) throw new Error("無已選場次");
        const count = demoRetroClose(z, target);
        return `已模擬截止提前：「${C[target.id].title}」${count ? `有 ${count} 筆成交在新截止之後，請到「異常與更正」處理。` : "在新截止之後沒有成交，只更新截止時間，不開案。"}`;
      },
      "",
      null,
    );
    return;
  }

  if (cmd === "sim-conflict") {
    commit(
      (z) => {
        const target = z.ms.find((m) => m.on && isClosedEffective(m) && !m.paid);
        if (!target) throw new Error("請先模擬漏接產生待開獎場次");
        demoConflict(z, target);
        return `已對「${C[target.id].title}」模擬派付前結果改變，已暫停派付，請到「異常與更正」處理。`;
      },
      "",
      null,
    );
    return;
  }

  // Create customer service ticket
  if (cmd === "create-ticket") {
    const [, mId, seq, uStr, deidRef] = parts;
    const summary = $("#ticketSummary")?.value?.trim() || "會員查詢成交與結算明細";
    let createdTkId = "";
    commit(
      (z) => {
        const tkId = "CS-" + Date.now().toString(36).slice(-4).toUpperCase();
        createdTkId = tkId;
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
        return `已建立客服案件 ${tkId}，請到既有客服系統跟進。`;
      },
      "",
      (z) => ({
        op: "建立客服案件",
        biz: createdTkId,
        caseId: createdTkId,
        after: { market: marketBiz(z, Number(mId)), order: `${site}-O${seq}`, summary },
        detail: `建立客服案件：${summary}`,
      }),
    );
    closeDialog();
    return;
  }

  // Settings saves
  if (cmd === "cfg-tab") { ui.cfgTab = parts[1]; render(); $(`[data-a="cfg-tab:${parts[1]}"]`)?.focus(); return; }
  if (cmd === "face") { $("#cfgFaceValue").value = parts[1]; refreshPricePreview(); markDrafts(); return; }
  if (cmd === "quick-fill") {
    const { face } = priceDraft();
    if (!Number.isInteger(face) || face < 1) { show("請先填寫一份總值。"); return; }
    [10, 50, 100, 200].forEach((n, k) => { $("#cfgQuick" + k).value = n * face; });
    refreshPricePreview(); markDrafts();
    return;
  }
  if (cmd === "save-fee-cfg") {
    const d = priceDraft(), bad = priceProblem(d), old = s.ops.cfg.faceValue;
    if (bad) { show(bad); return; }
    if (d.face === old) { savePrice(d); return; }
    // Changing the face value leaves old and new questions side by side, so spell that out first (R1228.5).
    const live = s.ms.filter((m) => m.visible && !m.paid && faceOf(m) !== d.face).length, l = s.ops.cfg.limits;
    openDialog("修改一份總值", `<div class="kv-list">
        <div class="kv-row"><span>一份總值</span><strong>${num(old)} → ${num(d.face)} ${cur()}</strong></div>
        <div class="kv-row"><span>維持原總值的展示中題目</span><strong>${live} 題</strong></div>
        <div class="kv-row"><span>快捷金額</span><strong>${d.quick.map(num).join("／")} ${cur()}</strong></div>
        <div class="kv-row"><span>單筆金額上限（不會自動調整）</span><strong>${num(l.maxOrderAmount)} ${cur()}，買價 50% 約 ${num(sharesFor(l.maxOrderAmount, 50, d).q)} 份</strong></div>
      </div><p class="field-hint">只有之後上架的題目使用新總值。會員會同時看到新舊題目，建議上線前就定好。</p>`,
      `<button class="btn" data-a="dlg-close">返回修改</button><button class="btn primary" data-a="save-fee-ok">確認修改</button>`);
    return;
  }
  if (cmd === "save-fee-ok") { const d = priceDraft(); closeDialog(); if (!priceProblem(d)) savePrice(d); return; }

  if (cmd === "save-risk") {
    const id = Number($("#selMarketLimit").value), raw = $("#riskMinutes").value.trim(), n = raw ? Number(raw) : null;
    if (n !== null && (!Number.isInteger(n) || n < 1 || n > 1440)) { show("效期須為 1 至 1440 的整數分鐘。"); return; }
    const before = s.ms[id].riskMinutes || null;
    commit((z) => {
      if (closed(z, z.ms[id])) throw new Error("已截止，不能修改");
      z.ms[id].riskMinutes = n;
      return n ? `M${id} 開賽後的新掛單只保留 ${n} 分鐘。` : `M${id} 的新掛單恢復保留到截止。`;
    }, "", (z, msg) => ({ op: "設定賽中掛單效期", biz: marketBiz(z, id), before: { minutes: before }, after: { minutes: n }, detail: msg }));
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
    const prevLim = { ...s.ops.cfg.limits };
    commit(
      (z) => {
        z.ops.cfg.limits = nextLim;
        // Immediately re-validate existing open buy orders (oldest first, cancel excess)
        const hit = enforceLimits(z, nextLim, z.ops.cfg.marketLimits);
        const canceledOrders = hit.map((x) => `${site}-O${x.n}`);
        return canceledOrders.length
          ? `已儲存限額，撤銷 ${canceledOrders.length} 筆超額掛單（${canceledOrders.join("、")}），既有持倉未受影響。`
          : "已儲存站點限額，現有掛單均符合新限額。";
      },
      "",
      (_, msg) => ({
        op: "修改站點限額",
        biz: "cfg.limits",
        before: prevLim,
        after: nextLim,
        detail: msg,
      }),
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
    const prevMarketLim = s.ops.cfg.marketLimits[mId] || { maxOrderAmount: null, maxOpenBuy: null };
    commit(
      (z) => {
        z.ops.cfg.marketLimits[mId] = { maxOrderAmount: mOrd, maxOpenBuy: mBuy };
        const canceled = enforceLimits(z, z.ops.cfg.limits, z.ops.cfg.marketLimits).length;
        return `已套用 M${mId} 單場下調限額${canceled ? `，撤銷 ${canceled} 筆超額買單` : "，無超額掛單"}。`;
      },
      "",
      {
        op: "修改單場限額",
        biz: `cfg.marketLimits.M${mId}`,
        before: prevMarketLim,
        after: { maxOrderAmount: mOrd, maxOpenBuy: mBuy },
        detail: `設定單場下調限額（單筆≤${mOrd ?? "預設"}，未成交買單≤${mBuy ?? "預設"}）`,
      },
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
        {
          op: "關閉納入開關",
          biz: `cfg.toggles.${field}`,
          before: { enabled: true },
          after: { enabled: false },
          detail: `關閉營運納入開關：${field}`,
        },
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
        <div class="kv-row"><span>目前本站淨實收手續費試算基礎</span><strong>${cashFixed(s.fees)} ${cur()}</strong></div>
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
    const prevCoef = field === "validBet" ? s.ops.cfg.toggles.validBetCoef : field === "rebate" ? s.ops.cfg.toggles.rebateCoef : null;
    commit(
      (z) => {
        z.ops.cfg.toggles[field] = true;
        if (field === "validBet") z.ops.cfg.toggles.validBetCoef = coef;
        if (field === "rebate") z.ops.cfg.toggles.rebateCoef = coef;
      },
      "已完成風險確認並開啟該項設定。",
      {
        op: "開啟納入開關",
        biz: `cfg.toggles.${field}`,
        before: { enabled: false, coef: prevCoef || null },
        after: { enabled: true, coef: coef || null },
        detail: `風險確認後開啟 ${field}${coef ? `（係數 ${coef}）` : ""}`,
      },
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
    const prevBal = s.ops.cfg.reserveBalance;
    commit(
      (z) => {
        z.ops.cfg.reserveBalance = +(z.ops.cfg.reserveBalance + amt).toFixed(4);
      },
      `已人工補足更正預備款 +${two(amt)} ${cur()}。`,
      (z) => ({
        op: "補足更正預備款",
        biz: "cfg.reserve",
        before: { reserveBalanceU: prevBal },
        after: { reserveBalanceU: z.ops.cfg.reserveBalance, addedU: amt },
        detail: `人工補足更正預備款 +${two(amt)} ${cur()}`,
      }),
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
    const prev = { resumeMode: s.ops.cfg.resumeMode, reserveFloor: s.ops.cfg.reserveFloor };
    commit(
      (z) => {
        z.ops.cfg.resumeMode = resumeMode;
        z.ops.cfg.reserveFloor = floor;
      },
      "已儲存安全復盤策略與預備款告警門檻。",
      {
        op: "修改安全策略",
        biz: "cfg.safety",
        before: prev,
        after: { resumeMode, reserveFloor: floor },
        detail: `更新復盤方式為 ${resumeMode === "A" ? "技術異常自動復盤" : "人員覆核"}、預備款門檻 ${floor} ${cur()}`,
      },
    );
    return;
  }

  // Bet Masking & Exports
  if (cmd === "toggle-mask") {
    if (ui.betMasked) {
      openDialog(
        "授權明碼檢視與匯出確認",
        `<div class="callout warn">依資料合規規則，預設採遮罩檢視與匯出。切換為明碼將記入操作日誌。</div>`,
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
      {
        op: "授權檢視明碼",
        biz: "mask.unmask",
        before: { masked: true },
        after: { masked: false },
        detail: "授權開啟會員明碼檢視與匯出",
      },
    );
    closeDialog();
    return;
  }

  if (cmd === "export-bets") {
    const rows = getFilteredFills();
    downloadCsv(
      `pm5-bets-site-${site}-${ui.betMasked ? "masked" : "unmasked"}.csv`,
      ["成交號", "原委託號", "站點", "時間", "會員", "場次", "選項", "買賣", "角色", "價格(%)", `單價(${cur()})`, "份數", `本金(${cur()})`, `手續費(${cur()})`, "狀態"],
      rows.map((r) => [
        r.fillId,
        r.orderId,
        site,
        fmt(r.time),
        ui.betMasked ? MEMBERS[r.u]?.masked : MEMBERS[r.u]?.code,
        r.marketTitle,
        sideLabel(r.side),
        r.type,
        r.role,
        r.p,
        ((r.p * faceOf(r)) / 100).toFixed(2),
        r.q,
        cash(r.principal),
        cash(r.fee),
        r.status,
      ]),
    );
    commit(
      () => {},
      `已匯出 ${rows.length} 筆成交明細（${ui.betMasked ? "遮罩版" : "授權明碼版"}）。`,
      {
        op: "匯出成交明細",
        biz: "export.fills",
        detail: `匯出注單 CSV（${rows.length} 筆，${ui.betMasked ? "遮罩" : "明碼"}）`,
      },
    );
    return;
  }

  if (cmd === "export-finance") {
    const {headers,rows}=financeTable();
    downloadCsv(`pm5-${ui.finTab}-${site}${ui.finDay?"-"+ui.finDay:""}.csv`,["站點","時區","日期","單位",...headers],rows.map(row=>[site,s.zone,ui.finDay||"全部累計",cur(),...row]));
    commit(()=>{},"已匯出 "+financeTabs[ui.finTab],{
      op:"匯出財務報表",
      biz:`export.${ui.finTab}`,
      detail:`${financeTabs[ui.finTab]} · ${rows.length} 列`,
    });
    return;
  }

  if (cmd === "entry-switch") {
    const on = entryOn(s);
    // Members may still hold positions, so say what hiding the entry does not do.
    if (on && parts[1] !== "ok") {
      openDialog("關閉會員端的預測市場入口？", ENTRY_HIDE_NOTE,
        `<button class="btn" data-a="dlg-close">取消</button><button class="btn danger-solid" data-a="entry-switch:ok">確認關閉</button>`);
      return;
    }
    closeDialog();
    const label = (v) => ({ 側選單入口: v ? "開啟" : "關閉" });
    commit((state) => { state.ops.entryOn = !on; }, `已${on ? "關閉" : "開啟"}會員端的預測市場入口。`,
      () => ({ op: on ? "關閉會員端入口" : "開啟會員端入口", biz: "PM-ENTRY", before: label(on), after: label(!on) }));
    return;
  }

  // 遊戲管理 → 所有遊戲 → 主頁遊戲區管理
  if (cmd === "area-tab") { areaTab(parts[1]); render(); return; }

  if (cmd === "area-form") {
    const areaKey = parts[1] || "";
    openDialog(areaKey ? "修改" : "新增", areaForm(s, areaKey, esc),
      `<button class="btn primary" data-a="area-save:${areaKey}">確定</button><button class="btn" data-a="dlg-close">取消</button>`);
    return;
  }

  if (cmd === "area-save") {
    const isNew = !parts[1], areaKey = parts[1] || $("#areaKey").value;
    const next = { sort: Number($("#areaSort").value), note: $("#areaNote").value.trim() };
    const err = areaError(s, areaKey, next.sort, isNew);
    if (err) { $("#areaError").textContent = lang === "zh-CN" ? toZhCN(err) : err; return; }
    saveArea(areaKey, isNew ? "新增主頁遊戲區" : "修改主頁遊戲區", (list, state) =>
      isNew ? [...list, { key: areaKey, on: true, created: state.now, ...next }] : list.map((a) => (a.key === areaKey ? { ...a, ...next } : a)));
    return;
  }

  if (cmd === "area-switch") {
    const area = areaList(s).find((a) => a.key === parts[1]);
    saveArea(area.key, area.on ? "關閉主頁遊戲區" : "開啟主頁遊戲區", (list) =>
      list.map((a) => (a.key === area.key ? { ...a, on: !area.on } : a)));
    return;
  }

  if (cmd === "area-del") {
    openDialog(`刪除「${AREAS[parts[1]]}」遊戲區？`, "<p>刪除後會員首頁不再顯示這個遊戲區，之後可重新新增。</p>",
      `<button class="btn" data-a="dlg-close">取消</button><button class="btn danger-solid" data-a="area-del-ok:${parts[1]}">確認刪除</button>`);
    return;
  }

  if (cmd === "area-del-ok") {
    saveArea(parts[1], "刪除主頁遊戲區", (list) => list.filter((a) => a.key !== parts[1]));
    return;
  }

  // Reset Site Demo
  if (cmd === "reset") {
    openDialog(
      `重設本站合成示範資料？`,
      `<p>將把 <code>pm5.7-${site}</code> 恢復為初始狀態（與玩家端同步重置），所有操作日誌、時間軸、模擬交易與設定將清除。</p>`,
      `
        <button class="btn" data-a="dlg-close">取消</button>
        <button class="btn danger-solid" data-a="reset-confirm">確認重設本站</button>
      `,
    );
    return;
  }

  if (cmd === "reset-confirm") {
    const fresh = SAMPLE ? sampleState() : hydrate(initial(site));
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
let tipAnchor;
function dismissTip() {
  tipAnchor?.removeAttribute("aria-describedby");
  document.getElementById("ops-tooltip")?.remove();
  tipAnchor=null;
}
function explain(btn){
  if(!btn?.dataset.explain)return;
  dismissTip();tipAnchor=btn;
  const el=document.createElement("div");
  el.id="ops-tooltip";el.role="tooltip";el.textContent=lang==="zh-CN"?toZhCN(btn.dataset.explain):btn.dataset.explain;
  document.body.append(el);
  btn.setAttribute("aria-describedby",el.id);
  const r=btn.getBoundingClientRect();
  el.style.left=Math.max(8,Math.min(innerWidth-el.offsetWidth-8,r.left-20))+"px";
  el.style.top=(r.bottom+el.offsetHeight+8>innerHeight?r.top-el.offsetHeight-6:r.bottom+6)+"px";
}
document.addEventListener("focusin",e=>explain(e.target));
document.addEventListener("focusout",dismissTip);
document.addEventListener("pointerover",e=>{if(e.pointerType==="mouse")explain(e.target)});
document.addEventListener("pointerout",e=>{if(e.pointerType==="mouse" && e.target===tipAnchor && !e.target.matches(":focus"))dismissTip()});
document.addEventListener("keydown",e=>{if(e.key==="Escape")dismissTip()});
document.addEventListener("scroll",dismissTip,true);
document.addEventListener("click", (e) => {
  if(e.target.closest("[data-explain]")) {explain(e.target.closest("[data-explain]"));return}
  dismissTip();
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
  if (t.id === "ops-lang") {
    lang = t.value === "zh-CN" ? "zh-CN" : "zh-TW";
    syncLangUrl();
    render();
    $("#ops-lang")?.focus();
    return;
  }
  if (t.id === "demoMarket") {ui.sourceMarket=+t.value;return;}
  if (t.id === "noticeMarket") {ui.noticeMarket=+t.value;return;}
  if (t.id === "evCat") { ui.evCat = t.value; render(); return; }
  if (t.id === "evSort") { ui.evSort = t.value; render(); return; }
  if (t.id === "treeStatus") { ui.treeStatus = t.value; render(); return; }
  if (t.id === "pagingComplete") { ui.treePagingComplete = t.checked; render(); return; }
  if (t.id === "publishMode") { ui.publishMode = t.value; render(); return; }
  if (t.id === "scheduleAt") { ui.scheduleAt = t.value; return; }
  if (t.id === "revDay") { ui.revDay = t.value; render(); return; }
  if (t.id === "betMember") { ui.betMember = t.value; render(); return; }
  if (t.id === "betMarket") { ui.betMarket = t.value; render(); return; }
  if (t.id === "betSide") { ui.betSide = t.value; render(); return; }
  if (t.id === "finDay") { ui.finDay = t.value; render(); return; }
  if (t.id === "finMember") { ui.finMember = t.value; render(); return; }
  if (t.id === "cfgFeeModel") {
    ui.draftFeeModel = t.value;
    render();
    return;
  }
  if (t.id === "selMarketLimit") {
    ui.selectedMarketLimitId = Number(t.value);
    for (const id of ["mLimOrderAmt", "mLimOpenBuy", "riskMinutes"]) { const el = document.getElementById(id); el.value = el.defaultValue; } // drafts belong to the old question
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
  } else if (t.id === "revSearch") {
    ui.revSearch = t.value;
    const pos = t.selectionStart;
    render();
    const inp = $("#revSearch");
    if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
  } else if (t.id === "betSearch") {
    ui.betSearch = t.value;
    const pos = t.selectionStart;
    render();
    const inp = $("#betSearch");
    if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
  } else if (t.id === "calcPrice" || t.id === "calcQty") {
    ui[t.id] = Number(t.value) || (t.id === "calcPrice" ? 60 : 100);
    refreshPricePreview();
  } else if (t.closest("#cfg")) {
    refreshPricePreview();
    markDrafts();
  }
});

document.addEventListener("reset", (e) => {
  if (e.target?.id === "area-filter") { e.preventDefault(); areaFilter(null); render(); }
});

document.addEventListener("submit", (e) => {
  if (e.target?.id === "area-filter") { e.preventDefault(); areaFilter(e.target); render(); return; }
  if (e.target?.id === "log-filter") {
    e.preventDefault();
    ui.logStart = $("#logStart")?.value || "";
    ui.logEnd = $("#logEnd")?.value || "";
    ui.logActor = $("#logActor")?.value || "";
    ui.logOp = $("#logOp")?.value || "";
    ui.logBiz = $("#logBiz")?.value || "";
    render();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && fabOpen && !document.querySelector("dialog[open]")) {
    fabOpen = false;
    render();
    $(".demo-fab-btn")?.focus();
  }
});

// ---- Provider events for the demo panel and the example ----
function demoNotice(z, m, d) {
  const was = openCase(z, m)?.results.at(-1)?.d ?? currentResult(m);
  openIssue(z, m, "result", `官方結果：${resultLabel(was)} → ${sideLabel(d)}`, { results: [d] });
}
function demoConflict(z, m) {
  const d = officialD(m);
  openIssue(z, m, "result", `官方結果：${sideLabel(d)} → ${sideLabel(1 - d)}（尚未派付）`, { results: [d, 1 - d] });
}
function demoRetroClose(z, m) {
  const oldClose = closeAt(z, m), newClose = z.now - 15 * 60000, count = m.fills.filter((f) => f.time >= newClose).length;
  updateSource(z, m, { tradeClose: newClose }, m.source.revision + 1);
  if (autoCase(m, { newClose })) openIssue(z, m, "close", `交易截止：${fmtShort(oldClose)} → ${fmtShort(newClose)}`, { newClose, ref: "rev:" + m.source.revision });
  return count;
}
function demoRuleChange(z, m) {
  const kind = autoCase(m, { question: true });
  if (kind) openIssue(z, m, kind, `題目：${C[m.id].title} → ${C[m.id].title}（改以官方公告認定）`);
  else { // nobody traded on the old terms: stop it, the new question is listed again
    setHold(z, m, true); m.questionChanged = true;
    Object.assign(z.ops.markets[m.id], { mode: "paused", pauseReason: "題意變更，請從來源題庫重新上架" });
    pushTimeline(z, m.id, "來源", "題意變更，沒有成交，不開案", "rev:" + m.source.revision);
  }
  return !!kind;
}
// The example runs the real engine, so every amount on the page adds up.
function sampleState() {
  const z = hydrate(initial(site)), start = z.now, F = siteUnit(z).face, at = (min) => advance(z, start + min * 60000);
  const add = (title, event) => {
    const id = addQuestion(z, z.ms[0], { zh: title, en: title });
    Object.assign(C[id], { event, eventId: "sample-" + id });
    z.ops.markets[id] = defaultOps({ ms: [z.ms[id]] }).markets[id];
    return id;
  };
  const trade = (id, yes, no, q) => { order(z, id, yes, 0, false, 60, q); order(z, id, no, 1, false, 40, q); };
  const step = (id, act, reason, opt) => caseStep(z, act, openCase(z, z.ms[id]).id, reason, opt);
  const credit = (id, reason) => step(id, "adjust", reason, { rows: MEMBERS.map((x) => ({ u: x.id, amount: Math.max(0, reference(z.ms[id], x.id)) })) });
  const clash = add("北岸隊會贏得季軍戰嗎？", "聯賽盃"), partial = add("聯賽盃決賽會進入延長賽嗎？", "聯賽盃"),
    returned = add("開場半小時內會有進球嗎？", "聯賽盃"), kept = add("主隊會先發球嗎？", "城市公開賽");
  for (const m of z.ms) cancelOrders(z, m, () => true, "user");
  for (const id of [0, 1, 2, 3, clash, partial, returned, kept]) if (!z.ms[id].on) publish(z, id, true);
  trade(0, 1, 2, 60); trade(1, 0, 2, 40); trade(1, 1, 2, 30); trade(clash, 1, 0, 50);
  trade(partial, 0, 2, 40); trade(returned, 1, 2, 25); trade(kept, 0, 1, 30); trade(kept, 2, 1, 20);
  at(65); trade(3, 1, 0, 35); trade(3, 2, 0, 15);
  at(120);
  demoConflict(z, z.ms[clash]);
  for (const id of [0, partial, returned, kept]) settle(z, z.ms[id], C[id].result);
  at(130); demoNotice(z, z.ms[returned], 1);
  at(132); step(returned, "adopt", "供應商修訂版更正進球時間", { d: 1 }); credit(returned, "依修訂版差額補派");
  at(134); step(returned, "adjust", "會員同意返還", { rows: [{ u: 1, amount: -25 * F * U, basis: "客服案件 CS-1019，會員書面同意" }] });
  at(136); step(returned, "close", "差額已補派並全數追回");
  at(137); demoNotice(z, z.ms[kept], 1);
  at(138); step(kept, "note", "更正公告已超過原約的更正期限"); step(kept, "close", "維持原結果，依原約第 5 條");
  at(140); trade(2, 1, 0, 20); demoNotice(z, z.ms[partial], 1);
  at(142); step(partial, "adopt", "官方更正比賽紀錄", { d: 1 }); credit(partial, "依更正後結果補派");
  at(146); step(partial, "adjust", "會員先返還一部分", { rows: [{ u: 0, amount: -15 * F * U, basis: "客服案件 CS-1023，會員書面同意" }] });
  at(148); step(partial, "note", `會員同意下月 10 日前返還其餘 ${num(25 * F)} ${currencyOf(z)}`);
  at(150); demoRetroClose(z, z.ms[2]); demoRuleChange(z, z.ms[3]);
  demoNotice(z, z.ms[0], 1); demoNotice(z, z.ms[1], -1);
  step(2, "note", "已向供應商索取截止提前的正式公告");
  if (!audit(z)) throw Error("範例帳目不平");
  return z;
}
if (SAMPLE) {
  s = sampleState();
  lastRaw = JSON.stringify(s);
  localStorage.setItem(key(), lastRaw);
}

window.addEventListener("storage", (e) => {
  if (e.key === key()) {
    reloadFromStorage();
    closeDialog();
    render();
    show(`已同步本站最新委託、成交與帳本狀態。`);
  }
});

render();
