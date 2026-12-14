import { tradingNotice } from "../../market-state.js";
import {
  DEFAULT_QUOTE_MODE, OUTCOMES, type DisplayQuote, type Event, type Market, type Outcome, type QuoteMode,
} from "../../types/index.js";
import { markData, node, type DetailComponent, type DetailSelection } from "./dom.js";
import { detailLanguage, type DetailLanguage, type DetailLocaleProps } from "./locale.js";

export interface OutcomeMarketRowsProps extends DetailLocaleProps {
  event: Event;
  quoteMode?: QuoteMode;
  selection?: DetailSelection | null;
  onSelect(selection: DetailSelection, trigger?: HTMLElement): void;
  /** Opens the shell's positions tab so the player can sell a holding from the slip. */
  onOpenPositions?(trigger: HTMLElement): void;
  /** Supply the parent/service clock for controlled previews. */
  nowMs?: number;
}

interface QuoteControl {
  button: HTMLButtonElement;
  value: HTMLElement;
  warning: HTMLElement;
  direction: HTMLElement;
  sideLabel: HTMLElement;
  previous: DisplayQuote | undefined;
  previousMode: QuoteMode | undefined;
  move?: { direction: "up" | "down"; metric: "oddsMove" | "probabilityMove" };
}

function quoteText(quote: DisplayQuote, mode: QuoteMode, format: DetailLanguage["format"]): string {
  const probability = quote.probPct === null ? "—" : format.probability.format(quote.probPct / 100);
  const odds = quote.decimalOdds === null ? "—" : format.odds.format(quote.decimalOdds) + "x";
  if (mode === "PROB") return probability;
  if (mode === "DECIMAL") return odds;
  return probability + " · " + odds;
}

function quoteControl(onClick: () => void): QuoteControl {
  const button = node("button", "pm-detail-quote");
  button.type = "button";
  const value = node("strong", "pm-detail-quote-value");
  const warning = node("small", "pm-detail-quote-warning");
  const direction = node("span", "pm-detail-direction");
  direction.setAttribute("aria-hidden", "true");
  const valueLine = node("span", "pm-detail-quote-line");
  valueLine.append(value, direction);
  const sideLabel = node("span", "pm-detail-side");
  button.append(sideLabel, valueLine, warning);
  button.addEventListener("click", onClick);
  return { button, value, warning, direction, sideLabel, previous: undefined, previousMode: undefined };
}

function updateQuote(
  control: QuoteControl, market: Market, side: Outcome, props: OutcomeMarketRowsProps, closed: boolean,
  label: string, language: DetailLanguage,
): void {
  const { button, value, warning, direction, sideLabel, previous } = control;
  const { text, format } = language;
  const quote = side === "YES" ? market.yesQuote : market.noQuote;
  const mode = props.quoteMode ?? DEFAULT_QUOTE_MODE;
  const selected = props.selection?.marketId === market.marketId && props.selection.side === side;
  const display = quoteText(quote, mode, format);
  const notices: string[] = [];
  if (quote.isWideSpread) notices.push(quote.referenceSource === "LAST_TRADE" ? text.spreadWithLast : text.spreadWithoutLast);
  if (quote.bestAsk === null) notices.push(text.noAsks);
  const notice = notices.join(text.separator);
  markData(button, props.event, side === "YES" ? "markets.yesQuote" : "markets.noQuote", market.marketId, side, true);
  button.setAttribute("aria-pressed", String(selected));
  button.setAttribute("aria-disabled", String(closed || quote.bestAsk === null));
  sideLabel.textContent = text.buy[side];
  if (value.textContent !== display) value.textContent = display;
  if (warning.textContent !== notice) warning.textContent = notice;
  warning.hidden = !notice;

  if (control.previousMode !== mode) {
    delete control.move;
  } else if (previous) {
    const probabilityMove = quote.probPct !== null && previous.probPct !== null ? quote.probPct - previous.probPct : 0;
    const oddsMove = quote.decimalOdds !== null && previous.decimalOdds !== null ? quote.decimalOdds - previous.decimalOdds : 0;
    const move = mode === "DECIMAL" ? oddsMove : mode === "PROB" ? probabilityMove : probabilityMove || oddsMove;
    if (move) {
      const metric = mode === "DECIMAL" || (mode === "DUAL" && !probabilityMove) ? "oddsMove" : "probabilityMove";
      control.move = { direction: move > 0 ? "up" : "down", metric };
      if (typeof matchMedia === "function" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        value.getAnimations().forEach(animation => animation.cancel());
        value.animate([{ opacity: 0.6 }, { opacity: 1 }], { duration: 180 });
      }
    } else if (quote.probPct !== previous.probPct || quote.decimalOdds !== previous.decimalOdds) {
      delete control.move;
    }
  }
  const signal = control.move;
  direction.textContent = signal ? signal.direction === "up" ? "▲" : "▼" : "";
  if (signal) direction.dataset.direction = signal.direction;
  else delete direction.dataset.direction;
  button.setAttribute("aria-label", [
    text.buy[side], label, display, signal && text[signal.metric][signal.direction], closed ? text.closed : notice,
  ].filter(Boolean).join(text.separator));
  control.previous = quote;
  control.previousMode = mode;
}

export function OutcomeMarketRows(initial: OutcomeMarketRowsProps): DetailComponent<OutcomeMarketRowsProps> {
  const element = node("section", "pm-detail pm-detail-card pm-detail-quote-panel");
  const title = node("h2");
  const list = node("ul", "pm-detail-markets");
  const empty = node("p", "pm-detail-empty");
  const closedNotice = node("p", "pm-detail-empty");
  const positions = node("button", "pm-detail-positions");
  positions.type = "button";
  element.append(title, closedNotice, list, empty, positions);
  let props = initial;
  positions.addEventListener("click", () => props.onOpenPositions?.(positions));
  let eventSlug = initial.event.slug;
  const rows = new Map<string, {
    element: HTMLLIElement;
    label: HTMLElement;
    change: HTMLElement;
    controls: Record<Outcome, QuoteControl>;
  }>();

  function update(next: OutcomeMarketRowsProps): void {
    props = next;
    const { event } = props;
    const language = detailLanguage(element, props.locale);
    const { text, copy, format } = language;
    title.textContent = text.quotes;
    closedNotice.textContent = text.closed;
    empty.textContent = text.noMarkets;
    positions.textContent = text.sellFromPositions;
    positions.hidden = !props.onOpenPositions;
    markData(element, event, "markets", undefined, undefined, true);
    if (eventSlug !== event.slug) {
      rows.clear();
      list.replaceChildren();
      eventSlug = event.slug;
    }
    const closed = (props.nowMs ?? Date.now()) >= Date.parse(event.closesAt);
    closedNotice.hidden = !closed;
    empty.hidden = event.markets.length > 0;
    const currentIds = new Set(event.markets.map(market => market.marketId));
    for (const [marketId, row] of rows) {
      if (!currentIds.has(marketId)) {
        row.element.remove();
        rows.delete(marketId);
      }
    }

    const focused = document.activeElement;
    event.markets.forEach((market, index) => {
      const marketId = market.marketId;
      let row = rows.get(marketId);
      if (!row) {
        const item = node("li", "pm-detail-market");
        const label = node("strong", "pm-detail-market-label");
        const change = node("small", "pm-detail-change");
        const name = node("div", "pm-detail-market-name");
        name.append(label, change);
        const select = (side: Outcome): void => {
          if ((props.nowMs ?? Date.now()) >= Date.parse(props.event.closesAt)) {
            update(props);
            return;
          }
          const current = rows.get(marketId)?.controls[side].button;
          if (current?.getAttribute("aria-disabled") === "false") props.onSelect({ marketId, side }, current);
        };
        const controls = { YES: quoteControl(() => select("YES")), NO: quoteControl(() => select("NO")) };
        item.append(name, controls.YES.button, controls.NO.button);
        row = { element: item, label, change, controls };
        rows.set(marketId, row);
      }
      if (list.children[index] !== row.element) list.insertBefore(row.element, list.children[index] ?? null);
      markData(row.element, event, "markets", marketId, undefined, true);
      const label = copy.marketLabel(marketId, market.label);
      const notice = tradingNotice(market, props.locale);
      row.label.textContent = notice ? label + " · " + notice : label;
      const delta = market.change24hPct;
      const arrow = delta > 0 ? "▲ " : delta < 0 ? "▼ " : "";
      row.change.textContent = arrow + text.change(format.change.format(delta));
      row.change.dataset.direction = delta > 0 ? "up" : delta < 0 ? "down" : "flat";
      for (const side of OUTCOMES) updateQuote(row.controls[side], market, side, props, closed || !!notice, label, language);
    });
    if (focused instanceof HTMLElement && list.contains(focused) && document.activeElement !== focused) {
      focused.focus({ preventScroll: true });
    }
  }

  update(initial);
  return { element, update };
}

