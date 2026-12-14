export type Localized = Readonly<{ "zh-CN": string; en: string }>;
export type Side = "YES" | "NO";
export type Comparison = "GT" | "GTE" | "LT" | "LTE";
export type PriceLevel = Readonly<{ price: number; shares: number }>;
export type Decision = "YES" | "NO" | "PUSH" | "WAITING";

export interface TimeWindow {
  readonly start: string;
  readonly end: string;
  readonly timeZone: string;
  readonly bounds: "[start,end)" | "[start,end]";
}

export type ObservationUnit = "USD" | "BASIS_POINTS" | "CELSIUS" | "COUNT" | "POINTS";

export interface ObservationPoint {
  readonly at: string;
  readonly value: number;
}

export interface SyntheticEvidence {
  readonly data: "SYNTHETIC";
  readonly source: Localized;
  readonly window: TimeWindow;
}

export type ObservationRule =
  | { readonly kind: "UP_DOWN"; readonly start: number; readonly direction: "UP" | "DOWN"; readonly onEqual: Side | "PUSH" }
  | { readonly kind: "THRESHOLD"; readonly boundary: number; readonly comparison: Comparison; readonly sample: "CLOSE" }
  | { readonly kind: "TOUCH"; readonly boundary: number; readonly comparison: Comparison; readonly sample: "ANY_RECORDED" }
  | { readonly kind: "RANGE"; readonly lower: number; readonly upper: number; readonly bounds: "[lower,upper)"; readonly sample: "CLOSE" };

export interface NumericBucket {
  readonly id: string;
  readonly label: Localized;
  readonly from: number | null;
  readonly to: number | null;
}

export type SeriesScope =
  | { readonly kind: "REGULATION" | "FULL_EVENT" | "SERIES" }
  | { readonly kind: "HALF" | "QUARTER" | "INNING" | "PERIOD" | "MAP" | "SET"; readonly index: number }
  | { readonly kind: "FIRST_N_INNINGS"; readonly count: number };

export type SportsDecisionRule =
  | { readonly kind: "SPORTS_MONEYLINE"; readonly scope: SeriesScope; readonly pick: "HOME" | "AWAY"; readonly tie: "PUSH" | "NO" }
  | { readonly kind: "SPORTS_THREE_WAY"; readonly scope: SeriesScope; readonly pick: "HOME" | "DRAW" | "AWAY" }
  | { readonly kind: "SPORTS_SPREAD"; readonly scope: SeriesScope; readonly pick: "HOME" | "AWAY"; readonly handicap: number; readonly push: "PUSH" | "NO"; readonly metric: string }
  | { readonly kind: "SPORTS_TOTAL"; readonly scope: SeriesScope; readonly subject: "HOME" | "AWAY" | "BOTH"; readonly metric: string; readonly line: number; readonly pick: "OVER" | "UNDER"; readonly push: "PUSH" | "NO" }
  | { readonly kind: "SPORTS_EXACT_SCORE"; readonly scope: SeriesScope; readonly home: number; readonly away: number }
  | { readonly kind: "SPORTS_PLAYER_STAT"; readonly scope: SeriesScope; readonly playerId: string; readonly metric: string; readonly line: number; readonly comparison: Comparison; readonly didNotPlay: "PUSH" | "WAITING" }
  | { readonly kind: "SPORTS_SCORE_BOOLEAN"; readonly scope: SeriesScope; readonly test: "BOTH_SCORED"; readonly metric: string }
  | { readonly kind: "SPORTS_SCORE_BOOLEAN"; readonly scope: SeriesScope; readonly test: "OVERTIME_PLAYED" }
  | { readonly kind: "SPORTS_SERIES"; readonly scope: SeriesScope; readonly pick: "HOME" | "AWAY"; readonly bestOf: number; readonly targetWins: number };

export type SportsInput =
  | { readonly status: "SCHEDULED" | "DELAYED" | "PAUSED"; readonly at: string }
  | { readonly status: "FINAL"; readonly at: string; readonly score: readonly [home: number, away: number];
      readonly player?: { readonly id: string; readonly played: boolean; readonly value: number };
      readonly overtimePlayed?: boolean; readonly mapWinners?: readonly ("HOME" | "AWAY")[] };

export interface FixtureBase {
  readonly id: string;
  readonly label: Localized;
  readonly reason: Localized;
  readonly evidence: SyntheticEvidence;
}

export interface LedgerSnapshot {
  readonly availableUSDT: number;
  readonly reservedUSDT: number;
  readonly availableShares: number;
  readonly reservedShares: number;
}

interface OrderIntent {
  readonly side: "BUY" | "SELL";
  readonly quantity: number;
  readonly limit: number;
}

export type OrderCase =
  | OrderIntent & { readonly tif: "FOK" | "FAK"; readonly postOnly: false }
  | OrderIntent & { readonly tif: "GTC"; readonly postOnly: boolean }
  | OrderIntent & { readonly tif: "GTD"; readonly postOnly: boolean; readonly expiresAt: string };

export interface OrderStep {
  readonly event: "SUBMIT" | "MATCH" | "CANCEL" | "EXPIRE";
  readonly status: "REJECTED" | "FILLED" | "PARTIAL_CANCELLED" | "RESTING" | "PARTIALLY_FILLED" | "CANCELLED" | "EXPIRED";
  readonly filledShares: number;
  /** Resting quantity after the step. */
  readonly remainingShares: number;
  readonly cancelledShares?: number;
  readonly avgPrice: number | null;
  readonly expectedLedger: LedgerSnapshot;
}

export interface ComboLeg {
  readonly legId: string;
  readonly marketId: string;
  readonly side: Side;
  readonly finalResult: Side;
}

export type RfqStep =
  | { readonly state: "REQUESTED" | "NO_QUOTE" | "EXPIRED" | "REJECTED"; readonly at: string; readonly ledgerDeltaUSDT: 0 }
  | { readonly state: "QUOTED"; readonly at: string; readonly expiresAt: string; readonly quoteId: string; readonly executablePrice: number; readonly quantity: number; readonly ledgerDeltaUSDT: 0 }
  | { readonly state: "ACCEPTED"; readonly at: string; readonly quoteId: string; readonly ledgerDeltaUSDT: 0 }
  | { readonly state: "FILLED" | "SETTLED"; readonly at: string; readonly ledgerDeltaUSDT: number };

export type PositionStep =
  | { readonly action: "PARTIAL_SELL" | "FULL_SELL"; readonly quantity: number; readonly gross: number; readonly fee: number; readonly cashDelta: number; readonly remainingShares: number }
  | { readonly action: "SPLIT" | "MERGE"; readonly quantity: number; readonly yesShares: number; readonly noShares: number; readonly cashDelta: number }
  | { readonly action: "CONVERT"; readonly qualified: boolean; readonly inputNo: string; readonly inputShares: number;
      readonly remainingInputNo: number; readonly outputYes: readonly string[]; readonly cashDelta: 0 }
  | { readonly action: "PAUSED" | "PENDING" | "DISPUTED"; readonly cashDelta: 0 }
  | { readonly action: "RESOLVE"; readonly payoutYes: number; readonly payoutNo: number; readonly cashDelta: 0 }
  | { readonly action: "CLAIM"; readonly idempotencyKey: string; readonly cashDelta: number };

export type ModeFixture =
  | FixtureBase & { readonly kind: "INDEPENDENT_BOOLEAN"; readonly markets: readonly { readonly id: string; readonly label: Localized; readonly observed: boolean; readonly yesPrice: number; readonly noPrice: number }[] }
  | FixtureBase & { readonly kind: "EXCLUSIVE"; readonly exhaustive: true; readonly qualification: "NONE" | "STANDARD" | "AUGMENTED";
      readonly choices: readonly { readonly id: string; readonly type: "NAMED" | "OTHER" | "PLACEHOLDER"; readonly tradeable: boolean; readonly label: Localized; readonly yesPrice: number }[];
      readonly reportedWinner: string; readonly expectedWinner: string }
  | FixtureBase & { readonly kind: "NESTED_DEADLINES"; readonly firstAt: string;
      readonly markets: readonly { readonly cutoff: string; readonly yesPrice: number; readonly expected: Side }[] }
  | FixtureBase & { readonly kind: "FIRST_IN_INTERVAL"; readonly firstAt: string;
      readonly intervals: readonly { readonly window: TimeWindow; readonly yesPrice: number; readonly expected: Side }[]; readonly expectedOther: boolean }
  | FixtureBase & { readonly kind: "OBSERVATION"; readonly unit: ObservationUnit; readonly rule: ObservationRule; readonly points: readonly ObservationPoint[]; readonly expected: Decision }
  | FixtureBase & { readonly kind: "ORDERED_BUCKETS"; readonly unit: ObservationUnit; readonly observed: number | null; readonly buckets: readonly NumericBucket[]; readonly expectedBucket: string | null }
  | FixtureBase & { readonly kind: "SPORTS"; readonly upstreamId: string; readonly rule: SportsDecisionRule; readonly samples: readonly { readonly input: SportsInput; readonly expected: Decision }[] }
  | FixtureBase & { readonly kind: "COMBO_RFQ"; readonly side: "BUY" | "SELL"; readonly legs: readonly ComboLeg[]; readonly steps: readonly RfqStep[]; readonly collateral: "USDT";
      readonly initialLedger: LedgerSnapshot; readonly finalLedger: LedgerSnapshot }
  | FixtureBase & { readonly kind: "ORDER"; readonly order: OrderCase; readonly initialLedger: LedgerSnapshot; readonly availableDepth: readonly PriceLevel[]; readonly steps: readonly OrderStep[]; readonly collateral: "USDT" }
  | FixtureBase & { readonly kind: "SETTLEMENT"; readonly steps: readonly PositionStep[]; readonly collateral: "USDT";
      readonly initialInventory: { readonly yesShares: number; readonly noShares: number; readonly availableUSDT: number };
      readonly expectedCashDeltaUSDT: number };

