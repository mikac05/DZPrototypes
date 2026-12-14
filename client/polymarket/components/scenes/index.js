import { DeadlineTermStepChart, EventAnnotatedProbChart, FirstOccurrenceBucketChart, NegRiskLeaderboardAndTopLines, OrderedMacroBucketAndCountChart, RelatedSmallMultiples, SportsMatchSuite, StackedUnderlyingAndStrikeChart, quoteChips, setChartWidth, } from "../../charts/index.js";
import { formatTime } from "../../i18n/format.js";
import { LOCALE_NAMES, SCENE_LOCALES, marketName, registerSeedMarketLabels, sceneStrings } from "../../i18n/scenes.js";
import { sportsExamples, sportsResult, sportsRows, playerSamples } from "../../mocks/sports-examples.js";
import { sportsRegistryDocument } from "../../mocks/fixture-data.js";
import { getPmDisplayCopy } from "../../mocks/locale.js";
import { listDemoFixtures } from "../../mocks/scenario-fixtures.js";
import { clearSceneQuote, comboPanel } from "./combo.js";
import { SCENE_IDS, sideLabel } from "./context.js";
import { positionsPanel, reconciliationBar, settlementPanel, splitControl } from "./positions.js";
import { autoExitPanel, bookStepsPanel, depthPanel, orderTicket, ordersPanel, whalePanel } from "./trade.js";
import { button, h, section } from "./ui.js";
export { SCENE_IDS };
/** Fixture cases per scene. IDs are the frozen Wave 1 fixture identifiers. */
export const SCENE_FIXTURES = {
    independent: [["fx-01-independent-both-true", "both-yes"], ["fx-02-wide-spread-vwap", "wide-buy"]],
    ranked: [["fx-03-negrisk-other", "convert-other"]],
    deadline: [["fx-04-deadline-inversion", "skew-then-both-true"], ["fx-05-first-occurrence", "february"]],
    threshold: [["fx-06-touch-and-close", "touch-yes-close-no"], ["fx-07-price-ranges", "upper-bound"], ["up-down-tie", "tie-at-baseline"]],
    ordered: [["fx-08-rate-buckets", "minus-25"], ["fx-09-temperature-empty", "empty"], ["fx-10-mention-count", "five"]],
    sports: [["fx-11-sports-open-lock", "lock"], ...sportsExamples.map(e => ["fx-11-sports-open-lock", e.family])],
    combo: [["fx-12-combo-half-leg", "half"], ["fx-13-combo-void-leg", "void"], ["rfq-sell", "sell-expire-then-fill"]],
    orders: [["fx-14-fok-fak", "fok-reject"], ["fx-14-fok-fak", "fok-fill"], ["fx-14-fok-fak", "fak-partial"],
        ["fx-15-resting-and-post-only", "gtc-partial-cancel"], ["fx-15-resting-and-post-only", "gtd-too-soon"], ["fx-15-resting-and-post-only", "gtd-sell-expire"],
        ["fx-15-resting-and-post-only", "post-only-equal-ask"], ["fx-15-resting-and-post-only", "post-only-rest"], ["fx-15-resting-and-post-only", "post-only-fok"],
        ["fx-02-wide-spread-vwap", "wide-buy"], ["fx-18-whale-prefill", "prefill-then-fok"]],
    positions: [["fx-16-positions-claim", "dispute-half"], ["fx-16-positions-claim", "full-sell"], ["fx-17-auto-tp-sl", "take-profit"],
        ["fx-17-auto-tp-sl", "stop-loss"], ["fx-17-auto-tp-sl", "inside-band"], ["fx-17-auto-tp-sl", "wide-stop"], ["fx-03-negrisk-other", "convert-other"]],
};
const caseNames = {
    "both-yes": ["Both win", "兩項皆中", "两项皆中"],
    "wide-buy": ["Wide spread", "寬價差買入", "宽价差买入"],
    "convert-other": ["Convert with Other", "轉換與其他選項", "转换与其他选项"],
    "skew-then-both-true": ["Inverted deadlines", "期限報價倒掛", "期限报价倒挂"],
    "february": ["First in February", "二月首次發生", "二月首次发生"],
    "touch-yes-close-no": ["Touch vs close", "觸價與收盤", "触价与收盘"],
    "upper-bound": ["Upper boundary", "區間上限", "区间上限"],
    "tie-at-baseline": ["Baseline tie", "基準平手", "基准平手"],
    "minus-25": ["Rate cut 25 bp", "降息 25 基點", "降息 25 基点"],
    "empty": ["No temperature data", "溫度缺值", "温度缺值"],
    "five": ["Five mentions", "提及五次", "提及五次"],
    "lock": ["Trading suspended", "暫停交易", "暂停交易"],
    "MONEYLINE_2WAY": ["Two-way winner", "二選一勝負", "二选一胜负"],
    "RESULT_3WAY": ["Win / draw / loss", "勝平負", "胜平负"],
    "HANDICAP_SPREAD": ["Handicap", "讓分", "让分"],
    "TOTAL_OVER_UNDER": ["Total goals", "總進球大小", "总进球大小"],
    "EXACT_SCORE_MATRIX": ["Exact score", "準確比分", "准确比分"],
    "PLAYER_PROP_PROGRESS": ["Player points", "球員得分", "球员得分"],
    "PERIOD_OR_SERIES": ["Maps and series", "單局與系列賽", "单局与系列赛"],
    "OUTRIGHT_WINNER": ["Tournament winner", "冠軍", "冠军"],
    "half": ["Half payout", "半額派彩", "半额派彩"],
    "void": ["Void leg", "單腿作廢", "单腿作废"],
    "sell-expire-then-fill": ["Timed RFQ exit", "分時賣出詢價", "分时卖出询价"],
    "fok-reject": ["FOK rejection", "FOK 拒單", "FOK 拒单"],
    "fok-fill": ["FOK filled", "FOK 全成", "FOK 全成"],
    "fak-partial": ["FAK partial fill", "FAK 部分成交", "FAK 部分成交"],
    "gtc-partial-cancel": ["GTC partial, cancel", "GTC 部分成交撤單", "GTC 部分成交撤单"],
    "gtd-too-soon": ["GTD too soon", "GTD 效期太短", "GTD 有效期太短"],
    "gtd-sell-expire": ["GTD sell expiry", "GTD 賣單到期", "GTD 卖单到期"],
    "post-only-equal-ask": ["Post-only at ask", "掛單等於賣價", "挂单等于卖价"],
    "post-only-rest": ["Post-only rests", "只掛單成功", "只挂单成功"],
    "post-only-fok": ["Post-only with FOK", "FOK 與只掛單", "FOK 与只挂单"],
    "prefill-then-fok": ["Follow whale", "跟隨大單", "跟随大单"],
    "dispute-half": ["Disputed half payout", "爭議半額派彩", "争议半额派彩"],
    "full-sell": ["Sell all shares", "全部賣出", "全部卖出"],
    "take-profit": ["Take profit", "停利", "止盈"],
    "stop-loss": ["Stop loss", "停損", "止损"],
    "inside-band": ["Within limits", "未達觸發價", "未达触发价"],
    "wide-stop": ["Wide spread stop", "寬價差停損", "宽价差止损"],
};
const STYLE_ID = "pm-scenes-style";
const SEED = {
    g20: "g20-joint-statement", football: "football-final-over-two-goals", btc: "bitcoin-above-100000", eth: "ether-above-4000",
    award: "animated-feature-award", fed: "fed-interest-rate-decision-next-meeting",
};
function ensureStyles() {
    if (document.getElementById(STYLE_ID))
        return;
    const link = document.createElement("link");
    link.id = STYLE_ID;
    link.rel = "stylesheet";
    link.href = new URL("./scenes.css", import.meta.url).href;
    document.head.append(link);
}
function errorText(locale, error) {
    const t = sceneStrings(locale);
    const code = error?.code;
    if (code && t.comboError[code])
        return t.comboError[code];
    if (code && t.reason[code])
        return t.reason[code];
    const message = error instanceof Error ? error.message : String(error);
    return code ? `${t.error} (${code}): ${message}` : `${t.error}: ${message}`;
}
export function mountPmScenes(root, initial) {
    ensureStyles();
    let props = { ...initial };
    let scene = initial.scene ?? "independent";
    let selection = null;
    const draft = {};
    const errors = new Map();
    const keys = new Map();
    const session = [];
    let frame;
    let pendingFocus;
    let destroyed = false;
    const available = new Set(listDemoFixtures().map(f => `${f.id}|${f.caseId}`));
    registerSeedMarketLabels(initial.service.listEvents().flatMap(e => e.markets.map(m => [m.marketId, m.label])));
    root.classList.add("pms-root");
    const content = h("div", { class: "pms-shell" });
    const dialog = h("dialog", { class: "pms-dialog", "aria-labelledby": "pms-dialog-title" });
    root.replaceChildren(content, dialog);
    const confirm = ({ title, body, confirmLabel }) => new Promise(resolve => {
        const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const t = sceneStrings(props.locale);
        const cancel = button(t.cancel, () => dialog.close("cancel"));
        const ok = button(confirmLabel ?? t.confirm, () => dialog.close("ok"), { class: "pms-primary" });
        dialog.replaceChildren(h("h2", { id: "pms-dialog-title" }, title), typeof body === "string" ? h("p", {}, body) : body, h("div", { class: "pms-actions" }, cancel, ok));
        dialog.returnValue = "";
        dialog.addEventListener("close", () => {
            resolve(dialog.returnValue === "ok");
            queueMicrotask(() => {
                const key = opener?.dataset.focusKey;
                const target = (key && content.querySelector(`[data-focus-key="${CSS.escape(key)}"]`)) || (opener?.isConnected ? opener : null);
                target?.focus({ preventScroll: true });
            });
        }, { once: true });
        dialog.showModal();
        cancel.focus();
    });
    const fixtureState = () => {
        const active = props.service.getActiveDemoFixture();
        return active ? { id: active.id, caseId: active.caseId, nowMs: active.nowMs, definition: active.definition } : null;
    };
    const sceneFixture = () => {
        const active = fixtureState();
        return active && SCENE_FIXTURES[scene].some(([id, caseId]) => id === active.id && caseId === active.caseId) ? active : null;
    };
    const ctx = () => {
        const locale = props.locale;
        return {
            svc: props.service, locale, t: sceneStrings(locale), fixture: sceneFixture(), selection, draft,
            select(next) { selection = next; draft["ticket.stage"] = "edit"; delete draft["ticket.result"]; schedule(); },
            async run(key, task) {
                if (props.service.getDemoLedgerStatus() === "BLOCKED") {
                    errors.set(key, sceneStrings(props.locale).blocked);
                    schedule();
                    return undefined;
                }
                try {
                    const result = await task();
                    errors.delete(key);
                    schedule();
                    return result;
                }
                catch (error) {
                    errors.set(key, errorText(props.locale, error));
                    schedule();
                    return undefined;
                }
            },
            error: key => errors.get(key) ?? null,
            remember(receipt) { session.unshift(receipt); session.splice(20); },
            confirm, rerender: schedule,
            focusAfter(key) { pendingFocus = key; schedule(); },
            keyFor(scope) {
                let key = keys.get(scope);
                if (!key) {
                    key = `${scope}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
                    keys.set(scope, key);
                }
                return key;
            },
            forgetKey(scope) { keys.delete(scope); },
        };
    };
    function schedule() {
        if (destroyed || frame !== undefined)
            return;
        frame = requestAnimationFrame(() => { frame = undefined; render(); });
    }
    function render() {
        const active = document.activeElement;
        const focusKey = pendingFocus ?? (active && content.contains(active) ? active.dataset.focusKey : undefined);
        pendingFocus = undefined;
        const caret = active instanceof HTMLInputElement && active.type !== "checkbox" ? [active.selectionStart, active.selectionEnd] : null;
        const navScroll = content.querySelector(".pms-nav")?.scrollLeft ?? 0;
        // Main column width: two columns from 1024px of container width (side panel 360px + gap).
        const width = root.clientWidth || window.innerWidth;
        setChartWidth((width >= 1024 ? width - 360 - 24 : width) - 2 * 12 - 2 * 14 - 2);
        const c = ctx();
        if (selection && c.fixture && !c.fixture.definition.marketIds.includes(selection.marketId) && !isSeedTradable(selection.marketId))
            selection = null;
        if (!selection && c.fixture) {
            const first = c.fixture.definition.marketIds.find(id => id !== "待命名");
            if (first) {
                selection = { marketId: first, side: "YES" };
                c.selection = selection;
            }
        }
        content.replaceChildren(header(c), fixtureBar(c), h("div", { class: "pms-grid" }, h("div", { class: "pms-main" }, ...sceneBody(c)), h("aside", { class: "pms-side", "aria-label": c.t.trade }, orderTicket(c), scene === "positions" ? null : positionsPanel(c, { full: false }))), reconciliationBar(c));
        const nav = content.querySelector(".pms-nav");
        if (nav)
            nav.scrollLeft = navScroll;
        if (focusKey) {
            const target = content.querySelector(`[data-focus-key="${CSS.escape(focusKey)}"]`);
            if (target) {
                target.focus({ preventScroll: true });
                if (caret && target instanceof HTMLInputElement)
                    try {
                        target.setSelectionRange(caret[0], caret[1]);
                    }
                    catch { /* number inputs */ }
            }
        }
    }
    function isSeedTradable(marketId) {
        return !fixtureState() && props.service.listEvents().some(e => e.markets.some(m => m.marketId === marketId));
    }
    function header(c) {
        const { t } = c;
        const lang = h("select", { "aria-label": t.language, "data-focus-key": "lang" }, ...SCENE_LOCALES.map(l => {
            const option = h("option", { value: l }, LOCALE_NAMES[l]);
            option.selected = l === props.locale;
            return option;
        }));
        lang.addEventListener("change", () => {
            props = { ...props, locale: lang.value };
            props.onNavigate?.({ scene, locale: props.locale });
            schedule();
        });
        const nav = h("nav", { class: "pms-nav", "aria-label": t.scenes }, ...SCENE_IDS.map((id, i) => {
            const b = button(`${i + 1}. ${t.scene[id]}`, () => {
                if (scene === id)
                    return;
                clearSceneQuote();
                scene = id;
                selection = null;
                pendingFocus = `scene-${id}`;
                props.onNavigate?.({ scene, locale: props.locale });
                schedule();
            }, { "aria-current": scene === id ? "page" : null, "data-focus-key": `scene-${id}` });
            return b;
        }));
        const blocked = c.svc.getDemoLedgerStatus() === "BLOCKED" ? h("p", { class: "pms-error", role: "alert" }, t.blocked) : null;
        return h("header", { class: "pms-header" }, h("div", { class: "pms-title" }, h("h1", {}, t.appTitle), h("small", {}, t.appNote), h("label", { class: "pms-lang" }, h("span", {}, t.language), lang)), nav, blocked);
    }
    function fixtureBar(c) {
        const { t, locale } = c;
        const cases = SCENE_FIXTURES[scene].filter(([id, caseId]) => available.has(`${id}|${caseId}`));
        const chosen = draft[`case.${scene}`] ?? `${cases[0]?.[0]}|${cases[0]?.[1]}`;
        const select = h("select", { "data-focus-key": "case", "aria-label": t.fixture }, ...cases.map(([id, caseId]) => {
            const option = h("option", { value: `${id}|${caseId}` }, caseNames[caseId]?.[locale === "en" ? 0 : locale === "zh-TW" ? 1 : 2] ?? caseId);
            option.selected = `${id}|${caseId}` === chosen;
            return option;
        }));
        select.addEventListener("change", () => { draft[`case.${scene}`] = select.value; });
        const load = button(t.loadCase, () => void (async () => {
            const [id, caseId] = (draft[`case.${scene}`] ?? chosen).split("|");
            if (!(await confirm({ title: t.loadConfirmTitle, body: `${id} · ${caseId}\n${t.loadConfirmBody}` })))
                return;
            const loaded = await c.run("fixture", () => props.service.loadDemoFixture({ id, caseId, confirmReset: true }));
            if (loaded) {
                clearSceneQuote();
                errors.clear();
                keys.clear();
                selection = null;
                for (const k of Object.keys(draft))
                    if (!k.startsWith("case."))
                        delete draft[k];
                session.splice(0);
                schedule();
            }
        })(), { class: "pms-primary", "data-focus-key": "case.load" });
        const reset = button(t.resetSeed, () => void (async () => {
            if (!(await confirm({ title: t.resetSeed, body: t.resetConfirmBody })))
                return;
            if (await c.run("fixture", () => props.service.resetDemoLedger().then(() => true))) {
                clearSceneQuote();
                selection = null;
                schedule();
            }
        })(), { "data-focus-key": "case.reset" });
        const active = fixtureState();
        const points = active?.definition.observables.flatMap(o => o.points.map(p => Date.parse(p.at))).filter(at => at > active.nowMs).sort((a, b) => a - b) ?? [];
        const example = sportsExamples.find(e => e.family === active?.caseId);
        if (example && active)
            points.push(...playerSamples(example).map(p => Date.parse(p.at)).filter(at => at > active.nowMs));
        if (active?.id === "rfq-sell")
            points.push(...[20000, 40000].map(ms => Date.parse(active.definition.epoch) + ms).filter(at => at > active.nowMs));
        if (active)
            for (const order of props.service.getDemoOrders()) {
                if (order.effectiveExpiresAt && order.remainingShares > 0 && Date.parse(order.effectiveExpiresAt) > active.nowMs)
                    points.push(Date.parse(order.effectiveExpiresAt));
            }
        const next = points.sort((a, b) => a - b)[0];
        const advance = active ? button(next ? `${t.nextObservation} · ${formatTime(locale, next)}` : t.clockEnd, () => {
            if (next)
                void c.run("fixture", () => props.service.advanceDemoClock({ to: new Date(next).toISOString(), idempotencyKey: `clock-${active.id}-${next}` }));
        }, { disabled: !next, "data-focus-key": "clock.next" }) : null;
        return h("section", { class: "pms-fixture", "aria-label": t.fixture }, h("p", { class: "pms-hint" }, t.sceneHint[scene]), h("div", { class: "pms-fixture-row" }, h("label", { class: "pms-field is-inline" }, h("span", {}, t.fixture), select), load, reset), h("p", { class: "pms-muted" }, active ? `SYNTHETIC · ${t.activeCase}: ${active.id} · ${active.caseId} · ${t.clock} ${formatTime(locale, active.nowMs)} UTC` : t.noCase, " ", advance ?? ""), c.error("fixture") ? h("p", { class: "pms-error", role: "alert" }, c.error("fixture")) : null);
    }
    function quoteRow(c, marketId) {
        const lc = c.svc.getMarketLifecycle(marketId);
        const relation = c.fixture?.definition.relation;
        try {
            const basis = c.svc.getQuoteBasis(marketId, "YES");
            return {
                marketId, label: marketName(c.locale, marketId), reference: basis.referencePrice, referenceSource: basis.referenceSource,
                ask: basis.bestAsk, bid: basis.bestBid, wideSpread: basis.wideSpread,
                placeholder: !!relation?.negRisk.augmentedPlaceholders.includes(marketId),
                locked: lc.status !== "OPEN" || (lc.gate && lc.gate !== "AVAILABLE") ? lc.status : null,
            };
        }
        catch {
            return { marketId, label: marketName(c.locale, marketId), reference: null, referenceSource: "UNAVAILABLE", ask: null, bid: null, wideSpread: false };
        }
    }
    function seedRow(locale, marketId, label, quote) {
        return { marketId, label: getPmDisplayCopy(locale).marketLabel(marketId, label), reference: quote.referencePrice, referenceSource: quote.referenceSource, ask: quote.bestAsk, bid: quote.bestBid, wideSpread: quote.isWideSpread };
    }
    function seedSeries(event, marketId, label) {
        return { id: marketId, label, points: event.priceHistory.flatMap(point => point.series[marketId] === undefined ? [] : [{ t: point.t * 1000, p: point.series[marketId] }]) };
    }
    function marketsTable(c, options = {}) {
        const { t } = c;
        if (!c.fixture)
            return section(t.market, h("p", { class: "pms-muted" }, t.needFixture));
        const ids = c.fixture.definition.marketIds;
        return section(t.market, h("ul", { class: "pms-markets" }, ...ids.map(marketId => {
            const row = quoteRow(c, marketId);
            const lc = c.svc.getMarketLifecycle(marketId);
            const pick = (side) => button(sideLabel(t, side), () => c.select({ marketId, side }), {
                "aria-pressed": String(selection?.marketId === marketId && selection.side === side), disabled: !!row.placeholder,
                "aria-label": `${row.label} · ${sideLabel(t, side)}`, "data-focus-key": `pick-${marketId}-${side}`,
            });
            return h("li", { class: selection?.marketId === marketId ? "is-selected" : "" }, h("div", { class: "pms-pos-head" }, h("strong", {}, row.label), h("span", { class: `pms-tag is-${lc.status.toLowerCase()}` }, t.status[lc.status] ?? lc.status), row.placeholder ? h("span", { class: "pms-tag" }, t.placeholder) : null, lc.gate && lc.gate !== "AVAILABLE" ? h("span", { class: "pms-tag is-warn" }, t.gate[lc.gate]) : null), quoteChips(c.locale, row), h("div", { class: "pms-seg" }, pick("YES"), pick("NO")), options.split && !row.placeholder && lc.status === "OPEN" ? splitControl(c, marketId) : null);
        })));
    }
    function sceneBody(c) {
        const { t, locale, svc } = c;
        const f = c.fixture;
        const select = (marketId) => c.select({ marketId, side: "YES" });
        const seedPick = (marketId) => f ? undefined : () => c.select({ marketId, side: "YES" });
        const display = getPmDisplayCopy(locale);
        // Seed events carry Traditional Chinese copy; the shared display catalogue localizes titles and labels.
        const seed = (slug) => {
            try {
                const event = svc.getEvent(slug);
                return { ...event, title: display.eventTitle(event.slug, event.title), markets: event.markets.map(m => ({ ...m, label: display.marketLabel(m.marketId, m.label) })) };
            }
            catch {
                return null;
            }
        };
        switch (scene) {
            case "independent": {
                const g20 = seed(SEED.g20);
                const out = [];
                if (g20) {
                    const m = g20.markets[0];
                    out.push(EventAnnotatedProbChart({ locale, title: g20.title, series: seedSeries(g20, m.marketId, sideLabel(t, "YES")), timeZone: "UTC",
                        anchors: [...g20.recentWhaleTrades.slice(0, 4).map(w => ({ t: Date.parse(w.timestamp), label: `${t.whale} · ${w.outcome === "YES" ? t.yes : t.no} ${Math.round(w.amountUsd)} USD` }))] }));
                }
                const binaries = [SEED.football, SEED.btc, SEED.eth, SEED.g20].map(seed).filter((e) => !!e);
                out.push(RelatedSmallMultiples({ locale, items: binaries.map(e => {
                        const m = e.markets[0];
                        const pick = seedPick(m.marketId);
                        return { series: seedSeries(e, m.marketId, e.title), quote: seedRow(locale, m.marketId, m.label, m.yesQuote), ...(pick && { onSelect: pick }), selected: selection?.marketId === m.marketId };
                    }) }));
                out.push(marketsTable(c));
                if (f)
                    out.push(settlementPanel(c, f.definition.marketIds));
                return out;
            }
            case "ranked": {
                const out = [];
                if (f) {
                    const rel = f.definition.relation;
                    out.push(NegRiskLeaderboardAndTopLines({ locale, rows: f.definition.marketIds.map(id => quoteRow(c, id)), history: [], other: rel.negRisk.other,
                        shown: [], onToggleLine: () => undefined, onSelect: select, selected: selection?.marketId ?? null }));
                }
                const award = seed(SEED.award);
                if (award) {
                    const history = award.markets.map(m => seedSeries(award, m.marketId, m.label));
                    const shown = (draft["ranked.shown"] ?? history.slice(0, 4).map(s => s.id).join(",")).split(",").filter(Boolean);
                    out.push(NegRiskLeaderboardAndTopLines({ locale, rows: award.markets.map(m => seedRow(locale, m.marketId, m.label, m.yesQuote)), history,
                        other: award.markets.find(m => /other/.test(m.marketId))?.marketId ?? null, shown,
                        onToggleLine: id => { const next = shown.includes(id) ? shown.filter(x => x !== id) : [...shown, id].slice(-4); draft["ranked.shown"] = next.join(","); schedule(); },
                        onSelect: id => { if (!f)
                            select(id); }, selected: f ? null : selection?.marketId ?? null }));
                }
                out.push(marketsTable(c));
                if (f)
                    out.push(settlementPanel(c, f.definition.marketIds));
                return out;
            }
            case "deadline": {
                const out = [];
                if (f?.id === "fx-04-deadline-inversion") {
                    const predicates = f.definition.observables[0]?.predicateByMarket ?? {};
                    const rows = (f.definition.relation.orderedMarketIds ?? f.definition.marketIds).map(id => ({
                        ...quoteRow(c, id), deadline: predicates[id]?.timestamp ?? f.definition.epoch,
                    }));
                    const skew = rows.some(r => { try {
                        return svc.getQuoteBasis(r.marketId, "YES").monotonicitySkew;
                    }
                    catch {
                        return false;
                    } });
                    out.push(DeadlineTermStepChart({ locale, rows, skew, onSelect: select, selected: selection?.marketId ?? null, timeZone: f.definition.observables[0]?.timeZone ?? "UTC" }));
                }
                if (f?.id === "fx-05-first-occurrence") {
                    const ids = f.definition.relation.orderedMarketIds ?? f.definition.marketIds;
                    out.push(FirstOccurrenceBucketChart({ locale, rows: ids.map(id => quoteRow(c, id)), observedId: ids.find(id => svc.getObservedOutcome(id) === "YES") ?? null, onSelect: select, selected: selection?.marketId ?? null }));
                }
                for (const series of f ? svc.getObservableSeries(f.definition.marketIds[0]) : []) {
                    out.push(OrderedMacroBucketAndCountChart({ locale, rows: [], series, referenceValue: null, observedId: null, onSelect: select, selected: null, countMode: true }));
                }
                if (!f)
                    out.push(section(t.deadlineSteps, h("p", { class: "pms-muted" }, t.needFixture)));
                out.push(marketsTable(c));
                if (f)
                    out.push(settlementPanel(c, f.definition.marketIds));
                return out;
            }
            case "threshold": {
                const out = [];
                if (f) {
                    const series = svc.getObservableSeries(f.definition.marketIds[0])[0];
                    if (series) {
                        const thresholds = Object.entries(series.predicateByMarket).flatMap(([id, p]) => p.kind === "THRESHOLD" && !id.startsWith("range")
                            ? [{ value: p.value, sample: p.sample, label: `${marketName(locale, id)} (${p.sample === "TOUCH" ? t.touchLine : t.closeLine})` }]
                            : p.kind === "UP_DOWN" ? [{ value: p.baseline, sample: "CUTOFF", label: marketName(locale, id) }] : []);
                        const ranges = f.definition.marketIds.filter(id => id.startsWith("range"));
                        out.push(StackedUnderlyingAndStrikeChart({
                            locale, title: `${f.id} · ${t.underlying}`, probability: [],
                            currentReference: f.definition.marketIds.slice(0, 4).map(id => ({ label: marketName(locale, id), p: quoteRow(c, id).reference })),
                            underlying: { points: series.points.map(p => ({ t: Date.parse(p.at), v: p.value })), unit: series.unit, timeZone: series.timeZone, source: series.source, start: series.start, status: series.status, thresholds },
                            ...(ranges.length && { ranges: { rows: ranges.map(id => quoteRow(c, id)), onSelect: select, selected: selection?.marketId ?? null } }),
                        }));
                    }
                }
                const btc = seed(SEED.btc);
                const scenario = svc.getPlayScenarios().find(s => s.scenarioId === "crypto-thresholds");
                if (btc && scenario?.observation) {
                    const obs = scenario.observation;
                    const m = btc.markets[0];
                    const thresholds = scenario.markets.flatMap(sm => sm.predicate.kind === "THRESHOLD" ? [{ value: sm.predicate.value, sample: sm.predicate.sample, label: m.label }] : []);
                    out.push(StackedUnderlyingAndStrikeChart({ locale, title: btc.title, probability: [seedSeries(btc, m.marketId, t.probability)], currentReference: [],
                        underlying: { points: obs.samples.map(p => ({ t: p.t * 1000, v: p.value })), unit: obs.unit, timeZone: obs.timezone, source: obs.source, start: obs.samples[0]?.value ?? null, status: obs.state, thresholds } }));
                }
                out.push(marketsTable(c));
                if (f)
                    out.push(settlementPanel(c, f.definition.marketIds));
                return out;
            }
            case "ordered": {
                const out = [];
                if (f) {
                    const series = svc.getObservableSeries(f.definition.marketIds[0])[0] ?? null;
                    const low = (id) => { const p = series?.predicateByMarket[id]; return p?.kind === "RANGE" ? p.low : p?.kind === "THRESHOLD" ? p.value : 0; };
                    const ids = [...f.definition.marketIds].sort((a, b) => low(a) - low(b));
                    out.push(OrderedMacroBucketAndCountChart({ locale, rows: ids.map(id => quoteRow(c, id)), series,
                        referenceValue: series?.unit === "BASIS_POINTS" ? 0 : series?.unit === "CELSIUS" ? 30 : null,
                        observedId: ids.find(id => svc.getObservedOutcome(id) === "YES") ?? null, onSelect: select, selected: selection?.marketId ?? null, countMode: f.id === "fx-10-mention-count" }));
                }
                else
                    out.push(section(t.orderedBuckets, h("p", { class: "pms-muted" }, t.needFixture)));
                out.push(marketsTable(c));
                if (f)
                    out.push(settlementPanel(c, f.definition.marketIds));
                return out;
            }
            case "sports": {
                const out = [];
                const registry = sportsRegistryDocument;
                const counts = { total: registry.length, mapped: registry.filter(r => r.status === "MAPPED").length, open: registry.filter(r => r.status === "OPEN").length, basic: registry.filter(r => r.degradation === "BASIC_BINARY_QUOTE").length };
                const mappings = registry.filter(r => ["moneyline", "spreads", "totals", "child_moneyline"].includes(r.id));
                const example = sportsExamples.find(e => e.family === f?.caseId);
                if (example && f) {
                    const rows = sportsRows(example);
                    const samples = playerSamples(example).filter(p => Date.parse(p.at) <= f.nowMs);
                    const chosen = rows.find(r => r.id === c.selection?.marketId) ?? rows[0];
                    const lc = svc.getMarketLifecycle(chosen.id);
                    out.push(SportsMatchSuite({ locale, title: example.family.replaceAll("_", " "), gate: lc.gate ?? "AVAILABLE",
                        lifecycleLabel: "SYNTHETIC · 07", timeline: null, line: null,
                        heatmap: example.matrix ? { max: 2, selected: selection, resolve(home, away) {
                                const row = rows.find(r => r.home === home && r.away === away);
                                return row ? { marketId: row.id, side: "YES", label: row.id, ask: svc.getQuoteBasis(row.id, "YES").bestAsk } : null;
                            }, onPick: cell => c.select({ marketId: cell.marketId, side: cell.side }) } : null,
                        players: example.player && samples.length ? [{ label: example.player.id, current: samples.at(-1).value, target: example.player.line }] : [],
                        mappings, registryCounts: counts }));
                    out.push(section("SYNTHETIC_DEMO · 07", ...rows.map(row => {
                        const result = sportsResult(example, row, f.nowMs);
                        return h("div", { class: "pms-actions" }, button(row.id, () => c.select({ marketId: row.id, side: "YES" })), h("span", {}, result ? t.resolution[result] : t.status.PENDING), result && svc.getMarketLifecycle(row.id).status === "OPEN" ? button(t.status.PROPOSED, () => void c.run(row.id, () => svc.setMarketLifecycle({ marketId: row.id, status: "PROPOSED", resolution: result, idempotencyKey: c.keyFor(row.id) }))) : null);
                    })));
                }
                else if (f) {
                    const marketId = f.definition.marketIds[0];
                    const lc = svc.getMarketLifecycle(marketId);
                    const series = svc.getObservableSeries(marketId);
                    // The lock banner follows the service gate; a delayed feed alone shows as a data badge on the timeline.
                    out.push(SportsMatchSuite({ locale, title: `${f.id} · ${marketName(locale, marketId)}`, gate: lc.gate ?? "AVAILABLE",
                        lifecycleLabel: t.status[lc.status] ?? lc.status,
                        timeline: series.length ? { series: series.map((s, i) => ({ label: i ? t.away : t.home, points: s.points.map(p => ({ t: Date.parse(p.at), v: p.value })) })), unit: series[0].unit, timeZone: series[0].timeZone, source: series[0].source } : null,
                        line: null, heatmap: null, players: [], mappings, registryCounts: counts }));
                }
                const football = seed(SEED.football);
                const scenario = svc.getPlayScenarios().find(s => s.scenarioId === "football-total");
                if (!f && football && scenario?.observation) {
                    const m = football.markets[0];
                    const predicate = scenario.markets[0]?.predicate;
                    const line = predicate?.kind === "THRESHOLD" ? predicate.value : 3;
                    const goals = scenario.observation.samples;
                    const lc = svc.getMarketLifecycle(m.marketId);
                    out.push(SportsMatchSuite({ locale, title: football.title, gate: lc.gate ?? "AVAILABLE", lifecycleLabel: t.status[lc.status] ?? lc.status,
                        timeline: { series: [{ label: t.score, points: goals.map(p => ({ t: p.t * 1000, v: p.value })) }], unit: scenario.observation.unit, timeZone: scenario.observation.timezone, source: scenario.observation.source },
                        line: { label: marketName(locale, m.marketId, m.label), current: goals.at(-1)?.value ?? 0, line, unit: null },
                        heatmap: null, players: [], mappings, registryCounts: counts }));
                }
                out.push(marketsTable(c));
                out.push(h("details", { class: "pms-card" }, h("summary", {}, `${t.registry} · 309 OPEN`), h("ul", {}, ...registry.map(row => h("li", {}, h("code", {}, row.id), " · ", row.degradation)))));
                if (f) {
                    const results = example ? new Map(sportsRows(example).map(row => [row.id, sportsResult(example, row, f.nowMs)])) : undefined;
                    out.push(settlementPanel(c, f.definition.marketIds, results));
                }
                return out;
            }
            case "combo":
                return [comboPanel(c), marketsTable(c), f ? settlementPanel(c, f.definition.marketIds) : null];
            case "orders":
                return [depthPanel(c), bookStepsPanel(c), marketsTable(c, { split: f?.caseId === "gtd-sell-expire" }), ordersPanel(c), whalePanel(c)];
            case "positions":
                return [marketsTable(c, { split: true }), f ? settlementPanel(c, f.definition.marketIds) : null, bookStepsPanel(c), autoExitPanel(c), positionsPanel(c, { full: true }), sessionReceipts(c)];
        }
    }
    function sessionReceipts(c) {
        const { t, locale } = c;
        return section(t.receipts, session.length ? h("ul", { class: "pms-list" }, ...session.map(r => h("li", {}, h("strong", {}, r.kind), h("small", {}, `${formatTime(locale, r.at)} · ${r.text}`)))) : h("p", { class: "pms-muted" }, t.noReceipts));
    }
    const unsubscribe = props.service.subscribeLedger(schedule);
    render();
    return {
        update(next) {
            props = { ...props, ...next };
            if (next.scene && next.scene !== scene) {
                clearSceneQuote();
                scene = next.scene;
                selection = null;
            }
            schedule();
        },
        destroy() {
            destroyed = true;
            clearSceneQuote();
            unsubscribe();
            if (frame !== undefined)
                cancelAnimationFrame(frame);
            root.replaceChildren();
            root.classList.remove("pms-root");
        },
    };
}
