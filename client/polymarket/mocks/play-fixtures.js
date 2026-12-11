const day = 86_400_000;
function path(now, unit, values) {
    const starts = now - day;
    return {
        synthetic: true, source: "NGSS3 synthetic acceptance fixture", unit, timezone: "UTC", state: "AVAILABLE",
        window: { startsAt: new Date(starts).toISOString(), endsAt: new Date(now).toISOString() },
        samples: values.map((value, i) => ({ t: Math.floor((starts + day * i / (values.length - 1)) / 1000), value })),
    };
}
/** Deterministic local data. Fixture providers can append events and map IDs through PlayFixtureBundle. */
export function createAcceptancePlayFixtures(now) {
    const soccer = { marketId: "mkt_football_total", predicate: { kind: "MANUAL" }, allowHalf: false, comboSides: ["YES", "NO"] };
    const scenarios = [
        {
            scenarioId: "football-total", relationship: "INDEPENDENT", chart: "SPORTS",
            markets: [{ ...soccer, comboSides: [...soccer.comboSides] }],
            observation: path(now, "goals", [0, 1, 1, 2, 3]),
        },
        {
            scenarioId: "crypto-thresholds", relationship: "INDEPENDENT", chart: "OBSERVATION",
            markets: [{
                    marketId: "mkt_btc_threshold", predicate: { kind: "THRESHOLD", operator: "GTE", value: 100_000, sample: "CUTOFF" },
                    allowHalf: true, comboSides: ["YES", "NO"],
                }],
            observation: path(now, "USD", [99_850, 99_945, 100_010, 99_970, 100_000]),
        },
        {
            scenarioId: "ether-threshold", relationship: "INDEPENDENT", chart: "OBSERVATION",
            markets: [{
                    marketId: "mkt_eth_threshold", predicate: { kind: "THRESHOLD", operator: "GTE", value: 4_000, sample: "CUTOFF" },
                    allowHalf: false, comboSides: ["YES"],
                }],
            observation: path(now, "USD", [3970, 4030, 4010, 3985, 3990]),
        },
        {
            scenarioId: "global-statement", relationship: "INDEPENDENT", chart: "PROBABILITY",
            markets: [{ marketId: "mkt_joint_statement", predicate: { kind: "MANUAL" }, allowHalf: true }],
        },
        {
            scenarioId: "fed-decision", relationship: "EXCLUSIVE_EXHAUSTIVE", chart: "INTERVAL",
            markets: [
                { marketId: "mkt_cut_25bps", predicate: { kind: "RANGE", low: -25, high: -25, includeLow: true, includeHigh: true }, allowHalf: false },
                { marketId: "mkt_no_change", predicate: { kind: "RANGE", low: 0, high: 0, includeLow: true, includeHigh: true }, allowHalf: false },
                { marketId: "mkt_other_rate_decision", predicate: { kind: "MANUAL" }, allowHalf: false },
            ],
            observation: path(now, "basis points", [0, -25]),
        },
        {
            scenarioId: "animation-award", relationship: "EXCLUSIVE_EXHAUSTIVE", chart: "RANKED",
            markets: ["mkt_paper_city", "mkt_last_train", "mkt_other_film"]
                .map(marketId => ({ marketId, predicate: { kind: "MANUAL" }, allowHalf: false })),
            negativeRisk: {
                groupId: "animation-award",
                conversionMarketIds: ["mkt_paper_city", "mkt_last_train", "mkt_other_film"],
            },
        },
    ];
    return {
        scenarios,
        makers: [
            {
                makerId: "demo-maker-1", legs: [{ marketId: soccer.marketId, side: "YES" }, { marketId: "mkt_btc_threshold", side: "YES" }],
                buyPrice: 0.43, sellPrice: 0.39, maxShares: 200,
            },
            {
                makerId: "demo-maker-2", legs: [{ marketId: soccer.marketId, side: "NO" }, { marketId: "mkt_btc_threshold", side: "YES" }],
                buyPrice: 0.31, sellPrice: 0.28, maxShares: 120,
            },
        ],
    };
}
