import { AdaptiveBetSlipContainer } from "./components/betslip/index.js";
import { PmDetailView } from "./components/detail/index.js";
import { OddsModeSwitcher, PmLobbyView, pmLobbyHref } from "./components/lobby/index.js";
import { DemoControls } from "./components/demo-controls/index.js";
import { browserDemoService, displayWallet, walletIsBlocked } from "./browser-ledger.js";
import { localePicker, readLocale, saveLocale } from "./locale.js";
import { getPmDisplayCopy } from "./mocks/locale.js";
import { PmServiceError } from "./mocks/index.js";
import { DEFAULT_QUOTE_MODE, OUTCOMES, QUOTE_MODES } from "./types/index.js";
import { mountPmScenes, SCENE_IDS } from "./components/scenes/index.js";
const copy = {
    "zh-TW": {
        title: "預測市場", host: "返回 NGSS3", wallet: "錢包", lobby: "大廳", back: "返回預測市場",
        positions: "持倉", history: "交易記錄", nav: "底部導航", orders: "注單、持倉與交易記錄",
        close: "關閉注單面板", yes: "是", no: "否", points: "個百分點",
        notFound: "找不到這個事件。已返回大廳。", invalid: "所選盤口或方向無效，請重新選擇。",
        simulateError: "無法模擬大單。請選擇仍在交易且有足夠深度的盤口。", streamError: "行情訂閱失敗。",
        resetError: "無法重置模擬帳本。", resetDone: "模擬帳本已重置。",
    },
    "zh-CN": {
        title: "预测市场", host: "返回 NGSS3", wallet: "钱包", lobby: "大厅", back: "返回预测市场",
        positions: "持仓", history: "交易记录", nav: "底部导航", orders: "注单、持仓与交易记录",
        close: "关闭注单面板", yes: "是", no: "否", points: "个百分点",
        notFound: "找不到这个事件。已返回大厅。", invalid: "所选盘口或方向无效，请重新选择。",
        simulateError: "无法模拟大单。请选择仍在交易且有足够深度的盘口。", streamError: "行情订阅失败。",
        resetError: "无法重置模拟账本。", resetDone: "模拟账本已重置。",
    },
    en: {
        title: "Prediction Market", host: "Return to NGSS3", wallet: "Wallet", lobby: "Lobby", back: "All markets",
        positions: "Positions", history: "History", nav: "Bottom navigation", orders: "Order slip, positions and trade history",
        close: "Close order panel", yes: "Yes", no: "No", points: "pp",
        notFound: "Event unavailable. The lobby is open.", invalid: "This market or outcome is unavailable. Choose another outcome.",
        simulateError: "Couldn’t simulate a large trade. Choose an open market with enough depth.", streamError: "Couldn’t subscribe to quotes.",
        resetError: "Couldn’t reset the demo ledger.", resetDone: "Demo ledger reset.",
    },
};
const node = (id) => document.getElementById(id);
const framed = window.parent !== window && window.frameElement?.id === "pm-viewport";
const routeWindow = framed ? window.parent : window;
const readUrl = () => new URL(routeWindow.location.href);
const shellUrl = new URL("./index.html", location.href);
const walletNode = node("pm-wallet");
const header = document.querySelector(".pm-header");
const nav = node("pm-bottom-nav");
const positionsNav = node("pm-nav-positions");
const historyNav = node("pm-nav-history");
const rail = node("pm-rail");
const railClose = node("pm-rail-close");
const lobbyHost = node("pm-lobby");
const detailHost = node("pm-detail");
const eventTitle = node("pm-event-title");
const routeStatus = node("pm-route-status");
const simStatus = node("pm-simulation-status");
const lobbyLinks = [node("pm-back"), node("pm-nav-lobby")];
const hostLink = node("pm-in-home");
if (framed)
    hostLink.target = "_top";
const service = await browserDemoService();
const catalog = service.getCategories();
const initialEvents = service.listEvents();
const marketIds = initialEvents.flatMap(event => event.markets.map(market => market.marketId));
const newest = new Set(initialEvents.slice(-2).map(event => event.slug));
let locale = readLocale(readUrl());
let preview = "responsive";
let mode = readMode();
let query = {};
let events = initialEvents;
let spotlightEvents = initialEvents;
let featured = [];
let recentActivity = [];
let event = null;
let selection = null;
let wallet = service.getWallet();
let positions = service.getPositions();
let transactions = service.getTransactions();
let routeNotice = null;
let simMessage = null;
const sceneRoot = node("pm-scenes");
const sceneLink = node("pm-scene-link");
let scene;
let scenes;
let railOpen = false;
let sheetOpen = false;
let cutoffTimer;
let feedbackTimer;
let rafId;
let refreshPending = false;
function readMode() {
    const requested = readUrl().searchParams.get("odds");
    if (requested)
        return QUOTE_MODES.find(value => value === requested) ?? DEFAULT_QUOTE_MODE;
    try {
        return QUOTE_MODES.find(value => value === localStorage.getItem("ngss3.pm.odds")) ?? DEFAULT_QUOTE_MODE;
    }
    catch {
        return DEFAULT_QUOTE_MODE;
    }
}
function href(slug, chosen) {
    const url = new URL(shellUrl);
    const params = readUrl().searchParams;
    url.searchParams.set("lang", locale);
    url.searchParams.set("odds", mode);
    if (params.get("from") === "in") {
        url.searchParams.set("from", "in");
        if (params.get("host") === "source-themes")
            url.searchParams.set("host", "source-themes");
    }
    return pmLobbyHref(url, slug
        ? { kind: "event", eventSlug: slug, ...(chosen ? { selection: chosen } : {}) }
        : { kind: "lobby" });
}
function writeRoute(path, push) {
    if (path === routeWindow.location.href)
        return;
    if (push)
        routeWindow.history.pushState(null, "", path);
    else
        routeWindow.history.replaceState(null, "", path);
}
function readRoute() {
    window.clearTimeout(cutoffTimer);
    const params = readUrl().searchParams;
    scene = SCENE_IDS.find(id => readUrl().hash === `#/scene/${id}`);
    const slug = scene ? null : params.get("event");
    const id = params.get("market");
    const side = OUTCOMES.find(value => value === params.get("side"));
    event = null;
    selection = null;
    routeNotice = null;
    if (slug) {
        try {
            event = service.getEvent(slug);
        }
        catch (error) {
            if (!(error instanceof PmServiceError) || error.code !== "NOT_FOUND")
                throw error;
            routeNotice = "notFound";
        }
        if (id && side && event?.markets.some(market => market.marketId === id)) {
            selection = { eventSlug: slug, marketId: id, side };
        }
        else if (event && (id !== null || params.has("side")))
            routeNotice = "invalid";
    }
    else if (id !== null || params.has("side"))
        routeNotice = "invalid";
    writeRoute(href(event?.slug, selection ?? undefined) + (scene ? `#/scene/${scene}` : ""), false);
    scheduleCutoff();
}
function scheduleCutoff() {
    if (!event)
        return;
    const remaining = Date.parse(event.closesAt) - Date.now();
    if (remaining <= 0)
        return;
    cutoffTimer = window.setTimeout(() => {
        render();
        scheduleCutoff();
    }, Math.min(remaining, 2_147_483_647));
}
function refreshFeeds() {
    events = service.listEvents(query);
    spotlightEvents = service.listEvents();
    featured = service.listEvents({ tag: "featured" });
    recentActivity = spotlightEvents.flatMap(summary => {
        const detail = service.getEvent(summary.slug);
        return detail.recentWhaleTrades.map(trade => ({
            id: trade.tradeId,
            actor: `tr··${trade.tradeId.slice(-4)}`,
            eventSlug: detail.slug,
            eventTitle: detail.title,
            marketId: trade.marketId,
            outcome: trade.outcome,
            action: trade.side,
            amount: trade.amountUsd,
            currency: "USD",
            occurredAt: trade.timestamp,
        }));
    }).sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
}
function refreshLedger() {
    if (walletIsBlocked(service))
        return;
    wallet = service.getWallet();
    positions = service.getPositions();
    transactions = service.getTransactions();
    if (event && !service.listEvents().some(e => e.slug === event?.slug)) {
        event = null;
        selection = null;
        writeRoute(href(), false);
    }
    else if (event)
        event = service.getEvent(event.slug);
    refreshFeeds();
    render();
}
function scheduleRefresh() {
    if (refreshPending)
        return;
    refreshPending = true;
    queueMicrotask(() => {
        refreshPending = false;
        refreshLedger();
    });
}
function transaction(receipt) {
    if (receipt.wallet.sequence > wallet.sequence)
        wallet = receipt.wallet;
    scheduleRefresh();
}
function setMode(next) {
    mode = next;
    try {
        localStorage.setItem("ngss3.pm.odds", next);
    }
    catch {
        // The current route still carries the display mode.
    }
    writeRoute(href(event?.slug, selection ?? undefined) + (scene ? `#/scene/${scene}` : ""), false);
    render();
}
function move(slug, chosen) {
    const changed = !!scene || event?.slug !== slug;
    writeRoute(href(slug, chosen), changed);
    readRoute();
    render();
    if (changed)
        window.scrollTo(0, 0);
}
function choose(chosen, trigger) {
    if (!trigger && document.activeElement instanceof HTMLElement)
        trigger = document.activeElement;
    railOpen = true;
    move(chosen.eventSlug, chosen);
    if (!trigger || !trigger.getClientRects().length) {
        trigger = [...detailHost.querySelectorAll("button[data-market-id][data-side]")].find(button => button.dataset.marketId === chosen.marketId && button.dataset.side === chosen.side) ?? eventTitle;
    }
    betSlip.open("order", trigger);
}
function browse() {
    betSlip.close();
    railOpen = false;
    move();
    lobby.focus({ kind: "search" }, { preventScroll: true });
}
function reveal(tab, trigger) {
    if (scene) {
        scene = undefined;
        writeRoute(href(), true);
    }
    railOpen = true;
    render();
    betSlip.open(tab, trigger);
}
function closeRail() {
    railOpen = false;
    render();
    walletNode.focus({ preventScroll: true });
}
function feedback(message) {
    simMessage = message;
    window.clearTimeout(feedbackTimer);
    renderFeedback();
    feedbackTimer = window.setTimeout(() => {
        simMessage = null;
        renderFeedback();
    }, 4500);
}
async function simulate() {
    const current = event ?? (spotlightEvents[0] ? service.getEvent(spotlightEvents[0].slug) : null);
    const market = current?.markets.find(item => item.marketId === selection?.marketId) ?? current?.markets[0];
    if (!market)
        return;
    const side = selection?.side ?? "YES";
    try {
        const next = await service.simulateDemoWhaleTrade(market.marketId, side);
        const before = side === "YES" ? market.yesQuote : market.noQuote;
        const after = side === "YES" ? next.market.yesQuote : next.market.noQuote;
        feedback({ delta: (after.probPct ?? 0) - (before.probPct ?? 0), side });
        scheduleRefresh();
    }
    catch {
        feedback("simulateError");
    }
}
function renderFeedback() {
    const labels = copy[locale];
    simStatus.hidden = simMessage === null || sheetOpen;
    if (!simMessage || typeof simMessage === "string") {
        delete simStatus.dataset.direction;
        simStatus.textContent = simMessage ? labels[simMessage] : "";
        return;
    }
    const { delta, side } = simMessage;
    simStatus.dataset.direction = delta < 0 ? "down" : delta > 0 ? "up" : "flat";
    const points = new Intl.NumberFormat(locale, {
        minimumFractionDigits: 1, maximumFractionDigits: 1,
    }).format(Math.abs(delta));
    simStatus.textContent = `${side === "YES" ? labels.yes : labels.no} · ${delta < 0 ? "▼" : delta > 0 ? "▲" : "—"} ${points} ${labels.points}`;
}
const toolbar = DemoControls({
    changePreview(next) {
        preview = next;
        render();
    },
    openScenes() { routeWindow.location.assign(href() + "#/scene/independent"); },
    simulateTrade: simulate,
    async resetLedger() {
        try {
            await service.resetDemoLedger();
            feedback("resetDone");
            scheduleRefresh();
        }
        catch {
            feedback("resetError");
        }
    },
});
node("pm-tools").append(toolbar.element);
const language = localePicker(next => {
    locale = next;
    saveLocale(locale);
    writeRoute(href(event?.slug, selection ?? undefined) + (scene ? `#/scene/${scene}` : ""), false);
    render();
});
node("pm-language").append(language.element);
function lobbyProps() {
    return {
        catalog, events, featuredEvents: featured, spotlightEvents, newEventSlugs: newest, recentActivity,
        query, selection, mode, locale,
        onQueryChange(next) {
            query = next;
            events = service.listEvents(query);
            render();
        },
        onModeChange: setMode,
        onEventOpen(slug) {
            move(slug);
            eventTitle.focus({ preventScroll: true });
        },
        onSelectionChange: choose,
        getEventHref: slug => href(slug),
    };
}
function detailProps(current) {
    return {
        event: current, selection, quoteMode: mode, locale,
        onSelect(next, trigger) { choose({ eventSlug: current.slug, ...next }, trigger); },
        onOpenPositions(trigger) { reveal("positions", trigger); },
    };
}
const detailMode = OddsModeSwitcher({ mode, locale, onModeChange: setMode });
node("pm-detail-mode").append(detailMode.element);
const lobby = PmLobbyView(lobbyProps());
lobbyHost.append(lobby.element);
let detail = null;
const slipState = () => ({ event, selection, wallet, positions, transactions, locale });
const betSlip = AdaptiveBetSlipContainer(node("pm-ticket"), {
    service, state: slipState(), bottomNav: nav, onSelect: choose, onTransaction: transaction, onRefresh: scheduleRefresh,
    onOpenChange(open) {
        sheetOpen = open;
        toolbar.update(locale, preview, sheetOpen);
        renderFeedback();
        scheduleMeasure();
    },
    onBrowse: browse,
});
function render() {
    const labels = copy[locale];
    document.documentElement.lang = locale === "zh-TW" ? "zh-Hant-TW" : locale;
    document.title = labels.title;
    if (framed)
        routeWindow.dispatchEvent(new CustomEvent("pm:preview", { detail: { preview, locale } }));
    node("pm-return-text").textContent = labels.host;
    const legacy = readUrl().searchParams.get("host") === "source-themes" && readUrl().searchParams.get("from") === "in";
    hostLink.href = legacy ? `../source-themes/index.html?theme=IN&lang=${locale}` : `./ngss3.html?lang=${locale}`;
    lobbyLinks.forEach((link, index) => {
        link.href = href();
        link.textContent = index === 0 ? labels.back : labels.lobby;
    });
    nav.setAttribute("aria-label", labels.nav);
    lobbyLinks[1]?.toggleAttribute("aria-current", !event);
    if (!event)
        lobbyLinks[1]?.setAttribute("aria-current", "page");
    positionsNav.replaceChildren(document.createTextNode(labels.positions));
    positionsNav.setAttribute("aria-label", `${labels.positions} · ${positions.length}`);
    const badge = document.createElement("span");
    badge.className = "pm-position-count";
    badge.textContent = String(positions.length);
    badge.setAttribute("aria-hidden", "true");
    positionsNav.append(badge);
    historyNav.textContent = labels.history;
    rail.setAttribute("aria-label", labels.orders);
    railClose.setAttribute("aria-label", labels.close);
    railClose.textContent = "×";
    railClose.hidden = !railOpen;
    document.body.toggleAttribute("data-rail-open", railOpen);
    const amount = displayWallet(wallet, locale);
    walletNode.textContent = amount;
    walletNode.setAttribute("aria-label", `${labels.wallet} · ${amount}`);
    walletNode.disabled = false;
    walletNode.removeAttribute("aria-busy");
    walletNode.dataset.sequence = String(wallet.sequence);
    routeStatus.hidden = !routeNotice;
    routeStatus.textContent = routeNotice ? labels[routeNotice] : "";
    sceneRoot.hidden = !scene;
    rail.hidden = !!scene;
    node("pm-origin").textContent = { en: "Simulated prices & orders", "zh-TW": "模擬報價與交易", "zh-CN": "模拟报价与交易" }[locale];
    sceneLink.textContent = scene ? labels.back : { en: "Market scenarios", "zh-TW": "市場玩法", "zh-CN": "市场玩法" }[locale];
    sceneLink.href = href() + (scene ? "" : "#/scene/independent");
    if (framed)
        sceneLink.target = "_top";
    if (scene && !scenes)
        scenes = mountPmScenes(sceneRoot, {
            service, locale, scene,
            onNavigate(state) {
                scene = state.scene;
                const next = new URL(href());
                next.hash = `/scene/${scene}`;
                next.searchParams.set("lang", state.locale);
                writeRoute(next.href, true);
                locale = readLocale(next);
                saveLocale(locale);
                render();
            },
        });
    else if (!scene && scenes) {
        scenes.destroy();
        scenes = undefined;
    }
    else if (scene)
        scenes?.update({ locale, scene });
    lobbyHost.hidden = !!event || !!scene;
    detailHost.hidden = !event;
    lobby.update(lobbyProps());
    if (event) {
        eventTitle.textContent = getPmDisplayCopy(locale).eventTitle(event.slug, event.title);
        if (!detail) {
            detail = PmDetailView(detailProps(event));
            node("pm-detail-body").append(detail.element);
        }
        else
            detail.update(detailProps(event));
    }
    detailMode.update({ mode, locale, onModeChange: setMode });
    betSlip.update(slipState());
    language.update(locale);
    toolbar.update(locale, preview, sheetOpen);
    renderFeedback();
    scheduleMeasure();
}
function measure() {
    const layout = document.body;
    const headerHeight = header.getBoundingClientRect().height;
    const mobile = matchMedia("(max-width: 767px)").matches;
    const launcher = rail.querySelector(".pm-bs-launcher:not([hidden])");
    const obstacles = [nav, ...nav.querySelectorAll("*"), ...(mobile && launcher ? [launcher] : [])];
    const top = obstacles.reduce((min, obstacle) => {
        const box = obstacle.getBoundingClientRect();
        return box.width && box.height && box.top < innerHeight ? Math.min(min, box.top) : min;
    }, innerHeight);
    const clearance = Math.max(innerHeight - top, 0);
    layout.style.setProperty("--pm-header-height", `${headerHeight}px`);
    layout.style.setProperty("--pm-tools-bottom", `${Math.max(16, clearance + 8)}px`);
}
function scheduleMeasure() {
    if (rafId !== undefined)
        return;
    rafId = requestAnimationFrame(() => {
        rafId = undefined;
        measure();
    });
}
readRoute();
railOpen = !!selection;
refreshFeeds();
render();
const stopLedger = service.subscribeLedger(scheduleRefresh);
const sequences = new Map();
const socket = service.connectQuotes((message) => {
    if (message.type === "quote") {
        if (message.sequence <= (sequences.get(message.marketId) ?? 0))
            return;
        sequences.set(message.marketId, message.sequence);
        scheduleRefresh();
    }
    else if (message.type === "wallet") {
        if (message.wallet.sequence > wallet.sequence)
            scheduleRefresh();
    }
    else if (message.type === "error") {
        routeNotice = "streamError";
        scheduleRefresh();
    }
});
socket.send({ type: "subscribe", marketIds, wallet: true });
for (const link of lobbyLinks) {
    link.addEventListener("click", click => {
        if (click.button || click.ctrlKey || click.altKey || click.metaKey || click.shiftKey)
            return;
        click.preventDefault();
        browse();
    });
}
positionsNav.addEventListener("click", () => reveal("positions", positionsNav));
historyNav.addEventListener("click", () => reveal("history", historyNav));
walletNode.addEventListener("click", () => reveal("positions", walletNode));
railClose.addEventListener("click", closeRail);
routeWindow.addEventListener("hashchange", () => { readRoute(); render(); });
routeWindow.addEventListener("popstate", () => {
    locale = readLocale(readUrl());
    mode = readMode();
    betSlip.close();
    readRoute();
    railOpen = !!selection;
    render();
});
const resize = new ResizeObserver(scheduleMeasure);
resize.observe(header);
resize.observe(nav);
const launcher = rail.querySelector(".pm-bs-launcher");
if (launcher)
    resize.observe(launcher);
window.addEventListener("resize", scheduleMeasure);
window.visualViewport?.addEventListener("resize", scheduleMeasure);
window.addEventListener("pageshow", scheduleRefresh);
window.addEventListener("focus", scheduleRefresh);
window.addEventListener("pagehide", hide => {
    if (!hide.persisted) {
        scenes?.destroy();
        stopLedger();
        socket.close();
        service.close();
        resize.disconnect();
        window.clearTimeout(cutoffTimer);
        window.clearTimeout(feedbackTimer);
    }
});
