import { report, bindReport, clearReport, refText } from "./reports.js";
import { AREAS, entryOn, defaultAreas, areaList, areasPage, areaForm, areaError, areaFilter, areaTab } from "./home-areas.js";
import { toZhCN, applyZhCN } from "./zh-cn.js";
import { positionSummary, memberLeg, marketAccounting, post, marketGate, closeAt, setDisplay, setHold, localInstant, scheduleDisplay, runSchedules, updateSource, retryPayout, setSuspended, isSuspended, quarantined, ruleBlocked, addRevision, syncCatalog, cancelOrders, orderCharge, marketFlows, WHY, TERMS } from "./pm5-book.js";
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
} from "./pm5-book.js";
import { voidPlan, applyVoid, correctionPlan, applyCorrection, currentResult, recover, writeOff, claimLeft, claimId, enforceLimits, retroTrace, newDay, applyD2, d2Members, DEFAULT_LIMITS } from "./pm5-rules.js";

/* =========================================================================
 * PM-V5 Tenant Backoffice (ADMIN ONLY)
 * Shared state key: pm5.6-{site} (A / B), synced via localStorage storage event.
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
    title: "4 / 5　作廢、改判與營運風控設定",
    page: "reviews",
    text: "先在演示工具模擬官方通知，再到「異常與更正 → 待處理」查看試算、填原因並二次確認，由一人完成作廢或改判。多給的金額到「待追回」處理。到「營運與風控設定」可調整費率、快捷金額、D3 即時降限與佣金／洗碼開關。",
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
const cashFixed = (micro) => cash(micro).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:6});
const px = (cents) => (cents / 100).toFixed(2);
// ?state=reviews opens the page with example cases on separate storage, rebuilt on every load, like the member screen map.
const SAMPLE = params.get("state") === "reviews";
const key = (st = site) => (SAMPLE ? "pm5.6-map-reviews-" : "pm5.6-") + st;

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
  const markets = {};
  for (const m of baseState.ms) {
    markets[m.id] = {
      mode: "normal", // normal | paused | conflict | retro_close
      pauseReason: "",
      pauseSeverity: "tech", // tech | major
      version: 1,
      lastSyncSummary: m.sync ? "最近同步無異動" : "尚未手動同步",
      pendingSyncChange: null, // null | "copy" | "extend" | "rule_change"
      payoutStates: {}, // { [u]: "paid" | "failed" | "unknown" }
      draftV2: null, // the revised question: { state: draft | published | dropped, newId }
      ruleChange: null, // the original after a revision: { status: review | confirmed | unresolved }
      retroCloseInfo: null, // status: pending | validated | adjusted | completed
      officialNotice: null, // { d: 0 | 1 | -1, revision } from the provider, never typed by an operator
    };
  }
  return {
    cfg: {
      feeModel: "curve",
      feeK: 0.04,
      feeR: 0.02,
      faceValue: 1,
      quickAmounts: [10, 50, 100, 200],
      limits: { ...DEFAULT_LIMITS },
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
    homeAreas: defaultAreas(),
    schedules: [],
    reviews: [],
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
      // Synthetic states saved before this version.
      if (base.ops.markets[m.id].officialNotice) m.notice ??= base.ops.markets[m.id].officialNotice;
      const info = base.ops.markets[m.id].retroCloseInfo;
      if (info && !info.suspectFills) {
        const trace = retroTrace(m, info.newClose);
        Object.assign(info, { suspectFills: trace.fills, links: trace.links });
      }
    }
    base.ops.homeAreas = Array.isArray(base.ops.homeAreas) ? base.ops.homeAreas : defaultAreas();
    base.ops.schedules = Array.isArray(base.ops.schedules) ? base.ops.schedules : [];
    base.ops.reviews = (Array.isArray(base.ops.reviews) ? base.ops.reviews : [])
      .filter((r) => !r.status || r.status === "approved"); // older saves also held requests that never ran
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
let site = params.get("site") === "B" ? "B" : "A";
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
  scheduleAt: site==="B"?"2027-01-01T07:30":"2027-01-01T20:30",

  reviewTab: "todo", // todo | claims | done
  revSearch: "",
  revMember: "all",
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
  selectedMarketLimitId: 0,
};

// Apply saved theme
if (localStorage.getItem("pm5.6-theme") === "light") {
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
      m.paused = !!m.hold || ["paused","conflict","retro_close"].includes(meta.mode);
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
    !ruleBlocked(state,m) && !quarantined(state,m) &&
    meta.officialNotice?.d!==-1;
}
// A void needs an official void, terms that allow it, and no payout yet (08A).
function canVoid(state,m) {
  const meta=state.ops.markets[m.id];
  return (m.on || m.fills.length>0) && !m.paid && closed(state,m) && state.now>=m.source.officialEnd && m.source.fresh &&
    m.source.voidAllowed===true && meta.officialNotice?.d===-1 && meta.pendingSyncChange!=="rule_change" && !quarantined(state,m);
}
const known = (m) => m.on || m.fills.length > 0;
// Cases that wait for a person on the 異常與更正 page.
const openCase = (m) => {
  const meta = getMeta(m);
  if (!known(m)) return "";
  // The original may settle first; the draft still needs a decision.
  if (m.paid) return meta.draftV2?.state === "draft" ? "rule" : "";
  if (meta.mode === "conflict") return "conflict";
  if (quarantined(s, m)) return "d2";
  if (meta.pendingSyncChange !== "rule_change" && (ruleBlocked(s, m) || meta.draftV2?.state === "draft")) return "rule";
  return "";
};
// Pausing never replaces a quarantine mode.
const park = (meta) => { if (!["conflict","retro_close"].includes(meta.mode)) meta.mode = "paused"; };
const canCorrect = (m) => !!m.paid && m.notice != null && m.notice.d !== currentResult(m);
// Every open case of a market. A correction can wait next to an undecided new version.
const casesOf = (m) => [canCorrect(m) && "correct", canVoid(s, m) && "void", openCase(m)].filter(Boolean);
function marketStatus(m) {
  const meta=getMeta(m), gate=marketGate(s,m);
  const tag=(code,label,cls,priority=5,reason="")=>({code,label,cls,priority,reason,anomaly:priority<3});
  if(canCorrect(m)) return tag("correction","待更正","danger",0,"官方結果已更正，請查看試算");
  if(!m.paid && canVoid(s,m)) return tag("void_ready","待作廢結算","warn",1,"已收到官方作廢通知");
  if(m.paid && currentResult(m)===-1) return tag("voided","已作廢","purple",8,m.adjust?"已依官方更正調整":"");
  if(hasFailedPayout(m)) return tag("payout_issue",m.paid.states.includes("unknown")?"入帳待查":"派付失敗","danger",0,"先查原單，已入帳者跳過");
  if(m.paid) return tag("settled","已結算 · "+sideLabel(currentResult(m)),"good",8,m.adjust?"已依官方更正調整":"");
  if(meta.mode==="conflict") return tag("conflict","結果衝突","danger",0,"核對官方唯一結果");
  if(quarantined(s,m)) return tag("retro_close","截止異動","danger",0,getMeta(m).retroCloseInfo?.status==="adjusted"?"人工處理中，結案後才派付":"核對受影響的成交");
  if(meta.pendingSyncChange==="rule_change") return tag("rule_change","題意異動","danger",1,"同步後核對新版本");
  if(meta.ruleChange?.status==="review") return tag("rule_change","題意異動","danger",1,"確認原場怎麼結算");
  if(meta.ruleChange?.status==="unresolved") return tag("rule_change","長期未決","warn",1,"等官方依原規則給結果，或正式作廢");
  if(meta.draftV2?.state==="draft") return tag("rule_change","新版待決定","warn",2,"決定是否發布新版題目");
  if(meta.ruleChange && gate.code!=="pending") return tag("paused","停止交易","blue",6,"依原規則等待開獎");
  if(meta.officialNotice?.d===-1 && s.now<m.source.officialEnd) return tag("pending","等待作廢結算","blue",6,"已收到作廢通知，"+fmtShort(m.source.officialEnd)+" 後執行");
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
  return m.fills.reduce((sum, f) => sum + f.q * f.p * 10000, 0);
}

function marketFeesMicro(m) {
  return m.fills.reduce((sum, f) => sum + f.f, 0);
}

function totalPositions(m) {
  return m.pos.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1]], [0, 0]);
}

function countPendingTodos() {
  const marketAnomalies = s.ms.filter(m=>(m.on||m.fills.length)&&marketStatus(m).anomaly).length;
  const pendingReviews = s.ms.flatMap(casesOf).length;
  // One market is one task, even when both pages list it.
  const total = s.ms.filter((m) => casesOf(m).length || (known(m) && marketStatus(m).anomaly)).length;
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
        m.paid?(currentResult(m)===-1?"已作廢":m.adjust?"已更正":"已結算"):closed(s,m)?"待開獎":"已成交",
      suspect:meta.retroCloseInfo?.status!=="validated" && meta.retroCloseInfo?.status!=="completed" && !!meta.retroCloseInfo?.suspectFills?.includes(f.ref)});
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
    finance: ["預測市場", "預測市場財務與對帳"],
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
              ${sim("sim-rule-change", "模擬三方題意異動", hasOpen)}
              ${sim("sim-retro-close", "模擬追溯提前截止（D2）", onMarkets.length > 0)}
              ${sim("sim-conflict", "模擬結果衝突隔離", canConflict)}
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
    const group=["conflict","retro_close","rule_change"].includes(st.code)?"paused":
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
      <thead><tr><th></th><th>事件／題目</th><th>一般展示 ${tip("一般展示","關閉後移出會員列表並撤銷掛單。有人持有的題目改為「持有至結算」，重新開啟前不能買賣。")}</th><th>目前狀態</th><th>交易截止 ${tip("交易截止","由官方資料決定。活動時間、交易時段及開獎時間可從題目查看。")}</th><th>操作</th></tr></thead>
      ${[...groups.values()].map(list=>`<tbody>
        <tr class="event-group-title"><td colspan="6"><strong>${esc(list[0].c.event)}</strong><span>${esc(list[0].c.group)} / ${esc(list[0].c.sub)}　·　${list.length} 題</span></td></tr>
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
  else if(hasFailedPayout(m)) primary=btn("retry-pay",m.paid.states.includes("unknown")?"查原單":"補派","primary");
  else if(canResolve(s,m) && (meta.missed||meta.blockedResult)) primary=btn("retry-res","補開獎","primary");
  else if(meta.pendingSyncChange==="rule_change") primary=btn("sync","同步異動","primary");
  else if(["conflict","retro_close","rule_change","correction","void_ready"].includes(st.code)) primary=`<button class="btn sm primary" data-a="nav:reviews">查看異常</button>`;
  else if(!done && m.paused && !marketGate(s,m).issue && !meta.ruleChange) primary=btn("resume-dlg","覆核復盤","primary");
  else if(st.anomaly) primary=btn("inspect-market","查看原因","primary");
  else if(st.code==="held") primary=btn("inspect-market","查看持倉","ghost");
  const active=displayed && !m.paused && !done && !sc;
  return `<tr data-market="${id}">
    <td>${m.on?`<input type="checkbox" data-ev-check="${id}" aria-label="選取 ${esc(c.title)}" ${ui.evChecked.has(id)?"checked":""}>`:""}</td>
    <td><button class="subject-link" data-a="inspect-market:${id}">${esc(c.title)}</button>
      ${m.fills.length||m.orders.length?`<span class="sub-text">成交 ${marketVolumeShares(m)} 份　·　掛單 ${m.orders.length} 筆</span>`:""}</td>
    <td>${sc?`<span class="tag blue">預約 ${fmtShort(sc.runAt)}</span>`:toggle}</td>
    <td><span class="tag ${st.cls}">${st.label}</span>${st.reason?`<span class="sub-text">${esc(st.reason)}</span>`:""}</td>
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

// ---- PAGE 3: 異常與更正 (08A void, 08B correction, conflict, D2, changed question, claims) ----
const allClaims = () => s.ms.flatMap((m) => [["adj", m.adjust], ["d2", m.d2]].flatMap(([src, x]) =>
  (x?.cases || []).filter(Boolean).map((c) => ({ ...c, src, marketId: m.id, id: claimId(s, m, c.u, src === "d2"), at: src === "d2" ? x.at : x.rounds[c.round - 1].at })))).sort((a, b) => !!claimLeft(b) - !!claimLeft(a));
const clearReviewFilter = () => Object.assign(ui, { revSearch: "", revMember: "all", revDay: "" });
const reviewMatch = (x, at) => (ui.revMember === "all" || String(x.u) === ui.revMember) && (!ui.revDay || siteDay(at) === ui.revDay) &&
  `${x.id} ${marketBiz(s, x.marketId)} ${C[x.marketId].title}`.toLowerCase().includes(ui.revSearch.trim().toLowerCase());
function reviewFilter(times, withMember) {
  const days = [...new Set(times.map(siteDay))].sort().reverse();
  return `<div class="toolbar review-filter"><div class="toolbar-group">
    <input id="revSearch" type="search" aria-label="搜尋場次或案件編號" placeholder="搜尋場次或案件編號" value="${esc(ui.revSearch)}" style="width:220px">
    ${withMember ? `<select id="revMember" aria-label="篩選會員"><option value="all">全部會員</option>${MEMBERS.map((x) => `<option value="${x.id}" ${ui.revMember === String(x.id) ? "selected" : ""}>${memberLabel(x.id)}</option>`).join("")}</select>` : ""}
    <select id="revDay" aria-label="篩選日期"><option value="">全部日期</option>${days.map((d) => `<option value="${d}" ${ui.revDay === d ? "selected" : ""}>${d}</option>`).join("")}</select>
  </div></div>`;
}
const noMatch = (cols) => `<tr><td colspan="${cols}"><div class="empty-box">沒有符合條件的紀錄。</div></td></tr>`;
function renderReviewsPage() {
  const cases = s.ms.flatMap((m) => casesOf(m).map((kind) => [m, kind])), claims = allClaims();
  const tab = (id, label, n, cls = "") => `<button class="tab-btn ${ui.reviewTab === id ? "active" : ""}" data-a="rev-tab:${id}">${label} <span class="tab-count ${cls}">${n}</span></button>`;
  return `
    <div class="page-head">
      <div>
        <h1>異常與更正</h1>
        <p>由一名有權限的人員查看內容、填寫原因並二次確認。比賽結果只取自官方通知。</p>
      </div>
      <div class="page-actions">${maskButton()}</div>
    </div>
    ${SAMPLE ? `<div class="callout info" style="margin-bottom:12px">這是範例資料，可以直接操作，重新整理就會還原，不影響一般演示。<a href="?site=${site}&lang=${lang}&page=reviews">回到一般演示</a></div>` : ""}
    <div class="panel events-panel">
      <div class="tabs">
        ${tab("todo", "待處理", cases.length, cases.length ? "needs-work" : "")}
        ${tab("claims", "待追回", claims.filter(claimLeft).length)}
        ${tab("done", "處理紀錄", s.ops.reviews.length)}
      </div>
      <div class="panel-body">${ui.reviewTab === "done" ? renderExecuted() : ui.reviewTab === "claims" ? renderClaims(claims) : renderCases(cases)}</div>
    </div>
  `;
}
const sampleUrl = () => `?state=reviews&site=${site}&lang=${lang}`;
function renderCases(cases) {
  if (!cases.length) return `<div class="empty-box">目前沒有待處理的案件。<a href="${sampleUrl()}">看範例</a>，或從右下角「演示」模擬官方通知與來源異常。</div>`;
  return `<div class="table-wrap"><table class="el-table"><thead><tr><th>場次</th><th>類型</th><th>發生什麼事</th><th>影響人數</th><th>操作</th></tr></thead>
    <tbody>${cases.map(([m, kind]) => caseRow(m, kind)).join("")}</tbody></table></div>`;
}
function renderClaims(claims) {
  if (!claims.length) return `<div class="empty-box">目前沒有待追回的案件。改判或截止提前結案後，多給的金額會列在這裡。</div>`;
  const row = (c) => {
    const left = claimLeft(c), act = (kind, label, cls = "") => `<button class="btn sm ${cls}" data-a="claim-dlg:${kind}:${c.src}:${c.marketId}:${c.u}">${label}</button>`;
    return `<tr>
      <td class="wrap"><strong>${esc(C[c.marketId].title)}</strong><span class="sub-text">${c.id}</span></td>
      <td class="nowrap">${memberLabel(c.u)}</td><td class="nowrap">${fmtShort(c.at)}</td>
      <td class="nowrap ${left ? "text-danger" : ""}">${cashFixed(left)} U</td><td class="nowrap">${cashFixed(c.recovered)} U</td><td class="nowrap">${cashFixed(c.writtenOff || 0)} U</td>
      <td class="nowrap"><span class="tag ${!left ? "" : c.manual ? "purple" : "warn"}">${c.writtenOff ? "已核銷" : !left ? "已全額追回" : c.manual ? "協商／分期中" : "待人工處理"}</span></td>
      <td>${left ? `<div class="action-cell">${act("back", "登錄追回", "primary")}${act("off", "核銷")}${c.manual ? "" : act("plan", "標記協商／分期")}</div>` : "—"}</td></tr>`;
  };
  return `<div class="callout info">全部由人工處理，系統不自動扣款、抵扣或核銷。</div>
    ${reviewFilter(claims.map((c) => c.at), true)}
    <div class="table-wrap"><table class="el-table"><thead><tr><th>案件／場次</th><th>會員</th><th>建案時間</th><th>待追回</th><th>已追回</th><th>已核銷</th><th>狀態</th><th>操作</th></tr></thead>
    <tbody>${claims.filter((c) => reviewMatch(c, c.at)).map(row).join("") || noMatch(8)}</tbody></table></div>`;
}

// ---- Cases: conflict, D2 earlier close, changed question. Each step shows the facts, takes a reason and confirms once more. ----
const officialSide = (id) => C[id].options.find((x) => x.id === C[id].result)?.outcome;
const CASES = {
  "conflict": { op: "解除結果衝突隔離", title: "確認官方唯一結果", ok: "確認並解除隔離", hint: "例：供應商確認修訂版為唯一正式結果",
    facts: (m) => [["官方唯一結果", officialSide(m.id)], ["來源修訂", m.source.revision], ["在倉履約款", cashFixed(m.pot) + " U"]],
    text: "解除後可補開獎。結果取自官方，不能在這裡改。",
    run: (z, m, meta) => { if (meta.mode !== "conflict") throw Error("案件已處理"); meta.mode = "normal"; meta.pauseReason = ""; if (z.now >= m.source.officialEnd) meta.blockedResult = true; return "已解除隔離，可以補開獎"; } },
  "d2-valid": { op: "D2 認定有效", title: "認定成交有效", ok: "確認有效並解除隔離", hint: "例：依原約第 3 條，通知前成交有效", facts: (m) => d2Facts(m),
    text: "解除後，這場照一般流程結算。",
    run: (z, m, meta) => { d2Open(meta, "pending"); meta.retroCloseInfo.status = "validated"; meta.mode = "normal"; meta.pauseReason = ""; return "已認定有效並解除隔離"; } },
  "d2-invalid": { op: "D2 轉人工處理", title: "認定成交無效", ok: "確認無效，轉人工", hint: "例：依原約第 3 條，新截止後成交無效", danger: true, facts: (m) => d2Facts(m),
    text: "原成交、持倉和錢包都不回滾。每位受影響會員處理完並結案後，這場才會派付。",
    run: (z, m, meta) => { d2Open(meta, "pending"); meta.retroCloseInfo.status = "adjusted"; return "已轉人工處理，結案前不派付"; } },
  "rule-settle": { op: "確認原規則可結算", title: "確認官方結果適用原規則", ok: "確認適用", hint: "例：官方公告仍以原條件判定",
    facts: (m) => [["原題", C[m.id].title], ["官方開獎", fmt(m.source.officialEnd)], ["在倉履約款", cashFixed(m.pot) + " U"]],
    text: "原場不恢復交易。到官方開獎時刻，依原規則的官方結果派付。",
    run: (z, m, meta) => { ruleOpen(meta); meta.ruleChange.status = "confirmed"; return "原場將依原規則結算"; } },
  "rule-unresolved": { op: "原規則無法取得結果", title: "原規則無法取得結果", ok: "確認，列為長期未決", hint: "例：供應商不再依原條件判定", danger: true,
    facts: (m) => [["原題", C[m.id].title], ["在倉履約款", cashFixed(m.pot) + " U"]],
    text: "持倉和履約款都保留，不會自動作廢。之後收到適用原規則的官方結果，或正式作廢通知，再回來處理。",
    run: (z, m, meta) => { ruleOpen(meta); meta.ruleChange.status = "unresolved"; return "已列為長期未決"; } },
  "rule-publish": { op: "發布新版場次", title: "發布新版題目", ok: "發布新版", hint: "例：核對新規則後重新上架",
    facts: (m) => [["新版題目", getMeta(m).draftV2.newTitle], ["異動", getMeta(m).draftV2.reason], ["交易截止", fmt(closeAt(s, m))]],
    text: "新版是另一場，掛單簿和持倉都從零開始，費率依目前設定鎖定。原場不受影響。",
    run: (z, m, meta) => {
      if (meta.draftV2?.state !== "draft") throw Error("草稿已處理");
      const id = addRevision(z, z.ms[m.id], { zh: meta.draftV2.newTitle, en: C[m.id].en + " (revised terms)" });
      z.ops.markets[id] = { ...defaultOps({ ms: [z.ms[id]] }).markets[id], version: meta.version + 1, lastSyncSummary: `由 M${m.id} 改題建立` };
      publish(z, id, true);
      Object.assign(meta.draftV2, { state: "published", newId: id });
      pushTimeline(z, id, "人員", `由 M${m.id} 題意變更建立並發布`, marketBiz(z, m.id));
      return `已發布新版 M${id}`;
    } },
  "rule-drop": { op: "不發布新版", title: "不發布新版題目", ok: "確認不發布", hint: "例：新條件不符本站選題",
    facts: (m) => [["新版題目", getMeta(m).draftV2.newTitle]], text: "草稿會關閉。原場的處理不受影響。",
    run: (z, m, meta) => { if (meta.draftV2?.state !== "draft") throw Error("草稿已處理"); meta.draftV2.state = "dropped"; return "已關閉草稿"; } },
};
const d2Open = (meta, status) => { if (meta.retroCloseInfo?.status !== status) throw Error("案件狀態已變更，請重新核對"); };
const ruleOpen = (meta) => { if (!meta.ruleChange || meta.ruleChange.status === "confirmed") throw Error("案件狀態已變更，請重新核對"); };
function d2Facts(m) {
  const x = getMeta(m).retroCloseInfo;
  return [["原截止", fmt(x.oldClose)], ["新截止", fmt(x.newClose)], ["隔離成交", x.suspectFills.length + " 筆"], ["後續轉售", x.links.length + " 筆"]];
}
const factList = (rows) => `<div class="kv-list">${rows.map(([a, b]) => `<div class="kv-row"><span>${a}</span><strong>${esc(b)}</strong></div>`).join("")}</div>`;
// Members whose money or holdings the case touches.
function affectedCount(m, kind, plan) {
  if (kind === "d2") return d2Members(m, getMeta(m).retroCloseInfo).length;
  if (plan) return plan.items.filter((x) => (kind === "void" ? x.principal : x.diff) || x.feeRefund).length;
  return m.pos.filter(([yes, no]) => yes || no).length;
}
function caseRow(m, kind) {
  const meta = getMeta(m), id = m.id, d2 = meta.retroCloseInfo, rule = meta.ruleChange, draft = meta.draftV2;
  const b = (k, label, cls = "") => `<button class="btn sm ${cls}" data-a="case-dlg:${k}:${id}">${label}</button>`;
  let label, text, acts, plan;
  if (kind === "void") {
    plan = planFor(s, id, kind);
    [label, text, acts] = ["正式作廢", "官方已通知作廢，尚未入帳。", b(kind, "查看試算", "primary")];
  } else if (kind === "correct") {
    [label, text] = ["派付後改判", `官方結果由 ${sideLabel(currentResult(m))} 更正為 ${sideLabel(meta.officialNotice.d)}，已派付的金額要調整。`];
    try { plan = planFor(s, id, kind); acts = b(kind, "查看試算", "primary"); }
    catch (err) { text += `目前不能改判：${esc(err.message)}。`; acts = "—"; }
  } else if (kind === "conflict") {
    [label, text, acts] = ["結果衝突", "官方結果與選項對不上，已停止派付。", b("conflict", "確認官方唯一結果", "primary")];
  } else if (kind === "d2") {
    [label, text, acts] = d2.status === "pending"
      ? ["截止提前", `截止由 ${fmtShort(d2.oldClose)} 提前到 ${fmtShort(d2.newClose)}，隔離 ${d2.suspectFills.length} 筆成交。`, b("d2-valid", "認定有效") + b("d2-invalid", "認定無效，轉人工", "warn")]
      : ["截止提前", "已認定無效，待逐位填寫差額。結案前不派付。", b("d2-close", "填寫處理結果並結案", "primary")];
  } else {
    [label, text, acts] = ["題意變更", [
      rule?.status === "review" ? "原場已停止交易，請確認怎麼結算。" : rule?.status === "unresolved" ? "原規則取不到結果，等官方通知。" : m.paid ? "原場已依原規則結算。" : "原場依原規則結算。",
      draft?.state === "draft" ? closed(s, m) ? "交易截止已過，新版不能再發布，請關閉草稿。" : "新版題目還沒決定是否發布。" : draft?.state === "published" ? `新版已發布為 M${draft.newId}。` : "",
    ].join(""),
    (rule?.status !== "confirmed" ? b("rule-settle", "官方結果適用原規則", "primary") : "") + (rule?.status === "review" ? b("rule-unresolved", "原規則取不到結果") : "") +
    (draft?.state === "draft" ? (closed(s, m) ? "" : b("rule-publish", "發布新版")) + b("rule-drop", "不發布") : "")];
  }
  return `<tr data-case="${kind}"><td class="wrap"><strong>${esc(C[id].title)}</strong><span class="sub-text">${marketBiz(s, id)}</span></td>
    <td class="nowrap"><span class="tag danger">${label}</span></td><td class="wrap">${text}</td>
    <td class="nowrap">${kind === "correct" && !plan ? "—" : affectedCount(m, kind, plan) + " 人"}</td><td><div class="action-cell">${acts}</div></td></tr>`;
}
const caseReason = () => {
  const el = $("#caseReason"), v = el?.value?.trim() || "";
  if (!v) { show("請填寫原因與依據。"); el?.focus(); }
  return v;
};
const caseReasonField = (hint, value = "") => `<div class="field"><label>原因與依據 <span class="text-danger">*</span></label><input id="caseReason" type="text" placeholder="${hint}" value="${esc(value)}"></div>`;
const fillsLink = (id) => `<div class="ops-links"><button class="btn sm" data-a="view-fills:${id}">查看成交明細</button></div>`;
// Void and correction share one per-member table. Reopening the same case keeps the reason already typed.
function openPlanDialog(type, id) {
  const m = s.ms[id], isVoid = type === "void";
  let pv;
  try { pv = planFor(s, id, type); } catch (err) { return show(err.message); }
  const kept = ui.pendingPlan?.type === type && ui.pendingPlan.id === id ? ui.pendingPlan.reason : "";
  const rows = pv.items.filter((x) => MEMBERS[x.u]).map((x) => {
    const owed = isVoid ? x.principal : x.owed, net = isVoid ? 0 : x.net, diff = owed - net;
    const result = [diff > 0 ? `${isVoid ? "派付" : "補派"} ${cashFixed(diff)} U` : diff < 0 ? `列待追回 ${cashFixed(-diff)} U` : "", x.feeRefund ? `退費 ${cashFixed(x.feeRefund)} U` : ""].filter(Boolean).join("，") || "不變";
    return `<tr><td class="nowrap">${memberLabel(x.u)}</td><td class="nowrap">${m.pos[x.u].join(" / ")}</td><td class="nowrap">${cashFixed(owed)} U</td><td class="nowrap">${cashFixed(net)} U</td>
      <td class="nowrap ${diff > 0 ? "text-good" : diff < 0 ? "text-danger" : ""}"><strong>${diff > 0 ? "+" : ""}${cashFixed(diff)} U</strong></td><td class="nowrap">${cashFixed(x.feeRefund)} U</td><td class="wrap">${result}</td></tr>`;
  }).join("");
  const facts = isVoid
    ? [["官方通知", `正式作廢（修訂 v${getMeta(m).officialNotice.revision}）`], ["本金合計／履約款", `${cashFixed(pv.principal)} / ${cashFixed(m.pot)} U`], ["退手續費合計", cashFixed(pv.feeRefund) + " U"]]
    : [["官方結果", `${sideLabel(currentResult(m))} → ${sideLabel(pv.d)}（修訂 v${getMeta(m).officialNotice.revision}）`], ["補派合計", `${cashFixed(pv.credit)} U（履約款 ${cashFixed(pv.fromPot)}、預備款 ${cashFixed(pv.fromReserve)}）`],
      ["待追回合計", cashFixed(pv.claim) + " U"], ["退手續費合計", cashFixed(pv.feeRefund) + " U"], ["更正預備款餘額", s.ops.cfg.reserveBalance.toFixed(2) + " U"]];
  openDialog(isVoid ? "正式作廢" : "派付後改判", `${factList([["場次", `${C[id].title}（${marketBiz(s, id)}）`], ...facts])}
    <div class="callout ${pv.short ? "danger" : "info"}">${pv.short ? "更正預備款不足，整批暫停。請先到「營運與風控設定」補足。"
      : isVoid ? "YES、NO 每份各付 0.50 U，並退回全場原手續費。" : "少給的立即補派。多給的只列待追回，不自動扣款。"}</div>
    <div class="table-wrap"><table class="el-table"><thead><tr><th>會員</th><th>現持 YES / NO</th><th>應得本金</th><th>已入帳</th><th>本次差額</th><th>退手續費</th><th>處置</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${fillsLink(id)}
    ${caseReasonField(isVoid ? "例：官方公告賽事取消，依原約作廢" : "例：供應商修訂版正式更正", kept)}`,
    `<button class="btn" data-a="dlg-close">取消</button><button class="btn primary" data-a="exec-preview:${type}:${id}" ${pv.short ? "disabled" : ""}>${isVoid ? "預覽並確認作廢" : "預覽並確認改判"}</button>`);
  $("dialog").classList.add("wide");
}
function openCaseDialog(kind, id) {
  if (kind === "void" || kind === "correct") return openPlanDialog(kind, id);
  const m = s.ms[id];
  if (kind === "d2-close") {
    const info = getMeta(m).retroCloseInfo;
    openDialog("截止提前 · 人工結案", `
      ${factList([["場次", C[id].title], ...d2Facts(m), ["更正預備款", s.ops.cfg.reserveBalance.toFixed(2) + " U"]])}
      <div class="callout info">逐位填寫核定的差額。應補填正數，結案時由更正預備款入帳。應追填負數，只列為待追回，不自動扣款。不需調整填 0。結案後，這場照現有持倉派付。</div>
      <div class="table-wrap"><table class="el-table"><thead><tr><th>會員</th><th>現持 YES / NO</th><th>隔離成交淨收支</th><th>核定差額（U）</th><th>處理說明</th></tr></thead><tbody>
      ${d2Members(m, info).map((u) => {
        const net = m.fills.filter((f) => info.suspectFills.includes(f.ref)).reduce((a, f) => a + (memberLeg(f, u)?.netCash || 0), 0);
        return `<tr data-d2="${u}"><td class="nowrap">${memberLabel(u)}</td><td>${m.pos[u].join(" / ")}</td><td>${cashFixed(net)} U</td>
          <td><input class="d2-amount" type="number" step="0.01" aria-label="核定差額" style="width:110px"></td><td><input class="d2-note" type="text" aria-label="處理說明" placeholder="必填"></td></tr>`;
      }).join("")}</tbody></table></div>
      ${fillsLink(id)}
      ${caseReasonField("例：依原約第 3 條與會員協議結案")}
      <label class="case-ack"><input id="d2Ack" type="checkbox"> 已核對每位會員的金額，確認後立即入帳且不能撤回</label>`,
      `<button class="btn" data-a="dlg-close">取消</button><button class="btn primary" data-a="case-confirm:d2-close:${id}">確認結案</button>`);
    $("dialog").classList.add("wide");
    return;
  }
  const c = CASES[kind];
  openDialog(c.title, `${factList([["場次", C[id].title + "（" + marketBiz(s, id) + "）"], ...c.facts(m)])}
    <div class="callout ${c.danger ? "danger" : "info"}">${c.text}</div>${fillsLink(id)}${caseReasonField(c.hint)}`,
    `<button class="btn" data-a="dlg-close">取消</button><button class="btn ${c.danger ? "danger-solid" : "primary"}" data-a="case-confirm:${kind}:${id}">${c.ok}</button>`);
}
function openClaimDialog(kind, d2, mId, u) {
  const m = s.ms[mId], c = (d2 ? m.d2 : m.adjust)?.cases[u], back = kind === "back", plan = kind === "plan", src = d2 ? "d2" : "adj";
  if (!claimLeft(c)) return show("這個案件已沒有待追回金額。");
  const facts = factList([["案件", claimId(s, m, u, d2)], ["場次", C[mId].title], ["會員", memberLabel(u)],
    ["待追回", cashFixed(claimLeft(c)) + " U"], ["會員可用餘額", cashFixed(available(s, u)) + " U"], ["更正預備款", s.ops.cfg.reserveBalance.toFixed(2) + " U"]]);
  openDialog(back ? "登錄追回" : plan ? "標記協商／分期" : "核銷待追回", back ? `${facts}
      <div class="callout info">會員同意後才登錄。確認後扣會員錢包，記一筆「追回」，同額回補更正預備款。可以分次登錄，每次各記一筆。</div>
      <div class="field"><label>追回金額（U） <span class="text-danger">*</span></label><input id="claimAmount" type="number" min="0.01" step="0.01"></div>
      <div class="field"><label>會員同意依據 <span class="text-danger">*</span></label><input id="caseReason" type="text" placeholder="例：客服案件 CS-1023，會員書面同意"></div>
      <label class="case-ack"><input id="claimAck" type="checkbox"> 已核對金額與會員同意紀錄，確認後立即扣款且不能撤回</label>` : plan ? `${facts}
      <div class="callout info">只標記狀態，不動錢包和預備款。之後照協議分次登錄追回。這場若再改判，轉人工處理。</div>
      ${caseReasonField("例：會員同意分 3 期，每月 10 日")}
      <label class="case-ack"><input id="claimAck" type="checkbox"> 已核對協議內容</label>` : `${facts}
      <div class="callout warn">核銷剩餘的待追回金額，由租戶承擔。會員錢包和更正預備款都不變。核銷後這個案件不能再登錄追回，該場之後若再改判，轉人工處理。</div>
      ${caseReasonField("例：會員已停用且無餘額，經主管核准")}
      <label class="case-ack"><input id="claimAck" type="checkbox"> 已核對，確認後不能撤回</label>`,
    `<button class="btn" data-a="dlg-close">取消</button><button class="btn ${back || plan ? "primary" : "danger-solid"}" data-a="claim-save:${kind}:${src}:${mId}:${u}">${back ? "確認追回" : plan ? "確認標記" : "確認核銷"}</button>`);
}
// Every step taken on this page leaves one record; the operation log keeps the before and after.
const recordReview = (z, type, marketId, id, reason, summary, items) =>
  z.ops.reviews.unshift({ id, type, marketId, operator: currentActor().name, createdAt: z.now, reason, summary, ...(items && { items }) });
function claimStep(z, kind, mId, u, d2, reason, amount) {
  const m = z.ms[mId], id = claimId(z, m, u, d2), name = MEMBERS[u].name;
  let done = 0, text;
  if (kind === "plan") {
    (d2 ? m.d2 : m.adjust).cases[u].manual = true;
    text = `已標記 ${name} 為協商或分期`;
  } else if (kind === "off") {
    done = writeOff(z, m, u, reason, d2);
    text = `已核銷 ${name} ${cashFixed(done)} U，會員錢包不動`;
  } else {
    done = recover(z, m, u, amount, available(z, u), { basis: reason, by: currentActor().name }, d2);
    z.ops.cfg.reserveBalance = +(z.ops.cfg.reserveBalance + done / U).toFixed(6);
    text = `已追回 ${name} ${cashFixed(done)} U，並回補更正預備款`;
  }
  recordReview(z, "claim", mId, id, reason, text);
  return { done, text };
}
function executePlan(z, type, id, reason) {
  const m = z.ms[id], pv = planFor(z, id, type);
  if (type === "void") {
    if (!canVoid(z, m)) throw new Error("場次不符合作廢條件");
    applyVoid(z, m, pv);
    z.ops.markets[id].mode = "normal";
  } else {
    z.ops.cfg.reserveBalance = applyCorrection(z, m, pv, Math.round(z.ops.cfg.reserveBalance * U)) / U;
  }
  const caseId = (type === "void" ? "VOID-" : "CORR-") + (++z.seq), summary = planSummary(type, pv);
  recordReview(z, type, id, caseId, reason, summary);
  return { caseId, summary };
}
function runCase(kind, id) {
  const reason = caseReason();
  if (!reason) return;
  let ok;
  if (kind === "d2-close") {
    const items = [...document.querySelectorAll("[data-d2]")].map((tr) => {
      const raw = tr.querySelector(".d2-amount").value;
      return { u: Number(tr.dataset.d2), amount: raw === "" ? NaN : Math.round(Number(raw) * U), note: tr.querySelector(".d2-note").value.trim() };
    });
    if (!$("#d2Ack").checked) return show("請先勾選已核對每位會員的金額。");
    const paid = items.reduce((a, x) => a + Math.max(x.amount, 0), 0), claim = items.reduce((a, x) => a + Math.max(-x.amount, 0), 0);
    const summary = `補派 ${cashFixed(paid)} U · 待追回 ${cashFixed(claim)} U`;
    let caseId = "";
    ok = commit((z) => {
      const m = z.ms[id], meta = z.ops.markets[id];
      z.ops.cfg.reserveBalance = applyD2(z, m, meta.retroCloseInfo, items, Math.round(z.ops.cfg.reserveBalance * U)) / U;
      meta.mode = "normal"; meta.pauseReason = "";
      if (z.now >= m.source.officialEnd) meta.blockedResult = true;
      caseId = "D2-" + (++z.seq);
      recordReview(z, "d2", id, caseId, reason, summary, items);
      pushTimeline(z, id, "人員", "截止提前案件已結案，恢復派付", caseId);
      return `${C[id].title}：已結案，${summary}。`;
    }, "", (z) => ({ op: "D2 人工結案", biz: marketBiz(z, id), caseId, reason, before: { retroStatus: "adjusted" },
      after: { retroStatus: "completed", items: items.map((x) => ({ member: MEMBERS[x.u]?.masked, amountU: cash(x.amount), note: x.note })) }, detail: summary }));
  } else {
    const c = CASES[kind], state = (m) => ({ mode: m.mode, retro: m.retroCloseInfo?.status, rule: m.ruleChange?.status, draft: m.draftV2?.state });
    const before = state(s.ops.markets[id]), type = kind.split("-")[0];
    let caseId = "";
    ok = commit((z) => {
      const text = c.run(z, z.ms[id], z.ops.markets[id]);
      caseId = `${type.toUpperCase()}-${++z.seq}`;
      recordReview(z, type, id, caseId, reason, text);
      pushTimeline(z, id, "人員", text, caseId);
      return `${C[id].title}：${text}。`;
    }, "", (z) => ({ op: c.op, biz: marketBiz(z, id), caseId, reason, before,
      after: { ...state(z.ops.markets[id]), sourceRevision: z.ms[id].source.revision, ...(kind === "conflict" ? { officialResult: officialSide(id) } : {}) } }));
  }
  if (ok) closeDialog();
}

const REVIEW_TYPE = { void: "正式作廢", correct: "派付後改判", conflict: "結果衝突", d2: "截止提前", rule: "題意變更", claim: "待追回" };
function renderExecuted() {
  if (!s.ops.reviews.length) return `<div class="empty-box">尚無處理紀錄。</div>`;
  return `${reviewFilter(s.ops.reviews.map((r) => r.createdAt), false)}
    <div class="table-wrap"><table class="el-table"><thead><tr><th>案件編號</th><th>類型</th><th>場次</th><th>執行人／時間</th><th>結果摘要</th><th>操作</th></tr></thead>
    <tbody>${s.ops.reviews.map((r, i) => !reviewMatch(r, r.createdAt) ? "" : `<tr>
      <td class="nowrap"><code>${r.id}</code></td><td class="nowrap"><span class="tag">${REVIEW_TYPE[r.type]}</span></td>
      <td class="wrap"><strong>${esc(C[r.marketId].title)}</strong></td>
      <td class="nowrap">${esc(r.operator)}<span class="sub-text">${fmtShort(r.createdAt)}</span></td>
      <td class="wrap">${esc(r.summary)}</td><td><button class="btn sm ghost" data-a="rev-detail:${i}">查看明細</button></td></tr>`).join("") || noMatch(6)}</tbody></table></div>`;
}

const planFor = (state, id, type) => type === "void"
  ? voidPlan(state, state.ms[id])
  : correctionPlan(state, state.ms[id], state.ops.markets[id].officialNotice.d, Math.round(state.ops.cfg.reserveBalance * U));
const planSummary = (type, pv) => type === "void"
  ? `每份 0.50 U（本金 ${cashFixed(pv.principal)} U），退手續費 ${cashFixed(pv.feeRefund)} U`
  : `改判 ${sideLabel(pv.d)} · 補派 ${cashFixed(pv.credit)} U（履約款 ${cashFixed(pv.fromPot)}、預備款 ${cashFixed(pv.fromReserve)}）· 退費 ${cashFixed(pv.feeRefund)} U · 待追回 ${cashFixed(pv.claim)} U`;
// ---- PAGE 4: 營運與風控設定 (Settings & Risk) ----
const cfgTerms = () => ({ model: s.ops.cfg.feeModel, k: s.ops.cfg.feeK, r: s.ops.cfg.feeR });
const feeLabel = (f) => f.model === "fixed" ? `固定 r = ${f.r}` : `曲線 k = ${f.k}`;
function renderSettingsPage() {
  const cfg = s.ops.cfg;
  const activeFeeModel = ui.draftFeeModel || cfg.feeModel;
  const p = Math.min(99, Math.max(1, Number(ui.calcPrice) || 60));
  const q = Math.max(1, Number(ui.calcQty) || 100);
  const F = 1;
  const unitPrice = (F * p) / 100;
  const curveFee = q * F * cfg.feeK * (p / 100) * (1 - p / 100);
  const fixedFee = q * unitPrice * cfg.feeR;
  const activeFee = activeFeeModel === "curve" ? curveFee : fixedFee;
  const netFeesU = s.fees / U;

  const onMarkets = s.ms.filter((m) => m.visible);
  const selMId = onMarkets.some((m) => m.id === ui.selectedMarketLimitId)
    ? ui.selectedMarketLimitId
    : onMarkets[0]?.id ?? 0;
  ui.selectedMarketLimitId = selMId;
  const mLim = cfg.marketLimits[selMId] || {};

  return `
    <div class="page-head">
      <div>
        <h1>營運與風控設定</h1>
        <p>新費率只套用之後首次展示的場次，已展示的沿用原費率。Demo 面值固定 1 U。盤中調低限額將依 D3 立即重驗原掛單，保留舊單並撤銷超額餘單。</p>
      </div>
    </div>

    <section class="panel" id="entry-panel">
      <div class="panel-head"><h2>會員端入口</h2></div>
      <div class="panel-body">
        <button role="switch" aria-checked="${entryOn(s)}" class="display-control" aria-label="側選單顯示預測市場" data-a="entry-switch"><i></i>側選單顯示「預測市場」：${entryOn(s) ? "開啟" : "關閉"}</button>
        <p class="text-muted">PC 在左側選單，手機由左上選單鈕打開。關閉只隱藏入口，不停盤、不撤單。</p>
      </div>
    </section>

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
              <select id="cfgFeeModel" style="width:100%;min-width:0">
                <option value="curve" ${activeFeeModel === "curve" ? "selected" : ""}>價格曲線（預設）q × F × k × p × (1 − p)</option>
                <option value="fixed" ${activeFeeModel === "fixed" ? "selected" : ""}>固定比例 q × F × p × r</option>
              </select>
            </div>
            <div class="field">
              <label>每份面值 F（Demo 固定 1 U）</label>
              <input id="cfgFaceValue" type="number" step="0.5" min="1" value="1" disabled>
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
              <label>單筆份數上限（買單、賣單都適用）</label>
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
            每日累計 = 當日成交買入本金 + 未成交買單本金；撤餘加回額度，賣出不回補。站點零時重占額度，舊單優先，超額整單撤銷。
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
          <h2>會員交易權與高風險賽中掛單</h2>
          <span class="tag warn">立即生效</span>
        </div>
        <div class="panel-body" style="display:grid;gap:12px">
          ${MEMBERS.map((mb) => { const off = isSuspended(s, mb.id); return `<div class="switch-row">
            <div><strong>${mb.name}（${mb.code}）</strong><small>${off ? "已停用：不能買賣，持倉保留到結算。" : "可交易。停用後立即撤銷全部掛單，不能買賣。"}</small></div>
            <button class="btn sm ${off ? "success" : "warn"}" data-a="suspend:${mb.id}">${off ? "恢復交易權" : "停用交易權"}</button></div>`; }).join("")}
          <hr style="border:0;border-top:1px solid var(--border);margin:2px 0">
          <div class="field">
            <label>高風險賽中掛單效期（分鐘，留空表示保留到截止）</label>
            <div class="form-grid three">
              <select id="riskMarket">${onMarkets.filter((m) => !closed(s, m)).map((m) => `<option value="${m.id}">M${m.id} · ${esc(C[m.id].title)}${m.riskMinutes ? `（${m.riskMinutes} 分）` : ""}</option>`).join("") || '<option value="">無可設定場次</option>'}</select>
              <input id="riskMinutes" type="number" min="1" max="1440" step="1" placeholder="例 10">
              <button class="btn" data-a="save-risk">套用</button>
            </div>
            <div class="field-hint">只影響之後送出的掛單。開賽前掛的單從開賽起算，到期撤餘；會員送單前會看到到期時間。</div>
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
            預設不計入代理佣金、有效投注、洗碼、VIP、會員經驗及活動任務。納入全站成交明細不等同自動計入洗碼。開啟前須完成風險確認並設定核定係數。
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
      <strong>合成模擬邊界：</strong>本原型以瀏覽器 <code>localStorage</code>（鍵名 <code>pm5.6-${site}</code>）與合成時鐘運作，未串接真實供應商與主錢包。開新分頁開啟玩家端下單後，本頁會自動透過 <code>storage</code> 事件同步更新注單與財務報表。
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
          <li><strong>D1 持有至結算：</strong>有人持有時關閉一般展示，掛單全部撤銷，持倉不能買賣，保留到開獎派付。重新開啟展示即恢復交易。</li>
          <li><strong>D2 追溯提前截止：</strong>點演示區按鈕可隔離可疑成交並人工核定。</li>
          <li><strong>D3 盤中降限：</strong>在設定頁調低限額，舊單保留、超額餘單撤銷。</li>
          <li><strong>D4／D5：</strong>注單頁採逐筆成交；08B 追款可標記協商／分期轉人工處理。</li>
        </ul>
      </article>
      <article class="help-card">
        <h3>作廢與改判</h3>
        <ul>
          <li>先從右下角「演示」模擬官方通知。後台不能自行選擇勝方。</li>
          <li>到「異常與更正 → 待處理」查看逐人試算，填原因並二次確認。一人即可完成。</li>
          <li>作廢按每份 50% 結算並退還原手續費；改判少給的立即補派；多給的列到「待追回」，不自動扣款。</li>
          <li>追回一律人工處理：會員同意後登錄金額與依據，錢包才扣款並記一筆「追回」。收不回來就核銷，會員錢包不動。</li>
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
        ${ui.betTab==="fills"?`<span class="text-muted num">會員側本金 ${cashFixed(totalPrincipal)} U · 手續費 ${cashFixed(totalFee)} U</span>`:""}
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
                    <th>有效投注試算</th>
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
                                <td class="nowrap">${px(r.p)} U × ${r.q}</td>
                                <td class="nowrap">${cashFixed(r.principal)} U</td>
                                <td class="nowrap">${cashFixed(r.fee)} U</td>
                                <td class="nowrap">${validBetCoef?vb.toFixed(2)+" U":"—"}</td>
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
                                <td>${px(o.p)} U × ${o.q}</td>
                                <td>${o.sell ? `鎖定 ${o.q} 份` : `已扣款 ${cashFixed(o.p * 10000 * o.q)} U`}</td>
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
    headers:["場次","撮合次數","市場成交份數","會員側筆數","派付","補派","其中預備款支付","追回","掛單已扣款","差額"],
    rows:markets.map(m=>{const x=marketAccounting(m),fs=m.fills.filter(f=>inDay(f.time));
      const reserve=add((m.adjust?.rounds||[]).filter(r=>inDay(r.at)),r=>r.fromReserve)+(m.d2&&inDay(m.d2.at)?add(m.d2.credits,v=>v):0);
      return [title(m),fs.length,add(fs,f=>f.q),fs.length*2,money(entries(m,e=>e.type==="派付")),money(entries(m,e=>e.type==="補派")),money(reserve),
        money(-entries(m,e=>e.type==="追回")),money(add(m.orders,orderCharge)),money(x.difference)]}),
    note:"派付、補派和追回與「報表統計」同口徑。補派先用履約款，不足由預備款支付，所以會大於履約收支的更正補派。掛單已扣款是目前金額。"};
  return {headers:["場次","期初履約款","開倉收款","派付","更正補派","期末履約款","其中待派付","差額","狀態"],
    rows:markets.map(m=>{
      const x=marketAccounting(m), flows=marketFlows(m), of=k=>add(flows.filter(f=>f.kind===k&&inDay(f.time)),f=>f.amount);
      const opening=add(flows.filter(f=>before(f.time)),f=>f.amount), closing=opening+add(flows.filter(f=>inDay(f.time)),f=>f.amount);
      const now=!day||day===siteDay(s.now);
      return [title(m),money(opening),money(of("opening")),money(-of("payouts")),money(-of("adjusted")),money(closing),
        now?money(x.awaiting):"—",now?money(closing-m.pot):money(x.difference),marketStatus(m).label];
    }),note:"期初＋開倉收款－派付－更正補派＝期末。選全部時期初為零，期末應等於目前履約款。轉售不改變履約款。預備款支付的補派不在這張表。"};
}
function renderFinancePage(){
  const {headers,rows,note}=financeTable();
  const sum=k=>s.ms.reduce((n,m)=>n+marketAccounting(m)[k],0);
  const balanced=audit(s)&&s.ms.every(m=>marketAccounting(m).difference===0)&&sum("netFees")===s.fees;
  return `<div class="page-head"><div><h1>財務與對帳</h1><p>${esc(s.zone)}　·　${ui.finDay||"本站累計"}　·　單位 U</p></div>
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
      <p>更正預備款　${s.ops.cfg.reserveBalance} U　·　告警門檻 ${s.ops.cfg.reserveFloor} U</p>
      <p>分潤試算　${cashFixed(s.fees*s.ops.cfg.revShareRate)} U　·　淨實收 × ${s.ops.cfg.revShareRate*100}%　·　未實際扣款</p></details>`;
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
        <div class="kv-row"><span>演示交易規則</span><strong>面值 1 U · ${feeLabel(cfgTerms())}（發布時鎖定）</strong></div>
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

const setHoldSafe = (z, m) => { if (!closed(z, m) && !m.paid) setHold(z, m, true); };
function syncOneMarket(z, id, opts = {}) {
  const m = z.ms[id];
  const meta = z.ops.markets[id];
  m.sync = z.now;
  if (!m.source.fresh) {
    meta.lastSyncSummary = opts.staleSummary || "來源更新中斷，保留目前保護狀態（未派付）";
    if (opts.timelineSource) {
      pushTimeline(z, id, "系統", "手動同步偵測來源更新中斷，維持目前保護狀態", opts.timelineSource);
    }
    return { changed: false, stale: true };
  }
  if (meta.pendingSyncChange === "rule_change") {
    meta.pendingSyncChange = null;
    park(meta);
    meta.pauseSeverity = "major";
    meta.pauseReason = opts.pauseReason || "三方題意異動，原場停盤並建 v2 草稿";
    cancelOrders(z, m, () => true, "source");
    setHoldSafe(z, m);
    meta.ruleChange = { status: "review", at: z.now };
    meta.draftV2 = {
      state: "draft",
      createdAt: z.now,
      reason: opts.draftReason || "供應商修訂判定條件",
      oldTitle: C[id].title,
      newTitle: C[id].title + (opts.draftSuffix || "（新版判定草稿）"),
    };
    meta.lastSyncSummary = opts.changedSummary || "偵測題意異動：已停盤撤餘並另建 v2 草稿";
    if (opts.timelineSource) {
      pushTimeline(z, id, "系統", opts.changedTimeline || "同步偵測題意異動，自動停盤並建 v2 草稿", opts.timelineSource);
    }
    return { changed: true, stale: false };
  }
  meta.lastSyncSummary = opts.cleanSummary || "同步完成：題目與截止無異動（未派付）";
  return { changed: false, stale: false };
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
  const pendingChanges = activeIds.filter((id) => state.ops.markets[id].pendingSyncChange === "rule_change");
  const staleIds = activeIds.filter((id) => !state.ms[id].source.fresh);
  return { total: C.length, eligibleIds, blockedItems, activeIds, pendingChanges, staleIds };
}

function openSupplierSyncPreview() {
  const sum = supplierCatalogSummary(s);
  const alerts = [];
  if (sum.pendingChanges.length) alerts.push(`待處理題意異動 ${sum.pendingChanges.length} 場`);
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
                <td class="nowrap"><span class="tag ${ch.kind === "rule_change" ? "danger" : "warn"}">${esc(ch.label)}</span></td>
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

// What canceling every open order does. Shown before a market is unlisted or halted.
function cancelImpact(m) {
  const sum = (f) => m.orders.reduce((a, o) => a + f(o), 0);
  const items = [
    ["受影響掛單", m.orders.length + " 筆"],
    ["持倉會員", m.pos.filter(([y, n]) => y || n).length + " 人"],
    ["將退回錢包", cashFixed(sum(orderCharge)) + " U"],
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
        ${meta.pendingSyncChange!=="rule_change"&&["conflict","retro_close","rule_change","correction","void_ready"].includes(st.code)?`<button class="btn primary" data-a="nav:reviews">前往處理</button>`:""}
        ${hasFailedPayout(m)?`<button class="btn primary" data-a="retry-pay:${id}">查單與補派</button>`:""}
        ${canResolve(s,m)&&meta.missed?`<button class="btn primary" data-a="retry-res:${id}">補開獎</button>`:""}
        ${m.on?`<button class="btn" data-a="sync:${id}">同步三方數據</button>`:""}
        <button class="btn" data-a="view-fills:${id}">成交明細</button>
      </div>
      <div class="kv-list">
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
        <div class="kv-row"><span>鎖定履約款 ／ 持倉</span><strong>${cashFixed(m.pot)} U（YES ${pos[0]} ／ NO ${pos[1]}）</strong></div>
        <div class="kv-row"><span>累計成交 ／ 掛單</span><strong>${marketVolumeShares(m)} 份（${m.fills.length} 筆） ／ 掛單 ${m.orders.length} 筆</strong></div>
        <div class="kv-row"><span>發布鎖定費率</span><strong>面值 1 U · ${m.on || m.fills.length || m.terms ? feeLabel(m.terms || TERMS) : pendingSchedule(m.id)?.terms ? feeLabel(pendingSchedule(m.id).terms) : "發布時鎖定，目前設定 " + feeLabel(cfgTerms())}</strong></div>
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
                    <td>${!m.paid?"未結算":pState==="failed"||pState==="unknown"?`${pState==="failed"?"待補派":"入帳待查"} ${cashFixed(due)} U`:paid?`已入帳 ${cashFixed(paid)} U`:"無應派款"}</td>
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
  if (!m.paid && !m.d2) return "";
  const of = (test) => s.ledger.filter((e) => e.u === u && e.market === m.id && test(e)).reduce((a, e) => a + e.delta, 0);
  const rows = [["派付", of((e) => e.type === "派付")], ["退手續費", of((e) => e.type === "退款" && e.why === "fee")], ["補派", of((e) => e.type === "補派")], ["追回", of((e) => e.type === "追回")]];
  return rows.filter(([k, v]) => v || k === "派付").concat([["實際淨入帳", rows.reduce((a, [, v]) => a + v, 0)]])
    .map(([k, v]) => `<div class="kv-row"><span>${k}</span><strong>${cashFixed(v)} U</strong></div>`).join("");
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
        <div class="kv-row"><span>剩餘未成交掛單</span><strong>${openOrder ? `${openOrder.sell ? "賣" : "買"} ${sideLabel(openOrder.d)} ${openOrder.q} 份 @ ${px(openOrder.p)} U` : "無剩餘掛單"}</strong></div>
        <div class="kv-row"><span>結算狀態</span><strong>${marketStatus(m).label}</strong></div>
        ${moneyTrail(m, u)}
        ${tickets.map((t) => `<div class="kv-row"><span>客服案件 ${t.id}　${fmtShort(t.createdAt)}</span><strong>${esc(t.summary)}</strong></div>`).join("")}
      </div>
      <div>
        <details class="source-info"><summary>相關帳變與持倉流水</summary>
          ${s.ledger.filter(e=>e.u===u && e.market===marketId).map(e=>`<div class="kv-row"><span>${fmtShort(e.time)}　${esc(e.type)}${WHY[e.why] ? "（" + WHY[e.why][0] + "）" : ""} · ${esc(e.ref)}</span><strong>${cashFixed(e.delta)} U</strong></div>`).join("")||"尚無已入帳款項"}
        </details>
        <strong>關聯成交明細（${fills.length} 筆）</strong>
        ${
          fills.length
            ? `<ul style="margin:6px 0 0;padding-left:18px">${fills
                .map((f) => {
                  const isTaker = f.taker === u;
                  const pVal = isTaker || f.makerSide === f.d ? f.p : 100 - f.p;
                  return `<li>${f.ref}-${u} · ${fmtShort(f.time)} · ${isTaker ? "Taker" : "Maker"} ${sideLabel(isTaker ? f.d : f.makerSide)} ${f.q} 份 @ ${px(pVal)} U（費 ${cashFixed(isTaker ? f.f : 0)} U）</li>`;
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
    localStorage.setItem("pm5.6-theme", isLight ? "light" : "dark");
    render();
    return;
  }

  if (cmd === "notice") {
    const id = Number($("#noticeMarket")?.value), d = Number(parts[1]);
    ui.noticeMarket = id;
    commit((z) => {
      const m = z.ms[id], meta = z.ops.markets[id];
      if (!m || !closed(z, m)) throw new Error("請先讓場次截止");
      if (d === -1 && m.source.voidAllowed !== true) throw new Error("這場的原約沒有作廢條款。舊的演示資料請先「重設本站」");
      if (!m.paid && d !== -1) throw new Error("尚未派付的場次請用「截止並接收正式結果」");
      if (m.paid && d === currentResult(m) && (meta.officialNotice?.d ?? d) === d) throw new Error("與目前生效結果相同，不需更正");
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
        const changedIds = [];
        const staleIds = [];
        const changes = [];
        const modeLabel = (mode) =>
          mode === "normal" ? "正常" : mode === "paused" ? "已停盤" : mode === "conflict" ? "結果衝突" : mode === "retro_close" ? "截止異動" : mode;
        for (let id = 0; id < z.ms.length; id += 1) {
          const isActive = sum.activeIds.includes(id);
          if (isActive) {
            const m = z.ms[id];
            const prevMode = z.ops.markets[id].mode;
            const prevOrders = m.orders.length;
            const hadDraft = !!z.ops.markets[id].draftV2;
            const res = syncOneMarket(z, id, {
              pauseReason: "供應商 API 手動同步偵測題意異動",
              draftReason: "供應商修訂判定條件",
              changedSummary: "手動同步偵測題意異動：已停盤撤餘並建 v2 草稿",
              staleSummary: "手動同步偵測來源中斷，保留目前保護狀態（未派付）",
              cleanSummary: "手動同步供應商 API：無異動（未派付）",
              timelineSource: "sync-api",
              changedTimeline: "手動同步供應商 API 偵測題意異動，自動停盤並建 v2 草稿",
            });
            if (res.changed) {
              changedIds.push(id);
              const nextMode = z.ops.markets[id].mode;
              const parts = [];
              if (prevMode !== nextMode) parts.push(`狀態：${modeLabel(prevMode)} → ${modeLabel(nextMode)}`);
              if (prevOrders > 0) parts.push(`撤銷餘單：${prevOrders} 筆 → 0 筆`);
              parts.push(hadDraft ? "更新 v2 草稿" : "新增 v2 草稿（不共用原倉）");
              changes.push({ id, title: C[id].title, kind: "rule_change", label: "題意異動", detail: parts.join("；") });
            }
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
        const summaryText = `題庫 ${sum.total} 題（合格 ${sum.eligibleIds.length}／禁選 ${sum.blockedItems.length}）· 場次 ${sum.activeIds.length} 場（異動 ${changedIds.length}／中斷 ${staleIds.length}）`;
        z.ops.lastSupplierSync = z.now;
        z.ops.lastSupplierSyncSummary = summaryText;
        result = {
          at: z.now,
          total: sum.total,
          eligibleCount: sum.eligibleIds.length,
          blockedItems: sum.blockedItems,
          activeCount: sum.activeIds.length,
          changedIds,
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
          changed: result.changedIds.length,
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
    const prevDraft = !!s.ops.markets[id].draftV2;
    let res = { changed: false, stale: false };
    commit(
      (z) => {
        res = syncOneMarket(z, id, {
          pauseReason: "三方題意異動，原場停盤並建 v2 草稿",
          draftReason: "供應商修訂判定條件",
          draftSuffix: "（新版判定草稿）",
          changedSummary: "偵測題意異動：已停盤撤餘並另建 v2 草稿",
          staleSummary: "來源更新中斷，保留目前保護狀態（未派付）",
          cleanSummary: "同步完成：題目與截止無異動（未派付）",
          timelineSource: "sync",
          changedTimeline: "同步偵測題意異動，自動停盤並建 v2 草稿",
        });
        if (res.stale) {
          return `${C[id].title}：來源更新中斷，保留目前保護狀態，未觸發派付。`;
        }
        if (res.changed) {
          return `${C[id].title}：偵測題意變更，已暫停原場、撤銷餘單並另建 v2 草稿（不共用原倉，未派付）。`;
        }
        return `${C[id].title}：同步完成，題目及截止時間無異動，未觸發派付。`;
      },
      "",
      (z) => ({
        op: "同步三方數據",
        biz: marketBiz(z, id),
        before: { mode: prevMode, draftV2: prevDraft },
        after: { mode: z.ops.markets[id].mode, draftV2: !!z.ops.markets[id].draftV2, ruleChange: res.changed, stale: res.stale },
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
    for (const id of ids) beforeMap[id] = { mode: s.ops.markets[id].mode, draftV2: !!s.ops.markets[id].draftV2 };
    commit(
      (z) => {
        let changed = 0;
        let stale = 0;
        for (const id of ids) {
          const res = syncOneMarket(z, id, {
            pauseReason: "批量同步偵測題意異動",
            draftReason: "供應商修訂",
            draftSuffix: "（v2 草稿）",
            changedSummary: "已停盤並建 v2 草稿",
            staleSummary: "來源更新中斷（未自動復盤）",
            cleanSummary: "批量同步無異動",
            timelineSource: "batch-sync",
            changedTimeline: "批量同步偵測題意異動，自動停盤並建 v2 草稿",
          });
          if (res.changed) changed += 1;
          if (res.stale) stale += 1;
        }
        return `批量同步完成：共 ${ids.length} 場（異動停盤 ${changed} 場${stale ? `，來源中斷 ${stale} 場` : ""}，未觸發派付）。`;
      },
      "",
      (z) => {
        const batchId = nextBatchId(z);
        return ids.map((id) => ({
          op: "批量同步",
          biz: marketBiz(z, id),
          batchId,
          before: beforeMap[id],
          after: { mode: z.ops.markets[id].mode, draftV2: !!z.ops.markets[id].draftV2 },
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
                    <td>${cashFixed(m.paid.due[mb.id])} U</td>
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
        const replaced=canCorrect(m);
        if(replaced && !m.paid.states.includes("unknown"))throw Error("官方結果已更正，舊批次不能再補派。請到「異常與更正」處理");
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

  // Unlist (D1: a question members still hold waits for settlement)
  if (cmd==="unlist-dlg"){
    const id=+parts[1],m=s.ms[id];
    openDialog("關閉一般展示？",`<strong>${esc(C[id].title)}</strong>
      <p>題目會從會員的列表、搜尋和推薦移除，掛單全部撤銷。</p>
      ${cancelImpact(m)}
      ${m.pot?`<div class="callout warn">重新開啟前，持有人不能買賣，只能等開獎派付。持倉與 ${cashFixed(m.pot)} U 履約款保留。</div>`:""}`,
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
          <label>異常等級（影響 14.14 復盤權限）</label>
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
        park(z.ops.markets[id]);
        z.ops.markets[id].pauseSeverity = severity;
        z.ops.markets[id].pauseReason = reason;
        return `${C[id].title}：已停止撮合並撤銷 ${canceled} 筆掛單，退回 ${cashFixed(releasedCash)} U ／ 解鎖 ${unlockedShares} 份。`;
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
        ? "目前為 14.14 選配 A（一般技術異常通過檢查可自動復盤，亦可由人員手動復盤）。"
        : "目前依 14.14 預設 B 須由營運人員檢查原約與資料有效後手動覆核復盤。";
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

  if (cmd === "case-dlg") return openCaseDialog(parts[1], Number(parts[2]));
  if (cmd === "case-confirm") return runCase(parts[1], Number(parts[2]));

  if (cmd === "resume-confirm") {
    const id = Number(parts[1]), reason = caseReason();
    if (!reason) return;
    const prev = { mode: s.ops.markets[id].mode, paused: s.ms[id].paused };
    const ok = commit(
      (z) => {
        const meta=z.ops.markets[id];
        if(meta.ruleChange)throw Error("題意已變更，原場不再恢復交易");
        if(meta.mode!=="paused" || meta.pendingSyncChange==="rule_change")throw Error("請先完成來源核對");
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
      if(m.hold && !["retro_close","conflict"].includes(meta.mode)){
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
        const usable = (m) => m.on && !closed(z, m) && !z.ops.markets[m.id].ruleChange;
        const target = z.ms.find((m) => usable(m) && m.fills.length > 0) || z.ms.find(usable);
        if (!target) throw new Error("目前無交易中場次可模擬題意異動");
        demoRuleChange(z, target);
        return `已對「${C[target.id].title}」注入合成題意異動，請點該列「同步三方」觀察停盤與建 v2 草稿。`;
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
        return `已模擬 D2 追溯提前截止：「${C[target.id].title}」隔離 ${count} 筆成交，請至「異常與更正」核對。`;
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
        return `已對「${C[target.id].title}」注入結果衝突並隔離，補開獎已鎖定，請至「異常與更正」處置。`;
      },
      "",
      null,
    );
    return;
  }

  // 08A void and 08B correction: preview, second confirmation, execute once. The plan is recomputed on execution.
  if (cmd === "exec-preview") {
    const [, type, idText] = parts, id = Number(idText);
    const reason = caseReason();
    if (!reason) return;
    try {
      const pv = planFor(s, id, type);
      ui.pendingPlan = { type, id, reason, stamp: pv.stamp };
      openDialog(type === "void" ? "確認正式作廢" : "確認派付後改判",
        `<div class="kv-list">
          <div class="kv-row"><span>場次</span><strong>${esc(C[id].title)}</strong></div>
          <div class="kv-row"><span>試算</span><strong>${planSummary(type, pv)}</strong></div>
          <div class="kv-row"><span>原因</span><strong>${esc(reason)}</strong></div>
        </div><div class="callout danger">確認後立即入帳，不能撤回。日後只能依新的官方通知另立調整。</div>`,
        `<button class="btn" data-a="case-dlg:${type}:${id}">返回</button><button class="btn primary" data-a="exec-confirm">確認執行</button>`);
    } catch (err) { show(err.message); }
    return;
  }

  if (cmd === "exec-confirm") {
    const job = ui.pendingPlan;
    if (!job) return;
    ui.pendingPlan = null;
    const { type, id, reason } = job;
    let caseId = "", summary = "", before = sideLabel(s.ms[id].paid ? currentResult(s.ms[id]) : null);
    const ok = commit((z) => {
      if (planFor(z, id, type).stamp !== job.stamp) throw new Error("試算已過期，請重新預覽");
      ({ caseId, summary } = executePlan(z, type, id, reason));
      return `已執行 ${caseId}：${summary}。`;
    }, "", (z) => ({
      op: type === "void" ? "執行08A作廢" : "執行08B改判",
      biz: marketBiz(z, id), caseId, reason,
      before: { result: before },
      after: { result: sideLabel(currentResult(z.ms[id])), officialRevision: z.ops.markets[id].officialNotice.revision, summary },
      detail: summary,
    }));
    if (ok) closeDialog();
    return;
  }

  if (cmd === "rev-detail") {
    const r = s.ops.reviews[Number(parts[1])];
    if (!r) return;
    openDialog(
      `案件明細 · ${r.id}`,
      `
        <div class="kv-list">
          <div class="kv-row"><span>類型</span><strong>${REVIEW_TYPE[r.type]}</strong></div>
          <div class="kv-row"><span>場次</span><strong>M${r.marketId} · ${esc(C[r.marketId].title)}</strong></div>
          <div class="kv-row"><span>執行人</span><strong>${esc(r.operator)}　${fmt(r.createdAt)}</strong></div>
          <div class="kv-row"><span>原因</span><strong>${esc(r.reason)}</strong></div>
          <div class="kv-row"><span>結果摘要</span><strong>${esc(r.summary)}</strong></div>
          ${(r.items || []).map((x) => `<div class="kv-row"><span>${memberLabel(x.u)}</span><strong>${cashFixed(x.amount)} U · ${esc(x.note)}</strong></div>`).join("")}
        </div>
      `,
      `<button class="btn" data-a="dlg-close">關閉</button>`,
    );
    return;
  }

  // D5 Recovery & Negotiation
  if (cmd === "claim-dlg") return openClaimDialog(parts[1], parts[2] === "d2", Number(parts[3]), Number(parts[4]));
  if (cmd === "claim-save") {
    const back = parts[1] === "back", plan = parts[1] === "plan", d2 = parts[2] === "d2", mId = Number(parts[3]), u = Number(parts[4]);
    const reason = caseReason();
    if (!reason) return;
    if (!$("#claimAck").checked) return show("請先勾選已核對。");
    const id = claimId(s, s.ms[mId], u, d2), amount = back ? Math.round(Number($("#claimAmount").value) * U) : 0;
    let done = 0;
    const ok = commit((z) => {
      const r = claimStep(z, parts[1], mId, u, d2, reason, amount);
      done = r.done;
      return r.text + "。";
    }, "", (z) => {
      const c = (d2 ? z.ms[mId].d2 : z.ms[mId].adjust).cases[u];
      return { op: back ? "登錄追回" : plan ? "標記協商分期" : "核銷待追回", biz: marketBiz(z, mId), caseId: id, reason,
        after: { amountU: cash(done), recoveredU: cash(c.recovered), writtenOffU: cash(c.writtenOff || 0), leftU: cash(claimLeft(c)) }, detail: MEMBERS[u].masked };
    });
    if (ok) closeDialog();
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
  if (cmd === "save-fee-cfg") {
    const feeModel = $("#cfgFeeModel").value;
    const faceValue = Number($("#cfgFaceValue").value);
    const feeK = Number($("#cfgFeeK").value);
    const feeR = Number($("#cfgFeeR").value);
    if (!(feeK >= 0 && feeK <= 0.2) || !(feeR >= 0 && feeR <= 0.1)) { show("係數 k 須為 0 至 0.2，固定費率 r 須為 0 至 0.1。"); return; }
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
    const prevFee = {
      feeModel: s.ops.cfg.feeModel,
      faceValue: s.ops.cfg.faceValue,
      feeK: s.ops.cfg.feeK,
      feeR: s.ops.cfg.feeR,
      quickAmounts: [...s.ops.cfg.quickAmounts],
    };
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
      {
        op: "修改費率與快捷金額",
        biz: "cfg.fee",
        before: prevFee,
        after: { feeModel, faceValue, feeK, feeR, quickAmounts: quick },
        detail: `更新費率 ${feeModel}（F=${faceValue}, k=${feeK}, r=${feeR}）, 快捷 [${quick.join(",")}]`,
      },
    );
    return;
  }

  if (cmd === "suspend") {
    const u = Number(parts[1]), off = isSuspended(s, u), n = s.ms.reduce((a, m) => a + m.orders.filter((o) => o.u === u).length, 0);
    commit((z) => {
      setSuspended(z, u, !off);
      return off ? `已恢復 ${MEMBERS[u].name} 的交易權，舊掛單不會重掛。` : `已停用 ${MEMBERS[u].name} 的交易權，撤銷 ${n} 筆掛單，持倉保留到結算。`;
    }, "", (_, msg) => ({ op: off ? "恢復會員交易權" : "停用會員交易權", biz: MEMBERS[u].code, before: { suspended: off }, after: { suspended: !off }, detail: msg }));
    return;
  }

  if (cmd === "save-risk") {
    if ($("#riskMarket").value === "") { show("沒有可設定的場次。"); return; }
    const id = Number($("#riskMarket").value), raw = $("#riskMinutes").value.trim(), n = raw ? Number(raw) : null;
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
        // D3: immediately re-validate existing open buy orders (oldest first, cancel excess)
        const hit = enforceLimits(z, nextLim, z.ops.cfg.marketLimits);
        const canceledOrders = hit.map((x) => `${site}-O${x.n}`);
        return canceledOrders.length
          ? `已儲存限額並依 D3 撤銷 ${canceledOrders.length} 筆超額掛單（${canceledOrders.join("、")}），既有持倉未受影響。`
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
        return `已套用 M${mId} 單場下調限額${canceled ? `，依 D3 撤銷 ${canceled} 筆超額買單` : "，無超額掛單"}。`;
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
        z.ops.cfg.reserveBalance = +(z.ops.cfg.reserveBalance + amt).toFixed(2);
      },
      `已人工補足更正預備款 +${amt.toFixed(2)} U。`,
      (z) => ({
        op: "補足更正預備款",
        biz: "cfg.reserve",
        before: { reserveBalanceU: prevBal },
        after: { reserveBalanceU: z.ops.cfg.reserveBalance, addedU: amt },
        detail: `人工補足更正預備款 +${amt.toFixed(2)} U`,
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
        detail: `更新 14.14 復盤策略為 ${resumeMode}、預備款門檻 ${floor} U`,
      },
    );
    return;
  }

  // Bet Masking & Exports
  if (cmd === "toggle-mask") {
    if (ui.betMasked) {
      openDialog(
        "授權明碼檢視與匯出確認（15.15）",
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
        detail: "授權開啟會員明碼檢視與匯出（15.15）",
      },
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
        r.type,
        r.role,
        px(r.p),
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
    downloadCsv(`pm5-${ui.finTab}-${site}${ui.finDay?"-"+ui.finDay:""}.csv`,["站點","時區","日期","單位",...headers],rows.map(row=>[site,s.zone,ui.finDay||"全部累計","U",...row]));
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
      `<p>將把 <code>pm5.6-${site}</code> 恢復為初始狀態（與玩家端同步重置），所有操作日誌、時間軸、模擬交易與設定將清除。</p>`,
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
  if (t.id === "revMember") { ui.revMember = t.value; render(); return; }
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
    ui.calcPrice = Number($("#calcPrice")?.value || 60);
    ui.calcQty = Number($("#calcQty")?.value || 100);
    render();
    const focused = $(`#${t.id}`);
    if (focused) focused.focus();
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
  const meta = z.ops.markets[m.id];
  m.notice = meta.officialNotice = { d, revision: (meta.officialNotice?.revision || 1) + 1 };
  pushTimeline(z, m.id, "來源", `收到官方通知：${sideLabel(d)}`, "notice-v" + meta.officialNotice.revision);
}
function demoConflict(z, m) {
  Object.assign(z.ops.markets[m.id], { mode: "conflict", pauseReason: "三方回傳結果與原選項映射衝突" });
  pushTimeline(z, m.id, "來源", "回傳結果與原選項映射衝突，已隔離", "conflict");
}
function demoRetroClose(z, m) {
  const oldClose = closeAt(z, m), newClose = z.now - 15 * 60000, trace = retroTrace(m, newClose);
  updateSource(z, m, { tradeClose: newClose }, m.source.revision + 1);
  Object.assign(z.ops.markets[m.id], { mode: "retro_close", pauseReason: "D2 追溯提前截止隔離中",
    retroCloseInfo: { oldClose, newClose, suspectFills: trace.fills, links: trace.links, status: "pending" } });
  pushTimeline(z, m.id, "來源", `追溯提前截止，隔離 ${trace.fills.length} 筆可疑成交`, `rev:${m.source.revision}`);
  return trace.fills.length;
}
function demoRuleChange(z, m) {
  z.ops.markets[m.id].pendingSyncChange = "rule_change";
  park(z.ops.markets[m.id]);
  const canceled = cancelOrders(z, m, () => true, "source").length;
  pushTimeline(z, m.id, "演示", `模擬三方題意異動，暫停並撤銷 ${canceled} 筆掛單`, "sim-rule-change");
}
// The example runs the real engine, so every amount on the page adds up.
function sampleState() {
  const z = hydrate(initial(site)), start = z.now, at = (min) => advance(z, start + min * 60000);
  const add = (title, event) => {
    const id = addRevision(z, z.ms[0], { zh: title, en: title });
    Object.assign(C[id], { event, eventId: "sample-" + id });
    z.ops.markets[id] = defaultOps({ ms: [z.ms[id]] }).markets[id];
    return id;
  };
  const trade = (id, yes, no, q) => { order(z, id, yes, 0, false, 60, q); order(z, id, no, 1, false, 40, q); };
  const correct = (id, reason) => { demoNotice(z, z.ms[id], 1); executePlan(z, "correct", id, reason); };
  const clash = add("北岸隊會贏得季軍戰嗎？", "聯賽盃"), partial = add("聯賽盃決賽會進入延長賽嗎？", "聯賽盃"),
    closedCase = add("開場半小時內會有進球嗎？", "聯賽盃"), open = add("主隊會先發球嗎？", "城市公開賽");
  for (const m of z.ms) cancelOrders(z, m, () => true, "user");
  for (const id of [0, 1, 2, 3, clash, partial, closedCase, open]) if (!z.ms[id].on) publish(z, id, true);
  trade(0, 1, 2, 60); trade(1, 0, 2, 40); trade(1, 1, 2, 30); trade(clash, 1, 0, 50);
  trade(partial, 0, 2, 40); trade(closedCase, 1, 2, 25); trade(open, 0, 1, 30); trade(open, 2, 1, 20);
  at(65); trade(3, 1, 0, 35); trade(3, 2, 0, 15);
  at(120);
  demoConflict(z, z.ms[clash]);
  for (const id of [0, partial, closedCase, open]) settle(z, z.ms[id], C[id].result);
  at(130); correct(closedCase, "供應商修訂版更正進球時間");
  at(134); claimStep(z, "back", closedCase, 1, false, "客服案件 CS-1019，會員書面同意", 10 * U);
  at(136); claimStep(z, "off", closedCase, 1, false, "剩餘金額會員無力返還，經主管核准");
  at(140); trade(2, 1, 0, 20); correct(partial, "官方更正比賽紀錄");
  at(144); claimStep(z, "plan", partial, 0, false, "會員同意分 3 期，每月 10 日");
  at(146); claimStep(z, "back", partial, 0, false, "客服案件 CS-1023，第 1 期", 15 * U);
  at(150); correct(open, "供應商修訂版正式更正"); demoRetroClose(z, z.ms[2]);
  demoRuleChange(z, z.ms[3]); syncOneMarket(z, 3);
  demoNotice(z, z.ms[0], 1); demoNotice(z, z.ms[1], -1);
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
