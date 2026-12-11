import { normalizeOrderBook } from "../engine/index.js";
import { validLifecycle } from "./lifecycle-state.js";
import { validJournal } from "../ledger/journal.js";
export const LEGACY_DEMO_LEDGER_KEY = "ngss3.pm.ledger.v2";
export const DEMO_LEDGER_KEY = "ngss3.pm.ledger.v3";
export const DEMO_LEDGER_AUTHORITY_KEY = "ngss3.pm.ledger.authority";
function isObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isInteger(value, min = 0) {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= min;
}
function isFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value);
}
function timestamp(value) {
    return typeof value === "string" && Number.isFinite(Date.parse(value));
}
const isSide = (value) => value === "YES" || value === "NO";
function validBook(value) {
    if (!isObject(value) || !Array.isArray(value.asks) || !Array.isArray(value.bids) ||
        ![...value.asks, ...value.bids].every(level => isObject(level) &&
            isFiniteNumber(level.price) && isFiniteNumber(level.size)) ||
        (value.lastTradePrice !== null && !isFiniteNumber(value.lastTradePrice)))
        return false;
    const book = value;
    const normalized = normalizeOrderBook(book);
    return book.asks.every((level, i) => level.price === normalized.asks[i]?.price) &&
        book.bids.every((level, i) => level.price === normalized.bids[i]?.price);
}
function validFixtureBundle(value) {
    if (value === undefined)
        return true;
    if (!isObject(value) || !Array.isArray(value.scenarios) ||
        !value.scenarios.every(item => isObject(item) && typeof item.scenarioId === "string" && Array.isArray(item.markets)))
        return false;
    if (value.makers !== undefined && (!Array.isArray(value.makers) ||
        !value.makers.every(item => isObject(item) && typeof item.makerId === "string" && Array.isArray(item.legs) &&
            isFiniteNumber(item.buyPrice) && isFiniteNumber(item.sellPrice) && isFiniteNumber(item.maxShares))))
        return false;
    return value.events === undefined || (Array.isArray(value.events) && value.events.every(item => isObject(item) &&
        typeof item.slug === "string" && typeof item.eventId === "string" && timestamp(item.closesAt) &&
        isObject(item.platformConfig) && isObject(item.resolutionCard) && Array.isArray(item.markets) &&
        item.markets.every(market => isObject(market) && typeof market.marketId === "string" &&
            validBook(market.orderBookYes) && validBook(market.orderBookNo)) &&
        Array.isArray(item.priceHistory) && item.priceHistory.length > 0 && Array.isArray(item.recentWhaleTrades)));
}
function validPosition(value) {
    return isObject(value) && typeof value.positionId === "string" && typeof value.eventId === "string" &&
        typeof value.eventSlug === "string" && typeof value.marketId === "string" && typeof value.marketLabel === "string" &&
        isSide(value.side) && isFiniteNumber(value.heldShares) && value.heldShares > 0 &&
        isFiniteNumber(value.costBasis) && value.costBasis >= 0 && timestamp(value.openedAt);
}
function validWallet(value) {
    return isObject(value) && isFiniteNumber(value.balance) && value.balance >= 0 &&
        value.currencySymbol === "USDT" && isInteger(value.sequence, 1);
}
function validRecords(value, valid) {
    if (!Array.isArray(value))
        return false;
    const keys = new Set();
    return value.every(row => {
        if (!Array.isArray(row) || row.length !== 2 || typeof row[0] !== "string" || keys.has(row[0]) ||
            !isObject(row[1]) || typeof row[1].fingerprint !== "string" || !isObject(row[1].result) ||
            !validWallet(row[1].result.wallet) || !valid(row[1].result, row[1].fingerprint))
            return false;
        keys.add(row[0]);
        return true;
    });
}
export function decodeLedger(raw) {
    try {
        const data = JSON.parse(raw);
        if (!isObject(data) || (data.version !== 2 && data.version !== 3) || typeof data.generation !== "string" || !data.generation ||
            !isInteger(data.seedAt) || data.seedAt > 8.63e15 || !isInteger(data.balanceMinor) ||
            !isInteger(data.walletSequence, 1) || !isInteger(data.sequence, 1) || !isInteger(data.nextId) ||
            !validLifecycle(data.lifecycle) || !validFixtureBundle(data.playFixtures) || !validJournal(data.journal) ||
            (data.version === 3 && data.journal === undefined) ||
            (data.fixture !== undefined && (!isObject(data.fixture) || typeof data.fixture.id !== "string" ||
                typeof data.fixture.caseId !== "string" || !isInteger(data.fixture.nowMs))) ||
            !Array.isArray(data.positions) || !data.positions.every(validPosition) ||
            !validRecords(data.placed, result => typeof result.orderId === "string" && validPosition(result.position)) ||
            !validRecords(data.redeemed, result => typeof result.cashOutId === "string" && typeof result.positionId === "string" &&
                isFiniteNumber(result.creditedAmount) && isObject(result.quote)) ||
            !validRecords(data.trades, (result, fingerprint) => {
                const quote = result.quote;
                return typeof result.transactionId === "string" && timestamp(result.timestamp) &&
                    (result.position === null || validPosition(result.position)) &&
                    (result.realizedPnl === null || isFiniteNumber(result.realizedPnl)) && isObject(quote) &&
                    quote.quoteId === fingerprint && (quote.action === "BUY" || quote.action === "SELL") &&
                    isSide(quote.side) && isObject(quote.input) && typeof quote.marketId === "string" &&
                    typeof quote.eventSlug === "string" && isFiniteNumber(quote.shares) &&
                    isFiniteNumber(quote.netAmount) && quote.netAmount >= 0 && timestamp(quote.expiresAt) &&
                    quote.executable === true;
            }) || !Array.isArray(data.events) || !data.events.length)
            return null;
        for (const event of data.events) {
            if (!isObject(event) || typeof event.slug !== "string" || !Array.isArray(event.markets) ||
                !Array.isArray(event.priceHistory) || !event.priceHistory.length ||
                !event.priceHistory.every(point => isObject(point) && isInteger(point.t) && isObject(point.series) &&
                    Object.values(point.series).every(price => isFiniteNumber(price) && price >= 0 && price <= 1)) ||
                !Array.isArray(event.recentWhaleTrades) || !event.recentWhaleTrades.every(trade => isObject(trade) && typeof trade.tradeId === "string" && typeof trade.marketId === "string" &&
                typeof trade.marketLabel === "string" && timestamp(trade.timestamp) && isSide(trade.outcome) &&
                (trade.side === "BUY" || trade.side === "SELL") && isFiniteNumber(trade.price) &&
                isFiniteNumber(trade.amountUsd)))
                return null;
            for (const market of event.markets) {
                if (!isObject(market) || typeof market.marketId !== "string" || !isInteger(market.bookVersion, 1) ||
                    !isFiniteNumber(market.change24hPct) || !isObject(market.books) ||
                    !validBook(market.books.YES) || !validBook(market.books.NO) ||
                    !Array.isArray(market.manualOutcomes) || !market.manualOutcomes.every(isSide))
                    return null;
            }
        }
        return data;
    }
    catch {
        return null;
    }
}
