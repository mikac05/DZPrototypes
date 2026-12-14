import type { NormalizedOrderBook, Outcome } from "./index.js";
import type { ComboQuote, DemoOrder, ObservationPredicate } from "./lifecycle.js";

export const PM_DEMO_PRECISION = Object.freeze({ currency: 2, shares: 8, price: 8, probability: 1, decimalOdds: 2 });

export type SettlementRelationKind = "INDEPENDENT" | "MUTUALLY_EXCLUSIVE_EXHAUSTIVE" | "CUMULATIVE_DEADLINE" |
  "FIRST_OCCURRENCE_BUCKET" | "THRESHOLD_TOUCH_VS_CLOSE" | "ORDERED_DISCRETE_BUCKET" | "PARAMETRIC_SPORTS";

export interface SettlementRelationSpec {
  kind: SettlementRelationKind;
  marketIds: string[];
  exclusive: boolean;
  exhaustive: boolean;
  /** Presentation order for cumulative deadline and ordered bucket comparisons. */
  orderedMarketIds?: string[];
  negRisk: { qualified: boolean; groupId: string | null; named: string[]; other: string | null; augmentedPlaceholders: string[] };
}

export interface ObservableSeriesSpec {
  id: string;
  isSynthetic: true;
  source: string;
  unit: string | null;
  timeZone: string;
  start: number | null;
  sample: "TOUCH" | "CUTOFF" | "FIRST_OCCURRENCE" | "COUNT" | "SCORE" | "BUCKET" | null;
  status: "AVAILABLE" | "MISSING" | "NO_UNDERLYING" | "DELAYED" | "SUSPENDED";
  settlementInput: boolean;
  points: { at: string; value: number }[];
  predicateByMarket: Record<string, ObservationPredicate>;
}

export interface QuoteBasisSnapshot {
  marketId: string;
  side: Outcome;
  bookVersion: number;
  referencePrice: number | null;
  referenceSource: "MIDPOINT" | "LAST_TRADE" | "UNAVAILABLE";
  midpoint: number | null;
  lastTradePrice: number | null;
  bestAsk: number | null;
  bestBid: number | null;
  spread: number | null;
  wideSpread: boolean;
  monotonicitySkew: boolean;
  buyVwap: number | null;
  sellVwap: number | null;
  book: NormalizedOrderBook;
}

export type OrderLifecycleState = DemoOrder["status"];
export type ComboRfqQuote = ComboQuote;

export type SportsRuleFamily = "MONEYLINE_2WAY" | "RESULT_3WAY" | "HANDICAP_SPREAD" | "TOTAL_OVER_UNDER" |
  "EXACT_SCORE_MATRIX" | "PLAYER_PROP_PROGRESS" | "PERIOD_OR_SERIES" | "OUTRIGHT_WINNER";

export interface SportsMarketMapping {
  id: string;
  status: "OPEN" | "MAPPED";
  family: SportsRuleFamily | null;
  periodScope: string;
  overtimePolicy: string;
  voidPolicy: string;
  degradation: "BASIC_BINARY_QUOTE" | "READ_ONLY";
  basis: string;
}

export interface DemoFixtureDefinition {
  id: string;
  caseId: string;
  epoch: string;
  marketIds: string[];
  relation: SettlementRelationSpec;
  observables: ObservableSeriesSpec[];
}

export interface WhaleQuickSelection {
  tradeId: string;
  marketId: string;
  side: Outcome;
  action: "BUY";
  limitPrice: number;
  bookVersion: number;
}

export interface EquivalenceRow {
  winningMarketId: string;
  beforePayout: number;
  afterPayout: number;
  beforePnl: number;
  afterPnl: number;
}

export interface PositionEquivalencePreview {
  kind: "SPLIT" | "MERGE" | "CONVERT";
  shares: number;
  feeAmount: 0;
  allocatedCost: number;
  rows: EquivalenceRow[];
}

export interface AutoExitRequest {
  positionId: string;
  shares: number;
  takeProfit: number | null;
  stopLoss: number | null;
  idempotencyKey: string;
}

export interface AutoExitRule extends Omit<AutoExitRequest, "idempotencyKey"> {
  ruleId: string;
  status: "ARMED" | "PARTIAL" | "FILLED" | "CANCELED";
  remainingShares: number;
  trigger: "TP" | "SL" | null;
  orderIds: string[];
}

export class DemoLifecycleError extends Error {
  constructor(readonly code: "GTD_TOO_SOON" | "EXCLUSIVE_CONFLICT" | "NOT_SETTLED" | "NOT_ELIGIBLE" |
    "DELAYED" | "SUSPENDED" | "PLACEHOLDER_NOT_TRADEABLE" | "QUOTE_EXPIRED" | "COMBO_LEG_CONFLICT" |
    "NO_MAKER_OFFER", message: string) {
    super(message);
    this.name = "DemoLifecycleError";
  }
}

export type LedgerAccount = "AVAILABLE_CASH" | "FROZEN_CASH" | "POSITION_COST" | "COLLATERAL_AND_PNL" | "PLATFORM_FEE" | "FEE_ATTRIBUTION";

export interface LedgerJournalEntry {
  entryId: string;
  timestamp: string;
  operation: string;
  cashBefore: number;
  cashAfter: number;
  frozenCashDelta: number;
  sharesDelta: number;
  frozenSharesDelta: number;
  positionDeltas: { positionId: string; sharesDelta: number; frozenSharesDelta: number; costDeltaCents: number }[];
  feeAmount: number;
  realizedPnl: number;
  grossRealizedPnl: number;
  postings: { account: LedgerAccount; cents: number }[];
}

export interface LedgerReconciliation {
  availableCash: number;
  frozenCash: number;
  wallet: number;
  openCost: number;
  openAcquisitionFees: number;
  netRealizedPnl: number;
  grossRealizedPnl: number;
  cumulativeFees: number;
  auditEpoch: "DEMO_OPEN" | "V2_MIGRATION";
  auditEpochStartedAt: string;
  /** Display-only: available + frozen + gross realized P&L − cumulative fees. */
  grossFormulaIndicator: number;
  /** Wallet and existing open cost at the audit epoch. */
  openingAssets: number;
  /** Wallet plus open cost minus net realized P&L and epoch opening assets, in cents. */
  conservationDifferenceCents: number;
}
