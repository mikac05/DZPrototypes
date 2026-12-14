import { calculateDisplayQuote, normalizeOrderBook } from "../engine/index.js";
import type {
  DemoFixtureDefinition, ObservableSeriesSpec, SettlementRelationKind, SportsMarketMapping,
} from "../types/demo.js";
import type { Event, Market, NormalizedOrderBook, Outcome } from "../types/index.js";
import type { ObservationPredicate, PlayFixtureBundle, PlayScenarioFixture } from "../types/lifecycle.js";
import { fixtureDocument, sportsRegistryDocument } from "./fixture-data.js";
import { PLATFORM_CONFIG } from "./fixtures.js";

interface FixtureCommand {
  op: string;
  market?: string;
  side?: Outcome;
  book?: string;
  [key: string]: unknown;
}

interface FixtureTrace {
  id: string;
  relation: SettlementRelationKind;
  negRisk: { qualified: boolean; named?: string[]; other?: string; placeholder?: string };
  cases: { case: string; commands: FixtureCommand[] }[];
}

interface RawObservation {
  settlementInput: boolean;
  unit: string | null;
  timeZone: string;
  sample: string | null;
  start: number | string | null;
  status: string;
  points: { at: string; value?: number; away?: number }[];
}

interface FixtureDocument {
  clock: { epoch: string };
  books: Record<string, { asks: { price: string; size: number }[]; bids: { price: string; size: number }[]; lastTrade: string }>;
  traces: FixtureTrace[];
  supplements: FixtureTrace[];
  metadata: Record<string, { observable: RawObservation }>;
  upDownTie: { baseline: number; sample: { at: string; value: number }[] };
}

const data = fixtureDocument as FixtureDocument;
import { sportsExamples, sportsRows } from "./sports-examples.js";

const sportsFixture = "fx-11-sports-open-lock";
const docs: FixtureTrace[] = [...data.traces, ...data.supplements].map(trace => trace.id !== sportsFixture ? trace : {
  ...trace, cases: [...trace.cases, ...sportsExamples.map(example => ({
    case: example.family, commands: sportsRows(example).map(row => ({ op: "book", market: row.id, book: row.book })),
  }))],
});
const comboIds = ["leg-a", "leg-b", "leg-c"];
const comboFixture = (id: string) => id === "fx-12-combo-half-leg" || id === "fx-13-combo-void-leg" || id === "rfq-sell";
const closesAt = "2027-12-31T23:59:59.999Z";
export const DEMO_FIXTURE_EPOCH = data.clock.epoch;

export function getSportsMarketMapping(id: string): SportsMarketMapping | null {
  const mapping = (sportsRegistryDocument as SportsMarketMapping[]).find(item => item.id === id);
  return mapping ? structuredClone(mapping) : null;
}

export function getFixtureBook(id: string): NormalizedOrderBook {
  const entry = Object.hasOwn(data.books, id) ? data.books[id] : undefined;
  if (!entry) throw new RangeError("Fixture book not found");
  return normalizeOrderBook({ asks: entry.asks, bids: entry.bids, lastTradePrice: entry.lastTrade });
}

function marketIds(trace: FixtureTrace, commands: FixtureCommand[]) {
  const ids = commands.flatMap(command => [command.market, typeof command.from === "string" ? command.from : undefined])
    .filter((id): id is string => typeof id === "string");
  if (trace.negRisk.placeholder) ids.push(trace.negRisk.placeholder);
  if (comboFixture(trace.id)) ids.push(...comboIds, "match-1");
  return [...new Set(ids)];
}

function predicate(id: string): ObservationPredicate {
  const threshold = (operator: "GTE" | "GT" | "LT", value: number, sample: "TOUCH" | "CUTOFF" = "CUTOFF"): ObservationPredicate =>
    ({ kind: "THRESHOLD", operator, value, sample });
  const range = (low: number, high: number, includeHigh = false): ObservationPredicate =>
    ({ kind: "RANGE", low, high, includeLow: true, includeHigh });
  const date = (timestamp: string, relation: "BY" | "FIRST_IN_WINDOW"): ObservationPredicate =>
    ({ kind: "DATE", timestamp, relation });
  switch (id) {
    case "by-june": return date("2027-06-30T23:59:59+08:00", "BY");
    case "by-july": return date("2027-07-31T23:59:59+08:00", "BY");
    case "jan": return date("2027-02-01T00:00:00Z", "FIRST_IN_WINDOW");
    case "feb": return date("2027-03-01T00:00:00Z", "FIRST_IN_WINDOW");
    case "mar": return date("2027-04-01T00:00:00Z", "FIRST_IN_WINDOW");
    case "touch": case "px-touch": return threshold("GTE", 110, "TOUCH");
    case "close": case "px-close-110": return threshold("GTE", 110);
    case "px-tie": return { kind: "UP_DOWN", baseline: 100, tie: "UP" };
    case "px-up": return threshold("GT", 100);
    case "px-down": return threshold("LT", 100);
    case "range-low": return range(100, 110);
    case "range-mid": return range(110, 120);
    case "range-high": return threshold("GTE", 120);
    case "bp-50": return range(-50, -50, true);
    case "bp-25": return range(-25, -25, true);
    case "bp-0": case "count-0": return range(0, 0, true);
    case "count-1-2": return range(1, 2, true);
    case "count-5-plus": return threshold("GTE", 5);
    case "temp-30": return threshold("GTE", 30);
    default: return { kind: "MANUAL" };
  }
}

function observation(trace: FixtureTrace, ids: string[]): ObservableSeriesSpec[] {
  const raw = trace.id === "up-down-tie"
    ? { settlementInput: true, unit: "USD", timeZone: "Asia/Taipei", start: data.upDownTie.baseline,
      sample: "PATH", status: "FINAL", points: data.upDownTie.sample }
    : data.metadata[trace.id]?.observable;
  if (!raw) return [];
  const sample: ObservableSeriesSpec["sample"] = raw.sample === "PATH" ? "TOUCH"
    : raw.sample === "CLOSE" ? "CUTOFF" : raw.sample === "FIRST_EVENT" ? "FIRST_OCCURRENCE"
      : raw.sample === "CUMULATIVE_COUNT" || raw.sample === "EVENT_TIME" ? "COUNT"
        : raw.sample === "SCORE" ? "SCORE" : null;
  const status: ObservableSeriesSpec["status"] = raw.status === "FINAL" || raw.status === "LIVE" ? "AVAILABLE"
    : raw.status === "NO_OBSERVATION" ? "MISSING"
      : raw.status === "SUSPENDED" || raw.status === "DELAYED" ? raw.status : "NO_UNDERLYING";
  const make = (suffix: string, points: { at: string; value: number }[]): ObservableSeriesSpec => ({
    id: `${trace.id}-${suffix}`, isSynthetic: true, source: "NGSS3_DEMO_FIXTURE_07", unit: raw.unit,
    timeZone: raw.timeZone, start: typeof raw.start === "number" ? raw.start : null, sample, status,
    settlementInput: raw.settlementInput, points, predicateByMarket: Object.fromEntries(ids.map(id => [id, predicate(id)])),
  });
  const points = raw.points.flatMap(point => point.value === undefined ? [] : [{ at: point.at, value: point.value }]);
  const away = raw.points.flatMap(point => "away" in point && typeof point.away === "number" ? [{ at: point.at, value: point.away }] : []);
  return [make(away.length ? "home" : "observation", points), ...(away.length ? [make("away", away)] : [])];
}

function describe(trace: FixtureTrace, entry: FixtureTrace["cases"][number]): DemoFixtureDefinition {
  const ids = marketIds(trace, entry.commands);
  const exclusive = trace.relation === "MUTUALLY_EXCLUSIVE_EXHAUSTIVE" || trace.relation === "FIRST_OCCURRENCE_BUCKET" ||
    trace.id === "fx-08-rate-buckets" || trace.id === "fx-10-mention-count";
  const placeholders = trace.negRisk.placeholder ? [trace.negRisk.placeholder] : [];
  const orderedMarketIds = trace.id === "fx-05-first-occurrence" ? ["jan", "feb", "mar"]
    : trace.id === "fx-04-deadline-inversion" ? ["by-june", "by-july"] : ids;
  return {
    id: trace.id, caseId: entry.case, epoch: data.clock.epoch, marketIds: ids,
    relation: {
      kind: trace.relation, marketIds: ids, exclusive, exhaustive: exclusive && trace.id !== "fx-10-mention-count",
      orderedMarketIds,
      negRisk: {
        qualified: trace.negRisk.qualified, groupId: trace.negRisk.qualified ? trace.id : null,
        named: trace.negRisk.named ?? [], other: trace.negRisk.other ?? null, augmentedPlaceholders: placeholders,
      },
    },
    observables: sportsExamples.some(e => e.family === entry.case) ? [] : observation(trace, ids),
  };
}

export function listDemoFixtures(): DemoFixtureDefinition[] {
  return docs.flatMap(trace => trace.cases.map(entry => describe(trace, entry)));
}

export function buildDemoFixture(id: string, caseId: string): { definition: DemoFixtureDefinition; bundle: PlayFixtureBundle } {
  const trace = docs.find(item => item.id === id);
  const entry = trace?.cases.find(item => item.case === caseId);
  if (!trace || !entry) throw new RangeError("Demo fixture not found");
  const definition = describe(trace, entry);
  const marketRows = definition.marketIds.map((marketId, i): Market => {
    const priced = entry.commands.filter(command => command.market === marketId && typeof command.book === "string");
    const yes = priced.find(command => command.side !== "NO");
    const no = priced.find(command => command.side === "NO");
    const reference = comboIds.includes(marketId) ? [0.6, 0.5, 0.4][comboIds.indexOf(marketId)]! : 0.5;
    const make = (source: FixtureCommand | undefined, midpoint: number) => source?.book ? getFixtureBook(source.book)
      : normalizeOrderBook({
        bids: [{ price: midpoint - 0.01, size: 100 }], asks: [{ price: midpoint + 0.01, size: 100 }], lastTradePrice: midpoint,
      });
    const orderBookYes = make(yes, reference);
    const orderBookNo = id === sportsFixture && marketId.startsWith("syn-")
      ? normalizeOrderBook({ asks: [], bids: [], lastTradePrice: null }) : make(no, 1 - reference);
    return {
      marketId, label: marketId, bookVersion: 1, change24hPct: 0, orderBookYes, orderBookNo,
      tokenIds: { yes: String(7_000 + 2 * i), no: String(7_001 + 2 * i) },
      yesQuote: calculateDisplayQuote(orderBookYes), noQuote: calculateDisplayQuote(orderBookNo),
    };
  });
  const slug = `${id}-${caseId}`;
  const event: Event = {
    eventId: slug, slug, title: id, originalTitle: id, category: "world", categoryLabel: "全球政經",
    marketType: marketRows.length > 1 ? "MULTI_OUTCOME" : "BINARY", volume24hUsd: 0, totalVolumeUsd: 0, liquidityUsd: 0,
    closesAt, tags: [], trendingScore: 0, platformConfig: { ...PLATFORM_CONFIG }, markets: marketRows,
    resolutionCard: { officialSourceUrl: "", officialSourceName: "NGSS3_DEMO_FIXTURE_07", cutoffTime: closesAt, summaryBullets: [] },
    recentWhaleTrades: [],
    priceHistory: [{
      t: Date.parse(data.clock.epoch) / 1000,
      series: Object.fromEntries(marketRows.map(market => [market.marketId, market.yesQuote.referencePrice ?? 0.5])),
    }],
  };
  const chart: PlayScenarioFixture["chart"] = trace.relation === "PARAMETRIC_SPORTS" ? "SPORTS"
    : trace.relation === "CUMULATIVE_DEADLINE" ? "DEADLINE"
      : trace.relation === "ORDERED_DISCRETE_BUCKET" || trace.relation === "FIRST_OCCURRENCE_BUCKET" ? "INTERVAL"
        : trace.relation === "THRESHOLD_TOUCH_VS_CLOSE" ? "OBSERVATION"
          : definition.relation.exclusive ? "RANKED" : "PROBABILITY";
  const scenario: PlayScenarioFixture = {
    scenarioId: id, chart, relationSpec: definition.relation,
    relationship: trace.relation === "CUMULATIVE_DEADLINE" ? "CUMULATIVE"
      : definition.relation.exclusive ? "EXCLUSIVE_EXHAUSTIVE" : "INDEPENDENT",
    markets: marketRows.map(market => ({
      marketId: market.marketId, predicate: predicate(market.marketId), allowHalf: sportsExamples.some(e => sportsRows(e).some(r => r.id === market.marketId && r.result === "PUSH")) || id === "fx-16-positions-claim" || market.marketId === "leg-b",
      ...(comboFixture(id) && { comboSides: ["YES", "NO"] }),
    })),
  };
  if (trace.negRisk.qualified) {
    scenario.negativeRisk = { groupId: trace.id, conversionMarketIds: [...(trace.negRisk.named ?? []), ...(trace.negRisk.other ? [trace.negRisk.other] : [])] };
  }
  return {
    definition, bundle: {
      events: [event], scenarios: [scenario],
      ...(comboFixture(id) && { makers: [{
        makerId: "fixture-maker", legs: comboIds.map(marketId => ({ marketId, side: "YES" })), buyPrice: 0.18, sellPrice: id === "rfq-sell" ? 0.22 : 0.17, maxShares: 200,
      }] }),
    },
  };
}
