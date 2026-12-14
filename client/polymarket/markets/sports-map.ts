import { fixtureSources, localized, officialSources } from "./sources.js";
import { sportsTypesSnapshot, type UpstreamSportsMarketType } from "./sports-types.snapshot.js";
import type { Localized, SportsDecisionRule } from "./types.js";

type MappedRule = SportsDecisionRule["kind"];
interface Family {
  readonly rule: MappedRule;
  readonly label: Localized;
  readonly required: Localized;
  readonly fixtureIds: readonly string[];
  readonly ids: readonly UpstreamSportsMarketType[];
}

const families = [
  {
    rule: "SPORTS_MONEYLINE", label: localized("两项胜负", "Two-way winner"),
    required: localized("提供双方、明确比赛段及平局处理。正式比分必须覆盖该比赛段。", "Bind both participants, exact scope and tie policy from the event rules. Require a final score for that scope."),
    fixtureIds: ["sport-moneyline", "sport-period"], ids: [
      "moneyline", "baseball_team_first_five_winner", "baseball_team_inning1_winner", "baseball_team_inning2_winner",
      "baseball_team_inning3_winner", "baseball_team_inning4_winner", "baseball_team_inning5_winner",
      "baseball_team_inning6_winner", "baseball_team_inning7_winner", "baseball_team_inning8_winner", "baseball_team_inning9_winner",
      "basketball_team_first_half_winner", "basketball_team_first_quarter_winner", "basketball_team_fourth_quarter_winner",
      "basketball_team_second_half_winner", "basketball_team_second_quarter_winner", "basketball_team_third_quarter_winner",
      "football_team_first_half_winner", "football_team_first_quarter_winner", "football_team_fourth_quarter_winner",
      "football_team_second_half_winner", "football_team_second_quarter_winner", "football_team_third_quarter_winner",
      "first_half_moneyline", "second_half_moneyline", "q1_moneyline", "q2_moneyline", "q3_moneyline", "q4_moneyline",
      "tennis_first_set_winner", "tennis_set_winner", "volleyball_set_winner",
    ],
  },
  {
    rule: "SPORTS_THREE_WAY", label: localized("胜平负", "Three-way result"),
    required: localized("结算选项须明列主胜、平局和客胜。用指定节次或常规时间的最终比分。", "Require explicit home/draw/away outcomes and a final score from the declared regulation or segment scope."),
    fixtureIds: ["sport-three-way", "sport-ice-period"], ids: [
      "nhl_period_result", "hockey_team_regulation_winner", "hockey_team_period1_winner", "hockey_team_period2_winner",
      "hockey_team_period3_winner", "soccer_halftime_result", "soccer_second_half_result", "rugby_halftime_result", "rugby_second_half_result",
    ],
  },
  {
    rule: "SPORTS_SPREAD", label: localized("让分", "Handicap"),
    required: localized("提供选中方、有符号让分、计量项目、节次及走盘条款。", "Bind selected side, signed line, metric, period or map and equality policy. Only symmetric score/metric handicap math is modeled."),
    fixtureIds: ["sport-spread", "sport-map"], ids: [
      "spreads", "baseball_team_first_five_spread", "first_half_spreads", "second_half_spreads", "q1_spreads", "q2_spreads",
      "q3_spreads", "q4_spreads", "map_handicap", "round_handicap_game", "round_handicap_game_1", "round_handicap_game_2",
      "round_handicap_game_3", "round_handicap_game_4", "round_handicap_game_5", "round_handicap_game_6", "round_handicap_game_7",
      "round_handicap_match", "shooter_round_handicap", "table_tennis_game_handicap", "tennis_game_handicap", "tennis_set_handicap",
      "kill_handicap_match",
    ],
  },
  {
    rule: "SPORTS_TOTAL", label: localized("总数大小", "Over/under total"),
    required: localized("核对盘口确为大小盘，再指定计量项目、单方或双方、节次、阈值及相等处理。", "Require an over/under line explicitly and bind metric, home/away/combined subject, exact scope and equality policy."),
    fixtureIds: ["sport-total", "sport-inning-total"], ids: [
      "totals", "baseball_team_first_five_total", "first_half_totals", "second_half_totals", "first_half_team_totals",
      "second_half_team_totals", "first_innings_totals", "second_innings_totals", "game_team_totals", "h2_team_totals",
      "p1_totals", "p2_totals", "p3_totals", "q1_totals", "q2_totals", "q3_totals", "q4_totals", "q1_team_totals",
      "q2_team_totals", "q3_team_totals", "q4_team_totals", "team_totals", "team_totals_away", "team_totals_home",
      "total_corners", "total_games", "total_goals", "kill_over_under_game", "moba_total_kills", "soccer_away_team_totals",
      "soccer_first_half_team_totals", "soccer_first_half_total_corners", "soccer_home_team_totals", "soccer_second_half_team_totals",
      "soccer_second_half_total_corners", "soccer_team_total_corners", "soccer_team_totals", "round_over_under_game_1",
      "round_over_under_game_2", "round_over_under_game_3", "round_over_under_game_4", "round_over_under_game_5",
      "round_over_under_game_6", "round_over_under_game_7", "round_over_under_match", "shooter_rounds_total",
      "table_tennis_match_totals", "tennis_first_set_totals", "tennis_match_totals", "tennis_set_games_totals", "tennis_set_totals",
    ],
  },
  {
    rule: "SPORTS_EXACT_SCORE", label: localized("准确比分", "Exact score"),
    required: localized("仅用于明确的主客比分元组。提供比赛段及是否计入加时。", "Require an explicit home/away score tuple and scope. Obtain the overtime convention from the rules."),
    fixtureIds: ["sport-exact"], ids: ["correct_score", "soccer_exact_score", "soccer_first_half_exact_score"],
  },
  {
    rule: "SPORTS_PLAYER_STAT", label: localized("球员数据", "Player statistic"),
    required: localized("提供球员 ID、数据口径、上下场状态、窗口、阈值及未出场规则。", "Bind player ID, stat definition, participation, exact scope, comparator, line and DNP policy. A name alone cannot determine a threshold."),
    fixtureIds: ["sport-player"], ids: [
      "baseball_player_earned_runs_allowed", "baseball_player_hits", "baseball_player_hits_allowed", "baseball_player_hits_runs_rbis",
      "baseball_player_home_runs", "baseball_player_outs", "baseball_player_rbis", "baseball_player_stolen_bases",
      "baseball_player_strikeouts", "baseball_player_total_bases", "baseball_player_walks_allowed",
      "hockey_player_assists", "hockey_player_goals", "hockey_player_points", "hockey_player_saves", "hockey_player_shots_on_goal",
      "soccer_player_assists", "soccer_player_goalkeeper_saves", "soccer_player_goals", "soccer_player_goals_plus_assists",
      "soccer_player_shots", "soccer_player_shots_on_target",
    ],
  },
  {
    rule: "SPORTS_SCORE_BOOLEAN", label: localized("比赛是否发生指定情况", "Score or overtime flag"),
    required: localized("提供已完赛记分或加时标记，并核对窗口和进球或得分口径。", "Require a final score or explicit overtime flag and bind the scoring unit and declared scope."),
    fixtureIds: ["sport-both-scored", "sport-overtime"], ids: [
      "both_teams_to_score", "both_teams_to_score_first_half", "both_teams_to_score_second_half", "basketball_game_overtime",
      "football_game_overtime", "hockey_game_overtime", "football_game_both_teams_score_touchdown",
      "football_game_first_half_both_teams_score_touchdown", "football_game_second_half_both_teams_score_touchdown",
      "football_game_first_quarter_both_teams_score_touchdown", "football_game_second_quarter_both_teams_score_touchdown",
      "football_game_third_quarter_both_teams_score_touchdown", "football_game_fourth_quarter_both_teams_score_touchdown",
      "q1_both_teams_to_score_points", "q2_both_teams_to_score_points", "q3_both_teams_to_score_points", "q4_both_teams_to_score_points",
    ],
  },
  {
    rule: "SPORTS_SERIES", label: localized("电竞系列赛胜者", "Esports series winner"),
    required: localized("仅覆盖已确认的两方多局制。提供局数、胜局门槛、每局官方结果及暂停状态。", "Only for confirmed two-team best-of series. Bind format, win target, final map winners and delay/pause status. Draw-capable formats remain Open."),
    fixtureIds: ["sport-series"], ids: ["esports_match_result"],
  },
] as const satisfies readonly Family[];

const ambiguous = {
  my_new_valu: localized("名称未说明比赛段或判定条件。", "The identifier gives no scope or decision semantics."),
  child_moneyline: localized("需要关联的子盘口及比赛段。", "Requires the linked child market and its exact scope."),
  parlays: localized("体育类型标签不足以证明可使用组合询价。", "A sports type label cannot establish eligibility for Combo RFQ."),
  tennis_exact_score: localized("需确认比分的单位是盘还是局，以及退赛处理。", "Needs verified set/game scoring units and retirement rules."),
  soccer_team_to_advance: localized("晋级与常规时间胜负不同，需确认加时和点球规则。", "Requires the advancement rules, including extra time and penalties."),
  combat_method_of_victory: localized("需确认官方判定、平局和无结果的规则。", "Requires verified rules for official method, draws and no contests."),
} satisfies Partial<Record<UpstreamSportsMarketType, Localized>>;

export type SportsMapping =
  | { readonly status: "MAPPED_SYNTHETIC"; readonly upstreamId: UpstreamSportsMarketType; readonly source: string;
      readonly data: "SYNTHETIC"; readonly fixtureSource: Localized; readonly label: Localized; readonly rule: MappedRule;
      readonly reason: Localized; readonly fixtureIds: readonly string[] }
  | { readonly status: "OPEN"; readonly upstreamId: UpstreamSportsMarketType; readonly source: string;
      readonly label: Localized; readonly reason: Localized };

const byId = new Map<UpstreamSportsMarketType, Family>();
for (const family of families) {
  for (const id of family.ids) {
    if (byId.has(id)) throw new Error("Duplicate sports mapping: " + id);
    byId.set(id, family);
  }
}
const openReasons: Partial<Record<UpstreamSportsMarketType, Localized>> = ambiguous;
const openLabel = localized("待核实", "Open");
const defaultOpen = localized("缺少已核实的盘口条款或专用判定器。需要场景、数据口径、例外及正式赛果来源。", "Needs verified market rules or a dedicated evaluator, including scope, statistic definition, exceptions and final-score source.");

export const sportsMarketMap: readonly SportsMapping[] = sportsTypesSnapshot.marketTypes.map(upstreamId => {
  const family = byId.get(upstreamId);
  if (!family) {
    return { status: "OPEN", upstreamId, label: openLabel, reason: openReasons[upstreamId] ?? defaultOpen, source: officialSources.sportsTypes };
  }
  return {
    status: "MAPPED_SYNTHETIC", upstreamId, data: "SYNTHETIC", fixtureSource: fixtureSources.sports, label: family.label,
    reason: family.required, rule: family.rule, fixtureIds: family.fixtureIds, source: officialSources.sportsTypes,
  };
});

