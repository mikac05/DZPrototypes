import { DEFAULT_QUOTE_MODE } from "../../types/index.js";
import { formatTime, markData, node } from "./dom.js";
import { detailLanguage } from "./locale.js";
export const CHART_RANGES = ["1H", "1D", "1W", "ALL"];
const duration = { "1H": 3600, "1D": 86_400, "1W": 604_800, ALL: Infinity };
const svgNamespace = "http://www.w3.org/2000/svg";
const width = 1000;
const height = 200;
const palette = ["#69d6ff", "#ffbd79", "#c9aaff", "#73e0ac", "#ff92aa", "#e9e57e"];
const dashPatterns = ["", "8 4", "3 4", "12 4 3 4", "9 3 2 3 2 3", "2 2"];
function svgNode(tag, attrs) {
    const el = document.createElementNS(svgNamespace, tag);
    for (const [name, value] of Object.entries(attrs))
        el.setAttribute(name, value);
    return el;
}
function seriesStroke(index) {
    return {
        stroke: palette[index % palette.length],
        "stroke-dasharray": dashPatterns[index % dashPatterns.length],
        "vector-effect": "non-scaling-stroke",
        class: "pm-detail-chart-line",
    };
}
function nearest(points, t) {
    let low = 0;
    let high = points.length - 1;
    while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (points[mid].t < t)
            low = mid + 1;
        else
            high = mid;
    }
    if (low > 0 && t - points[low - 1].t <= points[low].t - t)
        return low - 1;
    return low;
}
function historyValue(price, mode, marginRate, language) {
    if (price === undefined)
        return "—";
    const prob = language.format.probability.format(price);
    // The BFF history contains YES reference prices without a historical best ask.
    const odds = price > 0 ? language.text.estimated + language.format.odds.format(Math.max(1.01, (1 - marginRate) / price)) + "x" : "—";
    return mode === "PROB" ? prob : mode === "DECIMAL" ? odds : prob + " · " + odds;
}
export function ProbabilityHistoryChart(initial) {
    const element = node("section", "pm-detail pm-detail-card pm-detail-history");
    const title = node("h2");
    const header = node("div", "pm-detail-chart-head");
    const ranges = node("div", "pm-detail-ranges");
    ranges.setAttribute("role", "group");
    const stage = node("div", "pm-detail-chart-stage");
    const axis = node("div", "pm-detail-y-axis");
    axis.setAttribute("aria-hidden", "true");
    const ticks = [1, 0.75, 0.5, 0.25, 0].map(value => ({ value, label: node("span") }));
    axis.append(...ticks.map(tick => tick.label));
    const plot = node("div", "pm-detail-plot");
    plot.tabIndex = 0;
    plot.setAttribute("role", "slider");
    plot.setAttribute("aria-orientation", "horizontal");
    const svg = svgNode("svg", { viewBox: "0 0 " + width + " " + height, preserveAspectRatio: "none", "aria-hidden": "true" });
    const grid = svgNode("path", {
        class: "pm-detail-chart-grid", "vector-effect": "non-scaling-stroke",
        d: [0, 50, 100, 150, 200].map(y => "M 0 " + y + " H " + width).join(" "),
    });
    const lines = svgNode("g", {});
    const crosshair = svgNode("path", { class: "pm-detail-crosshair", "vector-effect": "non-scaling-stroke" });
    svg.append(grid, lines, crosshair);
    const cursor = node("div", "pm-detail-chart-cursor");
    cursor.setAttribute("aria-hidden", "true");
    plot.append(svg, cursor);
    stage.append(axis, plot);
    const times = node("div", "pm-detail-chart-times");
    const from = node("span");
    const to = node("span");
    times.append(from, to);
    const readout = node("div", "pm-detail-chart-readout");
    const time = node("time");
    const legend = node("ul", "pm-detail-chart-legend");
    const oddsNote = node("p", "pm-detail-odds-note");
    readout.append(time, legend, oddsNote);
    const empty = node("p", "pm-detail-empty");
    header.append(title, ranges);
    element.append(header, stage, times, readout, empty);
    let props = initial;
    let language = detailLanguage(element, props.locale);
    let range = "1D";
    let points = [];
    let start = 0;
    let end = 0;
    let cursorTime = null;
    let lastMouse = null;
    let drag = null;
    const buttons = CHART_RANGES.map(value => {
        const button = node("button");
        button.type = "button";
        button.addEventListener("click", () => {
            if (range === value)
                return;
            range = value;
            cursorTime = null;
            render();
        });
        ranges.append(button);
        return button;
    });
    function fraction(t) {
        return start === end ? 0.5 : (t - start) / (end - start);
    }
    function renderCursor() {
        const index = cursorTime === null ? points.length - 1 : nearest(points, cursorTime);
        const point = points[index];
        if (!point)
            return;
        const { event, selection } = props;
        const mode = props.quoteMode ?? DEFAULT_QUOTE_MODE;
        const label = formatTime(point.t * 1000, language.format.time);
        time.dateTime = new Date(point.t * 1000).toISOString();
        time.textContent = label;
        const x = fraction(point.t);
        crosshair.setAttribute("d", "M " + x * width + " 0 V " + height);
        cursor.style.left = x * 100 + "%";
        crosshair.classList.toggle("pm-detail-crosshair-visible", cursorTime !== null || plot === document.activeElement);
        cursor.hidden = points.length > 1 && cursorTime === null && plot !== document.activeElement;
        plot.setAttribute("aria-valuenow", String(index + 1));
        const values = event.markets.map((market, marketIndex) => {
            const price = point.series[market.marketId];
            const color = palette[marketIndex % palette.length];
            const marketLabel = language.copy.marketLabel(market.marketId, market.label);
            return { market, marketLabel, price, color, display: historyValue(price, mode, event.platformConfig.marginRate, language) };
        });
        plot.setAttribute("aria-valuetext", [label, ...values.map(value => value.marketLabel + " " + value.display)].join(language.text.separator));
        const dots = [];
        const labels = values.map(({ market, marketLabel, price, color, display }, index) => {
            if (price !== undefined) {
                const dot = node("span", "pm-detail-chart-dot");
                dot.style.top = (1 - price) * 100 + "%";
                dot.style.setProperty("--pm-detail-series", color);
                dots.push(dot);
            }
            const item = node("li", "pm-detail-chart-key");
            markData(item, event, "priceHistory", market.marketId, "YES", true);
            item.dataset.historyTime = String(point.t);
            item.toggleAttribute("data-selected", selection?.marketId === market.marketId);
            const sample = svgNode("svg", { class: "pm-detail-line-sample", viewBox: "0 0 32 8", "aria-hidden": "true" });
            sample.append(svgNode("path", { ...seriesStroke(index), d: "M 1 4 H 31" }));
            item.append(sample, node("span", "", marketLabel), node("strong", "", display));
            return item;
        });
        cursor.replaceChildren(...dots);
        legend.replaceChildren(...labels);
        oddsNote.hidden = mode === "PROB";
    }
    function render() {
        const { event } = props;
        const { text, format } = language;
        title.textContent = text.history;
        ranges.setAttribute("aria-label", text.ranges);
        plot.setAttribute("aria-label", text.historyPoint);
        oddsNote.textContent = text.oddsNote;
        empty.textContent = text.noHistory;
        for (const tick of ticks)
            tick.label.textContent = format.ticks.format(tick.value);
        markData(element, event, "priceHistory", undefined, "YES", true);
        markData(plot, event, "priceHistory", undefined, "YES", true);
        for (const [index, button] of buttons.entries()) {
            const key = CHART_RANGES[index];
            button.textContent = text.rangeLabel[key];
            button.setAttribute("aria-label", text.rangeName[key]);
            button.setAttribute("aria-pressed", String(key === range));
            markData(button, event, "priceHistory", undefined, "YES", true);
            button.dataset.range = key;
        }
        plot.dataset.range = range;
        const ordered = [...event.priceHistory].sort((a, b) => a.t - b.t);
        end = ordered.at(-1)?.t ?? 0;
        start = Math.max(ordered[0]?.t ?? end, end - duration[range]);
        points = ordered.filter(point => point.t >= start);
        if (cursorTime !== null && cursorTime < start)
            cursorTime = points[0]?.t ?? null;
        const hasData = points.some(point => event.markets.some(market => point.series[market.marketId] !== undefined));
        stage.hidden = times.hidden = readout.hidden = !hasData;
        empty.hidden = hasData;
        plot.setAttribute("aria-valuemin", "1");
        plot.setAttribute("aria-valuemax", String(Math.max(1, points.length)));
        if (!hasData)
            return;
        from.textContent = format.axisTime.format(start * 1000);
        to.textContent = format.axisTime.format(end * 1000);
        lines.replaceChildren(...event.markets.map((market, index) => {
            let connected = false;
            const d = points.map(point => {
                const price = point.series[market.marketId];
                if (price === undefined) {
                    connected = false;
                    return "";
                }
                const command = connected ? "L " : "M ";
                connected = true;
                const x = (fraction(point.t) * width).toFixed(2);
                const y = ((1 - price) * height).toFixed(2);
                return command + x + " " + y;
            }).join(" ");
            return svgNode("path", {
                ...seriesStroke(index), d,
                "data-market-id": market.marketId, "data-side": "YES",
            });
        }));
        renderCursor();
    }
    function inspectAt(clientX) {
        const bounds = plot.getBoundingClientRect();
        if (!points.length || !bounds.width)
            return;
        const offset = Math.min(1, Math.max(0, (clientX - bounds.left) / bounds.width));
        cursorTime = points[nearest(points, start + offset * (end - start))].t;
        renderCursor();
    }
    plot.addEventListener("focus", renderCursor);
    plot.addEventListener("blur", renderCursor);
    plot.addEventListener("keydown", event => {
        if (!points.length)
            return;
        const index = cursorTime === null ? points.length - 1 : nearest(points, cursorTime);
        const step = Math.max(1, Math.floor(points.length / 10));
        const keyTargets = {
            ArrowLeft: index - 1, ArrowRight: index + 1, ArrowDown: index - 1, ArrowUp: index + 1,
            Home: 0, End: points.length - 1, PageDown: index - step, PageUp: index + step,
        };
        const target = Object.hasOwn(keyTargets, event.key) ? keyTargets[event.key] : undefined;
        if (target === undefined)
            return;
        event.preventDefault();
        cursorTime = points[Math.max(0, Math.min(points.length - 1, target))].t;
        renderCursor();
    });
    plot.addEventListener("pointerdown", event => {
        if (!event.isPrimary || event.button !== 0)
            return;
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
        if (event.pointerType === "mouse") {
            plot.setPointerCapture(event.pointerId);
            inspectAt(event.clientX);
        }
    });
    plot.addEventListener("pointermove", event => {
        if (!event.isPrimary)
            return;
        if (event.pointerType === "mouse") {
            lastMouse = { x: event.clientX, y: event.clientY };
            inspectAt(event.clientX);
            return;
        }
        if (drag?.id !== event.pointerId)
            return;
        const dx = Math.abs(event.clientX - drag.x);
        const dy = Math.abs(event.clientY - drag.y);
        if (drag.axis === undefined && Math.max(dx, dy) >= 8) {
            drag.axis = dx > dy ? "horizontal" : "vertical";
            if (drag.axis === "horizontal")
                plot.setPointerCapture(event.pointerId);
        }
        if (drag.axis === "horizontal")
            inspectAt(event.clientX);
    });
    plot.addEventListener("pointerup", event => {
        if (drag?.id !== event.pointerId)
            return;
        if (drag.axis !== "vertical")
            inspectAt(event.clientX);
        drag = null;
    });
    const cancelDrag = (event) => {
        if (drag?.id === event.pointerId)
            drag = null;
    };
    plot.addEventListener("pointercancel", cancelDrag);
    plot.addEventListener("lostpointercapture", cancelDrag);
    plot.addEventListener("pointerleave", event => {
        if (event.pointerType !== "mouse" || drag || plot === document.activeElement)
            return;
        // Reflow can move the plot under a stationary pointer during a locale change.
        if (lastMouse?.x === event.clientX && lastMouse.y === event.clientY)
            return;
        cursorTime = null;
        renderCursor();
    });
    function update(next) {
        if (next.event.slug !== props.event.slug)
            cursorTime = null;
        props = next;
        language = detailLanguage(element, props.locale);
        render();
    }
    update(initial);
    return { element, update };
}
