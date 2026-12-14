import type { PmDemoLocale } from "../types/locale.js";
import { formatOdds, formatPrice, formatProb, formatTime } from "../i18n/format.js";
import { sceneStrings } from "../i18n/scenes.js";
import { SERIES, attachScrub, chartWidth, figure, h, legend, linear, polyline, s } from "./core.js";

export interface ProbPoint { t: number; p: number }
export interface ProbSeries { id: string; label: string; points: ProbPoint[] }
export interface ChartAnchor { t: number; label: string }
export interface QuoteRow {
  marketId: string;
  label: string;
  reference: number | null;
  referenceSource: "MIDPOINT" | "LAST_TRADE" | "UNAVAILABLE";
  ask: number | null;
  bid: number | null;
  wideSpread: boolean;
  placeholder?: boolean;
  locked?: string | null;
}

const H = 220;
const PAD = { l: 40, r: 12, t: 10, b: 24 };

/** Shared probability pane. Y is always 0–100% probability; nothing else shares this axis. */
export function probabilityPane(options: {
  locale: PmDemoLocale; series: ProbSeries[]; anchors?: ChartAnchor[]; timeZone?: string; height?: number;
  domain?: [number, number]; onIndex?: (t: number | null) => void; focusTarget: HTMLElement; width?: number;
}): { svg: SVGSVGElement; readout: HTMLElement; xOf: (t: number) => number; domain: [number, number] } {
  const W = options.width ?? chartWidth();
  const height = options.height ?? H;
  const all = options.series.flatMap(item => item.points.map(point => point.t));
  const domain: [number, number] = options.domain ?? [Math.min(...all), Math.max(...all)];
  const x = linear(domain[0], domain[1], PAD.l, W - PAD.r);
  const y = linear(0, 1, height - PAD.b, PAD.t);
  const svg = s("svg", { viewBox: `0 0 ${W} ${height}`, class: "pmc-svg", role: "img", "aria-hidden": "true" });
  for (const tick of [0, 0.25, 0.5, 0.75, 1]) {
    svg.append(s("line", { x1: PAD.l, x2: W - PAD.r, y1: y(tick), y2: y(tick), class: "pmc-grid" }),
      s("text", { x: PAD.l - 6, y: y(tick) + 4, class: "pmc-axis", "text-anchor": "end", text: `${tick * 100}%` }));
  }
  for (const anchor of options.anchors ?? []) {
    if (anchor.t < domain[0] || anchor.t > domain[1]) continue;
    svg.append(s("line", { x1: x(anchor.t), x2: x(anchor.t), y1: PAD.t, y2: height - PAD.b, class: "pmc-anchor" }),
      s("circle", { cx: x(anchor.t), cy: PAD.t + 4, r: 4, class: "pmc-anchor-dot" }));
  }
  options.series.forEach((item, i) => {
    const style = SERIES[i % SERIES.length]!;
    const points = item.points.map(point => [x(point.t), y(point.p)] as [number, number]);
    if (points.length === 1) svg.append(s("circle", { cx: points[0]![0], cy: points[0]![1], r: 4, fill: style.color }));
    svg.append(s("path", { d: polyline(points), fill: "none", stroke: style.color, "stroke-width": 2, "stroke-dasharray": style.dash || null, "vector-effect": "non-scaling-stroke" }));
  });
  const cursor = s("line", { y1: PAD.t, y2: height - PAD.b, class: "pmc-cursor", visibility: "hidden" });
  svg.append(cursor);
  const readout = h("p", { class: "pmc-readout", "aria-live": "polite" });
  const times = [...new Set(all)].sort((a, b) => a - b);
  attachScrub(svg, options.focusTarget, times.length, index => {
    if (index === null) { cursor.setAttribute("visibility", "hidden"); readout.textContent = ""; options.onIndex?.(null); return; }
    const t = times[index]!;
    cursor.setAttribute("x1", String(x(t)));
    cursor.setAttribute("x2", String(x(t)));
    cursor.setAttribute("visibility", "visible");
    const values = options.series.map(item => {
      const point = [...item.points].reverse().find(p => p.t <= t) ?? item.points[0];
      return `${item.label} ${formatProb(options.locale, point?.p)} · ${formatOdds(options.locale, point?.p)}`;
    });
    const anchor = options.anchors?.find(a => Math.abs(a.t - t) <= (domain[1] - domain[0]) / 200);
    readout.textContent = `${formatTime(options.locale, t, options.timeZone)} · ${values.join(" · ")}${anchor ? ` · ${anchor.label}` : ""}`;
    options.onIndex?.(t);
  }, index => x(times[index]!), W);
  return { svg, readout, xOf: x, domain };
}

export function EventAnnotatedProbChart(options: { locale: PmDemoLocale; title: string; series: ProbSeries; anchors: ChartAnchor[]; timeZone?: string }): HTMLElement {
  const t = sceneStrings(options.locale);
  const { root, body } = figure({ title: `${t.probHistory} · ${options.title}`, className: "pmc-event" });
  const pane = probabilityPane({ locale: options.locale, series: [options.series], anchors: options.anchors, focusTarget: root, ...(options.timeZone && { timeZone: options.timeZone }) });
  body.append(pane.svg, pane.readout);
  if (options.anchors.length) {
    body.append(h("ol", { class: "pmc-anchors", "aria-label": t.anchors },
      ...options.anchors.map(anchor => h("li", {}, h("time", {}, formatTime(options.locale, anchor.t, options.timeZone)), " ", anchor.label))));
  }
  return root;
}

/** Independent related questions: one small chart per question, each on its own 0–100% scale. */
export function RelatedSmallMultiples(options: { locale: PmDemoLocale; items: { series: ProbSeries; quote: QuoteRow; onSelect?: () => void; selected?: boolean }[] }): HTMLElement {
  const t = sceneStrings(options.locale);
  const { root, body } = figure({ title: t.relatedQuestions, className: "pmc-multiples", note: t.notSummed });
  const grid = h("div", { class: "pmc-multiples-grid" });
  for (const item of options.items) {
    const cell = h("div", { class: "pmc-multiple" });
    const pane = probabilityPane({ locale: options.locale, series: [item.series], height: 120, focusTarget: cell, width: chartWidth() >= 640 ? Math.floor((chartWidth() - 12) / 2) - 20 : chartWidth() - 20 });
    const select = item.onSelect ? h("button", { type: "button", class: "pmc-pick", "aria-pressed": String(!!item.selected) }, item.selected ? t.selected : t.select) : null;
    select?.addEventListener("click", item.onSelect!);
    cell.append(h("div", { class: "pmc-multiple-head" }, h("strong", {}, item.series.label), quoteChips(options.locale, item.quote)), pane.svg, pane.readout, select ?? "");
    grid.append(cell);
  }
  body.append(grid);
  return root;
}

/** Reference vs executable prices, always visually distinct. */
export function quoteChips(locale: PmDemoLocale, quote: QuoteRow): HTMLElement {
  const t = sceneStrings(locale);
  const source = quote.referenceSource === "MIDPOINT" ? t.refMid : quote.referenceSource === "LAST_TRADE" ? t.refLast : t.refNone;
  return h("span", { class: "pmc-quote" },
    h("span", { class: "pmc-ref", title: `${t.reference} (${source})` }, `${t.reference} ${formatProb(locale, quote.reference)}`),
    h("span", { class: "pmc-ask" }, `${t.ask} ${formatPrice(locale, quote.ask)}`),
    h("span", { class: "pmc-bid" }, `${t.bid} ${formatPrice(locale, quote.bid)}`),
    quote.wideSpread ? h("span", { class: "pmc-flag" }, t.wideSpread) : null);
}

/**
 * Mutually exclusive field: ranking bars with real quotes (no normalisation) and at most four lines.
 * Rows outside the top four can be promoted onto the chart from the ranking.
 */
export function NegRiskLeaderboardAndTopLines(options: {
  locale: PmDemoLocale; rows: QuoteRow[]; history: ProbSeries[]; other: string | null; shown: string[];
  onToggleLine: (marketId: string) => void; onSelect: (marketId: string) => void; selected: string | null;
}): HTMLElement {
  const t = sceneStrings(options.locale);
  const { root, body } = figure({ title: t.leaderboard, className: "pmc-ranked", note: t.otherCoverage });
  const ranked = [...options.rows].sort((a, b) => (b.reference ?? -1) - (a.reference ?? -1));
  const list = h("ol", { class: "pmc-rank" });
  for (const row of ranked) {
    const shown = options.shown.includes(row.marketId);
    const hasLine = options.history.some(item => item.id === row.marketId);
    const width = Math.max(0, Math.min(1, row.reference ?? 0)) * 100;
    const pick = h("button", { type: "button", class: "pmc-pick", "aria-pressed": String(options.selected === row.marketId), disabled: row.placeholder || !!row.locked },
      options.selected === row.marketId ? t.selected : t.select);
    pick.addEventListener("click", () => options.onSelect(row.marketId));
    const line = hasLine ? h("button", { type: "button", class: "pmc-line-toggle", "aria-pressed": String(shown), disabled: !shown && options.shown.length >= 4 }, shown ? t.lineShown : t.showLine) : null;
    line?.addEventListener("click", () => options.onToggleLine(row.marketId));
    list.append(h("li", { class: row.marketId === options.other ? "is-other" : row.placeholder ? "is-placeholder" : "" },
      h("div", { class: "pmc-rank-head" }, h("strong", {}, row.label), row.placeholder ? h("span", { class: "pmc-flag" }, t.placeholder) : null),
      h("div", { class: "pmc-bar", "aria-hidden": "true" }, h("span", { style: `inline-size:${width}%` })),
      quoteChips(options.locale, row),
      h("div", { class: "pmc-rank-actions" }, line ?? "", pick)));
  }
  body.append(list);
  const lines = options.history.filter(item => options.shown.includes(item.id)).slice(0, 4);
  if (lines.length) {
    const box = h("div", { class: "pmc-lines" });
    const pane = probabilityPane({ locale: options.locale, series: lines, focusTarget: box });
    box.append(h("p", { class: "pmc-subtitle" }, t.topLines), pane.svg, legend(lines.map((line, i) => ({ label: line.label, color: SERIES[i]!.color, dash: SERIES[i]!.dash }))), pane.readout);
    body.append(box);
  }
  return root;
}
