/** Only explicit demo rules may invoke this judge. A provider OPEN row never supplies a rule. */
export function evaluateSyntheticSports(rule, input) {
    if (!input.isSynthetic || input.source !== "SYNTHETIC_DEMO" || !input.settlementInput || input.state !== "FINAL")
        return null;
    const score = input.score;
    const half = input.allowHalf === true ? "HALF" : null;
    const result = (value) => value ? "YES" : "NO";
    const sign = (difference) => difference === 0 ? half : result(difference > 0);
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
            if (!validScore)
                return null;
            const equals = (target) => score.home === target.home && score.away === target.away;
            return rule.result === "OTHER" ? (rule.explicitlyListed ? result(!rule.explicitlyListed.some(equals)) : null) : result(equals(rule.result));
        }
        case "PLAYER_PROP_PROGRESS": return Number.isFinite(input.playerValue) && Number.isFinite(rule.line)
            ? result(rule.selected === "AT_LEAST" ? input.playerValue >= rule.line : input.playerValue < rule.line) : null;
        case "PERIOD_OR_SERIES": return input.winner !== undefined ? result(input.winner === rule.selected)
            : validScore ? result((score.home - score.away) * (rule.selected === "HOME" ? 1 : -1) > 0) : null;
        case "OUTRIGHT_WINNER": return input.winner !== undefined ? result(input.winner === rule.candidate) : null;
    }
}
