import { calculateCashOutQuote, calculateDisplayQuote, calculateVwapQuote, normalizeOrderBook, sweepLevels } from "../engine/index.js";
import { moneyCents, priceTrade, sameShares } from "../engine/trade.js";
import { EVENT_SORTS, OUTCOMES } from "../types/index.js";
import { DEFAULT_PM_LOCALE } from "../types/locale.js";
import { createFixtureEvents, createFixturePositions, getFixtureCategories, PLATFORM_CONFIG } from "./fixtures.js";
import { getPmDisplayCopy } from "./locale.js";
import { decodeLedger } from "./ledger.js";
import { ComboDomain } from "./combos.js";
import { buildQuoteBasis, hasDeadlineSkew } from "../engine/quote-basis.js";
import { emptyLifecycle } from "./lifecycle-state.js";
import { createAcceptancePlayFixtures } from "./play-fixtures.js";
import { DEMO_FIXTURE_EPOCH, buildDemoFixture } from "./scenario-fixtures.js";
import { evaluateObservableAt } from "../engine/observations.js";
import { openJournal, postJournal, reconcileJournal, verifyJournalState } from "../ledger/journal.js";
const errorStatus = {
    INVALID_REQUEST: 400, NOT_FOUND: 404, EVENT_CLOSED: 409, INVALID_STAKE: 422, STALE_QUOTE: 409,
    INSUFFICIENT_LIQUIDITY: 409, INSUFFICIENT_BALANCE: 409, IDEMPOTENCY_CONFLICT: 409,
};
export class PmServiceError extends Error {
    code;
    status;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = "PmServiceError";
        this.status = errorStatus[code];
    }
    toJSON() {
        return { code: this.code, message: this.message };
    }
}
function newGeneration() {
    return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
function asMinorUnits(amount) {
    if (!Number.isFinite(amount))
        return null;
    const scaled = amount * 100;
    const nearest = Math.round(scaled);
    return Number.isSafeInteger(nearest) && Math.abs(scaled - nearest) <= 1e-8 ? nearest : null;
}
const sideBook = (market, side) => side === "YES" ? market.orderBookYes : market.orderBookNo;
const searchCopies = [getPmDisplayCopy(DEFAULT_PM_LOCALE), getPmDisplayCopy("en")];
function matchesEvent(event, term) {
    if (!term)
        return true;
    const labels = [event.title, event.originalTitle, event.slug, ...event.markets.map(market => market.label)];
    for (const copy of searchCopies) {
        labels.push(copy.eventTitle(event.slug, event.title));
        for (const market of event.markets)
            labels.push(copy.marketLabel(market.marketId, market.label));
    }
    return labels.some(label => label.toLowerCase().includes(term));
}
export class MockPolymarketService {
    ledger;
    now;
    ttl;
    tickInterval;
    events = new Map();
    markets = new Map();
    positions = new Map();
    quotes = new Map();
    placed = new Map();
    redeemed = new Map();
    trades = new Map();
    tradeQuotes = new Map();
    ledgerListeners = new Set();
    stopLedger;
    ledgerRaw = null;
    ledgerBlocked = false;
    checkpoint;
    ledgerNoticePending = false;
    lifecycleState = emptyLifecycle();
    customFixtures;
    lifecycle;
    originalFixtures;
    activeFixture;
    standardSlugs = new Set();
    journal;
    auditAnchor;
    pendingEconomics = { walletCents: 0, costCents: 0, realizedCents: 0, feeCents: 0 };
    subscribers = new Set();
    deliveries = [];
    flushing = false;
    balanceMinor;
    walletSequence = 1;
    sequence = 1;
    nextId = 0;
    nextQuote = 0;
    nextMarket = 0;
    initialBalance;
    quoteNamespace = newGeneration();
    generation = newGeneration();
    seedAt;
    timer;
    constructor(options = {}, ledger) {
        this.ledger = ledger;
        const clock = options.now ?? Date.now;
        this.now = () => this.activeFixture?.nowMs ?? clock();
        this.ttl = options.quoteTtlMs ?? 15_000;
        this.tickInterval = options.tickIntervalMs ?? 8000;
        const initial = asMinorUnits(options.initialBalance ?? 2500);
        if (initial === null || initial < 0 || !Number.isSafeInteger(this.ttl) || this.ttl <= 0 ||
            !Number.isSafeInteger(this.tickInterval) || this.tickInterval < 0 || this.tickInterval > 2_147_483_647) {
            throw new RangeError("Invalid mock service options");
        }
        this.initialBalance = this.balanceMinor = initial;
        this.seedAt = this.now();
        this.originalFixtures = this.customFixtures = options.playFixtures ? structuredClone(options.playFixtures) : undefined;
        this.lifecycle = new ComboDomain({
            now: () => this.now(), id: prefix => this.id(prefix), state: () => this.lifecycleState,
            fixtures: () => this.playFixtures(), market: id => this.market(id),
            position: id => this.positions.get(id), savePosition: position => this.positions.set(position.positionId, position),
            positionsForMarket: id => [...this.positions.values()].filter(position => position.marketId === id),
            removePosition: id => this.positions.delete(id), viewPosition: position => this.positionSnapshot(position),
            wallet: () => this.walletSnapshot(), moveWallet: cents => this.moveWallet(cents),
            positionFee: id => this.journal.acquisitionFees[id] ?? 0,
            setPositionFee: (id, cents) => this.setPositionFee(id, cents),
            bookEconomics: economics => this.bookEconomics(economics),
            updateBook: (id, side, book) => this.updateMarket(this.market(id), side, book, this.now()),
        });
        this.initialize(this.seedAt);
        this.resetJournal();
        if (ledger) {
            this.generation = "initial";
            this.checkpoint = this.captureLedger();
            this.syncLedger();
            this.stopLedger = ledger.subscribe(() => this.syncLedger());
        }
    }
    initialize(now) {
        const standard = createFixtureEvents(now);
        this.standardSlugs = new Set(standard.map(event => event.slug));
        const events = [...standard, ...structuredClone(this.customFixtures?.events ?? [])];
        if (new Set(events.map(event => event.slug)).size !== events.length ||
            new Set(events.flatMap(event => event.markets.map(market => market.marketId))).size !==
                events.reduce((count, event) => count + event.markets.length, 0)) {
            throw new RangeError("Fixture event slugs and market IDs must be unique");
        }
        this.events = new Map(events.map(event => [event.slug, event]));
        this.positions = new Map((this.activeFixture ? [] : createFixturePositions(standard, now)).map(position => [position.positionId, position]));
        this.markets.clear();
        for (const event of events) {
            for (const market of event.markets) {
                this.markets.set(market.marketId, {
                    event, market, seedBook: { YES: market.orderBookYes, NO: market.orderBookNo }, manualOutcomes: new Set(),
                });
            }
        }
    }
    playFixtures() {
        const base = createAcceptancePlayFixtures(this.seedAt);
        const scenarios = new Map(base.scenarios.map(scenario => [scenario.scenarioId, scenario]));
        const makers = new Map(base.makers?.map(maker => [maker.makerId, maker]));
        for (const scenario of this.customFixtures?.scenarios ?? [])
            scenarios.set(scenario.scenarioId, scenario);
        for (const maker of this.customFixtures?.makers ?? [])
            makers.set(maker.makerId, this.activeFixture?.id === "rfq-sell" && maker.makerId === "fixture-maker"
                ? { ...maker, exitStartsAt: Date.parse(DEMO_FIXTURE_EPOCH) + 40_000 } : maker);
        return { scenarios: [...scenarios.values()], makers: [...makers.values()] };
    }
    getPlayScenarios() {
        this.syncLedger();
        return structuredClone([...this.playFixtures().scenarios]);
    }
    getDemoReservations() {
        this.syncLedger();
        return this.lifecycle.reservations();
    }
    getDemoOrders() {
        this.syncLedger();
        return structuredClone(this.lifecycle.orders());
    }
    submitDemoOrder(request) {
        return this.lifecycleCommand("order", request, () => this.lifecycle.submit(request));
    }
    cancelDemoOrder(request) {
        return this.lifecycleCommand("cancel", request, () => this.lifecycle.cancel(request.orderId));
    }
    advanceDemoOrders(request) {
        return this.lifecycleCommand("advance", request, () => this.lifecycle.advance(request.marketId));
    }
    getMarketLifecycle(marketId) {
        this.syncLedger();
        return structuredClone(this.lifecycle.lifecycle(marketId));
    }
    getManagerHistory() {
        this.syncLedger();
        return structuredClone(this.lifecycleState.managerHistory ?? []).reverse();
    }
    moderateMarket(request) {
        return this.lifecycleCommand("manager", request, () => {
            const current = this.lifecycle.lifecycle(request.marketId);
            const event = this.market(request.marketId).event;
            if (this.activeFixture || !this.standardSlugs.has(event.slug) || this.now() >= Date.parse(event.closesAt) ||
                !request.reason.trim() || request.reason.length > 120 || current.version !== request.version ||
                !(current.status === "OPEN" && request.status === "PAUSED" ||
                    current.status === "PAUSED" && request.status === "OPEN")) {
                throw new PmServiceError("INVALID_REQUEST", "Review the current market state and reason");
            }
            const result = this.lifecycle.changeLifecycle(request);
            (this.lifecycleState.managerHistory ??= []).push({
                marketId: request.marketId, previous: current.status, status: request.status,
                updatedAt: result.updatedAt, version: result.version, reason: request.reason.trim(),
            });
            return result;
        });
    }
    setMarketLifecycle(request) {
        return this.lifecycleCommand("status", request, () => this.lifecycle.changeLifecycle(request));
    }
    setDemoMarketGate(request) {
        return this.lifecycleCommand("gate", request, () => this.lifecycle.marketGate(request.marketId, request.gate));
    }
    getActiveDemoFixture() {
        this.syncLedger();
        return this.activeFixture ? { ...this.activeFixture, definition: buildDemoFixture(this.activeFixture.id, this.activeFixture.caseId).definition } : null;
    }
    loadDemoFixture(request) {
        return this.runLedgerMutation(() => {
            this.syncLedger();
            this.assertLedgerWrite();
            if (request.confirmReset !== true)
                throw new PmServiceError("INVALID_REQUEST", "Confirm replacing the demo ledger");
            const { definition, bundle } = buildDemoFixture(request.id, request.caseId);
            const checkpoint = this.captureLedger();
            try {
                this.activeFixture = { id: request.id, caseId: request.caseId, nowMs: Date.parse(definition.epoch) };
                this.customFixtures = bundle;
                this.resetLedgerState(10000);
                return definition;
            }
            catch (error) {
                if (!this.ledger)
                    this.restoreLedger(checkpoint);
                throw error;
            }
        });
    }
    advanceDemoClock(request) {
        return this.lifecycleCommand("clock", request, () => {
            const time = Date.parse(request.to);
            if (!this.activeFixture || !Number.isFinite(time) || time < this.activeFixture.nowMs) {
                throw new PmServiceError("INVALID_REQUEST", "The active fixture clock only moves forward");
            }
            this.activeFixture = { ...this.activeFixture, nowMs: time };
            const orders = this.lifecycle.advance();
            this.lifecycle.advanceAuto();
            return orders;
        });
    }
    getObservableSeries(marketId) {
        const fixture = this.getActiveDemoFixture();
        if (!fixture || !fixture.definition.marketIds.includes(marketId))
            return [];
        const gate = this.lifecycle.lifecycle(marketId).gate;
        return fixture.definition.observables.map(series => ({
            ...series,
            ...(gate && gate !== "AVAILABLE" && { status: gate }),
            points: series.points.filter(point => Date.parse(point.at) <= fixture.nowMs),
        }));
    }
    getObservedOutcome(marketId) {
        const fixture = this.getActiveDemoFixture();
        if (!fixture || !fixture.definition.marketIds.includes(marketId))
            return null;
        const gate = this.lifecycle.lifecycle(marketId).gate;
        if (gate && gate !== "AVAILABLE")
            return null;
        const relation = fixture.definition.relation;
        for (const series of fixture.definition.observables) {
            const observed = evaluateObservableAt(series, marketId, fixture.nowMs, relation);
            if (observed !== null)
                return observed;
        }
        return null;
    }
    splitPosition(request) {
        return this.lifecycleCommand("split", request, () => this.lifecycle.split(request));
    }
    mergePositions(request) {
        return this.lifecycleCommand("merge", request, () => this.lifecycle.merge(request));
    }
    convertNegativeRisk(request) {
        return this.lifecycleCommand("convert", request, () => this.lifecycle.convert(request));
    }
    claimPosition(request) {
        return this.lifecycleCommand("claim", request, () => this.lifecycle.claim(request.positionId));
    }
    previewPositionOperation(request) {
        this.syncLedger();
        return this.lifecycle.preview(request);
    }
    getAutoExits() {
        this.syncLedger();
        return structuredClone(this.lifecycle.autoExits());
    }
    setAutoExit(request) {
        return this.lifecycleCommand("auto-exit", request, () => this.lifecycle.setAutoExit(request));
    }
    cancelAutoExit(request) {
        return this.lifecycleCommand("cancel-auto", request, () => this.lifecycle.cancelAutoExit(request.ruleId));
    }
    advanceAutoExits(request) {
        return this.lifecycleCommand("advance-auto", request, () => this.lifecycle.advanceAuto(request.marketId));
    }
    quoteCombo(request) {
        this.syncLedger();
        return this.lifecycle.quoteCombo(request);
    }
    async executeCombo(request) {
        const receipt = await this.lifecycleCommand("combo-execute", request, () => this.lifecycle.executeCombo(request.quoteId));
        this.lifecycle.forgetComboQuote(request.quoteId);
        return receipt;
    }
    getCombos() {
        this.syncLedger();
        return structuredClone(this.lifecycle.combos());
    }
    getComboTransactions() {
        this.syncLedger();
        return structuredClone(this.lifecycle.comboReceipts());
    }
    claimCombo(request) {
        return this.lifecycleCommand("combo-claim", request, () => this.lifecycle.claimCombo(request.comboId));
    }
    getSettlementRelation(marketId) {
        this.syncLedger();
        const scenario = this.playFixtures().scenarios.find(item => item.markets.some(market => market.marketId === marketId));
        this.market(marketId);
        if (scenario?.relationSpec)
            return structuredClone(scenario.relationSpec);
        const exclusive = scenario?.relationship === "EXCLUSIVE_EXHAUSTIVE";
        return {
            kind: exclusive ? "MUTUALLY_EXCLUSIVE_EXHAUSTIVE" : scenario?.relationship === "CUMULATIVE" ? "CUMULATIVE_DEADLINE" : "INDEPENDENT",
            marketIds: scenario?.markets.map(market => market.marketId) ?? [marketId], exclusive, exhaustive: exclusive,
            negRisk: {
                qualified: !!scenario?.negativeRisk, groupId: scenario?.negativeRisk?.groupId ?? null,
                named: [...(scenario?.negativeRisk?.conversionMarketIds ?? [])], other: null, augmentedPlaceholders: [],
            },
        };
    }
    getQuoteBasis(marketId, side, shares) {
        this.syncLedger();
        if (!OUTCOMES.includes(side))
            throw new PmServiceError("INVALID_REQUEST", "Invalid outcome");
        const relation = this.getSettlementRelation(marketId);
        const prices = Object.fromEntries(relation.marketIds.map(id => [id, this.market(id).market.yesQuote.referencePrice]));
        return buildQuoteBasis(this.market(marketId).market, side, shares, hasDeadlineSkew(relation, prices));
    }
    prepareWhaleQuickSelection(tradeId) {
        this.syncLedger();
        const trade = [...this.events.values()].flatMap(event => event.recentWhaleTrades).find(item => item.tradeId === tradeId);
        if (!trade || trade.side !== "BUY")
            throw new PmServiceError("NOT_FOUND", "Buy trade not found");
        this.lifecycle.assertTradable(trade.marketId);
        const basis = this.getQuoteBasis(trade.marketId, trade.outcome);
        if (basis.bestAsk === null)
            throw new PmServiceError("INSUFFICIENT_LIQUIDITY", "No executable ask");
        return { tradeId, marketId: trade.marketId, side: trade.outcome, action: "BUY", limitPrice: basis.bestAsk, bookVersion: basis.bookVersion };
    }
    submitWhaleFollow(request) {
        return this.lifecycleCommand("whale-follow", request, () => {
            const actual = this.prepareWhaleQuickSelection(request.selection.tradeId);
            if (actual.marketId !== request.selection.marketId || actual.side !== request.selection.side ||
                actual.limitPrice !== request.selection.limitPrice || actual.bookVersion !== request.selection.bookVersion) {
                throw new PmServiceError("STALE_QUOTE", "The whale selection needs a refreshed quote");
            }
            return this.lifecycle.submit({ ...actual, shares: request.shares, type: "FOK", idempotencyKey: request.idempotencyKey });
        });
    }
    runLedgerMutation(task) {
        return Promise.resolve().then(task);
    }
    assertLedgerWrite() {
        if (this.ledgerBlocked)
            throw new PmServiceError("INVALID_REQUEST", "The saved demo ledger could not be read");
    }
    getDemoLedgerStatus() {
        this.syncLedger();
        return this.ledgerBlocked ? "BLOCKED" : "READY";
    }
    assertLedgerReadable() {
        if (this.ledgerBlocked)
            throw new PmServiceError("INVALID_REQUEST", "The saved demo ledger is blocked");
    }
    persistLedger() {
        this.syncLedger();
        this.assertLedgerWrite();
        this.saveLedger("MIGRATE", false);
    }
    lifecycleCommand(operation, request, execute) {
        return this.runLedgerMutation(() => {
            this.syncLedger();
            this.assertLedgerWrite();
            const checkpoint = this.captureLedger();
            let committed;
            try {
                committed = this.lifecycle.command(operation, request, execute);
            }
            catch (error) {
                this.restoreLedger(checkpoint);
                throw error;
            }
            if (committed.changed) {
                try {
                    this.saveLedger(operation);
                }
                catch (error) {
                    if (!this.ledger)
                        this.restoreLedger(checkpoint);
                    throw error;
                }
                this.notifyLedger(true);
            }
            return committed.result;
        });
    }
    moveWallet(cents) {
        const result = this.balanceMinor + cents;
        if (!Number.isSafeInteger(cents) || !Number.isSafeInteger(result) || result < 0) {
            throw new PmServiceError("INVALID_REQUEST", "Wallet balance exceeds supported range");
        }
        this.balanceMinor = result;
        this.walletSequence++;
    }
    getLedgerJournal() {
        this.syncLedger();
        this.assertLedgerReadable();
        return structuredClone(this.journal.entries);
    }
    getLedgerReconciliation() {
        this.syncLedger();
        this.assertLedgerReadable();
        return reconcileJournal(this.journal, this.auditSnapshot());
    }
    auditSnapshot() {
        const reservations = this.lifecycle.reservations();
        const frozen = new Map(reservations.reservedShares.map(item => [item.positionId, item.shares]));
        return {
            walletCents: this.balanceMinor, frozenCents: moneyCents(reservations.reservedAmount),
            lots: [
                ...[...this.positions.values()].map(position => ({
                    positionId: position.positionId, shares: position.heldShares, frozenShares: frozen.get(position.positionId) ?? 0,
                    costCents: moneyCents(position.costBasis), feeBasisCents: this.journal?.acquisitionFees[position.positionId] ?? 0,
                })),
                ...this.lifecycleState.combos.map(position => ({
                    positionId: position.comboId, shares: position.shares, frozenShares: 0,
                    costCents: moneyCents(position.costBasis), feeBasisCents: this.journal?.acquisitionFees[position.comboId] ?? 0,
                })),
            ],
        };
    }
    resetJournal() {
        this.journal = openJournal(this.auditSnapshot(), new Date(this.now()).toISOString());
        this.auditAnchor = this.auditSnapshot();
        this.pendingEconomics = { walletCents: 0, costCents: 0, realizedCents: 0, feeCents: 0 };
    }
    setPositionFee(id, cents) {
        if (cents > 0)
            this.journal.acquisitionFees[id] = cents;
        else
            delete this.journal.acquisitionFees[id];
    }
    bookEconomics(economics) {
        this.pendingEconomics.walletCents += economics.walletCents;
        this.pendingEconomics.costCents += economics.costCents;
        this.pendingEconomics.realizedCents += economics.realizedCents;
        this.pendingEconomics.feeCents += economics.feeCents;
    }
    getCategories() {
        return getFixtureCategories();
    }
    listEvents(query = {}) {
        this.syncLedger();
        const { category, tag, search, sort = "trending" } = query;
        const catalog = getFixtureCategories();
        if (!EVENT_SORTS.includes(sort) || (category !== undefined && !catalog.categories.some(item => item.slug === category)) ||
            (tag !== undefined && !catalog.popularTags.some(item => item.slug === tag)) ||
            (search !== undefined && typeof search !== "string")) {
            throw new PmServiceError("INVALID_REQUEST", "Invalid event filter");
        }
        const term = search?.trim().toLowerCase() ?? "";
        const compare = {
            volume_24h: (a, b) => b.volume24hUsd - a.volume24hUsd,
            ending_soon: (a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt),
            trending: (a, b) => b.trendingScore - a.trendingScore,
        };
        const results = [...this.events.values()]
            .filter(event => (category === undefined || event.category === category) &&
            (tag === undefined || event.tags.includes(tag)) &&
            matchesEvent(event, term))
            .sort((a, b) => compare[sort](a, b) || a.slug.localeCompare(b.slug))
            .map(({ resolutionCard, platformConfig, priceHistory, recentWhaleTrades, markets, ...event }) => {
            const latest = priceHistory.at(-1);
            const sampled = priceHistory.filter(point => point.t % 1800 === priceHistory[0].t % 1800 && point.t < latest.t);
            return {
                ...event,
                markets: markets.map(({ marketId, label, yesQuote, noQuote, change24hPct }) => ({
                    marketId, label, yesQuote, noQuote, change24hPct, ...this.tradingState(marketId),
                })),
                sparkline: [...sampled.slice(-35), latest],
            };
        });
        return structuredClone(results);
    }
    tradingState(marketId) {
        const { status } = this.lifecycle.lifecycle(marketId);
        return status === "OPEN" ? {} : { tradingStatus: status };
    }
    getEvent(eventSlug) {
        this.syncLedger();
        const event = this.events.get(eventSlug);
        if (!event)
            throw new PmServiceError("NOT_FOUND", "Event not found");
        return structuredClone({ ...event, markets: event.markets.map(m => ({ ...m, ...this.tradingState(m.marketId) })) });
    }
    getWallet() {
        this.syncLedger();
        this.assertLedgerReadable();
        return this.walletSnapshot();
    }
    walletSnapshot() {
        return {
            balance: this.balanceMinor / 100, currencySymbol: PLATFORM_CONFIG.currencySymbol, sequence: this.walletSequence,
        };
    }
    getPositions() {
        this.syncLedger();
        this.assertLedgerReadable();
        return [...this.positions.values()].map(position => this.positionSnapshot(position));
    }
    quoteOrder(request) {
        this.syncLedger();
        if (!request || typeof request.marketId !== "string" || !OUTCOMES.includes(request.side)) {
            throw new PmServiceError("INVALID_REQUEST", "Invalid market or outcome");
        }
        const { marketId, side, stakeAmount } = request;
        const { market, event } = this.market(marketId);
        const now = this.now();
        this.assertOpen(event, now);
        this.lifecycle.assertTradable(marketId);
        const { minStake, maxStakePerOrder, marginRate } = event.platformConfig;
        if (asMinorUnits(stakeAmount) === null || stakeAmount < minStake || stakeAmount > maxStakePerOrder) {
            throw new PmServiceError("INVALID_STAKE", `Stake must be between ${minStake} and ${maxStakePerOrder} in cent increments`);
        }
        for (const [id, quote] of this.quotes) {
            if (Date.parse(quote.expiresAt) <= now)
                this.quotes.delete(id);
        }
        const calculation = calculateVwapQuote(stakeAmount, sideBook(market, side), marginRate);
        const maxExecutableStake = Math.floor(Math.min(calculation.maxStakeAmount, maxStakePerOrder) * 100 + 1e-10) / 100;
        const quote = {
            marketId, side, ...calculation, maxExecutableStake,
            quoteId: `quote_${this.quoteNamespace}_${++this.nextQuote}`, bookVersion: market.bookVersion,
            expiresAt: new Date(Math.min(now + this.ttl, Date.parse(event.closesAt))).toISOString(),
        };
        this.quotes.set(quote.quoteId, quote);
        return structuredClone(quote);
    }
    placeOrder(request) {
        this.syncLedger();
        if (!request || typeof request.quoteId !== "string" || !request.quoteId.trim()) {
            throw new PmServiceError("INVALID_REQUEST", "Invalid quote ID");
        }
        const { quoteId, idempotencyKey } = request;
        const replay = this.replay(this.placed, idempotencyKey, quoteId);
        if (replay)
            return replay;
        this.assertLedgerWrite();
        const quote = this.quotes.get(quoteId);
        if (!quote)
            throw new PmServiceError("STALE_QUOTE", "Request a new order quote");
        const entry = this.market(quote.marketId);
        const { market, event } = entry;
        const now = this.now();
        this.assertOpen(event, now);
        this.lifecycle.assertTradable(quote.marketId);
        if (Date.parse(quote.expiresAt) <= now || quote.bookVersion !== market.bookVersion) {
            throw new PmServiceError("STALE_QUOTE", "Order quote has expired or market depth changed");
        }
        const book = sideBook(market, quote.side);
        const current = calculateVwapQuote(quote.stakeAmount, book, event.platformConfig.marginRate);
        if (current.isLiquidityInsufficient)
            throw new PmServiceError("INSUFFICIENT_LIQUIDITY", "Ask depth cannot fill the order");
        const debit = asMinorUnits(quote.stakeAmount);
        if (debit > moneyCents(this.lifecycle.reservations().availableAmount)) {
            throw new PmServiceError("INSUFFICIENT_BALANCE", "Wallet balance is too low");
        }
        const fill = sweepLevels(book.asks, current.netBudget, "BUDGET");
        const input = { kind: "AMOUNT", value: quote.stakeAmount };
        const { pricing } = priceTrade(input, book, event.platformConfig, this.balanceMinor);
        const timestamp = new Date(now).toISOString();
        const position = {
            positionId: this.id("pos"), eventId: event.eventId, eventSlug: event.slug, marketId: market.marketId,
            marketLabel: market.label, side: quote.side, heldShares: fill.shares, costBasis: quote.stakeAmount,
            openedAt: timestamp,
        };
        this.positions.set(position.positionId, position);
        const fee = moneyCents(pricing.feeAmount);
        this.setPositionFee(position.positionId, fee);
        this.bookEconomics({ walletCents: -debit, costCents: debit, realizedCents: 0, feeCents: fee });
        this.quotes.delete(quoteId);
        this.balanceMinor -= debit;
        this.walletSequence++;
        this.updateMarket(entry, quote.side, { ...book, asks: fill.levels, lastTradePrice: fill.lastPrice }, now);
        const result = { orderId: this.id("order"), position: this.positionSnapshot(position, now), wallet: this.walletSnapshot() };
        this.placed.set(idempotencyKey, { fingerprint: quoteId, result });
        this.trades.set(`legacy-buy:${idempotencyKey}`, {
            fingerprint: quoteId,
            result: {
                transactionId: result.orderId, timestamp, position: result.position, wallet: result.wallet, realizedPnl: null,
                quote: {
                    ...pricing, quoteId, action: "BUY", positionId: null, eventSlug: event.slug, marketId: market.marketId,
                    side: quote.side, input, executable: true, bookVersion: quote.bookVersion, expiresAt: quote.expiresAt,
                },
            },
        });
        this.saveLedger("LEGACY_BUY");
        this.publishTrade(entry, now);
        return structuredClone(result);
    }
    cashOut(positionId, request) {
        this.syncLedger();
        if (typeof positionId !== "string" || !positionId.trim() || !request ||
            !Number.isSafeInteger(request.bookVersion) || request.bookVersion < 1) {
            throw new PmServiceError("INVALID_REQUEST", "Invalid cash-out request");
        }
        const { idempotencyKey, bookVersion } = request;
        const fingerprint = JSON.stringify([positionId, bookVersion]);
        const replay = this.replay(this.redeemed, idempotencyKey, fingerprint);
        if (replay)
            return replay;
        this.assertLedgerWrite();
        const position = this.positions.get(positionId);
        if (!position)
            throw new PmServiceError("NOT_FOUND", "Open position not found");
        const entry = this.market(position.marketId);
        const { market, event } = entry;
        const now = this.now();
        this.assertOpen(event, now);
        this.lifecycle.assertTradable(position.marketId);
        if (!sameShares(this.lifecycle.availableShares(position), position.heldShares)) {
            throw new PmServiceError("INVALID_STAKE", "Some of the position is reserved for an open order");
        }
        if (bookVersion !== market.bookVersion)
            throw new PmServiceError("STALE_QUOTE", "Cash-out depth changed");
        const { cashOutQuote: quote } = this.positionSnapshot(position, now);
        if (quote.isLiquidityInsufficient)
            throw new PmServiceError("INSUFFICIENT_LIQUIDITY", "Bid depth cannot fill the position");
        const credit = Math.round((quote.cashOutAmount + Number.EPSILON) * 100);
        if (!Number.isSafeInteger(this.balanceMinor + credit)) {
            throw new PmServiceError("INVALID_REQUEST", "Wallet balance exceeds supported range");
        }
        const book = sideBook(market, position.side);
        const input = { kind: "ALL" };
        const { pricing } = priceTrade(input, book, event.platformConfig, this.balanceMinor, position);
        const fill = sweepLevels(book.bids, position.heldShares, "SHARES");
        this.positions.delete(positionId);
        this.setPositionFee(positionId, 0);
        const cost = moneyCents(position.costBasis);
        this.bookEconomics({ walletCents: credit, costCents: -cost, realizedCents: credit - cost,
            feeCents: moneyCents(pricing.grossAmount) - credit });
        this.balanceMinor += credit;
        this.walletSequence++;
        this.updateMarket(entry, position.side, { ...book, bids: fill.levels, lastTradePrice: fill.lastPrice }, now);
        const result = {
            cashOutId: this.id("cashout"), positionId, creditedAmount: credit / 100, quote, wallet: this.walletSnapshot(),
        };
        this.redeemed.set(idempotencyKey, { fingerprint, result });
        this.trades.set(`legacy-sell:${idempotencyKey}`, {
            fingerprint: result.cashOutId,
            result: {
                transactionId: result.cashOutId, timestamp: new Date(now).toISOString(), position: null, wallet: result.wallet,
                realizedPnl: (credit - moneyCents(position.costBasis)) / 100,
                quote: {
                    ...pricing, quoteId: result.cashOutId, action: "SELL", positionId, eventSlug: event.slug, marketId: market.marketId,
                    side: position.side, input, executable: true, errorCode: null, bookVersion,
                    netAmount: result.creditedAmount, feeAmount: (moneyCents(pricing.grossAmount) - credit) / 100,
                    expiresAt: new Date(Math.min(now + this.ttl, Date.parse(event.closesAt))).toISOString(),
                },
            },
        });
        this.saveLedger("LEGACY_SELL");
        this.publishTrade(entry, now);
        return structuredClone(result);
    }
    quoteTrade(request) {
        this.syncLedger();
        if (!request?.input || (request.action !== "BUY" && request.action !== "SELL") ||
            (request.input.kind !== "AMOUNT" && request.input.kind !== "SHARES" && request.input.kind !== "ALL")) {
            throw new PmServiceError("INVALID_REQUEST", "Invalid trade input");
        }
        const input = request.input;
        if (input.kind !== "ALL" && !Number.isFinite(input.value)) {
            throw new PmServiceError("INVALID_STAKE", "Enter a finite trade amount");
        }
        if (request.action === "BUY" && (!OUTCOMES.includes(request.side) || input.kind === "ALL")) {
            throw new PmServiceError("INVALID_REQUEST", "Invalid buy outcome or input");
        }
        const position = request.action === "SELL" ? this.positions.get(request.positionId) : undefined;
        if (request.action === "SELL" && !position)
            throw new PmServiceError("NOT_FOUND", "Open position not found");
        const entry = this.market(request.action === "BUY" ? request.marketId : position.marketId);
        const side = request.action === "BUY" ? request.side : position.side;
        const now = this.now();
        const closes = Date.parse(entry.event.closesAt);
        const { pricing } = this.tradePricing(input, entry, side, position);
        const errorCode = now >= closes || this.lifecycle.lifecycle(entry.market.marketId).status !== "OPEN"
            ? "EVENT_CLOSED" : pricing.errorCode;
        const quote = {
            ...pricing, quoteId: `tradequote_${this.quoteNamespace}_${++this.nextQuote}`, action: request.action,
            positionId: position?.positionId ?? null, eventSlug: entry.event.slug, marketId: entry.market.marketId,
            side, input: input.kind === "ALL" ? { kind: "ALL" } : { kind: input.kind, value: input.value },
            executable: errorCode === null, errorCode, bookVersion: entry.market.bookVersion,
            expiresAt: new Date(Math.min(now + this.ttl, closes)).toISOString(),
        };
        for (const [id, pending] of this.tradeQuotes) {
            if (Date.parse(pending.quote.expiresAt) <= now)
                this.tradeQuotes.delete(id);
        }
        this.tradeQuotes.set(quote.quoteId, {
            quote, generation: this.generation, holding: position ? { shares: position.heldShares, cost: position.costBasis } : null,
        });
        return structuredClone(quote);
    }
    async executeTrade(request) {
        this.syncLedger();
        if (!request || typeof request.quoteId !== "string" || !request.quoteId.trim()) {
            throw new PmServiceError("INVALID_REQUEST", "Invalid quote ID");
        }
        const { quoteId, idempotencyKey } = request;
        const replay = this.replay(this.trades, idempotencyKey, quoteId, "trade:");
        if (replay)
            return replay;
        this.assertLedgerWrite();
        const pending = this.tradeQuotes.get(quoteId);
        if (!pending || pending.generation !== this.generation) {
            throw new PmServiceError("STALE_QUOTE", "Request a new trade quote");
        }
        const { quote, holding } = pending;
        const entry = this.market(quote.marketId);
        const now = this.now();
        this.assertOpen(entry.event, now);
        this.lifecycle.assertTradable(quote.marketId);
        const positionBefore = quote.positionId === null ? undefined : this.positions.get(quote.positionId);
        if (Date.parse(quote.expiresAt) <= now || quote.bookVersion !== entry.market.bookVersion ||
            (holding && (!positionBefore || positionBefore.heldShares !== holding.shares || positionBefore.costBasis !== holding.cost))) {
            throw new PmServiceError("STALE_QUOTE", "Trade quote expired or market depth or holdings changed");
        }
        if (quote.errorCode)
            throw new PmServiceError(quote.errorCode, "The trade quote cannot be executed");
        const book = sideBook(entry.market, quote.side);
        const { pricing, remainder, fullSale } = this.tradePricing(quote.input, entry, quote.side, positionBefore);
        if (pricing.errorCode)
            throw new PmServiceError(pricing.errorCode, "The trade can no longer be executed");
        const amount = moneyCents(pricing.netAmount);
        const cost = moneyCents(pricing.allocatedCost);
        const timestamp = new Date(now).toISOString();
        let positionAfter;
        if (positionBefore) {
            positionAfter = fullSale ? null : {
                ...positionBefore, heldShares: positionBefore.heldShares - pricing.shares,
                costBasis: (moneyCents(positionBefore.costBasis) - cost) / 100,
            };
            if (positionAfter)
                this.positions.set(positionAfter.positionId, positionAfter);
            else
                this.positions.delete(positionBefore.positionId);
            const feeBasis = this.journal.acquisitionFees[positionBefore.positionId] ?? 0;
            this.setPositionFee(positionBefore.positionId, fullSale ? 0 : feeBasis -
                Math.round(feeBasis * pricing.shares / positionBefore.heldShares));
            this.bookEconomics({ walletCents: amount, costCents: -cost, realizedCents: amount - cost, feeCents: moneyCents(pricing.feeAmount) });
            this.balanceMinor += amount;
            this.updateMarket(entry, quote.side, { ...book, bids: remainder.levels, lastTradePrice: remainder.lastPrice }, now);
        }
        else {
            positionAfter = {
                positionId: this.id("pos"), eventId: entry.event.eventId, eventSlug: entry.event.slug, marketId: quote.marketId,
                marketLabel: entry.market.label, side: quote.side, heldShares: pricing.shares,
                costBasis: pricing.netAmount, openedAt: timestamp,
            };
            this.positions.set(positionAfter.positionId, positionAfter);
            const fee = moneyCents(pricing.feeAmount);
            this.setPositionFee(positionAfter.positionId, fee);
            this.bookEconomics({ walletCents: -amount, costCents: amount, realizedCents: 0, feeCents: fee });
            this.balanceMinor -= amount;
            this.updateMarket(entry, quote.side, { ...book, asks: remainder.levels, lastTradePrice: remainder.lastPrice }, now);
        }
        this.walletSequence++;
        const receipt = {
            transactionId: this.id("txn"), timestamp, quote, wallet: this.walletSnapshot(),
            position: positionAfter ? this.positionSnapshot(positionAfter, now) : null,
            realizedPnl: positionBefore ? (amount - cost) / 100 : null,
        };
        this.trades.set(`trade:${idempotencyKey}`, { fingerprint: quoteId, result: receipt });
        this.saveLedger(quote.action);
        this.tradeQuotes.delete(quoteId);
        this.publishTrade(entry, now);
        return structuredClone(receipt);
    }
    tradePricing(input, entry, side, position) {
        const book = sideBook(entry.market, side);
        const config = entry.event.platformConfig;
        const availableBalance = moneyCents(this.lifecycle.reservations().availableAmount);
        const result = priceTrade(input, book, config, availableBalance, position);
        if (!position)
            return result;
        const available = this.lifecycle.availableShares(position);
        if (sameShares(available, position.heldShares))
            return result;
        const cap = priceTrade(input, book, config, availableBalance, {
            heldShares: available, costBasis: position.costBasis * available / position.heldShares,
        });
        result.pricing.maxShares = cap.pricing.maxShares;
        result.pricing.maxAmount = cap.pricing.maxAmount;
        if (input.kind === "ALL" || (result.pricing.shares > available && !sameShares(result.pricing.shares, available))) {
            result.pricing.errorCode = "INVALID_STAKE";
        }
        return result;
    }
    getTransactions() {
        this.syncLedger();
        this.assertLedgerReadable();
        return structuredClone([...this.trades.values()].reverse().map(record => record.result));
    }
    subscribeLedger(listener) {
        this.syncLedger();
        this.ledgerListeners.add(listener);
        return () => this.ledgerListeners.delete(listener);
    }
    resetLedger() {
        this.syncLedger();
        this.assertLedgerWrite();
        if (this.activeFixture)
            this.customFixtures = this.originalFixtures;
        this.activeFixture = undefined;
        this.resetLedgerState(this.initialBalance);
    }
    resetLedgerState(balanceMinor) {
        this.generation = newGeneration();
        this.seedAt = this.now();
        this.initialize(this.seedAt);
        this.balanceMinor = balanceMinor;
        this.walletSequence++;
        this.sequence++;
        this.nextId = 0;
        this.nextMarket = 0;
        this.placed.clear();
        this.redeemed.clear();
        this.trades.clear();
        this.lifecycleState = emptyLifecycle();
        this.lifecycle.clearQuotes();
        this.resetJournal();
        for (const { market } of this.markets.values())
            market.bookVersion = this.sequence;
        this.saveLedger("RESET", false);
        this.quotes.clear();
        this.tradeQuotes.clear();
        this.notifyLedger(true);
    }
    connectQuotes(listener) {
        const subscriber = { active: true, marketIds: new Set(), wallet: false, generation: 0, listen: listener };
        this.subscribers.add(subscriber);
        return {
            send: message => {
                if (!subscriber.active)
                    return;
                this.syncLedger();
                if (!message || (message.type !== "subscribe" && message.type !== "unsubscribe") ||
                    !Array.isArray(message.marketIds) || message.marketIds.some(id => typeof id !== "string") ||
                    (message.wallet !== undefined && typeof message.wallet !== "boolean")) {
                    this.deliver(subscriber, { type: "error", error: { code: "INVALID_REQUEST", message: "Invalid subscription" } });
                }
                else if (message.marketIds.some(id => !this.markets.has(id))) {
                    this.deliver(subscriber, { type: "error", error: { code: "NOT_FOUND", message: "Subscription market not found" } });
                }
                else {
                    subscriber.generation++;
                    if (message.type === "subscribe") {
                        subscriber.marketIds = new Set(message.marketIds);
                        subscriber.wallet = message.wallet ?? false;
                    }
                    else {
                        for (const id of message.marketIds)
                            subscriber.marketIds.delete(id);
                        if (message.wallet)
                            subscriber.wallet = false;
                    }
                    this.deliver(subscriber, { type: "subscriptions", marketIds: [...subscriber.marketIds], wallet: subscriber.wallet });
                    for (const id of subscriber.marketIds)
                        this.deliver(subscriber, this.snapshot(this.market(id)));
                    if (subscriber.wallet)
                        this.deliver(subscriber, this.walletMessage(this.now()));
                    this.updateTimer();
                }
                this.flush();
            },
            close: () => this.disconnect(subscriber),
        };
    }
    /** Replace one outcome's depth and broadcast the resulting full market snapshot. */
    setOrderBook(marketId, side, book, advance = false) {
        this.syncLedger();
        this.assertLedgerWrite();
        if (!OUTCOMES.includes(side))
            throw new PmServiceError("INVALID_REQUEST", "Invalid outcome");
        const entry = this.market(marketId);
        const now = this.now();
        this.assertOpen(entry.event, now);
        const normalized = normalizeOrderBook(book);
        entry.manualOutcomes.add(side);
        this.updateMarket(entry, side, normalized, now);
        if (advance) {
            this.lifecycle.advance(marketId);
            this.lifecycle.advanceAuto(marketId);
        }
        this.saveLedger();
        const snapshot = structuredClone(this.broadcastQuote(entry));
        this.flush();
        return snapshot;
    }
    /** Simulate a large market buy that removes the best ask and part of the next level. */
    simulateWhaleTrade(marketId, side = "YES", advance = false) {
        this.syncLedger();
        this.assertLedgerWrite();
        if (!OUTCOMES.includes(side))
            throw new PmServiceError("INVALID_REQUEST", "Invalid outcome");
        const entry = this.market(marketId);
        const { market, event } = entry;
        const now = this.now();
        this.assertOpen(event, now);
        const book = sideBook(market, side);
        const [first, second] = book.asks;
        if (!first || !second)
            throw new PmServiceError("INSUFFICIENT_LIQUIDITY", "Whale simulation requires two ask levels");
        const fill = sweepLevels(book.asks, first.size + second.size * 0.12, "SHARES");
        const trade = {
            tradeId: this.id("tr"), marketId, side: "BUY", outcome: side, marketLabel: market.label,
            price: fill.value / fill.shares, amountUsd: fill.value, timestamp: new Date(now).toISOString(),
        };
        event.recentWhaleTrades = [trade, ...event.recentWhaleTrades].slice(0, 20);
        const bid = book.bids[0];
        const nextAsk = fill.levels[0];
        const bids = bid ? [
            { ...bid, price: Math.max(bid.price, Math.min(nextAsk.price - 0.001, bid.price + 0.01)) }, ...book.bids.slice(1),
        ] : [];
        this.updateMarket(entry, side, { asks: fill.levels, bids, lastTradePrice: second.price }, now);
        if (advance) {
            this.lifecycle.advance(marketId);
            this.lifecycle.advanceAuto(marketId);
        }
        this.saveLedger();
        const snapshot = structuredClone(this.broadcastQuote(entry, trade));
        this.flush();
        return snapshot;
    }
    simulateFixtureWhaleSweep(request) {
        return this.lifecycleCommand("fixture-whale", request, () => {
            if (!this.activeFixture || !OUTCOMES.includes(request.side) || !Number.isFinite(request.shares) || request.shares <= 0) {
                throw new PmServiceError("INVALID_REQUEST", "Invalid fixture whale sweep");
            }
            this.lifecycle.assertTradable(request.marketId);
            const entry = this.market(request.marketId);
            const book = sideBook(entry.market, request.side);
            const fill = sweepLevels(book.asks, request.shares, "SHARES");
            if (fill.remaining > 0 || fill.lastPrice === null)
                throw new PmServiceError("INSUFFICIENT_LIQUIDITY", "Whale sweep needs full ask depth");
            const trade = {
                tradeId: this.id("tr"), marketId: entry.market.marketId, marketLabel: entry.market.label, side: "BUY", outcome: request.side,
                price: fill.value / fill.shares, amountUsd: fill.value, timestamp: new Date(this.now()).toISOString(),
            };
            entry.event.recentWhaleTrades = [trade, ...entry.event.recentWhaleTrades].slice(0, 20);
            this.updateMarket(entry, request.side, { ...book, asks: fill.levels, lastTradePrice: fill.lastPrice }, this.now());
            return this.snapshot(entry, trade);
        });
    }
    close() {
        this.stopLedger?.();
        this.ledgerListeners.clear();
        for (const subscriber of this.subscribers)
            this.disconnect(subscriber);
    }
    captureLedger() {
        return structuredClone({
            version: 3, commitId: newGeneration(), generation: this.generation, seedAt: this.seedAt,
            balanceMinor: this.balanceMinor, walletSequence: this.walletSequence, sequence: this.sequence, nextId: this.nextId,
            events: [...this.events.values()].map(event => ({
                slug: event.slug, priceHistory: event.priceHistory, recentWhaleTrades: event.recentWhaleTrades,
                markets: event.markets.map(market => ({
                    marketId: market.marketId, bookVersion: market.bookVersion, change24hPct: market.change24hPct,
                    books: { YES: market.orderBookYes, NO: market.orderBookNo },
                    manualOutcomes: [...this.market(market.marketId).manualOutcomes],
                })),
            })),
            positions: [...this.positions.values()], placed: [...this.placed], redeemed: [...this.redeemed], trades: [...this.trades],
            lifecycle: this.lifecycleState, journal: this.journal,
            ...(this.activeFixture && { fixture: this.activeFixture }), ...(this.customFixtures && { playFixtures: this.customFixtures }),
        });
    }
    validTopology(snapshot) {
        const events = new Set();
        const previousFixture = this.activeFixture;
        const newFixture = snapshot.fixture;
        const sameFixture = previousFixture?.id === newFixture?.id && previousFixture?.caseId === newFixture?.caseId;
        const known = new Map([...this.events].filter(([slug]) => sameFixture || this.standardSlugs.has(slug)));
        for (const custom of this.originalFixtures?.events ?? [])
            if (!newFixture)
                known.set(custom.slug, custom);
        for (const custom of snapshot.playFixtures?.events ?? []) {
            if (this.standardSlugs.has(custom.slug))
                return false;
            known.set(custom.slug, custom);
        }
        const marketEvents = new Map();
        for (const event of known.values()) {
            for (const market of event.markets) {
                if (marketEvents.has(market.marketId))
                    return false;
                marketEvents.set(market.marketId, event.slug);
            }
        }
        for (const event of snapshot.events) {
            const expected = known.get(event.slug);
            if (!expected || events.has(event.slug) || event.markets.length !== expected.markets.length)
                return false;
            events.add(event.slug);
            if (event.markets.some((market, i) => market.marketId !== expected.markets[i]?.marketId ||
                market.bookVersion > snapshot.sequence))
                return false;
            if (event.priceHistory.some((point, i) => (i > 0 && point.t <= event.priceHistory[i - 1].t) ||
                Object.keys(point.series).length !== expected.markets.length ||
                expected.markets.some(market => !Object.hasOwn(point.series, market.marketId))))
                return false;
            if (event.recentWhaleTrades.some(trade => marketEvents.get(trade.marketId) !== event.slug))
                return false;
        }
        return this.validAccountState(snapshot) && [...this.standardSlugs].every(slug => events.has(slug)) &&
            new Set(snapshot.positions.map(p => p.positionId)).size === snapshot.positions.length &&
            snapshot.positions.every(p => events.has(p.eventSlug) && marketEvents.get(p.marketId) === p.eventSlug) &&
            (snapshot.lifecycle?.orders.every(order => marketEvents.has(order.request.marketId)) ?? true) &&
            (snapshot.lifecycle?.markets.every(market => marketEvents.has(market.marketId)) ?? true) &&
            (snapshot.lifecycle?.combos.every(combo => combo.legs.every(leg => marketEvents.has(leg.marketId))) ?? true);
    }
    validAccountState(snapshot) {
        const journal = snapshot.journal;
        if (!journal)
            return snapshot.version === 2;
        const reservations = new Map();
        let frozenCents = 0;
        const positions = new Set(snapshot.positions.map(position => position.positionId));
        const supported = ["OPEN", "PARTIAL", "FILLED", "CANCELED", "EXPIRED", "REJECTED"];
        for (const order of snapshot.lifecycle?.orders ?? []) {
            if (!supported.includes(order.status) || asMinorUnits(order.reservedAmount) === null)
                return false;
            if (order.status !== "OPEN" && order.status !== "PARTIAL") {
                if (order.reservedShares || order.reservedAmount)
                    return false;
                continue;
            }
            if (order.request.action === "SELL" && order.request.positionId &&
                positions.has(order.request.positionId) && order.reservedAmount === 0 &&
                sameShares(order.reservedShares, order.remainingShares)) {
                reservations.set(order.request.positionId, (reservations.get(order.request.positionId) ?? 0) + order.reservedShares);
            }
            else if (order.request.action === "BUY" && order.reservedShares === 0) {
                frozenCents += moneyCents(order.reservedAmount);
            }
            else
                return false;
        }
        const audit = {
            walletCents: snapshot.balanceMinor, frozenCents,
            lots: [
                ...snapshot.positions.map(position => ({
                    positionId: position.positionId, shares: position.heldShares, frozenShares: reservations.get(position.positionId) ?? 0,
                    costCents: asMinorUnits(position.costBasis) ?? NaN, feeBasisCents: journal.acquisitionFees[position.positionId] ?? 0,
                })),
                ...(snapshot.lifecycle?.combos ?? []).map(position => ({
                    positionId: position.comboId, shares: position.shares, frozenShares: 0,
                    costCents: asMinorUnits(position.costBasis) ?? NaN, feeBasisCents: journal.acquisitionFees[position.comboId] ?? 0,
                })),
            ],
        };
        return verifyJournalState(journal, audit);
    }
    restoreLedger(snapshot) {
        const existing = this.customFixtures;
        const fixtureChanged = this.activeFixture?.id !== snapshot.fixture?.id || this.activeFixture?.caseId !== snapshot.fixture?.caseId;
        this.activeFixture = snapshot.fixture ? { ...snapshot.fixture } : undefined;
        if (fixtureChanged)
            this.customFixtures = this.originalFixtures;
        if (snapshot.playFixtures) {
            const saved = snapshot.playFixtures;
            const events = new Map([...(this.customFixtures?.events ?? []), ...(saved.events ?? [])].map(event => [event.slug, event]));
            const scenarios = new Map([...(this.customFixtures?.scenarios ?? []), ...saved.scenarios].map(item => [item.scenarioId, item]));
            const makers = new Map([...(this.customFixtures?.makers ?? []), ...(saved.makers ?? [])].map(item => [item.makerId, item]));
            this.customFixtures = { events: [...events.values()], scenarios: [...scenarios.values()], makers: [...makers.values()] };
        }
        if (fixtureChanged || this.seedAt !== snapshot.seedAt || this.customFixtures !== existing)
            this.initialize(snapshot.seedAt);
        this.seedAt = snapshot.seedAt;
        this.generation = snapshot.generation;
        this.balanceMinor = snapshot.balanceMinor;
        this.walletSequence = snapshot.walletSequence;
        this.sequence = snapshot.sequence;
        this.nextId = snapshot.nextId;
        this.positions = new Map(snapshot.positions.map(position => [position.positionId, position]));
        this.placed = new Map(snapshot.placed);
        this.redeemed = new Map(snapshot.redeemed);
        this.trades = new Map(snapshot.trades);
        this.lifecycleState = structuredClone(snapshot.lifecycle ?? emptyLifecycle());
        for (const stored of snapshot.events) {
            const event = this.events.get(stored.slug);
            event.priceHistory = [...stored.priceHistory];
            event.recentWhaleTrades = [...stored.recentWhaleTrades];
            for (const saved of stored.markets) {
                const entry = this.market(saved.marketId);
                const { market } = entry;
                market.orderBookYes = saved.books.YES;
                market.orderBookNo = saved.books.NO;
                market.yesQuote = calculateDisplayQuote(market.orderBookYes, event.platformConfig.marginRate);
                market.noQuote = calculateDisplayQuote(market.orderBookNo, event.platformConfig.marginRate);
                market.bookVersion = saved.bookVersion;
                market.change24hPct = saved.change24hPct;
                entry.manualOutcomes = new Set(saved.manualOutcomes);
            }
        }
        this.journal = snapshot.journal ? structuredClone(snapshot.journal)
            : openJournal(this.auditSnapshot(), new Date(this.now()).toISOString(), "V2_MIGRATION");
        this.auditAnchor = this.auditSnapshot();
        this.pendingEconomics = { walletCents: 0, costCents: 0, realizedCents: 0, feeCents: 0 };
    }
    syncLedger() {
        if (!this.ledger)
            return;
        let raw;
        try {
            raw = this.ledger.read();
        }
        catch {
            return;
        }
        if (raw === this.ledgerRaw)
            return;
        const wasAuthoritative = this.checkpoint?.version === 3 && this.ledgerRaw !== null;
        this.ledgerRaw = raw;
        const decoded = raw === null ? null : decodeLedger(raw);
        this.ledgerBlocked = raw !== null && (!decoded || !this.validTopology(decoded)) ||
            (raw === null && wasAuthoritative);
        if (this.ledgerBlocked || !decoded)
            return;
        const reset = decoded.generation !== this.generation;
        if (reset) {
            this.quotes.clear();
            this.tradeQuotes.clear();
            this.lifecycle.clearQuotes();
        }
        this.restoreLedger(decoded);
        this.checkpoint = decoded;
        this.notifyLedger(true);
    }
    saveLedger(operation = "BOOK_UPDATE", audit = true) {
        try {
            const after = this.auditSnapshot();
            if (audit)
                postJournal(this.journal, this.auditAnchor, after, this.pendingEconomics, operation, new Date(this.now()).toISOString());
            this.auditAnchor = after;
            this.pendingEconomics = { walletCents: 0, costCents: 0, realizedCents: 0, feeCents: 0 };
            if (this.ledger) {
                this.assertLedgerWrite();
                if (this.ledger.read() !== this.ledgerRaw) {
                    throw new PmServiceError("STALE_QUOTE", "The demo ledger changed in another tab");
                }
                const snapshot = this.captureLedger();
                const raw = JSON.stringify(snapshot);
                this.ledger.write(raw);
                this.ledgerRaw = raw;
                this.checkpoint = snapshot;
            }
        }
        catch (error) {
            if (this.ledger) {
                this.restoreLedger(this.checkpoint);
                this.syncLedger();
                if (error instanceof PmServiceError)
                    throw error;
                throw new PmServiceError("INVALID_REQUEST", "The demo ledger could not be saved");
            }
            throw error;
        }
        this.notifyLedger(false);
    }
    notifyLedger(includeQuotes) {
        if (includeQuotes) {
            for (const subscriber of this.subscribers) {
                for (const id of subscriber.marketIds)
                    this.deliver(subscriber, this.snapshot(this.market(id)));
                if (subscriber.wallet)
                    this.deliver(subscriber, this.walletMessage(this.now()));
            }
        }
        if (this.ledgerNoticePending)
            return;
        this.ledgerNoticePending = true;
        queueMicrotask(() => {
            this.ledgerNoticePending = false;
            this.flush();
            for (const listener of this.ledgerListeners) {
                try {
                    listener();
                }
                catch (error) {
                    globalThis.reportError?.(error);
                }
            }
        });
    }
    id(prefix) {
        return this.ledger ? `${prefix}_${this.generation}_${++this.nextId}` : `${prefix}_${++this.nextId}`;
    }
    market(id) {
        const entry = this.markets.get(id);
        if (!entry)
            throw new PmServiceError("NOT_FOUND", "Market not found");
        return entry;
    }
    assertOpen(event, now) {
        if (now >= Date.parse(event.closesAt))
            throw new PmServiceError("EVENT_CLOSED", "The event is closed");
    }
    positionSnapshot(position, now = this.now()) {
        const { market, event } = this.market(position.marketId);
        const quote = calculateCashOutQuote(position.heldShares, position.costBasis, sideBook(market, position.side), event.platformConfig.cashOutFeeRate);
        return {
            ...position, ...this.tradingState(position.marketId), bookVersion: market.bookVersion, cashOutQuote: quote,
            canCashOut: !quote.isLiquidityInsufficient && now < Date.parse(event.closesAt) &&
                this.lifecycle.lifecycle(position.marketId).status === "OPEN" &&
                sameShares(this.lifecycle.availableShares(position), position.heldShares),
        };
    }
    replay(completed, key, fingerprint, namespace = "") {
        if (typeof key !== "string" || !key.trim() || key.length > 128) {
            throw new PmServiceError("INVALID_REQUEST", "Provide an idempotency key of 1–128 characters");
        }
        const record = completed.get(namespace + key);
        if (!record)
            return undefined;
        if (record.fingerprint !== fingerprint)
            throw new PmServiceError("IDEMPOTENCY_CONFLICT", "Key already used for a different request");
        return structuredClone(record.result);
    }
    updateMarket(entry, side, book, now) {
        const { market, event } = entry;
        const quote = calculateDisplayQuote(book, event.platformConfig.marginRate);
        if (side === "YES") {
            market.orderBookYes = book;
            market.yesQuote = quote;
        }
        else {
            market.orderBookNo = book;
            market.noQuote = quote;
        }
        market.bookVersion = ++this.sequence;
        const last = event.priceHistory.at(-1);
        const t = Math.max(last.t, Math.floor(now / 1000));
        const series = { ...last.series };
        const yesPrice = market.yesQuote.referencePrice;
        if (yesPrice !== null) {
            series[market.marketId] = yesPrice;
            const previous = event.priceHistory.findLast(point => point.t <= t - 86_400);
            const baseline = previous?.series[market.marketId];
            if (baseline !== undefined)
                market.change24hPct = Math.round((yesPrice - baseline) * 10_000) / 100;
        }
        if (last.t === t)
            event.priceHistory[event.priceHistory.length - 1] = { t, series };
        else
            event.priceHistory.push({ t, series });
    }
    snapshot(entry, whaleTrade = null) {
        const { market, event } = entry;
        const timestamp = event.priceHistory.at(-1).t;
        return structuredClone({
            type: "quote", sequence: market.bookVersion, marketId: market.marketId, market, eventSlug: event.slug,
            timestamp: new Date(timestamp * 1000).toISOString(), historyPoint: event.priceHistory.at(-1) ?? null, whaleTrade,
        });
    }
    broadcastQuote(entry, whaleTrade) {
        const snapshot = this.snapshot(entry, whaleTrade);
        for (const subscriber of this.subscribers) {
            if (subscriber.marketIds.has(entry.market.marketId))
                this.deliver(subscriber, snapshot);
        }
        return snapshot;
    }
    walletMessage(now) {
        return { type: "wallet", timestamp: new Date(now).toISOString(), wallet: this.walletSnapshot() };
    }
    publishTrade(entry, now) {
        this.broadcastQuote(entry);
        const message = this.walletMessage(now);
        for (const subscriber of this.subscribers) {
            if (subscriber.wallet)
                this.deliver(subscriber, message);
        }
        this.flush();
    }
    deliver(subscriber, message) {
        const generation = subscriber.generation;
        this.deliveries.push(() => {
            if (!subscriber.active || subscriber.generation !== generation)
                return;
            try {
                subscriber.listen(structuredClone(message));
            }
            catch (error) {
                // A failed view must not turn a committed trade into a failed API call.
                globalThis.reportError?.(error);
            }
        });
    }
    flush() {
        if (this.flushing)
            return;
        this.flushing = true;
        try {
            for (const run of this.deliveries)
                run();
        }
        finally {
            this.deliveries.length = 0;
            this.flushing = false;
        }
    }
    disconnect(subscriber) {
        subscriber.active = false;
        this.subscribers.delete(subscriber);
        this.updateTimer();
    }
    updateTimer() {
        if (!this.tickInterval)
            return;
        if ([...this.subscribers].some(subscriber => subscriber.marketIds.size > 0)) {
            this.timer ??= setInterval(() => this.tick(), this.tickInterval);
        }
        else if (this.timer !== undefined) {
            clearInterval(this.timer);
            this.timer = undefined;
        }
    }
    tick() {
        this.syncLedger();
        const subscribed = new Set([...this.subscribers].flatMap(subscriber => [...subscriber.marketIds]));
        const now = this.now();
        const eligible = [...subscribed].flatMap(id => {
            const entry = this.market(id);
            if (Date.parse(entry.event.closesAt) <= now)
                return [];
            return OUTCOMES.filter(side => !entry.manualOutcomes.has(side)).map(side => ({ entry, side }));
        });
        if (!eligible.length)
            return;
        const { entry, side } = eligible[this.nextMarket++ % eligible.length];
        if (sideBook(entry.market, side).asks.length > 2) {
            this.simulateWhaleTrade(entry.market.marketId, side);
        }
        else {
            // Synthetic market makers periodically replenish depth after the sweep.
            this.updateMarket(entry, side, entry.seedBook[side], now);
            this.saveLedger();
            this.broadcastQuote(entry);
            this.flush();
        }
    }
}
export function createMockPolymarketService(options) {
    return new MockPolymarketService(options);
}
