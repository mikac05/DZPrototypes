import { tradingNotice } from "../../market-state.js";
import { getPmDisplayCopy } from "../../mocks/locale.js";
import type { UserPosition } from "../../types/index.js";
import { normalizePmLocale, type PmLocale } from "../../types/locale.js";
import { applyCopy, copy } from "./copy.js";
import { betSlipFormat, required, setAvailable, type BetSlipSelection } from "./shared.js";

export interface PositionsState {
  positions: readonly UserPosition[];
  currencySymbol: string;
  locale?: PmLocale;
  pending?: boolean;
}

export interface PositionsOptions {
  state: PositionsState;
  onSelect: (selection: BetSlipSelection, trigger: HTMLElement) => void;
  onSell: (positionId: string, trigger: HTMLElement) => void;
}

export interface PositionsHandle {
  update(state: PositionsState): void;
  destroy(): void;
}

const rowMarkup = `
  <button type="button" class="pm-bs-market"></button>
  <small data-lot></small>
  <dl class="pm-bs-values">
    <dt data-copy="heldShares"></dt><dd data-shares></dd>
    <dt data-copy="cost"></dt><dd data-cost></dd>
    <dt data-copy="unitCost"></dt><dd data-unit-cost></dd>
    <dt data-copy="currentValue"></dt><dd data-value></dd>
    <dt data-copy="pnl"></dt><dd data-pnl></dd>
  </dl>
  <p class="pm-bs-note" data-copy="holdShallow" hidden></p>
  <button type="button" class="pm-bs-action pm-bs-secondary" data-copy="sell"></button>`;

export function MyPositionsCashOutList(host: HTMLElement, options: PositionsOptions): PositionsHandle {
  const root = document.createElement("section");
  root.className = "pm-bs-positions";
  root.innerHTML = '<p class="pm-bs-note" data-copy="noPositions" tabindex="-1"></p><p class="pm-bs-note" data-lot-rule></p><ul class="pm-bs-position-list"></ul>';
  const empty = required<HTMLElement>(root, "p");
  const list = required<HTMLUListElement>(root, "ul");
  const rows = new Map<string, HTMLLIElement>();
  let state = options.state;
  host.append(root);

  function createRow(position: UserPosition): HTMLLIElement {
    const row = document.createElement("li");
    row.className = "pm-bs-position";
    row.innerHTML = rowMarkup;
    Object.assign(row.dataset, {
      positionId: position.positionId, eventId: position.eventId, eventSlug: position.eventSlug,
      marketId: position.marketId, side: position.side,
    });
    const market = required<HTMLButtonElement>(row, ".pm-bs-market");
    const sell = required<HTMLButtonElement>(row, "[data-copy=sell]");
    market.addEventListener("click", () => {
      const { eventSlug, marketId, side } = position;
      options.onSelect({ eventSlug, marketId, side }, market);
    });
    sell.addEventListener("click", () => {
      if (!state.pending && sell.getAttribute("aria-disabled") !== "true") options.onSell(position.positionId, sell);
    });
    return row;
  }

  function update(next: PositionsState): void {
    state = next;
    const locale = normalizePmLocale(next.locale);
    if (root.lang !== locale) {
      applyCopy(root, locale);
      root.lang = locale;
    }
    const format = betSlipFormat(locale);
    const display = getPmDisplayCopy(locale);
    const rule = required<HTMLElement>(root, "[data-lot-rule]");
    rule.hidden = next.positions.length === 0;
    rule.textContent = locale === "en" ? "Each purchase keeps its own cost and fee basis." : locale === "zh-TW"
        ? "每筆買入分別記錄成本和手續費。" : "每笔买入分别记录成本和手续费。";
    const currency = next.currencySymbol;
    const active = document.activeElement;
    let lostFocus = false;
    const currentIds = new Set(next.positions.map(item => item.positionId));
    for (const [id, row] of rows) {
      if (currentIds.has(id)) continue;
      if (row.contains(active)) lostFocus = true;
      row.remove();
      rows.delete(id);
    }
    let cursor = list.firstElementChild;
    for (const position of next.positions) {
      const row = rows.get(position.positionId) ?? createRow(position);
      if (row !== cursor) list.insertBefore(row, cursor);
      cursor = row.nextElementSibling;
      rows.set(position.positionId, row);
      if (row.lang !== locale) {
        applyCopy(row, locale);
        row.lang = locale;
      }
      const market = required(row, ".pm-bs-market");
      const event = display.eventTitle(position.eventSlug, display.marketLabel(position.marketId, position.marketLabel));
      const label = display.marketLabel(position.marketId, position.marketLabel);
      const side = copy(locale, position.side === "YES" ? "yes" : "no");
      market.textContent = [event, ...(event === label ? [] : [label]), side].join(" · ");
      const lot = required(row, "[data-lot]");
      const lotLabel = locale === "en" ? "Lot" : "批次";
      lot.textContent = `${lotLabel} ${position.positionId}`;
      const cash = position.cashOutQuote;
      const hasFullValue = !cash.isLiquidityInsufficient;
      required(row, "[data-shares]").textContent = format.exact(position.heldShares);
      required(row, "[data-cost]").textContent = format.money(position.costBasis, currency);
      required(row, "[data-unit-cost]").textContent = format.number(position.heldShares > 0 ? position.costBasis / position.heldShares : null);
      required(row, "[data-value]").textContent = hasFullValue ? format.money(cash.cashOutAmount, currency) : "—";
      const pnl = required<HTMLElement>(row, "[data-pnl]");
      pnl.textContent = hasFullValue ? format.money(cash.pnlAmount, currency, true) : "—";
      pnl.dataset.direction = !hasFullValue || !cash.pnlAmount ? "flat" : cash.pnlAmount > 0 ? "up" : "down";
      required<HTMLElement>(row, ".pm-bs-note").hidden = hasFullValue;
      const sell = required<HTMLButtonElement>(row, "[data-copy=sell]");
      const notice = tradingNotice(position,locale);
      sell.textContent = notice || copy(locale,"sell");
      setAvailable(sell, !next.pending && !notice);
      row.dataset.bookVersion = String(position.bookVersion);
    }
    empty.hidden = rows.size > 0;
    if (lostFocus) (list.querySelector<HTMLElement>("button") ?? empty).focus({ preventScroll: true });
    else if (active instanceof HTMLElement && root.contains(active) && document.activeElement === document.body) active.focus();
  }

  update(state);
  return { update, destroy: () => root.remove() };
}
