import { evaluateSyntheticSports } from "../engine/sports.js";
import { fixtureDocument } from "./fixture-data.js";
export const sportsExamples = fixtureDocument.sportsEvaluators;
export const sportsRows = (example) => example.markets ?? example.matrix ?? [];
export const playerSamples = (example) => Array.isArray(example.series) ? example.series : [];
export function sportsResult(example, row, now) {
    const family = example.family;
    const input = { source: "SYNTHETIC_DEMO", isSynthetic: true, settlementInput: true, state: "FINAL", allowHalf: row.result === "PUSH" };
    const score = example.score ?? example.observed;
    if (score)
        input.score = score;
    let rule;
    switch (family) {
        case "MONEYLINE_2WAY":
            rule = { family, selected: row.id === "syn-ml-home" ? "HOME" : "AWAY" };
            break;
        case "RESULT_3WAY":
            rule = { family, selected: row.id.endsWith("-draw") ? "DRAW" : row.id.endsWith("-home") ? "HOME" : "AWAY" };
            break;
        case "HANDICAP_SPREAD":
            rule = { family, selected: "HOME", line: row.line };
            break;
        case "TOTAL_OVER_UNDER":
            input.total = example.total;
            rule = { family, selected: "OVER", line: row.line };
            break;
        case "EXACT_SCORE_MATRIX":
            rule = { family, result: row.home == null ? "OTHER" : { home: row.home, away: row.away },
                explicitlyListed: sportsRows(example).flatMap(r => r.home == null ? [] : [{ home: r.home, away: r.away }]) };
            break;
        case "PLAYER_PROP_PROGRESS": {
            const sample = playerSamples(example).filter(p => Date.parse(p.at) <= now).at(-1);
            if (!sample)
                return null;
            input.playerValue = sample.value;
            input.settlementInput = sample.settlementInput;
            rule = { family, selected: "AT_LEAST", line: example.player.line };
            break;
        }
        case "PERIOD_OR_SERIES":
            if (row.id === "syn-series-home" && example.series && !Array.isArray(example.series))
                input.winner = example.series.winner.toUpperCase();
            else
                input.score = row.id === "syn-map-1-home" ? example.maps[0] : example.half;
            rule = { family, selected: "HOME" };
            break;
        case "OUTRIGHT_WINNER":
            input.winner = sportsRows(example).find(r => r.result === "YES").id;
            rule = { family, candidate: row.id };
            break;
    }
    return evaluateSyntheticSports(rule, input);
}
