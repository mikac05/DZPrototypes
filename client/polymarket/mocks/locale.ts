import type { Event, ResolutionCard } from "../types/index.js";
import { normalizePmDemoLocale } from "../types/locale.js";
import type { PmDemoLocale, PmLocale } from "../types/locale.js";

interface PmDisplayCopy {
  categoryLabel(slug: string, fallback: string): string;
  eventTitle(slug: string, fallback: string): string;
  marketLabel(marketId: string, fallback: string): string;
  resolution(event: Event): ResolutionCard;
}

type Translation = Readonly<Record<Exclude<PmLocale, "zh-TW">, string>>;
type Catalog<T> = Readonly<Record<string, T>>;

const categories: Catalog<Translation> = {
  sports: { "zh-CN": "体育", en: "Sports" },
  crypto: { "zh-CN": "加密货币", en: "Crypto" },
  "macro-finance": { "zh-CN": "宏观经济", en: "Macroeconomics" },
  world: { "zh-CN": "全球政经", en: "Global affairs" },
  entertainment: { "zh-CN": "娱乐", en: "Entertainment" },
  featured: { "zh-CN": "焦点", en: "Featured" },
  "high-volume": { "zh-CN": "高交易量", en: "High volume" },
  "closing-soon": { "zh-CN": "即将截止", en: "Closing soon" },
};

const markets: Catalog<Translation> = {
  mkt_cut_25bps: { "zh-CN": "降息 25 个基点", en: "Rate cut of 25 basis points" },
  mkt_no_change: { "zh-CN": "利率不变", en: "No rate change" },
  mkt_other_rate_decision: { "zh-CN": "其他利率决定", en: "Other rate decision" },
  mkt_football_total: { "zh-CN": "常规时间至少进 3 球", en: "At least 3 goals in regulation" },
  mkt_btc_threshold: { "zh-CN": "达到 100,000 美元", en: "Reaches $100,000" },
  mkt_joint_statement: { "zh-CN": "发布联合声明", en: "Joint statement issued" },
  mkt_paper_city: { "zh-CN": "纸上之城", en: "Paper City" },
  mkt_last_train: { "zh-CN": "末班列车", en: "The Last Train" },
  mkt_other_film: { "zh-CN": "其他作品", en: "Other film" },
  mkt_eth_threshold: { "zh-CN": "达到 4,000 美元", en: "Reaches $4,000" },
};

interface EventCopy {
  title: Translation;
  officialSourceName: Translation;
  rule: Translation;
}

const events: Catalog<EventCopy> = {
  "fed-interest-rate-decision-next-meeting": {
    title: { "zh-CN": "美联储下次会议会如何调整利率？", en: "What will the Fed decide on interest rates at its next meeting?" },
    officialSourceName: { "zh-CN": "美联储 FOMC 官方声明", en: "Federal Reserve FOMC statement" },
    rule: {
      "zh-CN": "以联邦公开市场委员会（FOMC）声明中的联邦基金利率目标区间变动为准。降息 25 个基点、利率不变和其他决定分别对应一个选项。",
      en: "Settlement follows the change in the federal funds target range in the FOMC statement. A 25-basis-point cut, no change, and all other decisions each have their own outcome.",
    },
  },
  "football-final-over-two-goals": {
    title: { "zh-CN": "足球决赛常规时间会进至少 3 球吗？", en: "Will there be at least 3 goals in regulation in the football final?" },
    officialSourceName: { "zh-CN": "国际足联赛事中心", en: "FIFA Match Centre" },
    rule: {
      "zh-CN": "以官方比赛报告中的常规时间比分为准。补时进球计入。加时赛和点球大战的进球不计入。",
      en: "Use the regulation-time score in the official match report. Goals in stoppage time count. Goals in extra time or a penalty shootout do not count.",
    },
  },
  "bitcoin-above-100000": {
    title: { "zh-CN": "比特币在截止时会达到 100,000 美元吗？", en: "Will Bitcoin reach $100,000 at the cutoff?" },
    officialSourceName: { "zh-CN": "Coinbase 交易所 BTC-USD", en: "Coinbase Exchange BTC-USD" },
    rule: {
      "zh-CN": "以截止时刻或此前最后一笔 BTC-USD 成交价为准。成交价等于门槛也算达标。",
      en: "Use the last BTC-USD trade at or before the cutoff. A trade at exactly the threshold qualifies.",
    },
  },
  "g20-joint-statement": {
    title: { "zh-CN": "G20 峰会会发布联合声明吗？", en: "Will the G20 summit issue a joint statement?" },
    officialSourceName: { "zh-CN": "二十国集团（G20）官网", en: "Official G20 website" },
    rule: {
      "zh-CN": "以峰会官网在截止前发布的声明为准。声明须明确写明由全体与会成员通过。主席摘要不计入。",
      en: "The summit website must publish the statement before the cutoff and state that all participating members adopted it. A chair’s summary does not qualify.",
    },
  },
  "animated-feature-award": {
    title: { "zh-CN": "哪部影片会获得最佳动画长片奖？", en: "Which film will win Best Animated Feature?" },
    officialSourceName: { "zh-CN": "奥斯卡金像奖官网", en: "Academy Awards" },
    rule: {
      "zh-CN": "以主办方公布的最佳动画长片获奖名单为准。展示片名为虚构。其他获奖影片归入“其他作品”。",
      en: "Use the organizer’s announcement of the Best Animated Feature winner. The named films are fictional. Any other winner falls under “Other film.”",
    },
  },
  "ether-above-4000": {
    title: { "zh-CN": "以太币在截止时会达到 4,000 美元吗？", en: "Will Ether reach $4,000 at the cutoff?" },
    officialSourceName: { "zh-CN": "Coinbase 交易所 ETH-USD", en: "Coinbase Exchange ETH-USD" },
    rule: {
      "zh-CN": "以截止时刻或此前最后一笔 ETH-USD 成交价为准。成交价等于门槛也算达标。",
      en: "Use the last ETH-USD trade at or before the cutoff. A trade at exactly the threshold qualifies.",
    },
  },
};

const demoRule: Translation = {
  "zh-CN": "展示盘使用模拟数据。截止后以上述来源为准。若该来源未公布结果，按平台规则处理。",
  en: "This demo market uses simulated data. The source above determines settlement after the cutoff. If it publishes no result, platform rules apply.",
};

function lookup<T>(catalog: Catalog<T>, key: string): T | undefined {
  return Object.hasOwn(catalog, key) ? catalog[key] : undefined;
}

/** Localize display text while retaining the original event and its settlement metadata. */
export function getPmDisplayCopy(locale: PmDemoLocale): PmDisplayCopy {
  const language = normalizePmDemoLocale(locale);
  return {
    categoryLabel: (slug, fallback) => language === "zh-TW" ? fallback : lookup(categories, slug)?.[language] ?? fallback,
    eventTitle: (slug, fallback) => language === "zh-TW" ? fallback : lookup(events, slug)?.title[language] ?? fallback,
    marketLabel: (marketId, fallback) => language === "zh-TW" ? fallback : lookup(markets, marketId)?.[language] ?? fallback,
    resolution: ({ slug, resolutionCard }) => {
      const copy = language === "zh-TW" ? undefined : lookup(events, slug);
      return {
        ...resolutionCard,
        officialSourceName: copy && language !== "zh-TW" ? copy.officialSourceName[language] : resolutionCard.officialSourceName,
        summaryBullets: copy && language !== "zh-TW" ? [copy.rule[language], demoRule[language]] : [...resolutionCard.summaryBullets],
      };
    },
  };
}
