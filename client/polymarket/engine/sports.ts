import type { MarketResolution } from "../types/lifecycle.js";

type Side = "HOME" | "AWAY";
type Score = { home: number; away: number };
export type SyntheticSportsRule =
  | { family: "MONEYLINE_2WAY"; selected: Side }
  | { family: "RESULT_3WAY"; selected: Side | "DRAW" }
  | { family: "HANDICAP_SPREAD"; selected: Side; line: number }
  | { family: "TOTAL_OVER_UNDER"; selected: "OVER" | "UNDER"; line: number }
  | { family: "EXACT_SCORE_MATRIX"; result: Score | "OTHER"; explicitlyListed?: Score[] }
  | { family: "PLAYER_PROP_PROGRESS"; line: number; selected: "AT_LEAST" | "UNDER" }
  | { family: "PERIOD_OR_SERIES"; selected: Side }
  | { family: "OUTRIGHT_WINNER"; candidate: string };

export interface SyntheticSportsObservation {
  source: "SYNTHETIC_DEMO";
  isSynthetic: true;
  settlementInput: boolean;
  state: "FINAL" | "DELAYED" | "SUSPENDED" | "IN_PROGRESS";
  score?: Score;
  total?: number;
  playerValue?: number;
  winner?: Side | string;
  allowHalf?: boolean;
}

/** Only explicit demo rules may invoke this judge. A provider OPEN row never supplies a rule. */
export function evaluateSyntheticSports(rule: SyntheticSportsRule, input: SyntheticSportsObservation): MarketResolution | null {
  if (!input.isSynthetic || input.source !== "SYNTHETIC_DEMO" || !input.settlementInput || input.state !== "FINAL") return null;
  const score = input.score;
  const half = input.allowHalf === true ? "HALF" : null;
  const result = (value: boolean) => value ? "YES" : "NO";
  const sign = (difference: number) => difference === 0 ? half : result(difference > 0);
  const validScore = score && Number.isFinite(score.home) && Number.isFinite(score.away) && score.home >= 0 && score.away >= 0;
  switch (rule.family) {
    case "MONEYLINE_2WAY": return validScore ? sign((score.home - score.away) * (rule.selected === "HOME" ? 1 : -1)) : null;
    case "RESULT_3WAY": return validScore ? result(rule.selected === (score.home === score.away ? "DRAW" : score.home > score.away ? "HOME" : "AWAY")) : null;
    case "HANDICAP_SPREAD": return validScore && Number.isFinite(rule.line)
      ? sign((score.home - score.away) * (rule.selected === "HOME" ? 1 : -1) + rule.line) : null;
    case "TOTAL_OVER_UNDER": {
      const total = input.total ?? (validScore ? score.home + score.away : NaN);
      return Number.isFinite(total) && Number.isFinite(rule.line) ? sign((total - rule.line) * (rule.selected === "OVER" ? 1 : -1)) : null;
    }
    case "EXACT_SCORE_MATRIX": {
      if (!validScore) return null;
      const equals = (target: Score) => score.home === target.home && score.away === target.away;
      return rule.result === "OTHER" ? (rule.explicitlyListed ? result(!rule.explicitlyListed.some(equals)) : null) : result(equals(rule.result));
    }
    case "PLAYER_PROP_PROGRESS": return Number.isFinite(input.playerValue) && Number.isFinite(rule.line)
      ? result(rule.selected === "AT_LEAST" ? input.playerValue! >= rule.line : input.playerValue! < rule.line) : null;
    case "PERIOD_OR_SERIES": return input.winner !== undefined ? result(input.winner === rule.selected)
      : validScore ? result((score.home - score.away) * (rule.selected === "HOME" ? 1 : -1) > 0) : null;
    case "OUTRIGHT_WINNER": return input.winner !== undefined ? result(input.winner === rule.candidate) : null;
  }
}
