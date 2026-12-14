import { fixtureSources, localized } from "./sources.js";
import type {
  Decision, FixtureBase, LedgerSnapshot, ModeFixture, ObservationPoint, Side, SportsDecisionRule, SportsInput, TimeWindow,
} from "./types.js";

export const acceptWindow = {
  start: "2027-01-05T12:00:00Z", end: "2027-01-05T13:00:00Z", timeZone: "UTC", bounds: "[start,end]",
} as const satisfies TimeWindow;
const start = acceptWindow.start;
const end = acceptWindow.end;
const mid = "2027-01-05T12:30:00Z";
const later = "2027-01-05T14:00:00Z";
const utc = "UTC";
const dollars = "USDT" as const;
const ledger = (availableUSDT: number, reservedUSDT = 0, availableShares = 0, reservedShares = 0): LedgerSnapshot =>
  ({ availableUSDT, reservedUSDT, availableShares, reservedShares });

function base(
  id: string, title: readonly [string, string], reason: readonly [string, string],
  source: keyof typeof fixtureSources, window: TimeWindow = acceptWindow,
): FixtureBase {
  return { id, label: localized(...title), reason: localized(...reason),
    evidence: { data: "SYNTHETIC", source: fixtureSources[source], window } };
}

const trace = (open: number, middle: number, close: number): readonly ObservationPoint[] =>
  [{ at: start, value: open }, { at: mid, value: middle }, { at: end, value: close }];

const observations = [
  {
    ...base("price-up-twap-equal", ["起止均价相同，判为上涨", "Equal TWAP resolves Up"],
      ["本例采用官方 Up/Down 说明中的大于或等于规则。输入为合成 TWAP 快照。", "This synthetic fixture follows the documented Up/Down convention final TWAP ≥ starting TWAP. Equality policy is explicit for each fixture."], "observations"),
    kind: "OBSERVATION", unit: "USD",
    rule: { kind: "UP_DOWN", direction: "UP", start: 42000, onEqual: "YES" }, points: trace(42000, 42300, 42000), expected: "YES",
  },
  {
    ...base("price-down", ["期末均价下降", "Closing TWAP falls"],
      ["期末低于起始才判下降。相等时该方向为否。", "Down requires a close below start. Equality is No in this fixture."], "observations"),
    kind: "OBSERVATION", unit: "USD",
    rule: { kind: "UP_DOWN", direction: "DOWN", start: 42000, onEqual: "NO" }, points: trace(42000, 42100, 41900), expected: "YES",
  },
  {
    ...base("price-threshold-close", ["收盘达到门槛", "Close at the threshold"],
      ["收盘值等于门槛也达标。多个独立门槛可同时命中。", "An inclusive closing threshold can resolve Yes alongside another threshold."], "observations"),
    kind: "OBSERVATION", unit: "USD",
    rule: { kind: "THRESHOLD", boundary: 42500, comparison: "GTE", sample: "CLOSE" }, points: trace(42000, 42400, 42500), expected: "YES",
  },
  {
    ...base("price-touch-return", ["触及后回落", "Touch then retreat"],
      ["窗口内任一记录值达到门槛即可。", "Any recorded point reaching the barrier qualifies, even if the close retreats."], "observations"),
    kind: "OBSERVATION", unit: "USD",
    rule: { kind: "TOUCH", boundary: 42500, comparison: "GTE", sample: "ANY_RECORDED" }, points: trace(42000, 42600, 42100), expected: "YES",
  },
  {
    ...base("price-range-upper-excluded", ["收盘触及区间上界", "Close at the exclusive upper bound"],
      ["左闭右开。上界归入下一段。", "The lower bound is inclusive and the upper bound belongs to the next interval."], "observations"),
    kind: "OBSERVATION", unit: "USD",
    rule: { kind: "RANGE", lower: 42000, upper: 42500, bounds: "[lower,upper)", sample: "CLOSE" }, points: trace(42000, 42400, 42500), expected: "NO",
  },
] as const satisfies readonly ModeFixture[];

type SportsFixture = Extract<ModeFixture, { kind: "SPORTS" }>;
const full = { kind: "FULL_EVENT" } as const;
const reg = { kind: "REGULATION" } as const;
function sport(
  id: string, upstreamId: string, label: readonly [string, string], reason: readonly [string, string],
  rule: SportsDecisionRule, score: readonly [number, number], expected: Decision,
  observed: Pick<Extract<SportsInput, { status: "FINAL" }>, "player" | "mapWinners" | "overtimePlayed"> = {},
): SportsFixture {
  return { ...base(id, label, reason, "sports"), kind: "SPORTS", upstreamId, rule,
    samples: [
      { input: { status: "DELAYED", at: start }, expected: "WAITING" },
      { input: { status: "PAUSED", at: mid }, expected: "WAITING" },
      { input: { status: "FINAL", at: end, score, ...observed }, expected },
    ] };
}

const sports = [
  sport("sport-moneyline", "moneyline", ["主队胜负", "Home moneyline"], ["本例使用含加时的赛果；平局走盘。", "Final includes overtime for this fixture. A tie pushes."],
    { kind: "SPORTS_MONEYLINE", scope: full, pick: "HOME", tie: "PUSH" }, [102, 99], "YES"),
  sport("sport-three-way", "soccer_halftime_result", ["半场平局", "Half-time draw"], ["半场同分归入平局选项。", "Equal scores at half-time resolve to the explicit draw outcome."],
    { kind: "SPORTS_THREE_WAY", scope: { kind: "HALF", index: 1 }, pick: "DRAW" }, [1, 1], "YES"),
  sport("sport-ice-period", "nhl_period_result", ["冰球第一节平局", "Ice hockey first-period draw"], ["仅第一节比分。", "First-period score only."],
    { kind: "SPORTS_THREE_WAY", scope: { kind: "PERIOD", index: 1 }, pick: "DRAW" }, [0, 0], "YES"),
  sport("sport-spread", "spreads", ["主队让三分走盘", "Home −3 push"], ["主队扣三分后恰好打平。", "A three-point adjustment produces a tie and the explicit policy is push."],
    { kind: "SPORTS_SPREAD", scope: full, pick: "HOME", handicap: -3, push: "PUSH", metric: "points" }, [103, 100], "PUSH"),
  sport("sport-total", "totals", ["常规时间总进球大于 2.5", "Regulation goals over 2.5"], ["仅统计常规时间双方进球。", "Sum both sides' regulation goals."],
    { kind: "SPORTS_TOTAL", scope: reg, subject: "BOTH", metric: "goals", line: 2.5, pick: "OVER", push: "PUSH" }, [2, 1], "YES"),
  sport("sport-inning-total", "baseball_team_first_five_total", ["前五局主队得分小于 3.5", "Home under 3.5 runs in first five"], ["仅到第五局结束的主队得分。", "Use home runs scored through five completed innings."],
    { kind: "SPORTS_TOTAL", scope: { kind: "FIRST_N_INNINGS", count: 5 }, subject: "HOME", metric: "runs", line: 3.5, pick: "UNDER", push: "PUSH" }, [3, 2], "YES"),
  sport("sport-exact", "soccer_exact_score", ["常规时间准确比分", "Exact regulation score"], ["按主客顺序比较 2 比 1。", "Compare the ordered home/away tuple (2, 1)."],
    { kind: "SPORTS_EXACT_SCORE", scope: reg, home: 2, away: 1 }, [2, 1], "YES"),
  sport("sport-player", "soccer_player_shots_on_target", ["球员射正至少两次", "Player records at least two shots on target"], ["按球员编号和射正记录判定。未出场走盘。", "Use the declared player ID and shots-on-target feed. DNP pushes."],
    { kind: "SPORTS_PLAYER_STAT", scope: reg, playerId: "demo-player-9", metric: "shots_on_target", line: 2, comparison: "GTE", didNotPlay: "PUSH" },
    [1, 0], "YES", { player: { id: "demo-player-9", played: true, value: 2 } }),
  sport("sport-player-dnp", "soccer_player_shots_on_target", ["球员未出场", "Player did not play"], ["未出场按本盘条款走盘。", "The expressly declared DNP policy is push."],
    { kind: "SPORTS_PLAYER_STAT", scope: reg, playerId: "demo-player-9", metric: "shots_on_target", line: 2, comparison: "GTE", didNotPlay: "PUSH" },
    [1, 0], "PUSH", { player: { id: "demo-player-9", played: false, value: 0 } }),
  sport("sport-period", "basketball_team_first_quarter_winner", ["第一节客队胜", "Away wins the first quarter"], ["只看第一节结束比分。", "Use first-quarter final scores only."],
    { kind: "SPORTS_MONEYLINE", scope: { kind: "QUARTER", index: 1 }, pick: "AWAY", tie: "PUSH" }, [21, 24], "YES"),
  sport("sport-map", "round_handicap_game_1", ["第一张地图主队让 3.5 回合", "Home −3.5 rounds on map one"], ["地图范围和计量单位均明确。", "Map one and round counts are explicit."],
    { kind: "SPORTS_SPREAD", scope: { kind: "MAP", index: 1 }, pick: "HOME", handicap: -3.5, push: "PUSH", metric: "rounds" }, [13, 9], "YES"),
  sport("sport-series", "esports_match_result", ["三局两胜系列赛", "Best-of-three series"], ["先获得两局的队伍获胜。", "The first team with two map wins wins the series."],
    { kind: "SPORTS_SERIES", scope: { kind: "SERIES" }, bestOf: 3, targetWins: 2, pick: "HOME" }, [2, 1], "YES", { mapWinners: ["AWAY", "HOME", "HOME"] }),
  sport("sport-both-scored", "both_teams_to_score", ["双方均进球", "Both teams score"], ["常规时间客队零进球，因此为否。", "The away side has zero regulation goals, so this resolves No."],
    { kind: "SPORTS_SCORE_BOOLEAN", scope: reg, test: "BOTH_SCORED", metric: "goals" }, [2, 0], "NO"),
  sport("sport-overtime", "basketball_game_overtime", ["比赛进入加时", "Game went to overtime"], ["依官方加时标记，不以终场分差推断。", "Use the official overtime flag and never infer it from final margin."],
    { kind: "SPORTS_SCORE_BOOLEAN", scope: full, test: "OVERTIME_PLAYED" }, [112, 108], "YES", { overtimePlayed: true }),
] satisfies readonly SportsFixture[];

const orders = [
  {
    ...base("order-fok-reject", ["FOK 深度不足", "FOK with insufficient depth"], ["全成或零成交，资金不冻结。", "All or nothing with zero reservation on rejection."], "ledger"),
    kind: "ORDER", collateral: dollars, order: { side: "BUY", tif: "FOK", quantity: 10, limit: .5, postOnly: false },
    initialLedger: ledger(100), availableDepth: [{ price: .5, shares: 4 }],
    steps: [{ event: "SUBMIT", status: "REJECTED", filledShares: 0, remainingShares: 0, cancelledShares: 10, avgPrice: null, expectedLedger: ledger(100) }],
  },
  {
    ...base("order-fok-complete", ["FOK 全额成交", "FOK fills completely"], ["两档均未超过限价。", "Both levels satisfy the limit."], "ledger"),
    kind: "ORDER", collateral: dollars, order: { side: "BUY", tif: "FOK", quantity: 10, limit: .5, postOnly: false },
    initialLedger: ledger(100), availableDepth: [{ price: .45, shares: 4 }, { price: .5, shares: 6 }],
    steps: [{ event: "SUBMIT", status: "FILLED", filledShares: 10, remainingShares: 0, avgPrice: .48, expectedLedger: ledger(95.2, 0, 10) }],
  },
  {
    ...base("order-fak-partial", ["FAK 部分成交", "FAK fills part and cancels the rest"], ["仅成交四股，剩余六股取消。", "Fill four available shares and cancel the six unfilled shares."], "ledger"),
    kind: "ORDER", collateral: dollars, order: { side: "BUY", tif: "FAK", quantity: 10, limit: .5, postOnly: false },
    initialLedger: ledger(100), availableDepth: [{ price: .5, shares: 4 }],
    steps: [{ event: "SUBMIT", status: "PARTIAL_CANCELLED", filledShares: 4, remainingShares: 0, cancelledShares: 6, avgPrice: .5, expectedLedger: ledger(98, 0, 4) }],
  },
  {
    ...base("order-gtc-fill-cancel", ["GTC 冻结、成交及取消", "GTC collateral reserve, partial fill and cancellation"], ["冻结限价所需现金，部分成交后退还剩余冻结额。", "Reserve at the limit, settle a partial fill and release the remainder on cancellation."], "ledger"),
    kind: "ORDER", collateral: dollars, order: { side: "BUY", tif: "GTC", quantity: 10, limit: .5, postOnly: false },
    initialLedger: ledger(100), availableDepth: [],
    steps: [
      { event: "SUBMIT", status: "RESTING", filledShares: 0, remainingShares: 10, avgPrice: null, expectedLedger: ledger(95, 5) },
      { event: "MATCH", status: "PARTIALLY_FILLED", filledShares: 4, remainingShares: 6, avgPrice: .5, expectedLedger: ledger(95, 3, 4) },
      { event: "CANCEL", status: "CANCELLED", filledShares: 4, remainingShares: 0, cancelledShares: 6, avgPrice: .5, expectedLedger: ledger(98, 0, 4) },
    ],
  },
  {
    ...base("order-gtd-expiry", ["GTD 解冻未成交股数", "GTD releases unfilled shares on expiry"], ["到本 Demo 生效过期时刻后解冻股份。", "The fixture uses the demo's effective expiry timestamp. No production GTD buffer is implied."], "ledger"),
    kind: "ORDER", collateral: dollars, order: { side: "SELL", tif: "GTD", quantity: 7, limit: .6, postOnly: false, expiresAt: end },
    initialLedger: ledger(100, 0, 10), availableDepth: [],
    steps: [
      { event: "SUBMIT", status: "RESTING", filledShares: 0, remainingShares: 7, avgPrice: null, expectedLedger: ledger(100, 0, 3, 7) },
      { event: "MATCH", status: "PARTIALLY_FILLED", filledShares: 2, remainingShares: 5, avgPrice: .6, expectedLedger: ledger(101.2, 0, 3, 5) },
      { event: "EXPIRE", status: "EXPIRED", filledShares: 2, remainingShares: 0, cancelledShares: 5, avgPrice: .6, expectedLedger: ledger(101.2, 0, 8) },
    ],
  },
  {
    ...base("order-post-only-cross", ["仅挂单拒绝交叉价", "Post-only rejects crossing order"], ["报价会立即成交，拒绝且不冻结资金。", "A crossing price is rejected with no balance or reservation change."], "ledger"),
    kind: "ORDER", collateral: dollars, order: { side: "BUY", tif: "GTC", quantity: 5, limit: .5, postOnly: true },
    initialLedger: ledger(100), availableDepth: [{ price: .48, shares: 5 }],
    steps: [{ event: "SUBMIT", status: "REJECTED", filledShares: 0, remainingShares: 0, cancelledShares: 5, avgPrice: null, expectedLedger: ledger(100) }],
  },
] as const satisfies readonly ModeFixture[];

const legs = [
  { legId: "rain", marketId: "demo-rain", side: "YES", finalResult: "YES" },
  { legId: "delay", marketId: "demo-delay", side: "NO", finalResult: "NO" },
] as const;
const combos = [
  {
    ...base("combo-buy-filled-won", ["组合实际报价并逐腿结算", "Combo quoted, filled and settled"], ["成交按合成报价方给出的 0.37，等两腿结算后领取。", "Execute at the synthetic quoter's 0.37 price. Settle after both legs are resolved."], "rfq"),
    kind: "COMBO_RFQ", collateral: dollars, side: "BUY", legs, initialLedger: ledger(100), finalLedger: ledger(106.3),
    steps: [
      { state: "REQUESTED", at: start, ledgerDeltaUSDT: 0 },
      { state: "QUOTED", at: start, expiresAt: mid, quoteId: "rfq-buy-1", executablePrice: .37, quantity: 10, ledgerDeltaUSDT: 0 },
      { state: "ACCEPTED", at: "2027-01-05T12:15:00Z", quoteId: "rfq-buy-1", ledgerDeltaUSDT: 0 },
      { state: "FILLED", at: "2027-01-05T12:15:01Z", ledgerDeltaUSDT: -3.7 },
      { state: "SETTLED", at: end, ledgerDeltaUSDT: 10 },
    ],
  },
  {
    ...base("combo-sell-filled", ["按组合买方报价卖出", "Sell a Combo at an executable bid"], ["成交时卖出六组，保留四组。", "Sell six existing combo shares, leaving four."], "rfq"),
    kind: "COMBO_RFQ", collateral: dollars, side: "SELL", legs, initialLedger: ledger(100, 0, 10), finalLedger: ledger(101.5, 0, 4),
    steps: [
      { state: "REQUESTED", at: start, ledgerDeltaUSDT: 0 },
      { state: "QUOTED", at: start, expiresAt: mid, quoteId: "rfq-sell-1", executablePrice: .25, quantity: 6, ledgerDeltaUSDT: 0 },
      { state: "ACCEPTED", at: "2027-01-05T12:15:00Z", quoteId: "rfq-sell-1", ledgerDeltaUSDT: 0 },
      { state: "FILLED", at: "2027-01-05T12:15:01Z", ledgerDeltaUSDT: 1.5 },
    ],
  },
  {
    ...base("combo-expired", ["组合报价过期", "Combo quote expires"], ["到期边界为不可接受，账本无变化。", "Acceptance at expiry is invalid in this demo and leaves the ledger unchanged."], "rfq"),
    kind: "COMBO_RFQ", collateral: dollars, side: "BUY", legs, initialLedger: ledger(100), finalLedger: ledger(100),
    steps: [
      { state: "REQUESTED", at: start, ledgerDeltaUSDT: 0 },
      { state: "QUOTED", at: start, expiresAt: mid, quoteId: "rfq-expire-1", executablePrice: .37, quantity: 10, ledgerDeltaUSDT: 0 },
      { state: "EXPIRED", at: mid, ledgerDeltaUSDT: 0 },
      { state: "REJECTED", at: mid, ledgerDeltaUSDT: 0 },
    ],
  },
  {
    ...base("combo-no-quote", ["组合暂无报价", "Combo has no quote"], ["没有报价不得提交。", "No quote means no fill or ledger change."], "rfq"),
    kind: "COMBO_RFQ", collateral: dollars, side: "BUY", legs, initialLedger: ledger(100), finalLedger: ledger(100),
    steps: [{ state: "REQUESTED", at: start, ledgerDeltaUSDT: 0 }, { state: "NO_QUOTE", at: mid, ledgerDeltaUSDT: 0 }],
  },
  {
    ...base("combo-buy-losing-leg", ["一条腿未命中", "One Combo leg loses"], ["逐腿确认后组合派彩为零。", "Settle after the leg results arrive. A losing leg yields zero payout."], "rfq"),
    kind: "COMBO_RFQ", collateral: dollars, side: "BUY", legs: [legs[0], { ...legs[1], finalResult: "YES" }],
    initialLedger: ledger(100), finalLedger: ledger(96.3),
    steps: [
      { state: "REQUESTED", at: start, ledgerDeltaUSDT: 0 },
      { state: "QUOTED", at: start, expiresAt: mid, quoteId: "rfq-lose-1", executablePrice: .37, quantity: 10, ledgerDeltaUSDT: 0 },
      { state: "ACCEPTED", at: "2027-01-05T12:15:00Z", quoteId: "rfq-lose-1", ledgerDeltaUSDT: 0 },
      { state: "FILLED", at: "2027-01-05T12:15:01Z", ledgerDeltaUSDT: -3.7 },
      { state: "SETTLED", at: end, ledgerDeltaUSDT: 0 },
    ],
  },
] as const satisfies readonly ModeFixture[];

const settlements = [
  {
    ...base("positions-sell-partial-full", ["部分及全部卖出", "Partial and full sell"], ["初始 20 股，均按每股 0.60 成交，手续费 1%。", "Start with 20 shares. Both sales execute at 0.60 per share with a 1% synthetic fee."], "ledger"),
    kind: "SETTLEMENT", collateral: dollars,
    initialInventory: { availableUSDT: 100, yesShares: 20, noShares: 0 }, expectedCashDeltaUSDT: 11.88, steps: [
      { action: "PARTIAL_SELL", quantity: 10, gross: 6, fee: .06, cashDelta: 5.94, remainingShares: 10 },
      { action: "FULL_SELL", quantity: 10, gross: 6, fee: .06, cashDelta: 5.94, remainingShares: 0 },
    ],
  },
  {
    ...base("positions-split-merge", ["拆分与合并完整份额", "Split and merge complete sets"], ["每单位抵押品获得一对份额，完整份额可合并。", "A unit of collateral creates one complete set, which can be merged again."], "ledger"),
    kind: "SETTLEMENT", collateral: dollars,
    initialInventory: { availableUSDT: 100, yesShares: 0, noShares: 0 }, expectedCashDeltaUSDT: 0, steps: [
      { action: "SPLIT", quantity: 4, yesShares: 4, noShares: 4, cashDelta: -4 },
      { action: "MERGE", quantity: 4, yesShares: 0, noShares: 0, cashDelta: 4 },
    ],
  },
  {
    ...base("positions-convert", ["转换需明确资格", "Conversion requires explicit qualification"], ["同一份额第一次未通过资格检查，随后在合格场景下换成其余选项的等量是份额。", "The rejected attempt leaves inventory intact. A qualified case converts the No share to one Yes share per other outcome."], "ledger"),
    kind: "SETTLEMENT", collateral: dollars,
    initialInventory: { availableUSDT: 100, yesShares: 0, noShares: 1 }, expectedCashDeltaUSDT: 0, steps: [
      { action: "CONVERT", qualified: false, inputNo: "candidate-a", inputShares: 1, remainingInputNo: 1, outputYes: [], cashDelta: 0 },
      { action: "CONVERT", qualified: true, inputNo: "candidate-a", inputShares: 1, remainingInputNo: 0, outputYes: ["candidate-b", "other"], cashDelta: 0 },
    ],
  },
  {
    ...base("positions-fifty-fifty", ["争议后按 50/50 结算", "Disputed resolution pays 50/50"], ["条款允许时两侧每股各付 0.50。以两股是和两股否领取 2 USDT。", "This fixture authorizes 0.50 per share on each side. Two shares per side redeem for 2 USDT."], "ledger"),
    kind: "SETTLEMENT", collateral: dollars,
    initialInventory: { availableUSDT: 100, yesShares: 2, noShares: 2 }, expectedCashDeltaUSDT: 2, steps: [
      { action: "PAUSED", cashDelta: 0 }, { action: "PENDING", cashDelta: 0 }, { action: "DISPUTED", cashDelta: 0 },
      { action: "RESOLVE", payoutYes: .5, payoutNo: .5, cashDelta: 0 },
      { action: "CLAIM", idempotencyKey: "claim-half-1", cashDelta: 2 },
      { action: "CLAIM", idempotencyKey: "claim-half-1", cashDelta: 0 },
    ],
  },
  {
    ...base("positions-win-claim-once", ["胜方领取一次", "Winner claims once"], ["胜方三股各领 1 USDT。输方每股 0，重复领取不入账。", "Three winning shares redeem at 1 USDT each. Losing shares pay zero and a replay credits zero."], "ledger"),
    kind: "SETTLEMENT", collateral: dollars,
    initialInventory: { availableUSDT: 100, yesShares: 3, noShares: 2 }, expectedCashDeltaUSDT: 3, steps: [
      { action: "PENDING", cashDelta: 0 }, { action: "RESOLVE", payoutYes: 1, payoutNo: 0, cashDelta: 0 },
      { action: "CLAIM", idempotencyKey: "claim-win-1", cashDelta: 3 },
      { action: "CLAIM", idempotencyKey: "claim-win-1", cashDelta: 0 },
    ],
  },
] as const satisfies readonly ModeFixture[];

const firstAt = mid;
const interval = (from: string, to: string, expected: Side, yesPrice: number) =>
  ({ window: { start: from, end: to, timeZone: utc, bounds: "[start,end)" } as const, expected, yesPrice });

export const modesFixtures = [
  {
    ...base("independent-two-true", ["两条新闻均成真", "Two independent announcements are true"], ["问题分别结算，市场报价无需合计 100%。", "Each proposition resolves independently. Display the quoted prices without renormalizing."], "reports"),
    kind: "INDEPENDENT_BOOLEAN", markets: [
      { id: "demo-announcement", label: localized("发布公告", "Statement published"), observed: true, yesPrice: .72, noPrice: .31 },
      { id: "demo-cast", label: localized("公布演员", "Cast announced"), observed: true, yesPrice: .63, noPrice: .38 },
    ],
  },
  {
    ...base("exclusive-no-conversion", ["穷尽选项但不转换", "Exhaustive outcomes without conversion"], ["互斥穷尽不代表可转换。", "Mutual exclusivity and exhaustiveness do not establish negative-risk eligibility."], "reports"),
    kind: "EXCLUSIVE", exhaustive: true, qualification: "NONE",
    choices: [
      { id: "candidate-a", label: localized("甲", "Candidate A"), type: "NAMED", tradeable: true, yesPrice: .59 },
      { id: "other", label: localized("其他", "Other"), type: "OTHER", tradeable: true, yesPrice: .44 },
    ],
    reportedWinner: "candidate-a", expectedWinner: "candidate-a",
  },
  {
    ...base("exclusive-augmented-other", ["未命名结果归入其他", "Unlisted winner resolves to Other"], ["未命名位置不可交易。其他选项收纳未列出的得主。", "Unnamed slots are not tradeable. A reported winner outside the named set resolves to Other."], "reports"),
    kind: "EXCLUSIVE", exhaustive: true, qualification: "AUGMENTED",
    choices: [
      { id: "candidate-a", label: localized("甲", "Candidate A"), type: "NAMED", tradeable: true, yesPrice: .52 },
      { id: "candidate-b", label: localized("乙", "Candidate B"), type: "NAMED", tradeable: true, yesPrice: .35 },
      { id: "other", label: localized("其他", "Other"), type: "OTHER", tradeable: false, yesPrice: .15 },
      { id: "reserved-slot", label: localized("待命名", "Unnamed slot"), type: "PLACEHOLDER", tradeable: false, yesPrice: .03 },
    ],
    reportedWinner: "candidate-c", expectedWinner: "other",
  },
  {
    ...base("nested-before", ["多个截止日同时命中", "Multiple before-deadline positions win"], ["用严格早于比较，等于截止时间不命中。", "Strictly before the cutoff. The same event can satisfy multiple later cutoffs."], "reports", { ...acceptWindow, end: later }),
    kind: "NESTED_DEADLINES", firstAt,
    markets: [
      { cutoff: mid, yesPrice: .42, expected: "NO" }, { cutoff: end, yesPrice: .61, expected: "YES" },
      { cutoff: later, yesPrice: .71, expected: "YES" },
    ],
  },
  {
    ...base("first-in-interval-boundary", ["首次事件恰好落在分界点", "First occurrence at an interval boundary"], ["左闭右开，恰好 12:30 只属于第二段。", "Half-open intervals assign exactly 12:30 to the second bucket only."], "reports"),
    kind: "FIRST_IN_INTERVAL", firstAt,
    intervals: [interval(start, mid, "NO", .41), interval(mid, end, "YES", .54)], expectedOther: false,
  },
  ...observations,
  {
    ...base("ordered-rate", ["利率变动区间", "Rate change buckets"], ["基点区间左闭右开，-25 属于中间档。", "Use half-open basis-point buckets. −25 belongs to the middle bucket."], "observations"),
    kind: "ORDERED_BUCKETS", unit: "BASIS_POINTS", observed: -25, expectedBucket: "cut",
    buckets: [{ id: "larger-cut", label: localized("低于 -25", "Below −25"), from: null, to: -25 },
      { id: "cut", label: localized("-25 至 0 之间", "−25 to below 0"), from: -25, to: 0 },
      { id: "flat-up", label: localized("0 或更高", "0 or higher"), from: 0, to: null }],
  },
  {
    ...base("ordered-count-missing", ["待确认的词语计数", "Mention count unavailable"], ["完整演讲记录未取得，暂不结算。", "Wait for the complete transcript before assigning a count bucket."], "observations"),
    kind: "ORDERED_BUCKETS", unit: "COUNT", observed: null, expectedBucket: null,
    buckets: [{ id: "zero", label: localized("零次", "Zero"), from: 0, to: 1 },
      { id: "one-two", label: localized("一到两次", "One or two"), from: 1, to: 3 },
      { id: "three-plus", label: localized("三次及以上", "Three or more"), from: 3, to: null }],
  },
  {
    ...base("ordered-count-three", ["关键词出现三次", "Keyword appears three times"], ["只统计完整演讲记录中匹配的独立词。", "Count full-token matches in the complete transcript."], "observations"),
    kind: "ORDERED_BUCKETS", unit: "COUNT", observed: 3, expectedBucket: "three-plus",
    buckets: [{ id: "zero", label: localized("零次", "Zero"), from: 0, to: 1 },
      { id: "one-two", label: localized("一到两次", "One or two"), from: 1, to: 3 },
      { id: "three-plus", label: localized("三次及以上", "Three or more"), from: 3, to: null }],
  },
  {
    ...base("ordered-temperature", ["气温落在相邻档位的边界", "Temperature on the lower boundary"], ["使用窗口结束时合成气象站的摄氏温度。", "Use the synthetic weather station's Celsius reading at the window close."], "observations"),
    kind: "ORDERED_BUCKETS", unit: "CELSIUS", observed: 25, expectedBucket: "25-or-up",
    buckets: [{ id: "below-25", label: localized("低于 25°C", "Below 25°C"), from: null, to: 25 },
      { id: "25-or-up", label: localized("25°C 或以上", "25°C or higher"), from: 25, to: null }],
  },
  ...sports, ...combos, ...orders, ...settlements,
] as const satisfies readonly ModeFixture[];

