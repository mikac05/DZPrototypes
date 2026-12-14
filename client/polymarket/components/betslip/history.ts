import { getPmDisplayCopy } from "../../mocks/locale.js";
import type { TradeAction, TradeReceipt } from "../../types/index.js";
import type { PmLocale } from "../../types/locale.js";
import { applyCopy, copy } from "./copy.js";
import { betSlipFormat, required } from "./shared.js";

export function tradeHistory(host: HTMLElement, onBrowse?: (trigger: HTMLElement) => void) {
  host.innerHTML = `
    <label class="pm-bs-filter"><span data-copy="historyFilter"></span>
      <select>
        <option value="ALL" data-copy="all"></option>
        <option value="BUY" data-copy="buy"></option>
        <option value="SELL" data-copy="sell"></option>
      </select>
    </label>
    <div class="pm-bs-history-empty" hidden>
      <p role="status" class="pm-bs-note"></p>
      <button type="button" class="pm-bs-secondary" data-copy="browse"></button>
    </div>
    <ol class="pm-bs-position-list"></ol>`;
  const filter = required<HTMLSelectElement>(host, "select");
  const list = required<HTMLOListElement>(host, "ol");
  const empty = required<HTMLElement>(host, ".pm-bs-history-empty");
  const status = required<HTMLElement>(empty, "p");
  const browse = required<HTMLButtonElement>(empty, "button");
  let items: readonly TradeReceipt[] = [];
  let locale: PmLocale = "zh-CN";
  let revision = "";

  browse.addEventListener("click", () => onBrowse?.(browse));
  filter.addEventListener("change", render);

  function render(): void {
    const selected = filter.value as TradeAction | "ALL";
    const visible = selected === "ALL" ? items : items.filter(item => item.quote.action === selected);
    const next = JSON.stringify([locale, selected, items]);
    if (next === revision) return;
    revision = next;
    applyCopy(host, locale);
    const { money, number, exact } = betSlipFormat(locale);
    const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
    const display = getPmDisplayCopy(locale);
    const rows = [...visible].sort((a, b) => b.wallet.sequence - a.wallet.sequence).map(receipt => {
      const { quote, wallet } = receipt;
      const currency = wallet.currencySymbol;
      const selling = quote.action === "SELL";
      const action = copy(locale, selling ? receipt.position ? "partialSell" : "fullSell" : "buy");
      const side = copy(locale, quote.side === "YES" ? "yes" : "no");
      const market = display.marketLabel(quote.marketId, receipt.position?.marketLabel ?? quote.marketId);
      const event = display.eventTitle(quote.eventSlug, market);
      const row = document.createElement("li");
      row.className = "pm-bs-position pm-bs-record";
      const title = document.createElement("strong");
      title.textContent = [event, ...(event === market ? [] : [market])].join(" · ");
      const time = document.createElement("time");
      time.dateTime = receipt.timestamp;
      time.textContent = date.format(new Date(receipt.timestamp));
      const line = document.createElement("div");
      line.className = "pm-bs-record-line";
      const detail = document.createElement("span");
      detail.textContent = [action, side, `${copy(locale, "shares")} ${exact(quote.shares)}`, `@ ${number(quote.averagePrice)}`].join(" · ");
      const amount = document.createElement("strong");
      amount.dataset.direction = selling ? "up" : "down";
      amount.textContent = money(selling ? quote.netAmount : -quote.netAmount, currency, true);
      const balance = document.createElement("p");
      balance.className = "pm-bs-note";
      balance.textContent = `${copy(locale, "postBalance")} ${money(wallet.balance, currency)}`;
      line.append(detail, amount);
      row.append(title, time, line, balance);
      Object.assign(row.dataset, { transactionId: receipt.transactionId, marketId: quote.marketId, side: quote.side });
      return row;
    });
    list.replaceChildren(...rows);
    if (!rows.length) status.textContent = copy(locale, items.length > 0 ? "noFilteredHistory" : "noHistory");
    empty.hidden = rows.length > 0;
    browse.hidden = items.length > 0 || !onBrowse;
  }

  return {
    update(next: readonly TradeReceipt[], language: PmLocale) {
      items = next;
      locale = language;
      render();
    },
  };
}
