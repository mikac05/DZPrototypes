import type { ObservationPredicate, SyntheticObservation } from "../types/lifecycle.js";
import type { Outcome } from "../types/index.js";
import type { ObservableSeriesSpec, SettlementRelationSpec } from "../types/demo.js";

/** Evaluate a numeric synthetic path within its declared observation window. */
export function evaluateObservation(predicate: ObservationPredicate, observation: SyntheticObservation): Outcome | null {
  if (observation.state !== "AVAILABLE" || predicate.kind === "MANUAL" || predicate.kind === "DATE") return null;
  const start = Date.parse(observation.window.startsAt) / 1000;
  const end = Date.parse(observation.window.endsAt) / 1000;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  const samples = observation.samples.filter(sample => Number.isFinite(sample.value) && sample.t >= start && sample.t <= end)
    .sort((a, b) => a.t - b.t);
  const last = samples.at(-1);
  if (!last) return null;
  switch (predicate.kind) {
    case "UP_DOWN": return last.value >= predicate.baseline ? "YES" : "NO";
    case "RANGE":
      return (predicate.includeLow ? last.value >= predicate.low : last.value > predicate.low) &&
        (predicate.includeHigh ? last.value <= predicate.high : last.value < predicate.high) ? "YES" : "NO";
    case "THRESHOLD": {
      const compares = (value: number) => {
        switch (predicate.operator) {
          case "GTE": return value >= predicate.value;
          case "GT": return value > predicate.value;
          case "LTE": return value <= predicate.value;
          case "LT": return value < predicate.value;
        }
      };
      return (predicate.sample === "TOUCH" ? samples.some(sample => compares(sample.value)) : compares(last.value)) ? "YES" : "NO";
    }
  }
}

/** Final samples stay invisible until the demo clock reaches their timestamp. Touch can become permanently true earlier. */
export function evaluateObservableAt(
  series: ObservableSeriesSpec, marketId: string, asOf: number, relation: SettlementRelationSpec,
): Outcome | null {
  const predicate = series.predicateByMarket[marketId];
  if (!series.settlementInput || !series.isSynthetic || series.status !== "AVAILABLE" || !predicate ||
      predicate.kind === "MANUAL" || !Number.isFinite(asOf)) return null;
  const points = series.points.map(point => ({ t: Date.parse(point.at), value: point.value }))
    .filter(point => Number.isFinite(point.t) && Number.isFinite(point.value)).sort((a, b) => a.t - b.t);
  const end = points.at(-1)?.t;
  if (end === undefined) return null;
  const visible = points.filter(point => point.t <= asOf);
  if (predicate.kind === "DATE") {
    const deadline = Date.parse(predicate.timestamp);
    const index = relation.orderedMarketIds?.indexOf(marketId) ?? -1;
    const previousId = index > 0 ? relation.orderedMarketIds?.[index - 1] : undefined;
    const previous = previousId ? series.predicateByMarket[previousId] : undefined;
    const start = previous?.kind === "DATE" ? Date.parse(previous.timestamp) : -Infinity;
    const first = visible.find(point => point.value > 0);
    if (first) {
      return predicate.relation === "BY" ? (first.t <= deadline ? "YES" : "NO")
        : (first.t >= start && first.t < deadline ? "YES" : "NO");
    }
    return asOf >= deadline ? "NO" : null;
  }
  if (asOf < end && !(predicate.kind === "THRESHOLD" && predicate.sample === "TOUCH")) return null;
  const first = points[0]!.t;
  const result = evaluateObservation(predicate, {
    synthetic: true, source: series.source, unit: series.unit ?? "", timezone: series.timeZone, state: "AVAILABLE",
    window: { startsAt: new Date(first).toISOString(), endsAt: new Date(end).toISOString() },
    samples: visible.map(point => ({ t: point.t / 1000, value: point.value })),
  });
  return asOf < end && result === "NO" ? null : result;
}
