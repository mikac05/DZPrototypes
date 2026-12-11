import { moneyCents, sameShares } from "../engine/trade.js";
import { DemoLifecycleError } from "../types/demo.js";
import { LifecycleDomain } from "./lifecycle.js";
import { PmServiceError } from "./service.js";
export const COMBO_RFQ_TTL_MS = 15_000;
const identity = (legs) => JSON.stringify(legs.map(leg => [leg.marketId, leg.side])
    .sort(([a], [b]) => a.localeCompare(b)));
export class ComboDomain extends LifecycleDomain {
    rfqs = new Map();
    namespace = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
    nextQuote = 0;
    clearQuotes() {
        this.rfqs.clear();
    }
    quoteCombo(request) {
        const { action, shares } = request;
        const id = action === "SELL" ? request.comboId : null;
        const holding = id ? this.state.combos.find(combo => combo.comboId === id) : undefined;
        if (id && !holding)
            throw new PmServiceError("NOT_FOUND", "Combo position not found");
        if ((action !== "BUY" && action !== "SELL") || !Number.isFinite(shares)) {
            throw new PmServiceError("INVALID_REQUEST", "Invalid Combo request");
        }
        const input = holding?.legs ?? ("legs" in request ? request.legs : []);
        if (!Array.isArray(input) || input.some(leg => !leg || typeof leg.marketId !== "string" ||
            (leg.side !== "YES" && leg.side !== "NO"))) {
            throw new PmServiceError("INVALID_REQUEST", "Invalid Combo legs");
        }
        const legs = input.map(({ marketId, side }) => ({ marketId, side }));
        const snapshots = legs.map(leg => {
            const { market } = this.host.market(leg.marketId);
            return {
                ...leg, bookVersion: market.bookVersion,
                referencePrice: (leg.side === "YES" ? market.yesQuote : market.noQuote).referencePrice,
            };
        });
        const { scenarios, makers = [] } = this.host.fixtures();
        const conflict = new Set(legs.map(leg => leg.marketId)).size !== legs.length ||
            scenarios.some(scenario => {
                if (scenario.relationship !== "EXCLUSIVE_EXHAUSTIVE")
                    return false;
                const candidates = scenario.markets.map(item => item.marketId);
                const choices = legs.filter(leg => candidates.includes(leg.marketId));
                if (choices.length < 2)
                    return false;
                const winners = scenario.relationSpec?.exhaustive === false ? [...candidates, null] : candidates;
                return !winners.some(winner => choices.every(leg => (leg.marketId === winner) === (leg.side === "YES")));
            });
        const eligible = legs.length >= 2 && legs.every(leg => scenarios.some(scenario => scenario.markets.some(item => item.marketId === leg.marketId && item.comboSides?.includes(leg.side))));
        let open = true;
        for (const leg of legs) {
            try {
                this.assertTradable(leg.marketId);
            }
            catch {
                open = false;
            }
        }
        const ranked = makers.filter(maker => identity(maker.legs) === identity(legs) && shares <= maker.maxShares &&
            (maker.exitStartsAt === undefined || ((action === "BUY") === (this.host.now() >= maker.exitStartsAt - 20_000 && this.host.now() < maker.exitStartsAt))))
            .sort((a, b) => (action === "BUY" ? a.buyPrice - b.buyPrice : b.sellPrice - a.sellPrice) || a.makerId.localeCompare(b.makerId));
        const maker = ranked[0];
        const price = maker ? (action === "BUY" ? maker.buyPrice : maker.sellPrice) : null;
        const raw = price !== null && shares > 0 ? price * shares : 0;
        const factor = 1 - (action === "BUY" ? 0.02 : 0.01);
        const gross = moneyCents(raw);
        const net = moneyCents(action === "BUY" ? raw / factor : raw * factor);
        let errorCode = null;
        if (conflict)
            errorCode = "COMBO_LEG_CONFLICT";
        else if (!eligible)
            errorCode = "INELIGIBLE_LEG";
        else if (!open)
            errorCode = "EVENT_CLOSED";
        else if (!maker || price === null || price <= 0 || price > 1)
            errorCode = "NO_MAKER_OFFER";
        else if (shares <= 0 || !Number.isSafeInteger(net) || net <= 0 ||
            (action === "SELL" && (!holding || (shares > holding.shares && !sameShares(shares, holding.shares)))))
            errorCode = "INVALID_STAKE";
        else if (action === "BUY" && net > moneyCents(this.reservations().availableAmount))
            errorCode = "INSUFFICIENT_BALANCE";
        const now = this.host.now();
        const cutover = maker?.exitStartsAt;
        const phaseEnd = cutover === undefined ? Infinity : now < cutover - 20_000 ? cutover - 20_000 : now < cutover ? cutover : Infinity;
        const expires = Math.min(now + COMBO_RFQ_TTL_MS, phaseEnd, ...legs.map(leg => Date.parse(this.host.market(leg.marketId).event.closesAt)));
        const quote = {
            quoteId: `rfq_${this.namespace}_${++this.nextQuote}`, action, comboId: id, legs, shares,
            makerId: maker?.makerId ?? null, price, grossAmount: gross / 100, netAmount: net / 100, feeAmount: Math.abs(net - gross) / 100,
            expiresAt: new Date(expires).toISOString(), executable: errorCode === null, errorCode, legBasis: snapshots,
        };
        for (const [key, value] of this.rfqs) {
            if (Date.parse(value.quote.expiresAt) < now - COMBO_RFQ_TTL_MS)
                this.rfqs.delete(key);
        }
        this.rfqs.set(quote.quoteId, { quote, holding: holding ? JSON.stringify(holding) : null });
        return structuredClone(quote);
    }
    executeCombo(quoteId) {
        if (this.state.comboReceipts.some(receipt => receipt.quote?.quoteId === quoteId)) {
            throw new PmServiceError("STALE_QUOTE", "The Combo quote was already accepted");
        }
        const pending = this.rfqs.get(quoteId);
        if (!pending)
            throw new PmServiceError("STALE_QUOTE", "Request a fresh Combo quote");
        const { quote } = pending;
        if (this.host.now() >= Date.parse(quote.expiresAt))
            throw new DemoLifecycleError("QUOTE_EXPIRED", "Combo quote expired");
        if (!quote.executable) {
            if (quote.errorCode === "COMBO_LEG_CONFLICT" || quote.errorCode === "NO_MAKER_OFFER" || quote.errorCode === "QUOTE_EXPIRED") {
                throw new DemoLifecycleError(quote.errorCode, "Combo quote cannot be accepted");
            }
            throw new PmServiceError(quote.errorCode === "INELIGIBLE_LEG" ? "INVALID_REQUEST" : quote.errorCode ?? "INVALID_REQUEST", "Combo quote cannot be accepted");
        }
        for (const item of quote.legBasis) {
            this.assertTradable(item.marketId);
            if (this.host.market(item.marketId).market.bookVersion !== item.bookVersion) {
                throw new PmServiceError("STALE_QUOTE", "Combo leg depth changed");
            }
        }
        const cents = moneyCents(quote.netAmount);
        const fees = moneyCents(quote.feeAmount);
        const timestamp = new Date(this.host.now()).toISOString();
        let position;
        let realized = null;
        if (quote.action === "BUY") {
            if (cents > moneyCents(this.reservations().availableAmount)) {
                throw new PmServiceError("INSUFFICIENT_BALANCE", "Not enough available wallet balance");
            }
            const holding = {
                comboId: this.host.id("combo"), costBasis: cents / 100, shares: quote.shares,
                legs: quote.legs.map(leg => ({ ...leg, settlement: "PENDING" })), openedAt: timestamp,
            };
            this.state.combos.push(holding);
            this.host.setPositionFee(holding.comboId, fees);
            this.host.moveWallet(-cents);
            this.host.bookEconomics({ walletCents: -cents, costCents: cents, realizedCents: 0, feeCents: fees });
            position = this.viewCombo(holding);
        }
        else {
            const holding = this.state.combos.find(combo => combo.comboId === quote.comboId);
            if (!holding || JSON.stringify(holding) !== pending.holding)
                throw new PmServiceError("STALE_QUOTE", "Combo holding changed");
            const { allocated, remaining } = this.consumeCombo(holding, quote.shares);
            this.host.moveWallet(cents);
            realized = cents - allocated;
            this.host.bookEconomics({ walletCents: cents, costCents: -allocated, realizedCents: realized, feeCents: fees });
            position = remaining;
        }
        const receipt = this.comboReceipt(quote.action, timestamp, quote, position, realized, quote.action === "SELL" ? cents : 0);
        return receipt;
    }
    forgetComboQuote(quoteId) {
        this.rfqs.delete(quoteId);
    }
    combos() {
        return this.state.combos.map(combo => this.viewCombo(combo));
    }
    comboReceipts() {
        return [...this.state.comboReceipts].reverse();
    }
    claimCombo(comboId) {
        const combo = this.state.combos.find(holding => holding.comboId === comboId);
        if (!combo)
            throw new PmServiceError("NOT_FOUND", "Combo position not found");
        const view = this.viewCombo(combo);
        if (view.claimableAmount === null)
            throw new DemoLifecycleError("NOT_SETTLED", "All Combo legs must settle");
        const cents = moneyCents(view.claimableAmount);
        const { allocated } = this.consumeCombo(combo, combo.shares);
        this.host.moveWallet(cents);
        this.host.bookEconomics({ walletCents: cents, costCents: -allocated, realizedCents: cents - allocated, feeCents: 0 });
        return this.comboReceipt("CLAIM", new Date(this.host.now()).toISOString(), null, null, cents - allocated, cents);
    }
    viewCombo(combo) {
        const legs = combo.legs.map(leg => {
            const market = this.lifecycle(leg.marketId);
            const settlement = market.status !== "RESOLVED" ? "PENDING" : market.resolution === "HALF" ? "HALF"
                : market.resolution === "VOID" ? "VOID_REMOVED" : market.resolution === leg.side ? "WON" : "LOST";
            return { ...leg, settlement };
        });
        const payout = legs.some(leg => leg.settlement === "PENDING") ? null
            : legs.every(leg => leg.settlement === "VOID_REMOVED") ? combo.costBasis
                : legs.some(leg => leg.settlement === "LOST") ? 0
                    : moneyCents(combo.shares * 0.5 ** legs.filter(leg => leg.settlement === "HALF").length) / 100;
        return { ...combo, legs, claimableAmount: payout };
    }
    consumeCombo(combo, shares) {
        const full = sameShares(combo.shares, shares);
        const cost = moneyCents(combo.costBasis);
        const allocated = full ? cost : moneyCents(combo.costBasis * shares / combo.shares);
        const fee = this.host.positionFee(combo.comboId);
        const index = this.state.combos.indexOf(combo);
        if (full) {
            this.state.combos.splice(index, 1);
            this.host.setPositionFee(combo.comboId, 0);
            return { allocated, remaining: null };
        }
        const next = { ...combo, shares: combo.shares - shares, costBasis: (cost - allocated) / 100 };
        this.state.combos[index] = next;
        this.host.setPositionFee(combo.comboId, Math.min(cost - allocated, fee - Math.round(fee * shares / combo.shares)));
        return { allocated, remaining: this.viewCombo(next) };
    }
    comboReceipt(type, timestamp, quote, position, realized, credited) {
        const receipt = {
            transactionId: this.host.id("combo_txn"), type, timestamp, quote, position,
            wallet: this.host.wallet(), realizedPnl: realized === null ? null : realized / 100, creditedAmount: credited / 100,
        };
        this.state.comboReceipts.push(receipt);
        return receipt;
    }
}
