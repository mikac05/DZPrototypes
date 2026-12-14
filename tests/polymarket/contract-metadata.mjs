import { PM_ENDPOINTS } from "../../client/polymarket/endpoints.js";
export { PM_ENDPOINTS };
const gamma = {
    source: "Gamma", endpoint: "https://gamma-api.polymarket.com/events",
    fields: ["markets[].outcomes", "markets[].outcomePrices", "markets[].clobTokenIds", "markets[].positionIds"],
    notes: "Parse stringified pairs. Convert only prices to numbers. Match indices 0=YES and 1=NO. Preserve both ID namespaces as strings.",
};
const clob = {
    source: "CLOB", endpoint: "/book",
    fields: ["asks[].price", "asks[].size", "bids[].price", "bids[].size", "lastTradePrice"],
    notes: "Sort asks ascending and bids descending. Use the newest market-scoped snapshot for each outcome.",
};
const data = {
    source: "Data API v2", endpoint: "https://data-api.polymarket.com/v2/trades",
    fields: ["price", "size", "side", "outcome", "timestamp"],
    notes: "Upstream route mapping from the BFF specification. Availability requires server-side verification.",
};
const platform = {
    source: "Platform", endpoint: "Wallet / order ledger",
    fields: ["balance", "currencySymbol", "sequence", "idempotencyKey"],
    notes: "One mock ledger supplies balances and open positions. Transaction replies contain the wallet at commit time.",
};
const display = [
    "spread ≤ 0.10: referencePrice = (bestAsk + bestBid) / 2. Wide or one-sided book: use lastTradePrice.",
    "probPct = round(referencePrice × 100, 1)",
    "decimalOdds = max(1.01, round((1 − marginRate) / bestAsk, 2))",
];
const buy = [
    "netBudget = stakeAmount × (1 − marginRate). Sweep asks from lowest price.",
    "avgExecPrice = spentBudget / totalShares; priceImpactPct = (avgExecPrice / bestAsk − 1) × 100",
    "maxStakeAmount = total ask cost / (1 − marginRate). Max executable stake is capped and rounded down to cents.",
    "estimatedPayout = totalShares; estimatedProfit = estimatedPayout − stakeAmount; effectiveDecimalOdds = estimatedPayout / stakeAmount",
];
const sell = [
    "Sweep bids from highest price; cashOutAmount = grossProceeds × (1 − cashOutFeeRate)",
    "pnlAmount = cashOutAmount − costBasis; roiPct = pnlAmount / costBasis × 100",
];
const trade = [
    "BUY AMOUNT is the wallet debit. BUY SHARES specifies the fill size. Sweep asks from lowest price.",
    "SELL AMOUNT targets net wallet credit. SELL SHARES or ALL specifies the fill size. Sweep bids from highest price.",
    "Round wallet amounts and allocated cost to cents. Full sale allocates all remaining cost.",
];
const details = {
    categories: ["GET", [gamma], []],
    events: ["GET", [gamma, clob], display],
    event: ["GET", [gamma, clob, data], display],
    orderQuote: ["POST", [clob], buy],
    placeOrder: ["POST", [clob, platform], buy],
    positions: ["GET", [clob, platform], sell],
    cashOut: ["POST", [clob, platform], sell],
    wallet: ["GET", [platform], []],
    tradeQuote: ["POST", [clob, platform], trade],
    executeTrade: ["POST", [clob, platform], trade],
    transactions: ["GET", [platform], []],
    quotes: ["WS", [clob, data, platform], display],
};
function asJson(value) {
    const serialized = JSON.stringify(value);
    return serialized === undefined ? null : JSON.parse(serialized);
}
export function createDevXRayMetadata(endpoint, request, response) {
    const [method, upstream, formulas] = details[endpoint];
    return {
        endpoint: PM_ENDPOINTS[endpoint], method, request: asJson(request), response: asJson(response),
        upstream: upstream.map(item => ({ ...item, fields: [...item.fields] })), formulas: [...formulas],
    };
}
