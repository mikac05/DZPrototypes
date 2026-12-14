import { OrderDepthLadderChart } from "../../charts/depth.js";
import { formatMoney, formatPrice, formatProb, formatShares, formatSharesExact, formatTime } from "../../i18n/format.js";
import { marketName } from "../../i18n/scenes.js";
import { fixtureDocument } from "../../mocks/fixture-data.js";
import { getFixtureBook } from "../../mocks/scenario-fixtures.js";
import type { DemoOrder, DemoOrderRequest, DemoOrderType, TradeAction, TradeQuote } from "../../types/index.js";
import { sideLabel, type SceneContext } from "./context.js";
import { button, dl, errorLine, field, h, input, section, segmented } from "./ui.js";

const TYPES: DemoOrderType[] = ["FOK", "FAK", "GTC", "GTD"];

function num(value: string | undefined): number {
  if (!value?.trim()) return NaN;
  const parsed = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : NaN;
}

function nowMs(ctx: SceneContext) {
  return ctx.fixture?.nowMs ?? Date.now();
}

function estimate(ctx: SceneContext, action: TradeAction, shares: number, positionId: string | null): TradeQuote | null {
  const sel = ctx.selection;
  if (!sel || !(shares > 0)) return null;
  try {
    if (action === "BUY") return ctx.svc.quoteTrade({ action: "BUY", marketId: sel.marketId, side: sel.side, input: { kind: "SHARES", value: shares } });
    if (!positionId) return null;
    return ctx.svc.quoteTrade({ action: "SELL", positionId, input: { kind: "SHARES", value: shares } });
  } catch {
    return null;
  }
}

export function orderTicket(ctx: SceneContext): HTMLElement {
  const { t, locale, svc } = ctx;
  const sel = ctx.selection;
  if (!sel) return section(t.trade, h("p", { class: "pms-muted" }, ctx.fixture ? t.select : t.needFixture));
  const d = ctx.draft;
  const action = (d["ticket.action"] as TradeAction) ?? "BUY";
  const type = (d["ticket.type"] as DemoOrderType) ?? "FOK";
  const shares = num(d["ticket.shares"] ?? "10");
  const limit = d["ticket.limit"] ?? "";
  const postOnly = d["ticket.postOnly"] === "1";
  const expiryMin = num(d["ticket.expiry"] ?? "5");
  const stage = d["ticket.stage"] ?? "edit";
  const position = svc.getPositions().find(p => p.marketId === sel.marketId && p.side === sel.side) ?? null;
  const lifecycle = svc.getMarketLifecycle(sel.marketId);
  let basis = null;
  try { basis = svc.getQuoteBasis(sel.marketId, sel.side, shares > 0 ? shares : undefined); } catch { basis = null; }
  const resting = type === "GTC" || type === "GTD";
  const limitValue = limit === "" ? null : num(limit);
  const invalid = !(shares > 0) || (resting && !(limitValue !== null && limitValue > 0 && limitValue < 1)) ||
    (limitValue !== null && !(limitValue > 0 && limitValue < 1)) || (action === "SELL" && !position) ||
    (type === "GTD" && !(expiryMin > 0));
  // Under 3 minutes is warned here but still sent, so the demo service shows its own rejection reason.
  const gtdShort = type === "GTD" && expiryMin > 0 && expiryMin < 3;
  const set = (key: string, value: string) => { d[key] = value; if (key !== "ticket.stage") d["ticket.stage"] = "edit"; ctx.rerender(); };

  const head = h("div", { class: "pms-ticket-head" },
    h("strong", {}, `${marketName(locale, sel.marketId)} · ${sideLabel(t, sel.side)}`),
    h("span", { class: "pms-tag" }, t.status[lifecycle.status] ?? lifecycle.status),
    lifecycle.gate && lifecycle.gate !== "AVAILABLE" ? h("span", { class: "pms-tag is-warn" }, t.gate[lifecycle.gate]) : null);
  const quoteLine = basis ? h("p", { class: "pms-quote-line" },
    h("span", { class: "pmc-ref" }, `${t.reference} ${formatProb(locale, basis.referencePrice)}`),
    h("span", { class: "pmc-ask" }, `${t.ask} ${formatPrice(locale, basis.bestAsk)}`),
    h("span", { class: "pmc-bid" }, `${t.bid} ${formatPrice(locale, basis.bestBid)}`),
    basis.wideSpread ? h("span", { class: "pmc-flag" }, t.wideSpread) : null) : null;

  const editor = h("div", { class: "pms-ticket-form" },
    segmented(t.trade, [{ value: "BUY", label: t.buy }, { value: "SELL", label: t.sell, disabled: !position }], action, v => set("ticket.action", v)),
    segmented(t.orderType, TYPES.map(v => ({ value: v, label: v })), type, v => set("ticket.type", v)),
    h("p", { class: "pms-muted" }, t.typeHelp[type] ?? ""),
    field(t.shares, input(ctx, "ticket.shares", { inputmode: "decimal", value: "10", "aria-invalid": String(!(shares > 0)) }, () => { d["ticket.stage"] = "edit"; }),
      action === "SELL" && position ? `${t.heldShares}: ${formatShares(locale, position.heldShares)}` : null),
    field(t.limitPrice, input(ctx, "ticket.limit", { inputmode: "decimal", placeholder: resting ? "0.50" : "—", "aria-required": String(resting) })),
    h("label", { class: "pms-check" }, (() => {
      const box = h("input", { type: "checkbox", "data-focus-key": "ticket.postOnly" });
      box.checked = postOnly;
      box.addEventListener("change", () => set("ticket.postOnly", box.checked ? "1" : "0"));
      return box;
    })(), t.postOnly),
    type === "GTD" ? field(`${t.expiry} (${t.minutes})`, input(ctx, "ticket.expiry", { inputmode: "numeric", value: "5", "aria-invalid": String(gtdShort) }),
      `${t.gtdRule} ${t.effectiveExpiry}: ${expiryMin >= 3 ? formatTime(locale, nowMs(ctx) + expiryMin * 60_000 - 60_000) : "—"}`) : null,
    action === "SELL" && !position ? h("p", { class: "pms-muted" }, t.noPositionToSell) : null);

  // A new review is a new request: retries inside one review reuse its idempotency key.
  const reviewBtn = button(t.review, () => {
    d["ticket.stage"] = "review";
    delete d["ticket.result"];
    ctx.forgetKey("ticket");
    ctx.focusAfter("ticket.reviewTitle");
  }, { class: "pms-primary", "data-focus-key": "ticket.review" });
  const body: (HTMLElement | null)[] = [head, quoteLine, editor];
  if (stage === "review" && invalid) body.push(h("p", { class: "pms-error", role: "alert" }, t.checkInputs));
  if (stage === "review" && !invalid) {
    const quote = estimate(ctx, action, shares, position?.positionId ?? null);
    const review = h("div", { class: "pms-review", role: "group", "aria-label": t.reviewTitle },
      h("h4", { tabindex: "-1", "data-focus-key": "ticket.reviewTitle" }, t.reviewTitle),
      dl([
        [t.orderType, `${type}${postOnly ? ` · ${t.postOnly}` : ""}${gtdShort ? ` · ${t.gtdRule}` : ""}`],
        [t.shares, formatShares(locale, shares), formatSharesExact(locale, shares)],
        [t.limitPrice, limitValue === null ? "—" : formatPrice(locale, limitValue)],
        [t.estFill, formatPrice(locale, quote?.averagePrice ?? null)],
        [t.estCost, formatMoney(locale, quote?.grossAmount ?? null)],
        [t.fee, formatMoney(locale, quote?.feeAmount ?? null)],
        [action === "BUY" ? t.walletTotal : t.value, formatMoney(locale, quote?.netAmount ?? null)],
      ]),
      h("div", { class: "pms-actions" },
        button(t.cancel, () => { d["ticket.stage"] = "edit"; ctx.focusAfter("ticket.review"); }, { "data-focus-key": "ticket.cancel" }),
        button(t.submit, () => void submit(), { class: "pms-primary", "data-focus-key": "ticket.submit" })));
    body.push(review);
  } else {
    body.push(h("div", { class: "pms-actions" }, reviewBtn));
  }
  body.push(errorLine(ctx, "ticket"));
  const result = d["ticket.result"];
  if (result) body.push(orderResult(ctx, JSON.parse(result) as DemoOrder));
  return section(t.trade, ...body);

  async function submit() {
    if (!sel) return;
    const button = document.querySelector<HTMLButtonElement>("[data-focus-key='ticket.submit']");
    if (button?.disabled) return;
    if (button) { button.disabled = true; button.textContent = t.submitting; }
    const key = ctx.keyFor("ticket");
    const request: DemoOrderRequest = {
      action, marketId: sel.marketId, side: sel.side, type, shares, limitPrice: limitValue, idempotencyKey: key,
      postOnly,
      ...(type === "GTD" && { expiresAt: new Date(nowMs(ctx) + expiryMin * 60_000).toISOString() }),
      ...(action === "SELL" && position && { positionId: position.positionId }),
    };
    const order = await ctx.run("ticket", () => svc.submitDemoOrder(request));
    if (order) {
      ctx.forgetKey("ticket");
      d["ticket.result"] = JSON.stringify(order);
      d["ticket.stage"] = "edit";
      ctx.remember({ kind: `ORDER ${order.status}`, at: order.updatedAt, text: `${type} ${action} ${marketName(locale, sel.marketId)} ${sideLabel(t, sel.side)} ${formatShares(locale, order.filledShares)}/${formatShares(locale, shares)}` });
      ctx.rerender();
      ctx.focusAfter("ticket.result");
    }
  }
}

function orderResult(ctx: SceneContext, order: DemoOrder): HTMLElement {
  const { t, locale } = ctx;
  return h("div", { class: `pms-result is-${order.status.toLowerCase()}`, tabindex: "-1", "data-focus-key": "ticket.result", role: "status" },
    h("strong", {}, `${t.orderResult}: ${t.orderStatus[order.status] ?? order.status}`),
    order.reason ? h("p", {}, t.reason[order.reason] ?? order.reason) : null,
    dl([
      [t.fills, `${formatShares(locale, order.filledShares)} / ${formatShares(locale, order.filledShares + order.remainingShares)}`],
      [t.reserved, `${formatMoney(locale, order.reservedAmount)} · ${formatShares(locale, order.reservedShares)}`],
      ...(order.effectiveExpiresAt ? [[t.effectiveExpiry, formatTime(locale, order.effectiveExpiresAt)] as [string, string]] : []),
    ]));
}

interface TraceCommand { op: string; market?: string; side?: "YES" | "NO"; book?: string; bookAfter?: string | null; trigger?: string }

/** Later order books of the active case's acceptance script, in order. Applying one moves the demo book and runs a matching tick. */
function bookSteps(ctx: SceneContext): { book: string; marketId: string; side: "YES" | "NO"; label: string }[] {
  const f = ctx.fixture;
  if (!f) return [];
  const traces = (fixtureDocument as { traces: { id: string; cases: { case: string; commands: TraceCommand[] }[] }[] }).traces;
  const commands = traces.find(trace => trace.id === f.id)?.cases.find(c => c.case === f.caseId)?.commands ?? [];
  const steps: { book: string; marketId: string; side: "YES" | "NO"; label: string }[] = [];
  const seen = new Set<string>();
  commands.forEach((command, index) => {
    for (const book of [index > 0 ? command.book : undefined, command.bookAfter ?? undefined]) {
      if (!book || seen.has(book) || !command.market || !f.definition.marketIds.includes(command.market)) continue;
      seen.add(book);
      steps.push({ book, marketId: command.market, side: command.side ?? "YES", label: `${command.op}${command.trigger && command.trigger !== "NONE" ? ` · ${command.trigger}` : ""}` });
    }
  });
  return steps;
}

export function bookStepsPanel(ctx: SceneContext): HTMLElement | null {
  const { t, locale, svc } = ctx;
  const steps = bookSteps(ctx);
  if (!steps.length) return null;
  return section(t.bookSteps, h("p", { class: "pms-muted" }, t.bookStepsNote),
    h("div", { class: "pms-actions is-wrap" }, ...steps.map(step => button(`${t.applyBook} ${step.book} · ${step.label}`, () => void ctx.run("book-step",
      () => svc.setDemoOrderBook(step.marketId, step.side, getFixtureBook(step.book))), { "data-focus-key": `book-${step.book}`, "aria-label": `${t.applyBook} ${step.book} · ${marketName(locale, step.marketId)} ${sideLabel(t, step.side)}` }))),
    errorLine(ctx, "book-step"));
}

export function depthPanel(ctx: SceneContext): HTMLElement | null {
  const sel = ctx.selection;
  if (!sel) return null;
  const action = (ctx.draft["ticket.action"] as TradeAction) ?? "BUY";
  const shares = num(ctx.draft["ticket.shares"] ?? "10");
  let basis;
  try { basis = ctx.svc.getQuoteBasis(sel.marketId, sel.side, shares > 0 ? shares : undefined); } catch { return null; }
  const markers = ctx.svc.getDemoOrders().filter(o => o.request.marketId === sel.marketId && o.request.side === sel.side && (o.status === "OPEN" || o.status === "PARTIAL") && o.request.limitPrice !== null)
    .map(o => ({ price: o.request.limitPrice!, shares: o.remainingShares, action: o.request.action }));
  return OrderDepthLadderChart({ locale: ctx.locale, book: basis.book, action, shares: shares > 0 ? shares : 0, limitMarkers: markers,
    vwap: action === "BUY" ? basis.buyVwap : basis.sellVwap, reference: basis.referencePrice });
}

export function ordersPanel(ctx: SceneContext): HTMLElement {
  const { t, locale, svc } = ctx;
  const ids = new Set(ctx.fixture?.definition.marketIds ?? []);
  const orders = svc.getDemoOrders().filter(o => !ids.size || ids.has(o.request.marketId));
  const tab = ctx.draft["orders.tab"] ?? "orders";
  const list = tab === "orders"
    ? (orders.length ? h("ul", { class: "pms-list" }, ...orders.slice().reverse().map(o => h("li", {},
      h("div", {}, h("strong", {}, `${o.request.type} ${o.request.action === "BUY" ? t.buy : t.sell} ${marketName(locale, o.request.marketId)} ${sideLabel(t, o.request.side)}`),
        h("span", { class: `pms-tag is-${o.status.toLowerCase()}` }, t.orderStatus[o.status] ?? o.status)),
      h("small", {}, `${formatShares(locale, o.filledShares)}/${formatShares(locale, o.filledShares + o.remainingShares)} @ ${formatPrice(locale, o.request.limitPrice)} · ${t.reserved} ${formatMoney(locale, o.reservedAmount)}${o.reason ? ` · ${t.reason[o.reason] ?? o.reason}` : ""}`),
      o.status === "OPEN" || o.status === "PARTIAL" ? button(t.cancelOrder, () => void ctx.run(`cancel-${o.orderId}`, () => svc.cancelDemoOrder({ orderId: o.orderId, idempotencyKey: `cancel-${o.orderId}` })), { "data-focus-key": `cancel-${o.orderId}` }) : null,
      errorLine(ctx, `cancel-${o.orderId}`)))) : h("p", { class: "pms-muted" }, t.noOrders))
    : (() => {
      const fills = orders.flatMap(o => o.fills.map(f => ({ o, f })));
      return fills.length ? h("ul", { class: "pms-list" }, ...fills.reverse().map(({ o, f }) => h("li", {},
        h("strong", {}, `${o.request.action === "BUY" ? t.buy : t.sell} ${formatShares(locale, f.shares)} @ ${formatPrice(locale, f.averagePrice)}`),
        h("small", { title: formatSharesExact(locale, f.shares) }, `${formatTime(locale, f.timestamp)} · ${t.estCost} ${formatMoney(locale, f.grossAmount)} · ${t.walletTotal} ${formatMoney(locale, f.netAmount)}`)))) : h("p", { class: "pms-muted" }, t.noFills);
    })();
  return section(`${t.orders} / ${t.fills}`,
    segmented(t.orders, [{ value: "orders", label: t.orders }, { value: "fills", label: t.fills }], tab, v => { ctx.draft["orders.tab"] = v; ctx.rerender(); }),
    list,
    h("div", { class: "pms-actions" }, button(t.tick, () => void ctx.run("tick", () => svc.advanceDemoOrders({ idempotencyKey: `tick-${Date.now()}` })), { "data-focus-key": "orders.tick" })),
    errorLine(ctx, "tick"));
}

export function autoExitPanel(ctx: SceneContext): HTMLElement {
  const { t, locale, svc } = ctx;
  const positions = svc.getPositions().filter(p => !ctx.fixture || ctx.fixture.definition.marketIds.includes(p.marketId));
  const rules = svc.getAutoExits();
  const pid = ctx.draft["auto.position"] ?? positions[0]?.positionId ?? "";
  const position = positions.find(p => p.positionId === pid) ?? null;
  const select = h("select", { "data-focus-key": "auto.position" }, ...positions.map(p => {
    const option = h("option", { value: p.positionId }, `${marketName(locale, p.marketId)} · ${sideLabel(t, p.side)} · ${formatShares(locale, p.heldShares)}`);
    option.selected = p.positionId === pid;
    return option;
  }));
  select.addEventListener("change", () => { ctx.draft["auto.position"] = select.value; ctx.rerender(); });
  // Typed values are read when the button is pressed; inputs never re-render while focused.
  const read = () => {
    const tp = num(ctx.draft["auto.tp"] ?? "");
    const sl = num(ctx.draft["auto.sl"] ?? "");
    const shares = num(ctx.draft["auto.shares"] ?? (position ? String(position.heldShares) : ""));
    return { tp, sl, shares, valid: !!position && shares > 0 && (Number.isFinite(tp) || Number.isFinite(sl)) };
  };
  return section(t.autoExit,
    positions.length ? h("div", { class: "pms-ticket-form" },
      field(t.positions, select),
      field(t.shares, input(ctx, "auto.shares", { inputmode: "decimal", value: position ? String(position.heldShares) : "" })),
      field(t.takeProfit, input(ctx, "auto.tp", { inputmode: "decimal", placeholder: "0.70" })),
      field(t.stopLoss, input(ctx, "auto.sl", { inputmode: "decimal", placeholder: "0.30" })),
      h("div", { class: "pms-actions" }, button(t.arm, () => {
        const { tp, sl, shares, valid } = read();
        if (!position || !valid) return void ctx.run("auto", () => Promise.reject(new Error(t.checkInputs)));
        void ctx.run("auto", () => svc.setAutoExit({
          positionId: position.positionId, shares, takeProfit: Number.isFinite(tp) ? tp : null, stopLoss: Number.isFinite(sl) ? sl : null, idempotencyKey: ctx.keyFor(`auto-${position.positionId}`),
        })).then(rule => { if (rule) ctx.forgetKey(`auto-${position.positionId}`); });
      }, { class: "pms-primary", "data-focus-key": "auto.arm" }))) : h("p", { class: "pms-muted" }, t.noPositions),
    errorLine(ctx, "auto"),
    rules.length ? h("ul", { class: "pms-list" }, ...rules.map(rule => h("li", {},
      h("strong", {}, `${t.autoStatus[rule.status] ?? rule.status} · TP ${formatPrice(locale, rule.takeProfit)} · SL ${formatPrice(locale, rule.stopLoss)}`),
      h("small", {}, `${t.shares} ${formatShares(locale, rule.remainingShares)}/${formatShares(locale, rule.shares)}${rule.trigger ? ` · ${rule.trigger}` : ""}`),
      rule.status === "ARMED" || rule.status === "PARTIAL" ? button(t.cancelOrder, () => void ctx.run(`auto-cancel-${rule.ruleId}`, () => svc.cancelAutoExit({ ruleId: rule.ruleId, idempotencyKey: `auto-cancel-${rule.ruleId}` }))) : null))) : h("p", { class: "pms-muted" }, t.noAuto),
    h("div", { class: "pms-actions" }, button(t.checkAuto, () => void ctx.run("auto-check", () => svc.advanceAutoExits({ idempotencyKey: `auto-check-${Date.now()}` })), { "data-focus-key": "auto.check" })),
    errorLine(ctx, "auto-check"));
}

export function whalePanel(ctx: SceneContext): HTMLElement {
  const { t, locale, svc } = ctx;
  const ids = ctx.fixture?.definition.marketIds ?? [];
  const event = ctx.fixture ? svc.listEvents().find(e => e.slug === `${ctx.fixture!.id}-${ctx.fixture!.caseId}`) : null;
  const trades = event ? svc.getEvent(event.slug).recentWhaleTrades.filter(w => w.side === "BUY" && ids.includes(w.marketId)) : [];
  const sweep = ctx.selection ? button(`${t.whale} +100`, () => void ctx.run("whale-sweep", () => svc.simulateFixtureWhaleSweep({ marketId: ctx.selection!.marketId, side: ctx.selection!.side, shares: 100, idempotencyKey: `sweep-${Date.now()}` })), { "data-focus-key": "whale.sweep" }) : null;
  return section(t.whale, h("p", { class: "pms-muted" }, t.followNote),
    trades.length ? h("ul", { class: "pms-list" }, ...trades.map(w => h("li", {},
      h("strong", {}, `${marketName(locale, w.marketId)} · ${sideLabel(t, w.outcome)} · ${formatMoney(locale, w.amountUsd)}`),
      h("small", {}, `${formatTime(locale, w.timestamp)} @ ${formatPrice(locale, w.price)}`),
      button(t.follow, () => void follow(w.tradeId), { "data-focus-key": `follow-${w.tradeId}` }), errorLine(ctx, `follow-${w.tradeId}`)))) : h("p", { class: "pms-muted" }, t.noFills),
    h("div", { class: "pms-actions" }, sweep), errorLine(ctx, "whale-sweep"));

  async function follow(tradeId: string) {
    const selection = svc.prepareWhaleQuickSelection(tradeId);
    ctx.select({ marketId: selection.marketId, side: selection.side });
    ctx.draft["ticket.limit"] = String(selection.limitPrice);
    ctx.draft["ticket.type"] = "FOK";
    ctx.draft["ticket.action"] = "BUY";
    const shares = num(ctx.draft["ticket.shares"] ?? "10");
    const ok = await ctx.confirm({ title: t.follow, body: `${marketName(locale, selection.marketId)} · ${sideLabel(t, selection.side)} · FOK ${formatShares(locale, shares)} @ ${formatPrice(locale, selection.limitPrice)}` });
    if (!ok) return;
    const order = await ctx.run(`follow-${tradeId}`, () => svc.submitWhaleFollow({ selection, shares, idempotencyKey: ctx.keyFor(`follow-${tradeId}`) }));
    if (order) { ctx.forgetKey(`follow-${tradeId}`); ctx.draft["ticket.result"] = JSON.stringify(order); ctx.rerender(); }
  }
}
