import { comboVoidRule } from "./combo.js";
import { formatMoney, formatPrice, formatShares, formatSharesExact, formatSignedMoney, formatTime } from "../../i18n/format.js";
import { marketName } from "../../i18n/scenes.js";
import type { MarketResolution, PositionEquivalencePreview, UserPosition } from "../../types/index.js";
import { sideLabel, type SceneContext } from "./context.js";
import { button, dl, errorLine, field, h, input, section } from "./ui.js";

function previewTable(ctx: SceneContext, preview: PositionEquivalencePreview): HTMLElement {
  const { t, locale } = ctx;
  return h("table", { class: "pms-table" },
    h("caption", {}, `${t.preview} · ${t.fee} ${formatMoney(locale, preview.feeAmount)}`),
    h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t.winner), h("th", { scope: "col" }, t.before), h("th", { scope: "col" }, t.after), h("th", { scope: "col" }, `${t.pnl} ${t.before}`), h("th", { scope: "col" }, `${t.pnl} ${t.after}`))),
    h("tbody", {}, ...preview.rows.map(row => h("tr", {},
      h("th", { scope: "row" }, marketName(locale, row.winningMarketId)),
      h("td", {}, formatMoney(locale, row.beforePayout)), h("td", {}, formatMoney(locale, row.afterPayout)),
      h("td", {}, formatSignedMoney(locale, row.beforePnl)), h("td", {}, formatSignedMoney(locale, row.afterPnl))))));
}

function statusTag(ctx: SceneContext, marketId: string): HTMLElement {
  const { t } = ctx;
  const lc = ctx.svc.getMarketLifecycle(marketId);
  const text = lc.status === "RESOLVED" && lc.resolution ? `${t.status.RESOLVED} · ${t.resolution[lc.resolution]}`
    : lc.status === "PROPOSED" && lc.resolution ? `${t.status.PROPOSED} · ${t.resolution[lc.resolution]}` : t.status[lc.status] ?? lc.status;
  return h("span", { class: `pms-tag is-${lc.status.toLowerCase()}` }, text);
}

export function positionsPanel(ctx: SceneContext, options: { full: boolean }): HTMLElement {
  const { t, svc } = ctx;
  const scope = ctx.fixture?.definition.marketIds;
  const positions = svc.getPositions().filter(p => !scope || scope.includes(p.marketId));
  const frozen = new Map(svc.getDemoReservations().reservedShares.map(r => [r.positionId, r.shares]));
  const relation = positions[0] ? safe(() => svc.getSettlementRelation(positions[0]!.marketId)) : null;
  const rows = positions.map(position => positionRow(ctx, position, frozen.get(position.positionId) ?? 0, !!relation?.negRisk.qualified));
  return section(t.positions, rows.length ? h("ul", { class: "pms-positions" }, ...rows) : h("p", { class: "pms-muted" }, t.noPositions),
    options.full ? receiptsPanel(ctx) : null);
}

function safe<T>(task: () => T): T | null {
  try { return task(); } catch { return null; }
}

function positionRow(ctx: SceneContext, p: UserPosition, frozenShares: number, negRisk: boolean): HTMLElement {
  const { t, locale, svc } = ctx;
  const lc = svc.getMarketLifecycle(p.marketId);
  const key = `pos-${p.positionId}`;
  const value = p.cashOutQuote.cashOutAmount;
  const pair = p.side === "YES" ? svc.getPositions().find(o => o.marketId === p.marketId && o.side === "NO") : null;
  const actions: HTMLElement[] = [];
  if (lc.status === "OPEN") {
    actions.push(field(t.shares, input(ctx, `${key}.sell`, { inputmode: "decimal", placeholder: formatShares(locale, p.heldShares / 2) })),
      button(t.sellPart, () => {
        const sellShares = Number(ctx.draft[`${key}.sell`] ?? "");
        if (!(sellShares > 0 && sellShares <= p.heldShares)) return void ctx.run(key, () => Promise.reject(new Error(t.checkInputs)));
        void sell({ kind: "SHARES", value: sellShares });
      }, { "data-focus-key": `${key}.sellPart` }),
      button(t.sellAll, () => void sell({ kind: "ALL" }), { disabled: !p.canCashOut, "data-focus-key": `${key}.sellAll` }));
    if (pair) actions.push(button(t.merge, () => {
      // The row's share field sets the merge size too; empty merges the whole matched pair.
      const max = Math.min(p.heldShares, pair.heldShares);
      const typed = (ctx.draft[`${key}.sell`] ?? "").trim();
      const shares = typed === "" ? max : Number(typed);
      if (!(shares > 0 && shares <= max)) return void ctx.run(key, () => Promise.reject(new Error(t.checkInputs)));
      void merge(pair.positionId, shares);
    }, { "data-focus-key": `${key}.merge` }));
    if (negRisk && p.side === "NO") actions.push(button(t.convert, () => void convert(), { "data-focus-key": `${key}.convert` }));
  }
  if (lc.status === "RESOLVED") actions.push(button(t.claim, () => void claim(), { class: "pms-primary", "data-focus-key": `${key}.claim` }));
  return h("li", {},
    h("div", { class: "pms-pos-head" }, h("strong", {}, `${marketName(locale, p.marketId, p.marketLabel)} · ${sideLabel(t, p.side)}`), statusTag(ctx, p.marketId)),
    dl([
      [t.heldShares, formatShares(locale, p.heldShares), formatSharesExact(locale, p.heldShares)],
      [t.frozenShares, formatShares(locale, frozenShares)],
      [t.cost, formatMoney(locale, p.costBasis)],
      [t.value, formatMoney(locale, value)],
      [t.unrealized, formatSignedMoney(locale, value - p.costBasis)],
    ]),
    h("div", { class: "pms-actions is-wrap" }, ...actions), errorLine(ctx, key));

  async function sell(inputValue: { kind: "SHARES"; value: number } | { kind: "ALL" }) {
    const quote = safe(() => svc.quoteTrade({ action: "SELL", positionId: p.positionId, input: inputValue }));
    if (!quote) return void ctx.run(key, () => Promise.reject(new Error(t.error)));
    const ok = await ctx.confirm({ title: inputValue.kind === "ALL" ? t.sellAll : t.sellPart, body: dl([
      [t.shares, formatShares(locale, quote.shares), formatSharesExact(locale, quote.shares)], [t.estFill, formatPrice(locale, quote.averagePrice)],
      [t.estCost, formatMoney(locale, quote.grossAmount)], [t.fee, formatMoney(locale, quote.feeAmount)], [t.value, formatMoney(locale, quote.netAmount)],
    ]) });
    if (!ok) return;
    const receipt = await ctx.run(key, () => svc.executeTrade({ quoteId: quote.quoteId, idempotencyKey: ctx.keyFor(`${key}-sell-${quote.quoteId}`) }));
    if (receipt) {
      delete ctx.draft[`${key}.sell`];
      ctx.remember({ kind: "SELL", at: receipt.timestamp, text: `${marketName(locale, p.marketId)} ${formatShares(locale, quote.shares)} → ${formatMoney(locale, quote.netAmount)} · ${t.realized} ${formatSignedMoney(locale, receipt.realizedPnl)}` });
    }
  }
  async function merge(noPositionId: string, shares: number) {
    const preview = safe(() => svc.previewPositionOperation({ kind: "MERGE", yesPositionId: p.positionId, noPositionId, shares }));
    if (!(await ctx.confirm({ title: t.merge, body: h("div", {}, h("p", {}, t.mergeHelp), preview ? previewTable(ctx, preview) : "") }))) return;
    const receipt = await ctx.run(key, () => svc.mergePositions({ yesPositionId: p.positionId, noPositionId, shares, idempotencyKey: ctx.keyFor(`${key}-merge`) }));
    if (receipt) { ctx.forgetKey(`${key}-merge`); ctx.remember({ kind: "MERGE", at: receipt.timestamp, text: `${formatShares(locale, shares)} → +${formatMoney(locale, receipt.creditedAmount)}` }); }
  }
  async function convert() {
    const preview = safe(() => svc.previewPositionOperation({ kind: "CONVERT", positionId: p.positionId, shares: p.heldShares }));
    if (!(await ctx.confirm({ title: t.convert, body: h("div", {}, h("p", {}, t.convertHelp), preview ? previewTable(ctx, preview) : h("p", { class: "pms-error" }, t.error)) }))) return;
    const receipt = await ctx.run(key, () => svc.convertNegativeRisk({ positionId: p.positionId, shares: p.heldShares, idempotencyKey: ctx.keyFor(`${key}-convert`) }));
    if (receipt) { ctx.forgetKey(`${key}-convert`); ctx.remember({ kind: "CONVERT", at: receipt.timestamp, text: `${marketName(locale, p.marketId)} ${formatShares(locale, p.heldShares)} · +${formatMoney(locale, receipt.creditedAmount)}` }); }
  }
  async function claim() {
    // A stable key per position: a second click replays the first receipt instead of paying twice.
    const receipt = await ctx.run(key, () => svc.claimPosition({ positionId: p.positionId, idempotencyKey: `claim-${p.positionId}` }));
    if (receipt) ctx.remember({ kind: "CLAIM", at: receipt.timestamp, text: `${marketName(locale, p.marketId)} · +${formatMoney(locale, receipt.creditedAmount)} · ${t.realized} ${formatSignedMoney(locale, receipt.realizedPnl)}` });
  }
}

export function splitControl(ctx: SceneContext, marketId: string): HTMLElement {
  const { t, locale, svc } = ctx;
  const key = `split-${marketId}`;
  return h("div", { class: "pms-inline" },
    field(`${t.split} (${t.shares})`, input(ctx, key, { inputmode: "decimal", placeholder: "10" }), t.splitHelp),
    button(t.split, () => void (async () => {
      const shares = Number(ctx.draft[key] ?? "");
      if (!(shares > 0)) return void ctx.run(key, () => Promise.reject(new Error(t.checkInputs)));
      const preview = safe(() => svc.previewPositionOperation({ kind: "SPLIT", marketId, shares }));
      if (!(await ctx.confirm({ title: `${t.split} · ${marketName(locale, marketId)}`, body: h("div", {}, h("p", {}, t.splitHelp), preview ? previewTable(ctx, preview) : "") }))) return;
      const receipt = await ctx.run(key, () => svc.splitPosition({ marketId, shares, idempotencyKey: ctx.keyFor(key) }));
      if (receipt) { ctx.forgetKey(key); ctx.remember({ kind: "SPLIT", at: receipt.timestamp, text: `${marketName(locale, marketId)} ${formatShares(locale, shares)} · −${formatMoney(locale, receipt.debitedAmount)}` }); }
    })(), { "data-focus-key": `${key}.go` }), errorLine(ctx, key));
}

function nextStatuses(status: string): ("OPEN" | "PAUSED" | "PENDING" | "DISPUTED")[] {
  if (status === "OPEN" || status === "RESTRICTED" || status === "PAUSED") return (["OPEN", "PAUSED", "PENDING"] as const).filter(s => s !== status);
  if (status === "PENDING") return ["OPEN", "PAUSED"];
  if (status === "PROPOSED") return ["DISPUTED"];
  return [];
}

export function settlementPanel(ctx: SceneContext, marketIds: string[], results?: ReadonlyMap<string, MarketResolution | null>): HTMLElement {
  const { t, locale, svc } = ctx;

  return section(t.settle, h("p", { class: "pms-muted" }, t.settleNote), h("ul", { class: "pms-list" }, ...marketIds.map(marketId => {
    const result = results?.get(marketId);
    const resolutions: MarketResolution[] = results ? (result ? [result] : []) : ["YES", "NO", "HALF", "VOID"];
    const key = `settle-${marketId}`;
    const lc = svc.getMarketLifecycle(marketId);
    const change = (status: "OPEN" | "PAUSED" | "PENDING" | "DISPUTED") => void ctx.run(key, () => svc.setMarketLifecycle({ marketId, status, idempotencyKey: `${key}-${status}-${lc.version}` }));
    const resolve = (status: "PROPOSED" | "RESOLVED", resolution: MarketResolution) => void ctx.run(key, () => svc.setMarketLifecycle({ marketId, status, resolution, idempotencyKey: `${key}-${status}-${resolution}-${lc.version}` }));
    const gate = (g: "AVAILABLE" | "DELAYED" | "SUSPENDED") => void ctx.run(key, () => svc.setDemoMarketGate({ marketId, gate: g, idempotencyKey: `${key}-gate-${g}-${lc.version}` }));
    return h("li", {},
      h("div", { class: "pms-pos-head" }, h("strong", {}, marketName(locale, marketId)), statusTag(ctx, marketId), lc.gate && lc.gate !== "AVAILABLE" ? h("span", { class: "pms-tag is-warn" }, t.gate[lc.gate]) : null),
      // Only the next steps the demo service accepts are offered (trading → pending/proposed → disputed → resolved).
      h("div", { class: "pms-actions is-wrap", role: "group", "aria-label": `${t.setStatus} · ${marketName(locale, marketId)}` },
        ...nextStatuses(lc.status).map(status => button(t.status[status] ?? status, () => change(status), { "data-focus-key": `${key}.${status}` }))),
      h("div", { class: "pms-actions is-wrap", role: "group", "aria-label": `${t.resolveAs} · ${marketName(locale, marketId)}` },
        ...(lc.status === "RESOLVED" ? [] : lc.status === "PROPOSED" && lc.resolution
          ? [button(`${t.status.RESOLVED} ${t.resolution[lc.resolution]}`, () => resolve("RESOLVED", lc.resolution!), { class: "pms-strong", "data-focus-key": `${key}.RESOLVED.${lc.resolution}` })]
          : [...resolutions.map(r => button(`${t.status.PROPOSED} ${t.resolution[r]}`, () => resolve("PROPOSED", r), { "data-focus-key": `${key}.PROPOSED.${r}` })),
            ...(lc.status === "DISPUTED" ? resolutions.map(r => button(`${t.status.RESOLVED} ${t.resolution[r]}`, () => resolve("RESOLVED", r), { class: "pms-strong", "data-focus-key": `${key}.RESOLVED.${r}` })) : [])])),
      h("div", { class: "pms-actions is-wrap", role: "group", "aria-label": t.gate.AVAILABLE },
        ...(["AVAILABLE", "DELAYED", "SUSPENDED"] as const).map(g => button(t.gate[g] ?? g, () => gate(g), { "aria-pressed": String((lc.gate ?? "AVAILABLE") === g), "data-focus-key": `${key}.gate.${g}` }))),
      errorLine(ctx, key));
  })));
}

export function receiptsPanel(ctx: SceneContext): HTMLElement {
  const { t, locale, svc } = ctx;
  let journal: ReturnType<typeof svc.getLedgerJournal> = [];
  try { journal = svc.getLedgerJournal(); } catch { journal = []; }
  return h("div", { class: "pms-receipts" },
    h("h4", {}, t.journal),
    journal.length ? h("div", { class: "pms-table-wrap", tabindex: "0", role: "region", "aria-label": t.journal }, h("table", { class: "pms-table" },
      h("thead", {}, h("tr", {}, ...[t.op, t.cashBefore, t.cashAfter, t.frozenDelta, t.sharesDelta, t.fee, t.realized].map(label => h("th", { scope: "col" }, label)))),
      h("tbody", {}, ...journal.slice(-14).reverse().map(entry => h("tr", {},
        h("th", { scope: "row" }, h("span", {}, entry.operation), h("small", {}, formatTime(locale, entry.timestamp))),
        h("td", {}, formatMoney(locale, entry.cashBefore)), h("td", {}, formatMoney(locale, entry.cashAfter)),
        h("td", {}, formatSignedMoney(locale, entry.frozenCashDelta)), h("td", { title: formatSharesExact(locale, entry.sharesDelta) }, formatShares(locale, entry.sharesDelta)),
        h("td", {}, formatMoney(locale, entry.feeAmount)), h("td", {}, formatSignedMoney(locale, entry.realizedPnl))))))) : h("p", { class: "pms-muted" }, t.noReceipts));
}

/** Wallet, the display-only gross indicator and the real conservation difference are separate rows. */
export function reconciliationBar(ctx: SceneContext): HTMLElement {
  const { t, locale, svc } = ctx;
  let r: ReturnType<typeof svc.getLedgerReconciliation> | null = null;
  try { r = svc.getLedgerReconciliation(); } catch { r = null; }
  if (!r) return h("aside", { class: "pms-recon is-blocked", role: "alert" }, t.blocked);
  const ok = r.conservationDifferenceCents === 0;
  const frozenShares = svc.getDemoReservations().reservedShares.reduce((sum, item) => sum + item.shares, 0);
  const open = ctx.draft["recon.open"] === "1";
  const toggle = button(t.recon, () => { ctx.draft["recon.open"] = open ? "0" : "1"; ctx.rerender(); }, { "aria-expanded": String(open), class: "pms-recon-toggle", "data-focus-key": "recon.toggle" });
  return h("aside", { class: `pms-recon${open ? " is-open" : ""}`, "aria-label": t.recon },
    h("div", { class: "pms-recon-main" }, toggle,
      h("span", {}, h("small", {}, t.available), h("b", {}, formatMoney(locale, r.availableCash))),
      h("span", {}, h("small", {}, t.frozen), h("b", {}, formatMoney(locale, r.frozenCash))),
      h("span", {}, h("small", {}, t.walletTotal), h("b", {}, formatMoney(locale, r.wallet))),
      h("span", { class: ok ? "is-ok" : "is-bad" }, h("small", {}, t.conservation), h("b", {}, `${(r.conservationDifferenceCents / 100).toFixed(2)} · ${ok ? t.conservationOk : t.conservationBad}`))),
    open ? h("div", { class: "pms-recon-detail" }, ctx.fixture?.definition.marketIds.includes("leg-a") ? h("p", {}, comboVoidRule(locale)) : null, dl([
      [t.openCost, formatMoney(locale, r.openCost)],
      [t.frozenShares, formatShares(locale, frozenShares)],
      [t.netRealized, formatSignedMoney(locale, r.netRealizedPnl)],
      [t.grossRealized, formatSignedMoney(locale, r.grossRealizedPnl)],
      [t.fees, formatMoney(locale, r.cumulativeFees)],
      [t.indicator, formatMoney(locale, r.grossFormulaIndicator), t.indicatorNote],
      [t.auditFrom, `${r.auditEpoch} · ${formatTime(locale, r.auditEpochStartedAt)}`],
    ]), h("p", { class: "pms-muted" }, t.indicatorNote)) : null);
}
