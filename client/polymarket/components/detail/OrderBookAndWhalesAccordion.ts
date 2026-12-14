import { OUTCOMES, type Event, type NormalizedOrderBook, type Outcome, type PriceLevel } from "../../types/index.js";
import { markData, node, setTime, type DetailComponent, type DetailSelection } from "./dom.js";
import { detailLanguage, type DetailLanguage, type DetailLocaleProps } from "./locale.js";

export interface OrderBookAndWhalesAccordionProps extends DetailLocaleProps {
  event: Event;
  selection?: DetailSelection | null;
}

function levelTable() {
  const table = node("table", "pm-detail-levels");
  const caption = table.createCaption();
  const header = table.createTHead().insertRow();
  const price = node("th");
  const shares = node("th");
  price.scope = shares.scope = "col";
  header.append(price, shares);
  table.createTBody();
  return { table, caption, price, shares };
}

function renderLevels(
  table: HTMLTableElement, levels: PriceLevel[], scale: number, { text, format }: DetailLanguage,
): void {
  const body = table.tBodies[0]!;
  const rows = levels.slice(0, 5).map(level => {
    const row = node("tr");
    row.style.setProperty("--pm-detail-depth", String(level.size / scale * 100) + "%");
    row.append(node("td", "", format.price.format(level.price)), node("td", "", format.quantity.format(level.size)));
    return row;
  });
  if (!rows.length) {
    const row = node("tr");
    const empty = node("td", "pm-detail-empty", text.noLevels);
    empty.colSpan = 2;
    row.append(empty);
    rows.push(row);
  }
  body.replaceChildren(...rows);
}

function bookView(side: Outcome) {
  const element = node("section", "pm-detail-book");
  const title = node("h3");
  const bids = levelTable();
  const asks = levelTable();
  const levels = node("div", "pm-detail-book-levels");
  levels.append(bids.table, asks.table);
  element.append(title, levels);
  let priorBook: NormalizedOrderBook | undefined;
  let priorVersion: number | undefined;
  let priorMarketId: string | undefined;
  let priorSlug: string | undefined;
  let priorLocale: DetailLanguage["locale"] | undefined;

  function update(
    event: Event, marketId: string, version: number, book: NormalizedOrderBook, selected: boolean, language: DetailLanguage,
  ): void {
    markData(element, event, side === "YES" ? "markets.orderBookYes" : "markets.orderBookNo", marketId, side, true);
    element.toggleAttribute("data-selected", selected);
    if (priorLocale !== language.locale) {
      title.textContent = language.text.side[side];
      bids.caption.textContent = language.text.bids;
      asks.caption.textContent = language.text.asks;
      for (const table of [bids, asks]) {
        table.price.textContent = language.text.price;
        table.shares.textContent = language.text.quantity;
      }
    }
    if (priorBook === book && priorVersion === version && priorMarketId === marketId &&
        priorSlug === event.slug && priorLocale === language.locale) return;
    const scale = Math.max(1, ...book.bids.slice(0, 5).map(level => level.size), ...book.asks.slice(0, 5).map(level => level.size));
    renderLevels(bids.table, book.bids, scale, language);
    renderLevels(asks.table, book.asks, scale, language);
    priorBook = book;
    priorVersion = version;
    priorMarketId = marketId;
    priorSlug = event.slug;
    priorLocale = language.locale;
  }

  return { element, update };
}

export function OrderBookAndWhalesAccordion(
  initial: OrderBookAndWhalesAccordionProps,
): DetailComponent<OrderBookAndWhalesAccordionProps> {
  const element = node("section", "pm-detail pm-detail-accordions");
  const depth = node("details", "pm-detail-card");
  const depthToggle = node("summary");
  const marketLabel = node("p", "pm-detail-depth-market");
  const bookList = node("div", "pm-detail-books");
  const noMarket = node("p", "pm-detail-empty");
  const books = { YES: bookView("YES"), NO: bookView("NO") };
  bookList.append(...OUTCOMES.map(side => books[side].element));
  depth.append(depthToggle, marketLabel, bookList, noMarket);

  const whales = node("details", "pm-detail-card");
  const whaleToggle = node("summary");
  const tradeList = node("ul", "pm-detail-trades");
  const noTrades = node("p", "pm-detail-empty");
  whales.append(whaleToggle, tradeList, noTrades);
  element.append(depth, whales);
  let tradeEvent: Event | undefined;
  let tradeLocale: DetailLanguage["locale"] | undefined;

  function update({ event, selection, locale }: OrderBookAndWhalesAccordionProps): void {
    const language = detailLanguage(element, locale);
    const { text, copy, format } = language;
    depthToggle.textContent = text.depth;
    whaleToggle.textContent = text.whales;
    noMarket.textContent = text.noBook;
    noTrades.textContent = text.noWhales;
    const market = event.markets.find(item => item.marketId === selection?.marketId) ?? event.markets[0];
    markData(depth, event, "markets", market?.marketId, undefined, true);
    markData(depthToggle, event, "markets", market?.marketId, undefined, true);
    markData(whales, event, "recentWhaleTrades", undefined, undefined, true);
    markData(whaleToggle, event, "recentWhaleTrades", undefined, undefined, true);
    noMarket.hidden = Boolean(market);
    bookList.hidden = !market;
    marketLabel.hidden = !market;
    if (market) {
      marketLabel.textContent = copy.marketLabel(market.marketId, market.label);
      for (const side of OUTCOMES) {
        const book = side === "YES" ? market.orderBookYes : market.orderBookNo;
        books[side].update(event, market.marketId, market.bookVersion, book,
          market.marketId === selection?.marketId && selection.side === side, language);
      }
    }

    if (tradeEvent?.slug === event.slug && tradeEvent.recentWhaleTrades === event.recentWhaleTrades &&
        tradeLocale === language.locale) return;
    noTrades.hidden = event.recentWhaleTrades.length > 0;
    const sorted = [...event.recentWhaleTrades].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
    tradeList.replaceChildren(...sorted.map(trade => {
      const item = node("li", "pm-detail-trade");
      const time = node("time");
      setTime(time, trade.timestamp, format.time);
      markData(item, event, "recentWhaleTrades", trade.marketId, trade.outcome, true);
      item.dataset.tradeId = trade.tradeId;
      item.append(
        node("strong", "", copy.marketLabel(trade.marketId, trade.marketLabel) + " · " + text.side[trade.outcome]),
        node("span", "", text.trade[trade.side] + " · " + format.price.format(trade.price)),
        node("span", "", format.usd.format(trade.amountUsd)),
        time,
      );
      return item;
    }));
    tradeEvent = event;
    tradeLocale = language.locale;
  }

  update(initial);
  return { element, update };
}

