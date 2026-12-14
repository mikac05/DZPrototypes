import { PM_ENDPOINTS } from "./endpoints.js";
import type { CashOutRequest, ExecuteTradeRequest, PlaceOrderRequest } from "./types/index.js";

export function orderHttpRequest(request: PlaceOrderRequest) {
  return transactionHttpRequest(PM_ENDPOINTS.placeOrder, request, { quoteId: request.quoteId });
}

export function cashOutHttpRequest(positionId: string, request: CashOutRequest) {
  const path = PM_ENDPOINTS.cashOut.replace("{positionId}", encodeURIComponent(positionId));
  return transactionHttpRequest(path, request, { bookVersion: request.bookVersion });
}

export function executeTradeHttpRequest(request: ExecuteTradeRequest) {
  return transactionHttpRequest(PM_ENDPOINTS.executeTrade, request, { quoteId: request.quoteId });
}

function transactionHttpRequest<T extends Record<string, string | number>>(
  path: string, request: PlaceOrderRequest | CashOutRequest | ExecuteTradeRequest, body: T,
) {
  return {
    path,
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": request.idempotencyKey },
    body,
  } as const;
}
