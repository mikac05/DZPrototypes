import type { SportsMarketMapping } from "../types/demo.js";
import type { Outcome } from "../types/index.js";
import type { PmDemoLocale } from "../types/locale.js";
import { formatPrice, formatTime, formatValue } from "../i18n/format.js";
import { sceneStrings } from "../i18n/scenes.js";
import { chartWidth, figure, h, linear, s, stepPath, syntheticBadge } from "./core.js";

export interface ScoreTimeline {
  /** One or two synthetic series (home/away) or a single combined count. */
  series: { label: string; points: { t: number; v: number }[] }[];
  unit: string | null;
  timeZone: string;
  source: string;
}

export interface HeatmapCell { marketId: string; side: Outcome; label: string; ask: number | null }

export interface SportsSuiteOptions {
  locale: PmDemoLocale;
  title: string;
  gate: "AVAILABLE" | "DELAYED" | "SUSPENDED";
  lifecycleLabel: string;
  timeline: ScoreTimeline | null;
  line: { label: string; current: number; line: number; unit: string | null } | null;
  heatmap: { max: number; resolve: (home: number, away: number) => HeatmapCell | null; selected: { marketId: string; side: Outcome } | null; onPick: (cell: HeatmapCell, home: number, away: number) => void } | null;
  players: { label: string; current: number; target: number }[];
  mappings: SportsMarketMapping[];
  registryCounts: { total: number; mapped: number; open: number; basic: number };
}

export function SportsMatchSuite(o: SportsSuiteOptions): HTMLElement {
  const t = sceneStrings(o.locale);
  const locked = o.gate !== "AVAILABLE";
  const { root, body } = figure({ title: o.title, className: `pmc-sports${locked ? " is-locked" : ""}`,
    badges: [o.timeline ? syntheticBadge(o.locale) : null, h("span", { class: `pmc-flag${locked ? " is-warn" : ""}` }, t.gate[o.gate] ?? o.gate), h("span", { class: "pmc-flag" }, o.lifecycleLabel)] });
  if (locked) body.append(h("p", { class: "pmc-lock", role: "status" }, `${t.locked} · ${t.gate[o.gate]}`));

  // Score and timeline
  if (o.timeline && o.timeline.series.some(item => item.points.length)) {
    const tl = o.timeline;
    const latest = tl.series.map(item => item.points.at(-1)?.v ?? 0);
    body.append(h("div", { class: "pmc-score", "aria-label": t.score },
      ...tl.series.map((item, i) => h("div", {}, h("span", {}, item.label), h("strong", {}, formatValue(o.locale, latest[i]!, null))))));
    const W = chartWidth();
    const H = 110;
    const times = tl.series.flatMap(item => item.points.map(p => p.t));
    const values = tl.series.flatMap(item => item.points.map(p => p.v));
    const x = linear(Math.min(...times), Math.max(...times) + (times.length > 1 ? 0 : 1), 40, W - 12);
    const y = linear(0, Math.max(1, ...values), H - 18, 10);
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "pmc-svg", "aria-hidden": "true" });
    tl.series.forEach((item, i) => svg.append(s("path", { d: stepPath(item.points.map(p => [x(p.t), y(p.v)]), W - 12), class: i ? "pmc-synthetic-line is-alt" : "pmc-synthetic-line" })));
    body.append(h("p", { class: "pmc-subtitle" }, `${t.timeline} · ${t.synthetic}`), svg,
      h("ol", { class: "pmc-anchors" }, ...tl.series[0]!.points.map((p, i) => h("li", {}, h("time", {}, formatTime(o.locale, p.t, tl.timeZone)), " ",
        tl.series.map(item => formatValue(o.locale, item.points[i]?.v ?? 0, null)).join(" – ")))),
      h("small", { class: "pmc-source" }, `${t.source}: ${tl.source} · ${t.timeZone}: ${tl.timeZone}`));
  } else {
    body.append(h("div", { class: "pmc-empty", role: "status" }, h("strong", {}, t.obsStatus.MISSING), h("span", {}, t.noSyntheticProvider)));
  }

  // Total / handicap progress
  if (o.line) {
    const ratio = Math.min(1, o.line.current / Math.max(o.line.line, 0.01));
    body.append(h("div", { class: "pmc-progress" }, h("p", { class: "pmc-subtitle" }, `${t.threshold} · ${o.line.label}`),
      h("div", { class: "pmc-meter", role: "meter", "aria-valuemin": "0", "aria-valuemax": String(o.line.line), "aria-valuenow": String(o.line.current), "aria-label": o.line.label },
        h("span", { style: `inline-size:${ratio * 100}%` })),
      h("small", {}, `${formatValue(o.locale, o.line.current, o.line.unit)} / ${formatValue(o.locale, o.line.line, o.line.unit)}`)));
  }

  // Settlement heatmap: each cell routes to an actual listed market and side.
  if (o.heatmap) {
    const hm = o.heatmap;
    const grid = h("div", { class: "pmc-heatmap", role: "grid", "aria-label": t.heatmap });
    grid.style.setProperty("--cols", String(hm.max + 2));
    grid.append(h("span", { class: "pmc-hm-corner", role: "columnheader" }, `${t.home}\\${t.away}`));
    for (let a = 0; a <= hm.max; a++) grid.append(h("span", { class: "pmc-hm-axis", role: "columnheader" }, String(a)));
    for (let home = 0; home <= hm.max; home++) {
      grid.append(h("span", { class: "pmc-hm-axis", role: "rowheader" }, String(home)));
      for (let away = 0; away <= hm.max; away++) {
        const cell = hm.resolve(home, away);
        if (!cell) { grid.append(h("span", { class: "pmc-hm-axis", role: "gridcell" }, "—")); continue; }
        const on = hm.selected?.marketId === cell.marketId && hm.selected.side === cell.side;
        const button = h("button", {
          type: "button", role: "gridcell", class: `pmc-hm-cell is-${cell.side.toLowerCase()}${on ? " is-on" : ""}`,
          "aria-label": `${home}–${away}: ${cell.label} ${cell.side === "YES" ? t.yes : t.no} · ${t.ask} ${formatPrice(o.locale, cell.ask)}`,
          "aria-pressed": String(on), disabled: locked,
        }, formatPrice(o.locale, cell.ask));
        button.addEventListener("click", () => hm.onPick(cell, home, away));
        grid.append(button);
      }
    }
    body.append(h("p", { class: "pmc-subtitle" }, t.heatmap), grid, h("p", { class: "pmc-note" }, t.heatmapNote));
  }

  // Player progress (no synthetic provider in this demo: explicit empty, never invented)
  body.append(h("p", { class: "pmc-subtitle" }, t.playerProgress));
  if (o.players.length) {
    body.append(h("ul", { class: "pmc-players" }, ...o.players.map(p => h("li", {}, h("span", {}, p.label),
      h("div", { class: "pmc-meter", role: "meter", "aria-valuemin": "0", "aria-valuemax": String(p.target), "aria-valuenow": String(p.current), "aria-label": p.label },
        h("span", { style: `inline-size:${Math.min(1, p.current / p.target) * 100}%` })), h("small", {}, `${p.current} / ${p.target}`)))));
  } else {
    body.append(h("div", { class: "pmc-empty" }, h("strong", {}, t.openFamily), h("span", {}, t.noSyntheticProvider)));
  }

  // Registry fail-closed panel
  body.append(h("div", { class: "pmc-registry" },
    h("p", { class: "pmc-subtitle" }, `${t.registry}: ${o.registryCounts.total} · ${t.mapped} ${o.registryCounts.mapped} · ${t.open} ${o.registryCounts.open}`),
    h("ul", {}, ...o.mappings.map(m => h("li", { class: m.status === "OPEN" ? "is-open" : "" },
      h("code", {}, m.id), " ", h("span", { class: "pmc-flag" }, m.status === "OPEN" ? t.openFamily : (m.family ?? "")), " ",
      h("small", {}, m.degradation === "READ_ONLY" ? "READ_ONLY" : "BASIC_BINARY_QUOTE")))),
    h("p", { class: "pmc-note" }, t.openNote)));
  return root;
}
