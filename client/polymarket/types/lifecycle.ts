import type { Event, Outcome, PmErrorCode, TradeAction, UserPosition, WalletSnapshot } from "./index.js";
import type { AutoExitRequest, AutoExitRule, PositionEquivalencePreview, SettlementRelationSpec } from "./demo.js";

export type PlayRelationship = "INDEPENDENT" | "EXCLUSIVE_EXHAUSTIVE" | "CUMULATIVE";
export type ObservationState = "AVAILABLE" | "MISSING" | "DELAYED" | "SUSPENDED";
export type ObservationPredicate =
  | { kind: "THRESHOLD"; operator: "GTE" | "GT" | "LTE" | "LT"; value: number; sample: "CUTOFF" | "TOUCH" }
  | { kind: "RANGE"; low: number; high: number; includeLow: boolean; includeHigh: boolean }
  | { kind: "UP_DOWN"; baseline: number; tie: "UP" }
  | { kind: "DATE"; timestamp: string; relation: "BY" | "FIRST_IN_WINDOW" }
  | { kind: "MANUAL" };

export interface SyntheticObservation {
  source: string;
  synthetic: true;
  unit: string;
  timezone: string;
  window: { startsAt: string; endsAt: string };
  state: ObservationState;
  samples: { t: number; value: number }[];
}

export interface PlayScenarioFixture {
  scenarioId: string;
  relationship: PlayRelationship;
  relationSpec?: SettlementRelationSpec;
  chart: "PROBABILITY" | "RANKED" | "DEADLINE" | "INTERVAL" | "OBSERVATION" | "SPORTS";
  markets: {
    marketId: string;
    predicate: ObservationPredicate;
    allowHalf: boolean;
    comboSides?: Outcome[];
  }[];
  observation?: SyntheticObservation;
  negativeRisk?: { groupId: string; conversionMarketIds: string[] };
}

export interface ComboMakerFixture {
  makerId: string;
  legs: ComboLeg[];
  buyPrice: number;
  sellPrice: number;
  maxShares: number;
  /** Fixture clock boundary between a scripted entry and a later exit. */
  exitStartsAt?: number;
}

/** Fixture providers may supply full Event shapes plus matching chart/settlement metadata. */
export interface PlayFixtureBundle {
  events?: readonly Event[];
  scenarios: readonly PlayScenarioFixture[];
  makers?: readonly ComboMakerFixture[];
}

export type DemoOrderType = "FOK" | "FAK" | "GTC" | "GTD";
export type DemoOrderStatus = "OPEN" | "PARTIAL" | "FILLED" | "CANCELED" | "EXPIRED" | "REJECTED";

export interface DemoOrderRequest {
  action: TradeAction;
  marketId: string;
  side: Outcome;
  type: DemoOrderType;
  shares: number;
  /** Required for GTC/GTD. Null on an unconstrained IOC order. */
  limitPrice: number | null;
  expiresAt?: string;
  postOnly?: boolean;
  positionId?: string;
  idempotencyKey: string;
}

export interface DemoOrderFill {
  fillId: string;
  timestamp: string;
  shares: number;
  averagePrice: number;
  grossAmount: number;
  netAmount: number;
  allocatedCost: number;
  positionId: string;
}

export interface DemoOrder {
  orderId: string;
  request: Omit<DemoOrderRequest, "idempotencyKey">;
  status: DemoOrderStatus;
  reason: "FOK_UNFILLED" | "POST_ONLY_CROSS" | "NO_LIQUIDITY" | "IOC_REMAINDER" | "MARKET_CLOSED" | null;
  filledShares: number;
  remainingShares: number;
  reservedAmount: number;
  reservedShares: number;
  createdAt: string;
  updatedAt: string;
  fills: DemoOrderFill[];
  effectiveExpiresAt?: string;
}

export interface DemoReservations {
  reservedAmount: number;
  availableAmount: number;
  reservedShares: { positionId: string; shares: number }[];
}

export type MarketLifecycleStatus = "OPEN" | "RESTRICTED" | "PAUSED" | "PENDING" | "PROPOSED" | "DISPUTED" | "RESOLVED";
export type MarketResolution = Outcome | "HALF" | "VOID";

export interface MarketLifecycle {
  marketId: string;
  status: MarketLifecycleStatus;
  resolution: MarketResolution | null;
  version: number;
  updatedAt: string | null;
  gate?: "AVAILABLE" | "DELAYED" | "SUSPENDED";
}

export type DemoLifecycleChange =
  | { marketId: string; status: "OPEN" | "RESTRICTED" | "PAUSED" | "PENDING" | "DISPUTED"; idempotencyKey: string }
  | { marketId: string; status: "PROPOSED" | "RESOLVED"; resolution: MarketResolution; idempotencyKey: string };

export interface PositionOperationRequest {
  idempotencyKey: string;
  shares: number;
}

export interface PositionOperationReceipt {
  operationId: string;
  type: "SPLIT" | "MERGE" | "CONVERT" | "CLAIM";
  timestamp: string;
  wallet: WalletSnapshot;
  affectedPositionIds: string[];
  positions: UserPosition[];
  creditedAmount: number;
  debitedAmount: number;
  realizedPnl: number | null;
}

export interface ComboLeg {
  marketId: string;
  side: Outcome;
}

export type ComboQuoteRequest =
  | { action: "BUY"; legs: ComboLeg[]; shares: number }
  | { action: "SELL"; comboId: string; shares: number }
  | { action: "SELL"; comboId: null; legs: ComboLeg[]; shares: number };

export interface ComboQuote {
  quoteId: string;
  action: TradeAction;
  comboId: string | null;
  legs: ComboLeg[];
  shares: number;
  makerId: string | null;
  price: number | null;
  netAmount: number;
  expiresAt: string;
  grossAmount: number;
  feeAmount: number;
  legBasis: { marketId: string; side: Outcome; referencePrice: number | null; bookVersion: number }[];
  executable: boolean;
  errorCode: PmErrorCode | "INELIGIBLE_LEG" | "NO_MAKER_OFFER" | "COMBO_LEG_CONFLICT" | "QUOTE_EXPIRED" | null;
}

export interface ComboPosition {
  comboId: string;
  legs: (ComboLeg & { settlement: "PENDING" | "WON" | "LOST" | "HALF" | "VOID_REMOVED" })[];
  shares: number;
  costBasis: number;
  claimableAmount: number | null;
  openedAt: string;
}

export interface ComboReceipt {
  transactionId: string;
  type: "BUY" | "SELL" | "CLAIM";
  timestamp: string;
  quote: ComboQuote | null;
  position: ComboPosition | null;
  wallet: WalletSnapshot;
  realizedPnl: number | null;
  creditedAmount: number;
}

export interface PmLifecycleService {
  getPlayScenarios(): PlayScenarioFixture[];
  getDemoReservations(): DemoReservations;
  getDemoOrders(): DemoOrder[];
  submitDemoOrder(request: DemoOrderRequest): Promise<DemoOrder>;
  cancelDemoOrder(request: { orderId: string; idempotencyKey: string }): Promise<DemoOrder>;
  /** Deterministic clock/depth tick. Expires orders first, then matches eligible resting orders. */
  advanceDemoOrders(request: { marketId?: string; idempotencyKey: string }): Promise<DemoOrder[]>;
  getMarketLifecycle(marketId: string): MarketLifecycle;
  setMarketLifecycle(request: DemoLifecycleChange): Promise<MarketLifecycle>;
  splitPosition(request: PositionOperationRequest & { marketId: string }): Promise<PositionOperationReceipt>;
  mergePositions(request: PositionOperationRequest & { yesPositionId: string; noPositionId: string }): Promise<PositionOperationReceipt>;
  convertNegativeRisk(request: PositionOperationRequest & { positionId: string }): Promise<PositionOperationReceipt>;
  claimPosition(request: { positionId: string; idempotencyKey: string }): Promise<PositionOperationReceipt>;
  quoteCombo(request: ComboQuoteRequest): ComboQuote;
  executeCombo(request: { quoteId: string; idempotencyKey: string }): Promise<ComboReceipt>;
  getCombos(): ComboPosition[];
  getComboTransactions(): ComboReceipt[];
  claimCombo(request: { comboId: string; idempotencyKey: string }): Promise<ComboReceipt>;
  previewPositionOperation(request:
    | { kind: "SPLIT"; marketId: string; shares: number }
    | { kind: "MERGE"; yesPositionId: string; noPositionId: string; shares: number }
    | { kind: "CONVERT"; positionId: string; shares: number }
  ): PositionEquivalencePreview;
  getAutoExits(): AutoExitRule[];
  setAutoExit(request: AutoExitRequest): Promise<AutoExitRule>;
  cancelAutoExit(request: { ruleId: string; idempotencyKey: string }): Promise<AutoExitRule>;
  advanceAutoExits(request: { marketId?: string; idempotencyKey: string }): Promise<AutoExitRule[]>;
}
