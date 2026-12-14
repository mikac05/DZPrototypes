import type { PmDemoLocale } from "../types/locale.js";
import { sceneStrings } from "../i18n/scenes.js";

export const SVG_NS = "http://www.w3.org/2000/svg";
let chartPixels = 600;
/** Charts draw at the measured column width so axis text stays at 1:1 size on phones and desktops. */
export function setChartWidth(px: number) { chartPixels = Math.max(280, Math.min(1100, Math.round(px))); }
export function chartWidth() { return chartPixels; }
/** Line styles never depend on colour alone. */
export const SERIES = [
  { color: "#5aa9ff", dash: "" },
  { color: "#3fd0b0", dash: "8 4" },
  { color: "#f4b860", dash: "3 4" },
  { color: "#e58ad8", dash: "10 3 2 3" },
] as const;

type Attrs = Record<string, string | number | boolean | null | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "class") node.className = String(value);
    else if (key === "text") node.textContent = String(value);
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children) if (child !== null && child !== undefined && child !== false) node.append(child);
  return node;
}

export function s<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Node | null | undefined)[]): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "text") node.textContent = String(value);
    else node.setAttribute(key, String(value));
  }
  for (const child of children) if (child) node.append(child);
  return node;
}

export function linear(d0: number, d1: number, r0: number, r1: number) {
  const span = d1 - d0 || 1;
  return (value: number) => r0 + ((value - d0) / span) * (r1 - r0);
}

export function extent(values: number[], pad = 0): [number, number] {
  const finite = values.filter(Number.isFinite);
  if (!finite.length) return [0, 1];
  let lo = Math.min(...finite);
  let hi = Math.max(...finite);
  if (lo === hi) { lo -= 1; hi += 1; }
  const p = (hi - lo) * pad;
  return [lo - p, hi + p];
}

export function polyline(points: [number, number][]): string {
  return points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
}

export function stepPath(points: [number, number][], endX?: number): string {
  if (!points.length) return "";
  let d = `M${points[0]![0].toFixed(1)},${points[0]![1].toFixed(1)}`;
  for (let i = 1; i < points.length; i++) d += `H${points[i]![0].toFixed(1)}V${points[i]![1].toFixed(1)}`;
  if (endX !== undefined) d += `H${endX.toFixed(1)}`;
  return d;
}

export function syntheticBadge(locale: PmDemoLocale): HTMLElement {
  const t = sceneStrings(locale);
  return h("span", { class: "pmc-synthetic", title: t.syntheticNote, "aria-label": `${t.synthetic} · ${t.syntheticNote}` }, t.synthetic);
}

export function figure(options: { title: string; className?: string; badges?: (HTMLElement | null)[]; note?: string | null; label?: string }): {
  root: HTMLElement; body: HTMLElement;
} {
  const body = h("div", { class: "pmc-body" });
  const root = h("figure", { class: `pmc ${options.className ?? ""}`.trim(), "aria-label": options.label ?? options.title },
    h("figcaption", { class: "pmc-head" }, h("span", { class: "pmc-title" }, options.title), ...(options.badges ?? []).filter(Boolean) as HTMLElement[]),
    body,
    options.note ? h("p", { class: "pmc-note" }, options.note) : null);
  return { root, body };
}

export function legend(items: { label: string; color: string; dash?: string; kind?: "line" | "box" }[]): HTMLElement {
  return h("ul", { class: "pmc-legend" }, ...items.map(item => {
    const swatch = s("svg", { width: 22, height: 10, "aria-hidden": "true" },
      item.kind === "box" ? s("rect", { x: 1, y: 1, width: 20, height: 8, fill: item.color, rx: 2 })
        : s("line", { x1: 1, y1: 5, x2: 21, y2: 5, stroke: item.color, "stroke-width": 2.5, "stroke-dasharray": item.dash || null }));
    return h("li", {}, swatch, item.label);
  }));
}

/**
 * Horizontal scrub for touch and pointer: horizontal drags read values, vertical drags keep scrolling
 * the page (touch-action: pan-y). Arrow keys move the same cursor for keyboard users.
 */
export function attachScrub(svgEl: SVGSVGElement, focusTarget: HTMLElement, count: number, onIndex: (index: number | null) => void, xOf: (index: number) => number, width: number) {
  if (count <= 0) return;
  let index: number | null = null;
  svgEl.style.touchAction = "pan-y";
  const nearest = (clientX: number) => {
    const box = svgEl.getBoundingClientRect();
    const x = ((clientX - box.left) / box.width) * width;
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < count; i++) {
      const distance = Math.abs(xOf(i) - x);
      if (distance < bestDistance) { best = i; bestDistance = distance; }
    }
    return best;
  };
  const set = (next: number | null) => { index = next; onIndex(next); };
  svgEl.addEventListener("pointermove", event => set(nearest(event.clientX)));
  svgEl.addEventListener("pointerdown", event => set(nearest(event.clientX)));
  svgEl.addEventListener("pointerleave", event => { if (event.pointerType === "mouse") set(null); });
  focusTarget.tabIndex = 0;
  focusTarget.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const current = index ?? count - 1;
    set(event.key === "Home" ? 0 : event.key === "End" ? count - 1 : Math.max(0, Math.min(count - 1, current + (event.key === "ArrowLeft" ? -1 : 1))));
  });
  focusTarget.addEventListener("blur", () => set(null));
}
