import { PM_ENDPOINTS } from "./endpoints.js";
export function orderHttpRequest(request) {
    return transactionHttpRequest(PM_ENDPOINTS.placeOrder, request, { quoteId: request.quoteId });
}
export function cashOutHttpRequest(positionId, request) {
    const path = PM_ENDPOINTS.cashOut.replace("{positionId}", encodeURIComponent(positionId));
    return transactionHttpRequest(path, request, { bookVersion: request.bookVersion });
}
export function executeTradeHttpRequest(request) {
    return transactionHttpRequest(PM_ENDPOINTS.executeTrade, request, { quoteId: request.quoteId });
}
function transactionHttpRequest(path, request, body) {
    return {
        path,
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": request.idempotencyKey },
        body,
    };
}
