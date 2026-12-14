import type { NormalizedOrderBook } from "../types/index.js";
import type { PmDemoLocale } from "../types/locale.js";
import { formatPrice, formatShares } from "../i18n/format.js";
import { sceneStrings } from "../i18n/scenes.js";
import { chartWidth, figure, h, legend, linear, s } from "./core.js";

/**
 * Bid/ask depth ladder. Cumulative shares on X, price on Y. The VWAP mask shades the ask (buy) or bid
 * (sell) levels an order of `shares` would consume. Open limit orders appear as markers.
 */
export function OrderDepthLadderChart(options: {
  locale: PmDemoLocale; book: NormalizedOrderBook; action: "BUY" | "SELL"; shares: number;
  limitMarkers: { price: number; shares: number; action: "BUY" | "SELL" }[]; vwap: number | null; reference: number | null;
}): HTMLElement {
  const t = sceneStrings(options.locale);
  const { root, body } = figure({ title: t.depth, className: "pmc-depth" });
  const asks = [...options.book.asks].sort((a, b) => a.price - b.price);
  const bids = [...options.book.bids].sort((a, b) => b.price - a.price);
  const cum = (levels: typeof asks) => { let total = 0; return levels.map(level => ({ ...level, from: total, to: (total += level.size) })); };
  const askCum = cum(asks);
  const bidCum = cum(bids);
  const maxShares = Math.max(1, askCum.at(-1)?.to ?? 0, bidCum.at(-1)?.to ?? 0);
  const prices = [...asks, ...bids].map(level => level.price).concat(options.limitMarkers.map(m => m.price));
  const lo = Math.max(0, Math.min(...prices, 1) - 0.02);
  const hi = Math.min(1, Math.max(...prices, 0) + 0.02);
  const W = chartWidth();
  const rowH = 22;
  const levels = [...asks].reverse().length + bids.length;
  const H = Math.max(140, levels * rowH + 30);
  const x = linear(0, maxShares, 64, W - 12);
  const y = linear(lo, hi, H - 20, 10);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "pmc-svg", "aria-hidden": "true" });
  const consumed = options.action === "BUY" ? askCum : bidCum;
  for (const level of askCum) {
    svg.append(s("rect", { x: x(0), y: y(level.price) - 7, width: x(level.to) - x(0), height: 14, class: "pmc-ask-bar" }),
      s("text", { x: 58, y: y(level.price) + 4, "text-anchor": "end", class: "pmc-axis", text: formatPrice(options.locale, level.price) }));
  }
  for (const level of bidCum) {
    svg.append(s("rect", { x: x(0), y: y(level.price) - 7, width: x(level.to) - x(0), height: 14, class: "pmc-bid-bar" }),
      s("text", { x: 58, y: y(level.price) + 4, "text-anchor": "end", class: "pmc-axis", text: formatPrice(options.locale, level.price) }));
  }
  if (options.shares > 0) {
    for (const level of consumed) {
      if (level.from >= options.shares) break;
      const end = Math.min(level.to, options.shares);
      svg.append(s("rect", { x: x(level.from), y: y(level.price) - 9, width: Math.max(2, x(end) - x(level.from)), height: 18, class: "pmc-vwap-mask" }));
    }
    if (options.vwap !== null) svg.append(s("line", { x1: 64, x2: W - 12, y1: y(options.vwap), y2: y(options.vwap), class: "pmc-vwap-line" }));
  }
  if (options.reference !== null) svg.append(s("line", { x1: 64, x2: W - 12, y1: y(options.reference), y2: y(options.reference), class: "pmc-refline" }));
  for (const marker of options.limitMarkers) {
    svg.append(s("path", { d: `M${W - 14},${y(marker.price)} l-10,-6 v12 z`, class: marker.action === "BUY" ? "pmc-limit-buy" : "pmc-limit-sell" }));
  }
  body.append(svg, legend([
    { label: t.ask, color: "#2f8f6a", kind: "box" }, { label: t.bid, color: "#a64a5a", kind: "box" },
    { label: t.vwapMask, color: "#ffd166", kind: "box" }, { label: t.reference, color: "#9aa7b8", dash: "2 3" }, { label: t.yourOrder, color: "#5aa9ff", kind: "box" },
  ]), h("p", { class: "pmc-readout" }, options.shares > 0
    ? `${options.action === "BUY" ? t.buy : t.sell} ${formatShares(options.locale, options.shares)} · VWAP ${formatPrice(options.locale, options.vwap)}`
    : `${t.cumulative}: ${formatShares(options.locale, maxShares)}`));
  return root;
}
