import type { ObservableSeriesSpec } from "../types/demo.js";
import type { PmDemoLocale } from "../types/locale.js";
import { formatProb, formatTime, formatValue } from "../i18n/format.js";
import { sceneStrings } from "../i18n/scenes.js";
import { chartWidth, figure, h, linear, s, stepPath, syntheticBadge } from "./core.js";
import { quoteChips, type QuoteRow } from "./probability.js";


function barList(locale: PmDemoLocale, rows: QuoteRow[], onSelect: (id: string) => void, selected: string | null, highlight?: string | null) {
  const t = sceneStrings(locale);
  return h("ol", { class: "pmc-buckets" }, ...rows.map(row => {
    const pick = h("button", { type: "button", class: "pmc-pick", "aria-pressed": String(selected === row.marketId), disabled: !!row.locked || row.placeholder }, selected === row.marketId ? t.selected : t.select);
    pick.addEventListener("click", () => onSelect(row.marketId));
    return h("li", { class: highlight === row.marketId ? "is-observed" : "" },
      h("div", { class: "pmc-rank-head" }, h("strong", {}, row.label)),
      h("div", { class: "pmc-bar", "aria-hidden": "true" }, h("span", { style: `inline-size:${Math.max(0, Math.min(1, row.reference ?? 0)) * 100}%` })),
      quoteChips(locale, row), h("div", { class: "pmc-rank-actions" }, pick));
  }));
}

/**
 * Cumulative deadlines: probability should not fall as the deadline moves later. A drop is a price
 * inversion and is flagged; it does not change settlement (both deadlines can be Yes).
 */
export function DeadlineTermStepChart(options: { locale: PmDemoLocale; rows: (QuoteRow & { deadline: string })[]; skew: boolean; onSelect: (id: string) => void; selected: string | null; timeZone: string }): HTMLElement {
  const t = sceneStrings(options.locale);
  const { root, body } = figure({ title: t.deadlineSteps, className: "pmc-deadline",
    badges: [options.skew ? h("span", { class: "pmc-flag is-warn" }, t.skew) : null], note: options.skew ? t.skewNote : null });
  const W = chartWidth();
  const rows = [...options.rows].sort((a, b) => Date.parse(a.deadline) - Date.parse(b.deadline));
  const H = 180;
  const times = rows.map(row => Date.parse(row.deadline));
  const x = linear(Math.min(...times) - 86_400_000 * 10, Math.max(...times) + 86_400_000 * 10, 40, W - 12);
  const y = linear(0, 1, H - 24, 10);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "pmc-svg", "aria-hidden": "true" });
  for (const tick of [0, 0.5, 1]) svg.append(s("line", { x1: 40, x2: W - 12, y1: y(tick), y2: y(tick), class: "pmc-grid" }), s("text", { x: 34, y: y(tick) + 4, class: "pmc-axis", "text-anchor": "end", text: `${tick * 100}%` }));
  const pts = rows.map((row, i) => [x(times[i]!), y(row.reference ?? 0)] as [number, number]);
  svg.append(s("path", { d: stepPath(pts, W - 12), class: "pmc-step" }));
  rows.forEach((row, i) => {
    const prev = rows[i - 1];
    const inverted = !!prev && (row.reference ?? 0) < (prev.reference ?? 0);
    svg.append(s("circle", { cx: pts[i]![0], cy: pts[i]![1], r: 6, class: inverted ? "pmc-dot is-warn" : "pmc-dot" }),
      s("circle", { cx: pts[i]![0], cy: y(row.ask ?? 0), r: 3, class: "pmc-ask-dot" }),
      s("text", { x: pts[i]![0], y: H - 6, class: "pmc-axis", "text-anchor": "middle", text: formatTime(options.locale, times[i]!, options.timeZone).split(" ")[0] ?? "" }));
  });
  body.append(svg, barList(options.locale, rows, options.onSelect, options.selected));
  return root;
}

/** First occurrence in a window: exclusive buckets in calendar order. */
export function FirstOccurrenceBucketChart(options: { locale: PmDemoLocale; rows: QuoteRow[]; observedId: string | null; onSelect: (id: string) => void; selected: string | null }): HTMLElement {
  const t = sceneStrings(options.locale);
  const { root, body } = figure({ title: t.firstBuckets, className: "pmc-first" });
  body.append(barList(options.locale, options.rows, options.onSelect, options.selected, options.observedId));
  return root;
}

/** Ordered buckets (bp, °C) and cumulative counts. Missing observations keep an explicit empty state. */
export function OrderedMacroBucketAndCountChart(options: {
  locale: PmDemoLocale; rows: QuoteRow[]; series: ObservableSeriesSpec | null; referenceValue: number | null;
  observedId: string | null; onSelect: (id: string) => void; selected: string | null; countMode: boolean;
}): HTMLElement {
  const t = sceneStrings(options.locale);
  const series = options.series;
  const { root, body } = figure({ title: options.countMode ? t.countSteps : t.orderedBuckets, className: "pmc-ordered",
    badges: series ? [syntheticBadge(options.locale), h("span", { class: "pmc-flag" }, series.points.length || series.status !== "AVAILABLE" ? t.obsStatus[series.status] ?? series.status : t.obsStatus.MISSING)] : [] });
  if (series) {
    if (!series.points.length) {
      body.append(h("div", { class: "pmc-empty", role: "status" }, h("strong", {}, series.status === "AVAILABLE" ? t.obsStatus.MISSING : t.obsStatus[series.status] ?? t.obsStatus.MISSING), h("span", {}, t.emptyObservable),
        h("small", {}, `${t.source}: ${series.source} · ${t.unit}: ${series.unit ?? "—"} · ${t.timeZone}: ${series.timeZone}`)));
    } else {
      const H = 150;
      const W = chartWidth();
      const pts = series.points.map(p => ({ t: Date.parse(p.at), v: p.value }));
      const values = pts.map(p => p.v).concat(options.referenceValue ?? []);
      const lo = Math.min(0, ...values);
      const hi = Math.max(...values, lo + 1);
      const x = linear(pts[0]!.t, pts.length > 1 ? pts.at(-1)!.t : pts[0]!.t + 1, 40, W - 12);
      const y = linear(lo, hi, H - 22, 12);
      const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "pmc-svg", "aria-hidden": "true" });
      svg.append(s("line", { x1: 40, x2: W - 12, y1: y(lo), y2: y(lo), class: "pmc-grid" }));
      if (options.referenceValue !== null) svg.append(s("line", { x1: 40, x2: W - 12, y1: y(options.referenceValue), y2: y(options.referenceValue), class: "pmc-refline" }));
      svg.append(s("path", { d: stepPath(pts.map(p => [x(p.t), y(p.v)]), W - 12), class: "pmc-synthetic-line" }));
      for (const p of pts) svg.append(s("circle", { cx: x(p.t), cy: y(p.v), r: 3.5, class: "pmc-synthetic-dot" }));
      body.append(svg, h("p", { class: "pmc-readout" }, pts.map(p => `${formatTime(options.locale, p.t, series.timeZone)} ${formatValue(options.locale, p.v, series.unit)}`).join(" · ")),
        h("small", { class: "pmc-source" }, `${t.source}: ${series.source} · ${t.timeZone}: ${series.timeZone}`));
    }
  }
  body.append(barList(options.locale, options.rows, options.onSelect, options.selected, options.observedId));
  return root;
}

export function probabilityText(locale: PmDemoLocale, row: QuoteRow) {
  return formatProb(locale, row.reference);
}
