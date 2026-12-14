import { getImpactLevel, sweepLevels } from "./index.js";
export function moneyCents(amount) {
    return Math.round((amount + Number.EPSILON) * 100);
}
function floorCents(amount) {
    return Math.floor(amount * 100 + Math.abs(amount * 100) * Number.EPSILON * 8);
}
export function sameShares(a, b) {
    return Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * Number.EPSILON * 16;
}
export function priceTrade(input, book, config, balanceCents, holding) {
    const levels = holding ? book.bids : book.asks;
    const factor = 1 - (holding ? config.cashOutFeeRate : config.marginRate);
    const capacity = holding
        ? sweepLevels(levels, holding.heldShares, "SHARES")
        : sweepLevels(levels, config.maxStakePerOrder * factor, "BUDGET");
    const maxShares = capacity.shares;
    const maxAmount = floorCents(holding ? capacity.value * factor : capacity.value / factor) / 100;
    const target = input.kind === "ALL" ? holding?.heldShares ?? 0 : input.value;
    const validTarget = Number.isFinite(target) && target > 0;
    const requestedCents = validTarget && input.kind === "AMOUNT" ? moneyCents(target) : 0;
    const centsValid = input.kind !== "AMOUNT" || (Number.isSafeInteger(requestedCents) &&
        Math.abs(target * 100 - requestedCents) <= 1e-8);
    const targetShares = holding && sameShares(target, holding.heldShares) ? holding.heldShares : target;
    const unit = input.kind === "AMOUNT" ? "BUDGET" : "SHARES";
    const budget = holding ? target / factor : target * factor;
    const exceedsHoldings = holding !== undefined && unit === "SHARES" && targetShares > holding.heldShares;
    const exceedsSellAmount = holding !== undefined && unit === "BUDGET" && target > maxAmount;
    const fillTarget = unit === "BUDGET" ? (exceedsSellAmount ? capacity.value : budget)
        : (exceedsHoldings ? holding.heldShares : targetShares);
    const fill = sweepLevels(levels, validTarget && centsValid ? fillTarget : 0, unit);
    const rawNet = holding ? fill.value * factor : fill.value / factor;
    const exactAmount = unit === "BUDGET" && validTarget && centsValid && !exceedsSellAmount && fill.remaining === 0;
    const netCents = exactAmount ? requestedCents : moneyCents(rawNet);
    let errorCode = null;
    if (!validTarget || !centsValid || (input.kind === "ALL" && !holding) ||
        (!holding && input.kind === "AMOUNT" && (target < config.minStake || target > config.maxStakePerOrder))) {
        errorCode = "INVALID_STAKE";
    }
    else if (exceedsHoldings) {
        errorCode = "INVALID_STAKE";
    }
    else if (exceedsSellAmount || fill.remaining > 0) {
        errorCode = "INSUFFICIENT_LIQUIDITY";
    }
    else if (!Number.isSafeInteger(netCents) || netCents <= 0 ||
        (!holding && (netCents < moneyCents(config.minStake) || netCents > moneyCents(config.maxStakePerOrder)))) {
        errorCode = "INVALID_STAKE";
    }
    else if (!holding && netCents > balanceCents) {
        errorCode = "INSUFFICIENT_BALANCE";
    }
    else if (holding && !Number.isSafeInteger(balanceCents + netCents)) {
        errorCode = "INVALID_REQUEST";
    }
    const fullSale = holding !== undefined && sameShares(fill.shares, holding.heldShares) && fill.remaining === 0;
    const shares = fullSale ? holding.heldShares : fill.shares;
    const netAmount = netCents / 100;
    const grossCents = moneyCents(fill.value);
    const averagePrice = shares > 0 ? fill.value / shares : null;
    const bestPrice = levels[0]?.price;
    const priceImpactPct = averagePrice === null || bestPrice === undefined
        ? null
        : Math.max(0, (holding ? bestPrice - averagePrice : averagePrice - bestPrice) / bestPrice * 100);
    const allocatedCents = holding
        ? (fullSale ? moneyCents(holding.costBasis) : moneyCents(holding.costBasis * Math.min(1, shares / holding.heldShares)))
        : netCents;
    return {
        pricing: {
            shares, grossAmount: grossCents / 100, netAmount, feeAmount: Math.abs(netCents - grossCents) / 100,
            averagePrice, priceImpactPct, impactLevel: getImpactLevel(priceImpactPct),
            allocatedCost: allocatedCents / 100, maxShares, maxAmount, errorCode,
        },
        remainder: fill,
        fullSale,
    };
}
