import { getPmDisplayCopy } from "../../mocks/locale.js";
import type { Outcome } from "../../types/index.js";
import type { PmLocale } from "../../types/locale.js";
import { lobbyCopy } from "./copy.js";
import { button, element, isPlainClick, sync, text } from "./dom.js";

export interface PmLobbyActivity {
  id: string;
  /** A synthetic or already masked display name. */
  actor: string;
  eventSlug: string;
  eventTitle: string;
  marketId: string;
  outcome: Outcome;
  action: "BUY" | "SELL";
  amount: number;
  /** Price per share in the synthetic contract's 0–1 price units, if available. */
  price?: number;
  currency: "USD" | "USDT";
  occurredAt: string;
}

export interface PmLobbyWeeklyLeader {
  id: string;
  /** A synthetic or already masked display name. */
  actor: string;
  volumeUsd: number;
}

const demoActors = [
  { id: "amber", actor: "Amber·18" }, { id: "atlas", actor: "Atlas·42" }, { id: "linen", actor: "Linen·05" },
  { id: "pine", actor: "Pine·73" }, { id: "tide", actor: "Tide·23" }, { id: "lumen", actor: "Lumen·62" },
  { id: "kite", actor: "Kite·81" }, { id: "moss", actor: "Moss·39" }, { id: "reed", actor: "Reed·27" },
  { id: "nova", actor: "Nova·56" },
] as const;

const demoMarkets = [
  ["football-final-over-two-goals", "Football final", "mkt_football_total"],
  ["fed-interest-rate-decision-next-meeting", "Fed rate decision", "mkt_cut_25bps"],
  ["bitcoin-above-100000", "Bitcoin price", "mkt_btc_threshold"],
  ["animated-feature-award", "Animated feature award", "mkt_paper_city"],
  ["g20-joint-statement", "G20 joint statement", "mkt_joint_statement"],
  ["ether-above-4000", "Ether price", "mkt_eth_threshold"],
] as const;
const volume = [42_618.50, 39_224.75, 36_140, 31_588.82, 29_703.50, 25_420.25, 21_610, 18_270, 14_445, 12_290];
const tradeAmounts = [148, 32.5, 520, 75.25, 218, 63.5, 91, 140.55, 19, 260];

/** Both panels are seeded from this one synthetic weekly ledger snapshot. */
function demoFeed(now: number) {
  const activity: PmLobbyActivity[] = demoActors.map(({ id, actor }, index) => {
    const [eventSlug, eventTitle, marketId] = demoMarkets[index % demoMarkets.length]!;
    return {
      id: `demo-trade-${id}`, actor, eventSlug, eventTitle, marketId,
      outcome: index % 3 === 1 ? "NO" : "YES", action: index % 3 === 2 ? "SELL" : "BUY",
      amount: tradeAmounts[index]!, currency: "USD",
      price: [0.62, 0.38, 0.58, 0.54, 0.44, 0.47][index % 6]!,
      occurredAt: new Date(now - (18 + index * 4) * 1000).toISOString(),
    };
  });
  // Earlier fills and the recent fill for each actor make up the weekly sum.
  const leaders = demoActors.map(({ id, actor }, index) => ({
    id, actor, volumeUsd: Number((volume[index]! + activity[index]!.amount).toFixed(2)),
  }));
  return { activity, leaders };
}

const formatNumber = {
  "zh-TW": new Intl.NumberFormat("zh-TW", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  "zh-CN": new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  en: new Intl.NumberFormat("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
};

interface CommunityProps {
  now: number;
  locale: PmLocale;
  activity?: readonly PmLobbyActivity[] | undefined;
  leaders?: readonly PmLobbyWeeklyLeader[] | undefined;
  open: (slug: string) => void;
  href: (slug: string) => string;
}

function panel(variant: string) {
  const node = element("section", `pm-lobby-community-panel ${variant}`);
  const heading = element("div", "pm-lobby-community-head");
  const title = element("h2");
  const demo = element("span", "pm-lobby-demo");
  const toggle = button("", "pm-lobby-community-more");
  const list = element("ol");
  const empty = element("p", "pm-lobby-empty");
  heading.append(title, demo);
  node.append(heading, list, empty, toggle);
  return { node, title, demo, toggle, list, empty };
}

function avatar() {
  const node = element("span", "pm-lobby-avatar");
  node.setAttribute("aria-hidden", "true");
  return node;
}

export function createCommunity(initial: CommunityProps) {
  const seeds = demoFeed(initial.now);
  let props = initial;
  let activityExpanded = false;
  let rankingExpanded = false;
  const root = element("div", "pm-lobby-community");
  const activity = panel("pm-lobby-activity");
  const rank = panel("pm-lobby-rank");
  root.append(activity.node, rank.node);

  function createTrade(trade: PmLobbyActivity) {
    const row = element("li", "pm-lobby-trade");
    const rankNumber = element("span", "pm-lobby-rank-number");
    rankNumber.setAttribute("aria-hidden", "true");
    const icon = avatar();
    const body = element("div", "pm-lobby-trade-body");
    const name = element("span", "pm-lobby-trade-action");
    const link = element("a", "pm-lobby-trade-link");
    const amount = element("strong", "pm-lobby-trade-amount");
    const when = element("time", "pm-lobby-trade-time");
    body.append(name, link);
    const values = element("div", "pm-lobby-trade-values");
    values.append(amount, when);
    row.append(rankNumber, icon, body, values);
    row.dataset.eventSlug = trade.eventSlug;
    row.dataset.marketId = trade.marketId;
    row.dataset.side = trade.outcome;
    link.addEventListener("click", click => {
      if (!isPlainClick(click)) return;
      click.preventDefault();
      props.open(row.dataset.eventSlug!);
    });
    return { element: row, number: rankNumber, icon, name, link, amount, when };
  }

  function createLeader() {
    const row = element("li", "pm-lobby-leader");
    const number = element("span", "pm-lobby-rank-number");
    number.setAttribute("aria-hidden", "true");
    const icon = avatar();
    const name = element("strong", "pm-lobby-leader-name");
    const amount = element("span", "pm-lobby-leader-amount");
    const body = element("div");
    body.append(name, amount);
    row.append(number, icon, body);
    return { element: row, number, icon, name, amount };
  }

  const tradeViews = new Map<string, ReturnType<typeof createTrade>>();
  const leaderViews = new Map<string, ReturnType<typeof createLeader>>();
  activity.toggle.addEventListener("click", () => {
    activityExpanded = !activityExpanded;
    render();
  });
  rank.toggle.addEventListener("click", () => {
    rankingExpanded = !rankingExpanded;
    render();
  });
  const rel = {
    "zh-TW": new Intl.RelativeTimeFormat("zh-TW", { style: "short", numeric: "always" }),
    "zh-CN": new Intl.RelativeTimeFormat("zh-CN", { style: "short", numeric: "always" }),
    en: new Intl.RelativeTimeFormat("en", { style: "narrow", numeric: "always" }),
  };
  function refreshTime(now: number): void {
    for (const { when } of tradeViews.values()) {
      const seconds = Math.max(0, Math.round((now - Date.parse(when.dateTime)) / 1000));
      text(when, seconds < 60 ? rel[props.locale].format(-seconds, "second") :
        seconds < 3600 ? rel[props.locale].format(-Math.floor(seconds / 60), "minute") :
          seconds < 86_400 ? rel[props.locale].format(-Math.floor(seconds / 3600), "hour") :
            rel[props.locale].format(-Math.floor(seconds / 86_400), "day"));
    }
  }

  function render(): void {
    const { locale } = props;
    const copy = lobbyCopy[locale];
    const display = getPmDisplayCopy(locale);
    const formatUsd = (amount: number) => `US$${formatNumber[locale].format(amount)}`;
    const trades = (props.activity ?? seeds.activity).toSorted((a, b) =>
      Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || a.id.localeCompare(b.id));
    const leaders = (props.leaders ?? seeds.leaders).toSorted((a, b) =>
      b.volumeUsd - a.volumeUsd || a.id.localeCompare(b.id)).slice(0, 10);
    text(activity.title, copy.activity);
    text(rank.title, copy.weekly);
    activity.node.setAttribute("aria-label", copy.activity);
    rank.node.setAttribute("aria-label", copy.weekly);
    activity.demo.hidden = props.activity !== undefined;
    rank.demo.hidden = props.leaders !== undefined;
    text(activity.demo, copy.simulated);
    text(rank.demo, copy.simulated);
    activity.toggle.hidden = trades.length <= 5;
    rank.toggle.hidden = leaders.length <= 5;
    activity.toggle.setAttribute("aria-expanded", String(activityExpanded));
    rank.toggle.setAttribute("aria-expanded", String(rankingExpanded));
    text(activity.toggle, activityExpanded ? copy.showLess : copy.showAll);
    text(rank.toggle, rankingExpanded ? copy.showLess : copy.showAll);
    rank.node.dataset.expanded = String(rankingExpanded);
    activity.empty.hidden = trades.length > 0;
    rank.empty.hidden = leaders.length > 0;
    text(activity.empty, copy.emptyActivity);
    text(rank.empty, copy.emptyRanking);
    const shownTrades = activityExpanded ? trades : trades.slice(0, 5);
    sync(activity.list, tradeViews, shownTrades, trade => trade.id, createTrade, (view, trade) => {
      const index = shownTrades.indexOf(trade);
      text(view.number, String(index + 1));
      text(view.icon, trade.actor.slice(0, 1));
      view.icon.dataset.tone = String(index % 5);
      view.element.dataset.eventSlug = trade.eventSlug;
      view.element.dataset.marketId = trade.marketId;
      view.element.dataset.side = trade.outcome;
      const verb = trade.action === "BUY" ? copy.bought : copy.sold;
      const price = trade.price === undefined ? "" : ` @ ${Math.round(trade.price * 100)}¢`;
      text(view.name, `${trade.actor} ${verb} ${copy.sides[trade.outcome]}${price}`);
      text(view.link, display.eventTitle(trade.eventSlug, trade.eventTitle));
      view.link.href = props.href(trade.eventSlug);
      text(view.amount, trade.currency === "USD" ? formatUsd(trade.amount) : `${formatNumber[locale].format(trade.amount)} USDT`);
      view.when.dateTime = trade.occurredAt;
    });
    sync(rank.list, leaderViews, leaders, leader => leader.id, createLeader, (view, leader) => {
      const index = leaders.indexOf(leader);
      view.element.dataset.extra = String(index >= 5);
      text(view.number, String(index + 1));
      text(view.icon, leader.actor.slice(0, 1));
      view.icon.dataset.tone = String(index % 5);
      text(view.name, leader.actor);
      text(view.amount, formatUsd(leader.volumeUsd));
    });
    refreshTime(props.now);
  }
  render();
  return { element: root, refreshTime, update(next: CommunityProps) { props = next; render(); } };
}
