import { tradingNotice } from "../../market-state.js";
import { getPmDisplayCopy } from "../../mocks/locale.js";
import { OUTCOMES } from "../../types/index.js";
import { lobbyCopy } from "./copy.js";
import { button, element, isPlainClick, sync, text, identifyEvent } from "./dom.js";
import { formatLobbyQuote } from "./odds.js";
const volume = {
    "zh-TW": new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 0 }),
    "zh-CN": new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 }),
    en: new Intl.NumberFormat("en", { maximumFractionDigits: 0 }),
};
const svgNs = "http://www.w3.org/2000/svg";
let cardId = 0;
function countdown(ms, copy) {
    if (ms <= 0)
        return copy.closed;
    const minutes = Math.floor(ms / 60_000);
    if (minutes === 0)
        return copy.underMinute;
    if (minutes < 60)
        return copy.minutes(minutes);
    const hours = Math.floor(minutes / 60);
    if (hours < 24)
        return copy.hours(hours, minutes % 60);
    return copy.days(Math.floor(hours / 24), hours % 24);
}
export function sparklinePath(event, marketId) {
    const points = event.sparkline.toSorted((a, b) => a.t - b.t);
    const first = points[0];
    const last = points.at(-1);
    if (!first || !last || first.t === last.t)
        return "";
    let move = true;
    let segments = 0;
    const path = [];
    for (const { t, series } of points) {
        const price = series[marketId];
        if (price === undefined || !Number.isFinite(price) || price < 0 || price > 1) {
            move = true;
            continue;
        }
        if (!move)
            segments += 1;
        const x = 2 + (t - first.t) / (last.t - first.t) * 236;
        const y = 46 - price * 44;
        path.push(`${move ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`);
        move = false;
    }
    return segments ? path.join(" ") : "";
}
function setQuoteDirection(node, quote, previous, mode, direction) {
    const before = mode === "DECIMAL" ? previous?.decimalOdds : previous?.probPct;
    const after = mode === "DECIMAL" ? quote.decimalOdds : quote.probPct;
    if (before == null || after === null) {
        delete node.dataset.quoteDirection;
        text(direction, "");
    }
    else if (before !== after) {
        const up = after > before;
        node.dataset.quoteDirection = up ? "up" : "down";
        text(direction, up ? "▲" : "▼");
        if (typeof node.animate === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            node.animate([{ opacity: 0.65 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
        }
    }
}
function createAction(side, link, activate) {
    const node = link ? element("a", "pm-lobby-quick") : button("", "pm-lobby-quick");
    const direction = element("span", "pm-lobby-direction");
    direction.setAttribute("aria-hidden", "true");
    const value = element("span", "pm-lobby-value");
    const primary = element("span", "pm-lobby-quote-primary");
    const secondary = element("span", "pm-lobby-quote-secondary");
    value.append(primary, secondary);
    const label = element("span", "pm-lobby-side");
    if (link)
        node.setAttribute("role", "link");
    node.dataset.side = side;
    node.addEventListener("click", event => {
        if (event instanceof MouseEvent)
            activate(event);
    });
    node.append(label, value, direction);
    return { node, label, value, primary, secondary, direction };
}
export function createEventCard(variant) {
    const root = element("article", "pm-lobby-card");
    root.dataset.placement = variant;
    const meta = element("div", "pm-lobby-meta");
    const category = element("span", "pm-lobby-category-label");
    const deadline = element("time", "pm-lobby-deadline");
    const title = element("a", "pm-lobby-event-link");
    const identity = element("div", "pm-lobby-identity");
    const icon = element("span", "pm-lobby-market-icon");
    icon.setAttribute("aria-hidden", "true");
    const heading = element("h3", "pm-lobby-card-title");
    identity.append(icon, heading);
    const volumeLabel = element("p", "pm-lobby-volume");
    const footer = element("div", "pm-lobby-card-footer");
    const save = button("", "pm-lobby-save");
    const star = element("span");
    star.setAttribute("aria-hidden", "true");
    save.append(star);
    footer.append(volumeLabel, save);
    const rows = element("div", "pm-lobby-markets");
    rows.id = `pm-lobby-markets-${++cardId}`;
    const toggle = button("", "pm-lobby-expand");
    toggle.setAttribute("aria-controls", rows.id);
    const note = element("p", "pm-lobby-quote-note pm-lobby-note");
    const unavailable = element("p", "pm-lobby-quote-note");
    const sparkline = document.createElementNS(svgNs, "svg");
    const sparkPath = document.createElementNS(svgNs, "path");
    const sparkLabel = element("p", "pm-lobby-spark-label");
    const spark = element("div", "pm-lobby-spark");
    sparkline.setAttribute("viewBox", "0 0 240 48");
    sparkline.setAttribute("preserveAspectRatio", "none");
    sparkline.setAttribute("aria-hidden", "true");
    sparkline.append(sparkPath);
    spark.append(sparkLabel, sparkline);
    const gauge = element("div", "pm-lobby-gauge");
    const gaugeSvg = document.createElementNS(svgNs, "svg");
    gaugeSvg.setAttribute("viewBox", "0 0 84 48");
    gaugeSvg.setAttribute("aria-hidden", "true");
    const track = document.createElementNS(svgNs, "path");
    const arc = document.createElementNS(svgNs, "path");
    for (const path of [track, arc]) {
        path.setAttribute("d", "M7 42 A35 35 0 0 1 77 42");
        path.setAttribute("pathLength", "100");
    }
    gaugeSvg.append(track, arc);
    const gaugeValue = element("strong", "pm-lobby-gauge-value");
    const gaugeLabel = element("span", "pm-lobby-gauge-label");
    gauge.append(gaugeSvg, gaugeValue, gaugeLabel);
    const pulse = element("div", "pm-lobby-pulse");
    pulse.append(spark, gauge);
    meta.append(category, deadline);
    heading.append(title);
    if (variant === "home")
        root.append(meta, heading, volumeLabel, rows, unavailable, note, toggle);
    else
        root.append(meta, identity, pulse, rows, unavailable, toggle, note, footer);
    let event;
    let options;
    let display;
    let closed = false;
    title.addEventListener("click", click => {
        if (!options.navigate || !isPlainClick(click))
            return;
        click.preventDefault();
        options.navigate({ kind: "event", eventSlug: event.slug }, title.href);
    });
    toggle.addEventListener("click", () => options.toggle?.(event.slug));
    save.addEventListener("click", () => options.toggleSaved?.(event.slug));
    function createRow(initial) {
        let market = initial;
        let mode;
        let previous;
        const item = element("div", "pm-lobby-market");
        const label = element("span", "pm-lobby-market-label");
        const summary = element("span", "pm-lobby-market-summary");
        const caption = element("div", "pm-lobby-market-caption");
        caption.append(label, summary);
        const meter = element("div", "pm-lobby-meter");
        const fill = element("span");
        meter.setAttribute("aria-hidden", "true");
        meter.append(fill);
        const actions = element("div", "pm-lobby-actions");
        const choices = OUTCOMES.map(side => {
            const choice = createAction(side, variant === "home", click => {
                if (choice.node.getAttribute("aria-disabled") === "true") {
                    click.preventDefault();
                    return;
                }
                if (!isPlainClick(click))
                    return;
                const { marketId } = market;
                if (variant === "home") {
                    if (!options.navigate || !(choice.node instanceof HTMLAnchorElement))
                        return;
                    click.preventDefault();
                    options.navigate({ kind: "event", eventSlug: event.slug, selection: { marketId, side } }, choice.node.href);
                }
                else {
                    options.select?.({ eventSlug: event.slug, marketId, side });
                }
            });
            actions.append(choice.node);
            return { side, ...choice };
        });
        item.append(caption, actions, meter);
        const quoteFor = (value, side) => side === "YES" ? value.yesQuote : value.noQuote;
        const refreshAvailability = () => {
            for (const { node, side } of choices) {
                const disabled = closed || !!tradingNotice(market, options.locale) || quoteFor(market, side).bestAsk === null;
                node.setAttribute("aria-disabled", String(disabled));
                if (node instanceof HTMLAnchorElement) {
                    if (disabled) {
                        node.removeAttribute("href");
                        node.tabIndex = 0;
                    }
                    else {
                        node.href = options.href({
                            kind: "event", eventSlug: event.slug, selection: { marketId: market.marketId, side },
                        });
                        node.removeAttribute("tabindex");
                    }
                }
            }
        };
        const update = (next) => {
            market = next;
            const copy = lobbyCopy[options.locale];
            const marketLabel = display.marketLabel(market.marketId, market.label);
            const binary = event.marketType === "BINARY";
            const preview = !binary && !options.expanded;
            const compact = variant === "list" && preview;
            item.dataset.preview = String(variant === "home" && preview);
            item.dataset.compact = String(compact);
            caption.hidden = binary || (preview && variant === "home");
            summary.hidden = !compact;
            text(label, [marketLabel, tradingNotice(market, options.locale)].filter(Boolean).join(" · "));
            text(summary, compact ? formatLobbyQuote(market.yesQuote, options.mode, options.locale) : "");
            meter.hidden = binary || compact || options.mode === "DECIMAL" || market.yesQuote.probPct === null;
            fill.style.width = `${Math.max(0, Math.min(100, market.yesQuote.probPct ?? 0))}%`;
            identifyEvent(item, event);
            item.dataset.marketId = market.marketId;
            for (const { node, label: sideLabel, value, primary, secondary, direction, side } of choices) {
                const quote = quoteFor(market, side);
                const formatted = formatLobbyQuote(quote, options.mode, options.locale);
                node.hidden = side === "NO" && preview && variant === "home";
                identifyEvent(node, event);
                node.dataset.marketId = market.marketId;
                text(sideLabel, variant === "home" ? preview && side === "YES" ? marketLabel : copy.sides[side]
                    : compact ? side === "YES" ? "✓" : "×" : copy.buy[side]);
                if (variant === "home")
                    text(value, formatted);
                else {
                    value.hidden = compact;
                    const dual = options.mode === "DUAL";
                    text(primary, dual ? formatLobbyQuote(quote, "PROB", options.locale) : formatted);
                    text(secondary, dual ? formatLobbyQuote(quote, "DECIMAL", options.locale) : "");
                }
                if (variant !== "home") {
                    node.setAttribute("aria-pressed", String(options.selection?.eventSlug === event.slug &&
                        options.selection.marketId === market.marketId && options.selection.side === side));
                }
                setQuoteDirection(node, quote, previous && mode === options.mode ? quoteFor(previous, side) : undefined, options.mode, direction);
                const wide = quote.isWideSpread ? copy.spread : "";
                node.setAttribute("aria-label", copy.quoteName(marketLabel, variant === "list" ? copy.buy[side] : copy.sides[side], formatted, wide));
            }
            previous = market;
            mode = options.mode;
            refreshAvailability();
        };
        return { element: item, update, refreshAvailability };
    }
    const rowViews = new Map();
    function refreshTime(now) {
        const remaining = Date.parse(event.closesAt) - now;
        text(deadline, countdown(remaining, lobbyCopy[options.locale]));
        const nextClosed = remaining <= 0;
        if (nextClosed === closed)
            return;
        closed = nextClosed;
        deadline.dataset.closed = String(closed);
        for (const view of rowViews.values())
            view.refreshAvailability();
    }
    function update(data, next) {
        event = data;
        options = next;
        const { locale } = options;
        const copy = lobbyCopy[locale];
        display = getPmDisplayCopy(locale);
        closed = Date.parse(event.closesAt) <= options.now;
        deadline.dataset.closed = String(closed);
        deadline.dateTime = event.closesAt;
        refreshTime(options.now);
        identifyEvent(root, event);
        identifyEvent(title, event);
        title.href = options.href({ kind: "event", eventSlug: event.slug });
        text(title, display.eventTitle(event.slug, event.title));
        const notice = event.markets.every(m => tradingNotice(m, locale)) && event.markets[0] ? tradingNotice(event.markets[0], locale) : "";
        text(category, notice || display.categoryLabel(event.category, event.categoryLabel));
        text(volumeLabel, copy.volume(volume[locale].format(event.volume24hUsd)));
        const multi = event.marketType === "MULTI_OUTCOME";
        root.dataset.marketType = event.marketType;
        text(star, options.saved ? "★" : "☆");
        save.setAttribute("aria-label", `${copy.save} — ${display.eventTitle(event.slug, event.title)}`);
        save.setAttribute("aria-pressed", String(options.saved ?? false));
        const ranked = multi
            ? event.markets.toSorted((a, b) => (b.yesQuote.probPct ?? -1) - (a.yesQuote.probPct ?? -1))
            : event.markets;
        const shown = multi && !options.expanded ? ranked.slice(0, 3) : ranked;
        sync(rows, rowViews, shown, market => market.marketId, createRow, (view, market) => view.update(market));
        const series = ranked[0];
        const path = variant === "list" && !multi && series ? sparklinePath(event, series.marketId) : "";
        pulse.hidden = variant === "home" || multi || !series;
        spark.hidden = !path;
        if (path && series) {
            identifyEvent(spark, event);
            spark.dataset.marketId = series.marketId;
            spark.dataset.side = "YES";
            sparkPath.setAttribute("d", path);
            text(sparkLabel, multi ? copy.marketTrend(display.marketLabel(series.marketId, series.label)) : copy.trend);
        }
        if (!pulse.hidden && series) {
            const quantity = options.mode === "DECIMAL" ? "0" : String(series.yesQuote.probPct ?? 0);
            arc.setAttribute("stroke-dasharray", `${quantity} 100`);
            text(gaugeValue, formatLobbyQuote(series.yesQuote, options.mode === "DECIMAL" ? "DECIMAL" : "PROB", locale));
            text(gaugeLabel, options.mode === "DUAL" ? formatLobbyQuote(series.yesQuote, "DECIMAL", locale) : copy.sides.YES);
            gauge.setAttribute("aria-label", copy.quoteName(display.marketLabel(series.marketId, series.label), copy.sides.YES, formatLobbyQuote(series.yesQuote, options.mode, locale), ""));
            gauge.setAttribute("role", "img");
        }
        unavailable.hidden = shown.length > 0;
        rows.hidden = !unavailable.hidden;
        text(unavailable, copy.noMarkets);
        const displayedQuotes = shown.flatMap(market => variant === "list" || !multi || options.expanded
            ? [market.yesQuote, market.noQuote] : [market.yesQuote]);
        const wideSpread = displayedQuotes.some(quote => quote.isWideSpread);
        note.hidden = variant === "home" && !wideSpread;
        text(note, wideSpread ? displayedQuotes.some(quote => quote.isWideSpread && quote.referenceSource === "LAST_TRADE")
            ? variant === "home" ? copy.lastTrade : copy.lastTradeShort : copy.spread : "");
        toggle.hidden = !multi || ranked.length === 0 || !options.toggle;
        toggle.setAttribute("aria-expanded", String(options.expanded));
        text(toggle, options.expanded ? copy.collapse : variant === "list" && ranked.length <= 3 ? copy.expandQuotes : copy.expand);
        identifyEvent(toggle, event);
    }
    return { element: root, update, refreshTime };
}
