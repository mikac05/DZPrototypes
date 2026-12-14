export type * from "./lifecycle.js";
export * from "./demo.js";

export const QUOTE_MODES = ["PROB", "DECIMAL", "DUAL"] as const;
export const DEFAULT_QUOTE_MODE = "DUAL";
export const EVENT_SORTS = ["volume_24h", "ending_soon", "trending"] as const;
export const OUTCOMES = ["YES", "NO"] as const;

export type QuoteMode = typeof QUOTE_MODES[number];
export type EventSort = typeof EVENT_SORTS[number];
export type Outcome = typeof OUTCOMES[number];
export type MarketType = "BINARY" | "MULTI_OUTCOME";
export type ImpactLevel = "NONE" | "YELLOW" | "RED";

export interface PriceLevel {
  price: number;
  size: number;
}

export interface NormalizedOrderBook {
  asks: PriceLevel[];
  bids: PriceLevel[];
  lastTradePrice: number | null;
}

export interface DisplayQuote {
  referencePrice: number | null;
  referenceSource: "MIDPOINT" | "LAST_TRADE" | "UNAVAILABLE";
  probPct: number | null;
  bestAsk: number | null;
  bestBid: number | null;
  spread: number | null;
  decimalOdds: number | null;
  isWideSpread: boolean;
}

export interface OutcomeTokenIds {
  yes: string;
  no: string;
}

export interface Market {
  tradingStatus?: import("./lifecycle.js").MarketLifecycleStatus;
  marketId: string;
  label: string;
  tokenIds: OutcomeTokenIds;
  clobTokenIds?: OutcomeTokenIds;
  positionIds?: OutcomeTokenIds;
  change24hPct: number;
  bookVersion: number;
  yesQuote: DisplayQuote;
  noQuote: DisplayQuote;
  orderBookYes: NormalizedOrderBook;
  orderBookNo: NormalizedOrderBook;
}

export interface PlatformConfig {
  marginRate: number;
  cashOutFeeRate: number;
  currencySymbol: string;
  minStake: number;
  maxStakePerOrder: number;
}

export interface ResolutionCard {
  officialSourceUrl: string;
  officialSourceName: string;
  cutoffTime: string;
  summaryBullets: string[];
}

export interface PriceHistoryPoint {
  t: number;
  series: Record<string, number>;
}

export interface WhaleTrade {
  tradeId: string;
  marketId: string;
  side: "BUY" | "SELL";
  outcome: Outcome;
  marketLabel: string;
  price: number;
  amountUsd: number;
  timestamp: string;
}

export interface EventSummary {
  eventId: string;
  slug: string;
  title: string;
  originalTitle: string;
  category: string;
  categoryLabel: string;
  marketType: MarketType;
  volume24hUsd: number;
  totalVolumeUsd: number;
  liquidityUsd: number;
  closesAt: string;
  tags: string[];
  trendingScore: number;
  markets: Pick<Market, "marketId" | "label" | "tradingStatus" | "yesQuote" | "noQuote" | "change24hPct">[];
  sparkline: PriceHistoryPoint[];
}

export interface Event extends Omit<EventSummary, "markets" | "sparkline"> {
  resolutionCard: ResolutionCard;
  platformConfig: PlatformConfig;
  markets: Market[];
  priceHistory: PriceHistoryPoint[];
  recentWhaleTrades: WhaleTrade[];
}

export interface Category {
  slug: string;
  label: string;
}

export interface CategoriesResponse {
  categories: Category[];
  popularTags: Category[];
}

export interface EventQuery {
  category?: string;
  sort?: EventSort;
  tag?: string;
  search?: string;
}

export interface VwapQuoteResult {
  stakeAmount: number;
  netBudget: number;
  spentBudget: number;
  unfilledBudget: number;
  totalShares: number;
  avgExecPrice: number | null;
  priceImpactPct: number | null;
  impactLevel: ImpactLevel;
  maxStakeAmount: number;
  isLiquidityInsufficient: boolean;
  estimatedPayout: number;
  estimatedProfit: number;
  effectiveDecimalOdds: number | null;
}

export interface CashOutQuoteResult {
  heldShares: number;
  filledShares: number;
  unfilledShares: number;
  costBasis: number;
  grossProceeds: number;
  cashOutAmount: number;
  pnlAmount: number;
  roiPct: number | null;
  isLiquidityInsufficient: boolean;
}

export interface OrderQuoteRequest {
  marketId: string;
  side: Outcome;
  stakeAmount: number;
}

export interface OrderQuote extends OrderQuoteRequest, VwapQuoteResult {
  quoteId: string;
  bookVersion: number;
  expiresAt: string;
  maxExecutableStake: number;
}

export interface UserPosition {
  tradingStatus?: import("./lifecycle.js").MarketLifecycleStatus;
  positionId: string;
  eventId: string;
  eventSlug: string;
  marketId: string;
  marketLabel: string;
  side: Outcome;
  heldShares: number;
  costBasis: number;
  openedAt: string;
  bookVersion: number;
  cashOutQuote: CashOutQuoteResult;
  canCashOut: boolean;
}

export interface WalletSnapshot {
  balance: number;
  currencySymbol: string;
  sequence: number;
}

export interface PlaceOrderRequest {
  quoteId: string;
  idempotencyKey: string;
}

export interface PlaceOrderResult {
  orderId: string;
  position: UserPosition;
  wallet: WalletSnapshot;
}

export interface CashOutRequest {
  bookVersion: number;
  idempotencyKey: string;
}

export interface CashOutResult {
  cashOutId: string;
  positionId: string;
  creditedAmount: number;
  quote: CashOutQuoteResult;
  wallet: WalletSnapshot;
}

export type TradeAction = "BUY" | "SELL";
export type TradeInput = { kind: "AMOUNT" | "SHARES"; value: number } | { kind: "ALL" };
export type TradeQuoteRequest =
  | { action: "BUY"; marketId: string; side: Outcome; input: Exclude<TradeInput, { kind: "ALL" }> }
  | { action: "SELL"; positionId: string; input: TradeInput };

export interface ExecuteTradeRequest {
  quoteId: string;
  idempotencyKey: string;
}

export interface TradeQuote {
  quoteId: string;
  action: TradeAction;
  positionId: string | null;
  eventSlug: string;
  marketId: string;
  side: Outcome;
  input: TradeInput;
  shares: number;
  grossAmount: number;
  feeAmount: number;
  netAmount: number;
  averagePrice: number | null;
  priceImpactPct: number | null;
  impactLevel: ImpactLevel;
  executable: boolean;
  errorCode: PmErrorCode | null;
  allocatedCost: number;
  maxShares: number;
  maxAmount: number;
  bookVersion: number;
  expiresAt: string;
}

export interface TradeReceipt {
  transactionId: string;
  timestamp: string;
  quote: TradeQuote;
  wallet: WalletSnapshot;
  position: UserPosition | null;
  realizedPnl: number | null;
}

export type PmErrorCode =
  | "INVALID_REQUEST" | "NOT_FOUND" | "EVENT_CLOSED" | "INVALID_STAKE"
  | "INSUFFICIENT_LIQUIDITY" | "INSUFFICIENT_BALANCE" | "STALE_QUOTE"
  | "IDEMPOTENCY_CONFLICT";

export interface PmErrorBody {
  code: PmErrorCode;
  message: string;
}

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export interface DevXRayMetadata {
  method: "GET" | "POST" | "WS";
  endpoint: string;
  request: JsonValue;
  response: JsonValue;
  upstream: { source: "Gamma" | "CLOB" | "Data API v2" | "Platform"; endpoint: string; fields: string[]; notes: string }[];
  formulas: string[];
}

export type QuotesClientMessage =
  | { type: "subscribe"; marketIds: string[]; wallet?: boolean }
  | { type: "unsubscribe"; marketIds: string[]; wallet?: boolean };

export interface QuotesSnapshot {
  type: "quote";
  sequence: number;
  timestamp: string;
  eventSlug: string;
  marketId: string;
  market: Market;
  historyPoint: PriceHistoryPoint | null;
  whaleTrade: WhaleTrade | null;
}

export type QuotesServerMessage =
  | QuotesSnapshot
  | { type: "wallet"; timestamp: string; wallet: WalletSnapshot }
  | { type: "subscriptions"; marketIds: string[]; wallet: boolean }
  | { type: "error"; error: PmErrorBody };

export interface QuotesConnection {
  send(message: QuotesClientMessage): void;
  close(): void;
}

export interface PmService {
  getCategories(): CategoriesResponse;
  listEvents(query?: EventQuery): EventSummary[];
  getEvent(eventSlug: string): Event;
  quoteOrder(request: OrderQuoteRequest): OrderQuote;
  placeOrder(request: PlaceOrderRequest): PlaceOrderResult;
  getPositions(): UserPosition[];
  cashOut(positionId: string, request: CashOutRequest): CashOutResult;
  quoteTrade(request: TradeQuoteRequest): TradeQuote;
  executeTrade(request: ExecuteTradeRequest): Promise<TradeReceipt>;
  getTransactions(): TradeReceipt[];
  getWallet(): WalletSnapshot;
  connectQuotes(listener: (message: QuotesServerMessage) => void): QuotesConnection;
}
