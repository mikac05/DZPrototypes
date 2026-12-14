import { evaluateSyntheticSports, type SyntheticSportsObservation, type SyntheticSportsRule } from "../engine/sports.js";
import { fixtureDocument } from "./fixture-data.js";

type Score = { home: number; away: number };
interface SportsRow { id: string; book: string; result: string; line?: number; home?: number | null; away?: number | null }
interface SportsExample {
  family: SyntheticSportsRule["family"];
  score?: Score;
  observed?: Score;
  total?: number;
  player?: { id: string; metric: string; line: number };
  series?: { at: string; value: number; settlementInput: boolean }[] | { winner: string };
  maps?: Score[];
  half?: Score;
  markets?: SportsRow[];
  matrix?: SportsRow[];
}
export const sportsExamples = (fixtureDocument as { sportsEvaluators: SportsExample[] }).sportsEvaluators;
export const sportsRows = (example: SportsExample) => example.markets ?? example.matrix ?? [];
export const playerSamples = (example: SportsExample) => Array.isArray(example.series) ? example.series : [];

export function sportsResult(example: SportsExample, row: SportsRow, now: number) {
  const family = example.family;
  const input: SyntheticSportsObservation = { source: "SYNTHETIC_DEMO", isSynthetic: true, settlementInput: true, state: "FINAL", allowHalf: row.result === "PUSH" };
  const score = example.score ?? example.observed;
  if (score) input.score = score;
  let rule: SyntheticSportsRule;
  switch (family) {
    case "MONEYLINE_2WAY": rule = { family, selected: row.id === "syn-ml-home" ? "HOME" : "AWAY" }; break;
    case "RESULT_3WAY": rule = { family, selected: row.id.endsWith("-draw") ? "DRAW" : row.id.endsWith("-home") ? "HOME" : "AWAY" }; break;
    case "HANDICAP_SPREAD": rule = { family, selected: "HOME", line: row.line! }; break;
    case "TOTAL_OVER_UNDER": input.total = example.total!; rule = { family, selected: "OVER", line: row.line! }; break;
    case "EXACT_SCORE_MATRIX":
      rule = { family, result: row.home == null ? "OTHER" : { home: row.home, away: row.away! },
        explicitlyListed: sportsRows(example).flatMap(r => r.home == null ? [] : [{ home: r.home, away: r.away! }]) };
      break;
    case "PLAYER_PROP_PROGRESS": {
      const sample = playerSamples(example).filter(p => Date.parse(p.at) <= now).at(-1);
      if (!sample) return null;
      input.playerValue = sample.value;
      input.settlementInput = sample.settlementInput;
      rule = { family, selected: "AT_LEAST", line: example.player!.line };
      break;
    }
    case "PERIOD_OR_SERIES":
      if (row.id === "syn-series-home" && example.series && !Array.isArray(example.series)) input.winner = example.series.winner.toUpperCase();
      else input.score = row.id === "syn-map-1-home" ? example.maps![0]! : example.half!;
      rule = { family, selected: "HOME" }; break;
    case "OUTRIGHT_WINNER":
      input.winner = sportsRows(example).find(r => r.result === "YES")!.id;
      rule = { family, candidate: row.id }; break;
  }
  return evaluateSyntheticSports(rule, input);
}
