import { browserDemoService, walletIsBlocked } from "../../client/polymarket/browser-ledger.js";
import { getPmDisplayCopy } from "../../client/polymarket/mocks/locale.js";
import { featuredKey, readFeatured } from "../../client/polymarket/placement.js";

const service = await browserDemoService();
const display = getPmDisplayCopy("zh-CN");
const $ = selector => document.querySelector(selector);
const dialog = $("dialog"), form = $("form"), reason = $("textarea");
const date = value => new Date(value).toLocaleString("zh-CN", {hour12:false,timeZone:"UTC"}) + " UTC";
function add(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}
function action(parent, label, fn) {
  const button = add(parent, "button", label);
  button.type = "button";
  button.onclick = fn;
  return button;
}
const statusNames = {OPEN:"交易中", PAUSED:"已暂停", RESTRICTED:"已限制", PENDING:"待结算",
  PROPOSED:"待复核", DISPUTED:"争议中", RESOLVED:"已结算"};
const tab = () => ["#history","#review"].includes(location.hash) ? location.hash : "#markets";
let pending, reviewState;
function inspect(row, mode) {
  const {event, market, title, label, state} = row;
  const trigger = document.activeElement;
  const index = [...(trigger.closest("tr")?.querySelectorAll("button") ?? [])].indexOf(trigger);
  dialog.onclose = () => {
    const match = [...document.querySelectorAll("tbody tr")].find(tr=>tr.dataset.marketId===market.marketId);
    (match?.querySelectorAll("button")[index] ?? $("input")).focus({preventScroll:true});
  };
  const rules = display.resolution(event);
  const facts = $("#facts");
  facts.replaceChildren();
  add(facts, "strong", title + " · " + label);
  add(facts, "p", "截止时间　" + date(rules.cutoffTime));
  const source = add(facts, "p", "判定来源　");
  if (rules.officialSourceUrl.startsWith("https://")) {
    const link = add(source,"a",rules.officialSourceName + " ↗");
    link.href = rules.officialSourceUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  } else source.append(rules.officialSourceName);
  add(facts,"p","数据　模拟事件与买卖盘，未连接 Polymarket");
  const quote = market.yesQuote;
  add(facts,"p","是 · 买一 " + (quote.bestBid ?? "—") + "　卖一 " + (quote.bestAsk ?? "—") +
      "　参考价 " + (quote.referencePrice ?? "—"));
  add(facts,"p","本机持仓　" + service.getPositions().filter(p=>p.marketId===market.marketId).length + " 笔");
  for (const line of rules.summaryBullets) add(facts,"p",line);
  const config = event.platformConfig;
  add(facts,"p","单笔限额　" + config.minStake + " – " + config.maxStakePerOrder + " " + config.currencySymbol);
  const toggle = mode === "toggle";
  const pin = mode === "pin";
  const status = state.status === "OPEN" ? "PAUSED" : "OPEN";
  const labelText = toggle ? status === "OPEN" ? "恢复交易" : "暂停交易" : pin ?
    readFeatured() === event.slug ? "取消首页推荐" : "推荐到首页" : "盘口详情";
  $("#title").textContent = labelText;
  if (toggle) add(facts,"p",status === "PAUSED" ? "此盘口暂停买入和提前兑现。保留持仓和挂单，仍可撤单。其他盘口不受影响。" : "恢复后按最新盘口重新报价。");
  if (pin) add(facts,"p",readFeatured() === event.slug ? "首页将恢复默认排序。" : "此事件将排在首页首位，替换原推荐。");
  const preview = add(facts,"a","预览玩家事件 ↗");
  preview.href = "../../client/polymarket/index.html?from=in&lang=zh-CN&event=" + encodeURIComponent(event.slug);
  preview.target = "_blank";
  preview.rel = "noopener";
  $("#reason").hidden = reason.disabled = !toggle;
  reason.value = "";
  $(".primary").hidden = !toggle && !pin;
  $(".primary").textContent = labelText;
  $("[role=alert]").textContent = "";
  const previous = readFeatured();
  const idempotencyKey = crypto.randomUUID();
  reviewState = toggle ? {id: market.marketId, version: state.version} : null;
  $(".primary").disabled = false;
  pending = async () => {
    if (toggle) {
      if (!reason.value.trim()) throw Error("请填写操作原因。");
      await service.moderateMarket({marketId:market.marketId, version:state.version, status,
        reason:reason.value.trim(), idempotencyKey});
    } else if (pin) {
      if (service.getActiveDemoFixture() || previous !== readFeatured()) throw Error("推荐或场景已变更，请重新查看。");
      if (previous === event.slug) localStorage.removeItem(featuredKey);
      else localStorage.setItem(featuredKey,event.slug);
    }
    return labelText + " · " + title;
  };
  dialog.showModal();
  if (toggle) reason.focus();
}
$("#cancel").onclick = () => dialog.close();
form.onsubmit = async e => {
  e.preventDefault();
  if ($(".primary").hidden || $(".primary").disabled) return;
  $(".primary").disabled = $("#cancel").disabled = true;
  try {
    const message = await pending();
    dialog.close();
    render();
    $("#notice").textContent = message;
  } catch (error) {
    $("[role=alert]").textContent = error.message === "请填写操作原因。" ? error.message : "操作未保存。请关闭窗口，核对当前状态后重试。";
  } finally {
    $(".primary").disabled = $("#cancel").disabled = false;
  }
};
dialog.oncancel = e => { if ($("#cancel").disabled) e.preventDefault(); };
function render() {
  if (walletIsBlocked(service)) return;
  const fixture = service.getActiveDemoFixture();
  const events = service.listEvents();
  const positions = service.getPositions();
  const rows = events.flatMap(summary => {
    const event = service.getEvent(summary.slug);
    return event.markets.map(market => {
      const state = service.getMarketLifecycle(market.marketId);
      const closed = Date.parse(event.closesAt) <= (fixture?.nowMs ?? Date.now());
      const status = closed && ["OPEN","PAUSED"].includes(state.status) ? "已截止" : statusNames[state.status];
      return {event, market, state, status, closed, title:display.eventTitle(event.slug,event.title),
        label:display.marketLabel(market.marketId,market.label)};
    });
  });
  if (dialog.open && reviewState && !$("#cancel").disabled) {
    const target = rows.find(r=>r.market.marketId === reviewState.id);
    if (fixture || !target || target.state.version !== reviewState.version || target.closed) {
      $(".primary").disabled = true;
      $("[role=alert]").textContent = "盘口状态已变更。请关闭窗口，核对后再操作。";
    }
  }
  $("#events").textContent = events.length;
  $("#active").textContent = rows.filter(r=>r.status==="交易中").length;
  $("#paused").textContent = rows.filter(r=>r.status==="已暂停").length;
  $("#positions").textContent = positions.length;
  for (const link of document.querySelectorAll(".tabs a")) {
    if (link.hash === tab()) link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  }
  const review = tab() === "#review", history = tab() === "#history";
  const rec = service.getLedgerReconciliation();
  $("#notice").textContent = (fixture ? "演示场景已载入，管理操作只读。 " : "") + (review ?
    "模拟账户 · 可用 " + rec.availableCash.toFixed(2) + "　冻结 " + rec.frozenCash.toFixed(2) +
    "　账本差额 " + (rec.conservationDifferenceCents/100).toFixed(2) + " USDT" : "");
  const headers = history ? ["事件 / 盘口","操作时间","操作","原因"] : review ?
    ["事件 / 盘口","判定来源","截止时间","状态","结果","持仓","核对"] :
    ["事件 / 盘口","截止时间","是 · 参考价","状态","首页","操作"];
  const head = document.createElement("tr");
  headers.forEach(h=>add(head,"th",h));
  $("thead").replaceChildren(head);
  const body = $("tbody");
  body.replaceChildren();
  $("select").hidden = history;
  const term = $("input").value.trim().toLowerCase();
  const records = history ? service.getManagerHistory().map(log=>({...rows.find(r=>r.market.marketId===log.marketId),log})) : rows;
  const pinned = readFeatured();
  const shown = new Set();
  for (const r of records) {
    if (!r.event || !(r.title+" "+r.label).toLowerCase().includes(term) ||
        (!history && $("select").value && $("select").value !== r.status)) continue;
    const tr = body.insertRow();
    tr.dataset.marketId = r.market.marketId;
    const name = add(tr,"td",r.title);
    add(name,"small",r.label);
    if (history) {
      add(tr,"td",date(r.log.updatedAt));
      add(tr,"td",statusNames[r.log.previous]+" → "+statusNames[r.log.status]+" · v"+r.log.version);
      add(tr,"td",r.log.reason).className = "wrap";
      continue;
    }
    if (review) add(tr,"td",display.resolution(r.event).officialSourceName);
    add(tr,"td",date(r.event.closesAt));
    if (!review) add(tr,"td",r.market.yesQuote.probPct === null ? "—" : r.market.yesQuote.probPct+"%");
    add(tr.insertCell(),"span",r.status).className = r.status==="交易中" ? "badge" : "badge paused";
    if (review) {
      add(tr,"td",r.state.resolution ?? "—");
      add(tr,"td",positions.filter(p=>p.marketId===r.market.marketId).length);
    } else {
      const slot = tr.insertCell();
      if (!shown.has(r.event.slug)) {
        action(slot,pinned===r.event.slug?"取消推荐":"推荐",()=>inspect(r,"pin")).disabled = !!fixture || (r.closed && pinned!==r.event.slug);
        shown.add(r.event.slug);
      }
    }
    const actions = tr.insertCell();
    action(actions,"详情",()=>inspect(r,"view"));
    if (!review && !fixture && !r.closed && ["OPEN","PAUSED"].includes(r.state.status))
      action(actions,r.state.status==="OPEN"?"暂停":"恢复",()=>inspect(r,"toggle"));
  }
  $("#count").textContent = body.rows.length + (history ? " 条记录" : " 个盘口");
  if (!body.rows.length) {
    const cell = body.insertRow().insertCell();
    cell.colSpan = headers.length;
    cell.textContent = history && !term ? "暂无交易开关记录。" : "没有符合条件的记录。";
  }
}
$("input").oninput = $("select").onchange = render;
window.onhashchange = () => { $("select").value = ""; render(); };
window.addEventListener("storage",e=>{if(e.key===featuredKey) render();});
window.addEventListener("pageshow",render);
window.addEventListener("pagehide",e=>{if(!e.persisted) service.close();});
service.subscribeLedger(render);
render();
