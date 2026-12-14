import type { Localized, ModeFixture, ObservationPoint, ObservationUnit, TimeWindow } from "./types.js";

export const chartForMode = {
  INDEPENDENT_BOOLEAN: "PROBABILITY_SMALL_MULTIPLES",
  EXCLUSIVE: "OUTCOME_RANKING",
  NESTED_DEADLINES: "DEADLINE_POINTS",
  FIRST_IN_INTERVAL: "INTERVAL_BARS",
  OBSERVATION: "OBSERVATION_PATH",
  ORDERED_BUCKETS: "ORDERED_BARS",
  SPORTS: "SCORE_TIMELINE",
  COMBO_RFQ: "COMBO_LEGS",
  ORDER: "ORDER_DEPTH",
  SETTLEMENT: "POSITION_LEDGER",
} as const satisfies Record<ModeFixture["kind"], string>;

export const chartForSportsRule = {
  SPORTS_MONEYLINE: "SCORE_TIMELINE",
  SPORTS_THREE_WAY: "THREE_WAY_SCORE",
  SPORTS_SPREAD: "SCORE_MARGIN",
  SPORTS_TOTAL: "SCORE_TOTAL",
  SPORTS_EXACT_SCORE: "SCORE_MATRIX",
  SPORTS_PLAYER_STAT: "PLAYER_STAT_PROGRESS",
  SPORTS_SCORE_BOOLEAN: "SCORE_TIMELINE",
  SPORTS_SERIES: "SERIES_MAPS",
} as const satisfies Record<Extract<ModeFixture, { kind: "SPORTS" }>["rule"]["kind"], string>;

export type ChartKind = typeof chartForMode[keyof typeof chartForMode] | typeof chartForSportsRule[keyof typeof chartForSportsRule];

interface ChartBase {
  readonly schemaVersion: 1;
  readonly fixtureId: string;
  readonly data: "SYNTHETIC";
  readonly source: Localized;
  readonly window: TimeWindow;
}

export type ChartDataV1 =
  | ChartBase & { readonly kind: "PROBABILITY_HISTORY"; readonly axis: "PROBABILITY_FRACTION";
      readonly series: readonly { readonly marketId: string; readonly side: "YES"; readonly label: Localized; readonly points: readonly ObservationPoint[] }[] }
  | ChartBase & { readonly kind: "OBSERVATION_PATH"; readonly axis: ObservationUnit;
      readonly points: readonly ObservationPoint[];
      readonly thresholds: readonly { readonly id: string; readonly value: number; readonly label: Localized }[] };

/** Observation and quoted probability can be adjacent panels. They never share an axis. */
export const chartContractExample = {
  schemaVersion: 1,
  fixtureId: "price-up-twap-equal",
  data: "SYNTHETIC",
  kind: "OBSERVATION_PATH",
  axis: "USD",
  source: { "zh-CN": "合成观测记录", en: "Synthetic observation log" },
  window: { start: "2027-01-05T12:00:00Z", end: "2027-01-05T13:00:00Z", timeZone: "UTC", bounds: "[start,end]" },
  points: [
    { at: "2027-01-05T12:00:00Z", value: 42000 },
    { at: "2027-01-05T12:30:00Z", value: 42300 },
    { at: "2027-01-05T13:00:00Z", value: 42000 },
  ],
  thresholds: [{ id: "start", value: 42000, label: { "zh-CN": "起始 TWAP", en: "Starting TWAP" } }],
} as const satisfies ChartDataV1;

