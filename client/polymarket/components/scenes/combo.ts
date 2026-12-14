import { COMBO_RFQ_TTL_MS } from "../../mocks/combos.js";
import { formatMoney, formatPrice, formatShares, formatSignedMoney, formatTime } from "../../i18n/format.js";
import { marketName } from "../../i18n/scenes.js";
import type { ComboLeg, ComboQuote, Outcome } from "../../types/index.js";
import { sideLabel, type SceneContext } from "./context.js";
import { button, dl, errorLine, field, h, input, section } from "./ui.js";

interface HeldQuote { quote: ComboQuote; realStart: number; clockStart: number }
let held: HeldQuote | null = null;
let timer: number | undefined;

export function clearSceneQuote() {
  held = null;
  window.clearInterval(timer);
  timer = undefined;
}

function remaining(): number {
  if (!held) return 0;
  return Date.parse(held.quote.expiresAt) - (held.clockStart + (Date.now() - held.realStart));
}

export function comboPanel(ctx: SceneContext): HTMLElement {
  const { t, locale, svc } = ctx;
  if (timer !== undefined) { window.clearInterval(timer); timer = undefined; }
  const markets = ctx.fixture?.definition.marketIds ?? [];
  if (!markets.length) return section(t.comboLegs, h("p", { class: "pms-muted" }, t.needFixture));
  const legs: ComboLeg[] = markets.flatMap(marketId => {
    const side = ctx.draft[`combo.leg.${marketId}`];
    return side === "YES" || side === "NO" ? [{ marketId, side: side as Outcome }] : [];
  });
  const picker = h("ul", { class: "pms-legs" }, ...markets.map(marketId => {
    const current = ctx.draft[`combo.leg.${marketId}`] ?? "";
    const set = (value: string) => { ctx.draft[`combo.leg.${marketId}`] = current === value ? "" : value; held = null; ctx.rerender(); };
    return h("li", {}, h("strong", {}, marketName(locale, marketId)),
      h("div", { class: "pms-seg", role: "group", "aria-label": marketName(locale, marketId) },
        button(t.yes, () => set("YES"), { "aria-pressed": String(current === "YES"), "data-focus-key": `combo.${marketId}.YES` }),
        button(t.no, () => set("NO"), { "aria-pressed": String(current === "NO"), "data-focus-key": `combo.${marketId}.NO` })));
  }));
  const request = button(t.requestQuote, () => {
    const shares = Number(ctx.draft["combo.shares"] ?? "10");
    if (!(shares > 0)) { held = null; void ctx.run("combo", () => Promise.reject(new Error(t.checkInputs))); return; }
    try {
      const quote = svc.quoteCombo({ action: "BUY", legs, shares });
      held = { quote, realStart: Date.now(), clockStart: ctx.fixture?.nowMs ?? Date.now() };
    } catch (error) {
      held = null;
      void ctx.run("combo", () => Promise.reject(error));
    }
    ctx.rerender();
  }, { class: "pms-primary", disabled: legs.length < 2, "data-focus-key": "combo.request" });

  const quoteBox = held && held.quote.action === "BUY" ? quoteView(ctx, held, "combo") : h("p", { class: "pms-muted", role: "status" }, t.noQuote);
  const times = ctx.fixture?.id === "rfq-sell" ? (locale === "en" ? "Scripted entry 0.18 at 20s. Exit offer 0.22 from 40s." : locale === "zh-CN" ? "案例第 20 秒买价 0.18，第 40 秒起卖价 0.22。" : "案例 20 秒買價 0.18，40 秒起賣價 0.22。") : "";
  return section(t.comboLegs, h("p", { class: "pms-muted" }, comboVoidRule(locale), " ", times), picker,
    field(t.shares, input(ctx, "combo.shares", { inputmode: "decimal", value: "10" }, () => { held = null; })),
    h("div", { class: "pms-actions" }, request), errorLine(ctx, "combo"), quoteBox, combosList(ctx));
}

function quoteView(ctx: SceneContext, q: HeldQuote, errorKey: string): HTMLElement {
  const { t, locale, svc } = ctx;
  const quote = q.quote;
  const left = remaining();
  const expired = left <= 0 || quote.errorCode === "QUOTE_EXPIRED";
  const usable = quote.executable && !expired;
  const bar = h("span", { style: `inline-size:${Math.max(0, Math.min(1, left / COMBO_RFQ_TTL_MS)) * 100}%` });
  const label = h("span", { class: "pms-countdown-text", "aria-live": "off" }, expired ? t.quoteExpired : `${t.quoteValid} ${Math.ceil(left / 1000)}s`);
  const accept = button(t.accept, () => void (async () => {
    if (remaining() <= 0) { ctx.rerender(); return; }
    accept.disabled = true;
    const receipt = await ctx.run(errorKey, () => svc.executeCombo({ quoteId: quote.quoteId, idempotencyKey: ctx.keyFor(`combo-${quote.quoteId}`) }));
    if (receipt) {
      ctx.forgetKey(`combo-${quote.quoteId}`);
      held = null;
      ctx.remember({ kind: `COMBO ${receipt.type}`, at: receipt.timestamp, text: `${formatShares(locale, quote.shares)} @ ${formatPrice(locale, quote.price)} · ${formatMoney(locale, quote.netAmount)}` });
    }
  })(), { class: "pms-primary", disabled: !usable, "data-focus-key": "combo.accept" });
  if (usable) {
    timer = window.setInterval(() => {
      const now = remaining();
      bar.style.inlineSize = `${Math.max(0, Math.min(1, now / COMBO_RFQ_TTL_MS)) * 100}%`;
      label.textContent = now > 0 ? `${t.quoteValid} ${Math.ceil(now / 1000)}s` : t.quoteExpired;
      if (now <= 0) {
        window.clearInterval(timer);
        timer = undefined;
        accept.disabled = true;
        // Move the fixture clock to the stated expiry so the service also refuses the stale quote.
        if (ctx.fixture) void ctx.run(errorKey, () => ctx.svc.advanceDemoClock({ to: quote.expiresAt, idempotencyKey: `rfq-expire-${quote.quoteId}` }));
        else ctx.rerender();
      }
    }, 250);
  }
  return h("div", { class: `pms-quote-box${usable ? "" : " is-expired"}` },
    // A refused request has no offer, so it gets no countdown.
    quote.executable || expired ? h("div", { class: "pms-countdown", role: "timer", "aria-label": t.quoteValid }, h("div", { class: "pms-countdown-bar" }, bar), label) : null,
    quote.errorCode && quote.errorCode !== "QUOTE_EXPIRED" ? h("p", { class: "pms-error", role: "alert" }, t.comboError[quote.errorCode] ?? quote.errorCode) : null,
    h("ul", { class: "pms-list is-compact" }, ...quote.legBasis.map(leg => h("li", {}, `${marketName(locale, leg.marketId)} · ${sideLabel(t, leg.side)} · ${t.reference} ${formatPrice(locale, leg.referencePrice)}`))),
    quote.executable || expired ? dl([
      [t.shares, formatShares(locale, quote.shares)],
      ["RFQ", formatPrice(locale, quote.price)],
      [t.comboCost, formatMoney(locale, quote.grossAmount)],
      [t.fee, formatMoney(locale, quote.feeAmount)],
      [quote.action === "BUY" ? t.walletTotal : t.value, formatMoney(locale, quote.netAmount)],
      ...(quote.action === "BUY" ? [[t.comboPayout, formatMoney(locale, quote.shares)] as [string, string]] : []),
      [t.effectiveExpiry, `${formatTime(locale, quote.expiresAt, "UTC", true)} UTC`],
    ]) : null,
    quote.executable || expired ? h("div", { class: "pms-actions" }, accept) : null);
}

export function comboVoidRule(locale: SceneContext["locale"]): string {
  return locale === "en" ? "Demo RFQ. A void leg drops out. If all legs are void, the remaining entry cost including its fee is refunded. For 10 shares bought at 0.18, the refund is 1.84 USDT."
    : locale === "zh-TW" ? "模擬詢價。作廢腿不計入派彩；全數作廢時，退還剩餘持倉成本（含買入手續費）。以 0.18 買入 10 股，全數作廢退還 1.84 USDT。"
    : "模拟询价。作废腿不计入派彩；全部作废时，退还剩余持仓成本（含买入手续费）。以 0.18 买入 10 股，全部作废退还 1.84 USDT。";
}

function combosList(ctx: SceneContext): HTMLElement {
  const { t, locale, svc } = ctx;
  const combos = svc.getCombos();
  return h("div", { class: "pms-combos" }, h("h4", {}, t.comboPositions),
    combos.length ? h("ul", { class: "pms-positions" }, ...combos.map(combo => {
      const key = `combo-${combo.comboId}`;
      const sellHeld = held && held.quote.comboId === combo.comboId ? held : null;
      return h("li", {},
        h("ul", { class: "pms-list is-compact" }, ...combo.legs.map(leg => h("li", {}, `${marketName(locale, leg.marketId)} · ${sideLabel(t, leg.side)} · `, h("span", { class: `pms-tag is-${leg.settlement.toLowerCase()}` }, t.legState[leg.settlement] ?? leg.settlement)))),
        dl([[t.shares, formatShares(locale, combo.shares)], [t.cost, formatMoney(locale, combo.costBasis)],
          [t.claim, combo.claimableAmount === null ? "—" : formatMoney(locale, combo.claimableAmount)]]),
        h("div", { class: "pms-actions is-wrap" },
          button(t.sellCombo, () => {
            try {
              held = { quote: svc.quoteCombo({ action: "SELL", comboId: combo.comboId, shares: combo.shares }), realStart: Date.now(), clockStart: ctx.fixture?.nowMs ?? Date.now() };
            } catch (error) { void ctx.run(key, () => Promise.reject(error)); }
            ctx.rerender();
          }, { disabled: combo.claimableAmount !== null, "data-focus-key": `${key}.sell` }),
          button(t.claim, () => void ctx.run(key, () => svc.claimCombo({ comboId: combo.comboId, idempotencyKey: `claim-${combo.comboId}` })).then(receipt => {
            if (receipt) ctx.remember({ kind: "COMBO CLAIM", at: receipt.timestamp, text: `+${formatMoney(locale, receipt.creditedAmount)} · ${t.realized} ${formatSignedMoney(locale, receipt.realizedPnl)}` });
          }), { class: "pms-primary", disabled: combo.claimableAmount === null, "data-focus-key": `${key}.claim` })),
        sellHeld ? quoteView(ctx, sellHeld, key) : null, errorLine(ctx, key));
    })) : h("p", { class: "pms-muted" }, t.noPositions));
}
