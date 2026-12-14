import type { PmDemoLocale } from "../types/locale.js";
import { formatProb, formatTime, formatValue } from "../i18n/format.js";
import { sceneStrings } from "../i18n/scenes.js";
import { SERIES, attachScrub, chartWidth, extent, figure, h, legend, linear, polyline, s, syntheticBadge } from "./core.js";
import type { ProbSeries, QuoteRow } from "./probability.js";
import { quoteChips } from "./probability.js";

const L = 52;
const R = 12;

export interface UnderlyingSpec {
  points: { t: number; v: number }[];
  unit: string | null;
  timeZone: string;
  source: string;
  start: number | null;
  status: string;
  thresholds: { value: number; sample: "TOUCH" | "CUTOFF"; label: string }[];
}

/**
 * Two panes stacked on one time axis: the SYNTHETIC underlying (own unit) above and probability below.
 * There is never a second Y axis on either pane.
 */
export function StackedUnderlyingAndStrikeChart(options: {
  locale: PmDemoLocale; title: string; underlying: UnderlyingSpec; probability: ProbSeries[]; currentReference: { label: string; p: number | null }[];
  ranges?: { rows: QuoteRow[]; onSelect: (id: string) => void; selected: string | null };
}): HTMLElement {
  const t = sceneStrings(options.locale);
  const W = chartWidth();
  const u = options.underlying;
  const { root, body } = figure({ title: options.title, className: "pmc-stacked", badges: [syntheticBadge(options.locale), h("span", { class: "pmc-flag" }, u.points.length ? t.obsStatus[u.status] ?? u.status : t.obsStatus.MISSING)] });
  if (!u.points.length) {
    body.append(h("div", { class: "pmc-empty", role: "status" }, h("strong", {}, t.obsStatus.MISSING), h("span", {}, t.emptyObservable)));
  }
  const times = u.points.map(p => p.t);
  const domain: [number, number] = times.length > 1 ? [Math.min(...times), Math.max(...times)] : times.length ? [times[0]! - 3_600_000, times[0]! + 3_600_000] : [0, 1];
  const x = linear(domain[0], domain[1], L, W - R);
  // Upper pane: underlying only.
  const H1 = 150;
  const valueDomain = extent([...u.points.map(p => p.v), ...(u.start === null ? [] : [u.start]), ...u.thresholds.map(th => th.value)], 0.12);
  const y1 = linear(valueDomain[0], valueDomain[1], H1 - 16, 10);
  const top = s("svg", { viewBox: `0 0 ${W} ${H1}`, class: "pmc-svg", "aria-hidden": "true" });
  for (const tick of [valueDomain[0], (valueDomain[0] + valueDomain[1]) / 2, valueDomain[1]]) {
    top.append(s("line", { x1: L, x2: W - R, y1: y1(tick), y2: y1(tick), class: "pmc-grid" }),
      s("text", { x: L - 6, y: y1(tick) + 4, class: "pmc-axis", "text-anchor": "end", text: formatValue(options.locale, Math.round(tick * 100) / 100, u.unit) }));
  }
  if (u.start !== null) top.append(s("line", { x1: L, x2: W - R, y1: y1(u.start), y2: y1(u.start), class: "pmc-baseline" }));
  for (const th of u.thresholds) top.append(s("line", { x1: L, x2: W - R, y1: y1(th.value), y2: y1(th.value), class: th.sample === "TOUCH" ? "pmc-touch" : "pmc-close" }));
  top.append(s("path", { d: polyline(u.points.map(p => [x(p.t), y1(p.v)])), class: "pmc-synthetic-line" }));
  for (const p of u.points) top.append(s("circle", { cx: x(p.t), cy: y1(p.v), r: 3, class: "pmc-synthetic-dot" }));
  // Lower pane: probability only, same x scale.
  const H2 = 120;
  const y2 = linear(0, 1, H2 - 18, 8);
  const bottom = s("svg", { viewBox: `0 0 ${W} ${H2}`, class: "pmc-svg", "aria-hidden": "true" });
  for (const tick of [0, 0.5, 1]) bottom.append(s("line", { x1: L, x2: W - R, y1: y2(tick), y2: y2(tick), class: "pmc-grid" }), s("text", { x: L - 6, y: y2(tick) + 4, class: "pmc-axis", "text-anchor": "end", text: `${tick * 100}%` }));
  const inWindow = options.probability.map(item => ({ ...item, points: item.points.filter(p => p.t >= domain[0] && p.t <= domain[1]) }));
  inWindow.forEach((item, i) => {
    const style = SERIES[i % SERIES.length]!;
    bottom.append(s("path", { d: polyline(item.points.map(p => [x(p.t), y2(p.p)])), fill: "none", stroke: style.color, "stroke-width": 2, "stroke-dasharray": style.dash || null, "vector-effect": "non-scaling-stroke" }));
  });
  if (!inWindow.some(item => item.points.length)) {
    options.currentReference.forEach((ref, i) => {
      if (ref.p === null) return;
      const style = SERIES[i % SERIES.length]!;
      bottom.append(s("line", { x1: L, x2: W - R, y1: y2(ref.p), y2: y2(ref.p), stroke: style.color, "stroke-width": 2, "stroke-dasharray": "2 4" }));
    });
  }
  const cursors = [top, bottom].map((svgEl, i) => {
    const line = s("line", { y1: 0, y2: i ? H2 : H1, class: "pmc-cursor", visibility: "hidden" });
    svgEl.append(line);
    return line;
  });
  const readout = h("p", { class: "pmc-readout", "aria-live": "polite" });
  const scrubTimes = [...new Set([...times, ...inWindow.flatMap(item => item.points.map(p => p.t))])].sort((a, b) => a - b);
  const update = (index: number | null) => {
    if (index === null) { cursors.forEach(c => c.setAttribute("visibility", "hidden")); readout.textContent = ""; return; }
    const at = scrubTimes[index]!;
    for (const c of cursors) { c.setAttribute("x1", String(x(at))); c.setAttribute("x2", String(x(at))); c.setAttribute("visibility", "visible"); }
    const obs = [...u.points].reverse().find(p => p.t <= at);
    const probs = inWindow.map(item => `${item.label} ${formatProb(options.locale, [...item.points].reverse().find(p => p.t <= at)?.p)}`);
    readout.textContent = [formatTime(options.locale, at, u.timeZone), obs ? `${t.underlying} ${formatValue(options.locale, obs.v, u.unit)} (${t.synthetic})` : null, ...probs].filter(Boolean).join(" · ");
  };
  const wrap = h("div", { class: "pmc-panes" },
    h("p", { class: "pmc-subtitle" }, `${t.underlying} · ${u.unit ?? "—"} · ${t.synthetic}`), top,
    h("p", { class: "pmc-subtitle" }, t.probability), bottom);
  attachScrub(top, wrap, scrubTimes.length, update, i => x(scrubTimes[i]!), W);
  attachScrub(bottom, wrap, scrubTimes.length, update, i => x(scrubTimes[i]!), W);
  body.append(wrap, readout,
    legend([
      { label: `${t.underlying} (${t.synthetic})`, color: "#f6c453" },
      ...(u.start !== null ? [{ label: `${t.baseline} ${formatValue(options.locale, u.start, u.unit)}`, color: "#9aa7b8", dash: "2 3" }] : []),
      ...u.thresholds.map(th => ({ label: th.label, color: th.sample === "TOUCH" ? "#ff8f6b" : "#c792ff", dash: th.sample === "TOUCH" ? "6 3" : "" })),
      ...options.probability.map((item, i) => ({ label: item.label, color: SERIES[i % SERIES.length]!.color, dash: SERIES[i % SERIES.length]!.dash })),
    ]),
    h("small", { class: "pmc-source" }, `${t.source}: ${u.source} · ${t.timeZone}: ${u.timeZone}`));
  if (options.ranges) {
    const ranges = options.ranges;
    body.append(h("p", { class: "pmc-subtitle" }, t.rangeBars), h("ol", { class: "pmc-buckets" }, ...ranges.rows.map(row => {
      const pick = h("button", { type: "button", class: "pmc-pick", "aria-pressed": String(ranges.selected === row.marketId) }, ranges.selected === row.marketId ? t.selected : t.select);
      pick.addEventListener("click", () => ranges.onSelect(row.marketId));
      return h("li", {}, h("div", { class: "pmc-rank-head" }, h("strong", {}, row.label)),
        h("div", { class: "pmc-bar", "aria-hidden": "true" }, h("span", { style: `inline-size:${(row.reference ?? 0) * 100}%` })), quoteChips(options.locale, row), h("div", { class: "pmc-rank-actions" }, pick));
    })));
  }
  return root;
}
