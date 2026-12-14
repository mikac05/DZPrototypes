import type { ComboPosition, ComboReceipt, DemoOrder, MarketLifecycle, PositionOperationReceipt } from "../types/lifecycle.js";
import type { AutoExitRule } from "../types/demo.js";
import type { QuotesSnapshot } from "../types/index.js";

export type LifecycleResult = DemoOrder | DemoOrder[] | MarketLifecycle | PositionOperationReceipt | ComboReceipt |
  AutoExitRule | AutoExitRule[] | QuotesSnapshot;

export interface LifecycleState {
  orders: DemoOrder[];
  orderNotional: Record<string, number>;
  markets: MarketLifecycle[];
  combos: Omit<ComboPosition, "claimableAmount">[];
  comboReceipts: ComboReceipt[];
  autoExits?: AutoExitRule[];
  halfEntitlements?: Record<string, Record<string, number>>;
  managerHistory?: {
    marketId: string; previous: string; status: "OPEN" | "PAUSED"; version: number;
    reason: string; updatedAt: string;
  }[];
  recorded: { key: string; fingerprint: string; result: LifecycleResult }[];
}

export function emptyLifecycle(): LifecycleState {
  return { orders: [], orderNotional: {}, markets: [], combos: [], comboReceipts: [], autoExits: [], halfEntitlements: {}, recorded: [] };
}

export function validLifecycle(value: unknown): boolean {
  if (value === undefined) return true; // Existing v2 snapshot.
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const data = value as LifecycleState;
  return Array.isArray(data.orders) && data.orders.every(order => order && typeof order.orderId === "string" &&
      order.request && typeof order.request.marketId === "string" && Number.isFinite(order.reservedShares) &&
      order.reservedShares >= 0 && Number.isFinite(order.reservedAmount) && order.reservedAmount >= 0 &&
      Number.isFinite(order.remainingShares) && order.remainingShares >= 0 && Array.isArray(order.fills)) &&
    typeof data.orderNotional === "object" && data.orderNotional !== null &&
    Object.values(data.orderNotional).every(value => Number.isFinite(value) && value >= 0) &&
    Array.isArray(data.markets) && data.markets.every(market => market && typeof market.marketId === "string" &&
      Number.isSafeInteger(market.version) && ["OPEN", "RESTRICTED", "PAUSED", "PENDING", "PROPOSED", "DISPUTED", "RESOLVED"].includes(market.status)) &&
    (data.autoExits === undefined || (Array.isArray(data.autoExits) && data.autoExits.every(rule => rule &&
      typeof rule.ruleId === "string" && typeof rule.positionId === "string" && Number.isFinite(rule.remainingShares) &&
      rule.remainingShares >= 0 && Array.isArray(rule.orderIds)))) &&
    (data.halfEntitlements === undefined || (typeof data.halfEntitlements === "object" && data.halfEntitlements !== null &&
      Object.values(data.halfEntitlements).every(lots => lots && typeof lots === "object" &&
        Object.values(lots).every(cents => Number.isSafeInteger(cents) && cents >= 0)))) &&
    Array.isArray(data.combos) && data.combos.every(combo => combo && typeof combo.comboId === "string" &&
      Array.isArray(combo.legs) && Number.isFinite(combo.shares) && combo.shares > 0 && Number.isFinite(combo.costBasis) && combo.costBasis >= 0) &&
    Array.isArray(data.comboReceipts) && data.comboReceipts.every(receipt => receipt && typeof receipt.transactionId === "string") &&
    (data.managerHistory === undefined || (Array.isArray(data.managerHistory) &&
      data.managerHistory.every(row => row && typeof row.marketId === "string" &&
        typeof row.reason === "string" && row.reason.trim().length > 0 && row.reason.length <= 120 &&
        Number.isFinite(Date.parse(row.updatedAt)) && Number.isSafeInteger(row.version) &&
        ((row.previous === "OPEN" && row.status === "PAUSED") || (row.previous === "PAUSED" && row.status === "OPEN"))))) &&
    Array.isArray(data.recorded) && data.recorded.every(record => record && typeof record.key === "string" &&
      typeof record.fingerprint === "string" && typeof record.result === "object" && record.result !== null);
}
