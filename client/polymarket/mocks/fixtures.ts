import {
  calculateDisplayQuote, DEFAULT_CASH_OUT_FEE_RATE, DEFAULT_MARGIN_RATE, normalizeGammaOutcomes, normalizeOrderBook,
} from "../engine/index.js";
import type {
  CategoriesResponse, Event, Market, NormalizedOrderBook, Outcome, PlatformConfig, UserPosition,
} from "../types/index.js";

export const PLATFORM_CONFIG: Readonly<PlatformConfig> = Object.freeze({
  marginRate: DEFAULT_MARGIN_RATE,
  cashOutFeeRate: DEFAULT_CASH_OUT_FEE_RATE,
  currencySymbol: "USDT",
  minStake: 5,
  maxStakePerOrder: 10_000,
});

const catalog: CategoriesResponse = {
  categories: [
    { slug: "sports", label: "體育" },
    { slug: "crypto", label: "加密貨幣" },
    { slug: "macro-finance", label: "財經宏觀" },
    { slug: "world", label: "全球政經" },
    { slug: "entertainment", label: "娛樂" },
  ],
  popularTags: [
    { slug: "featured", label: "焦點" },
    { slug: "high-volume", label: "高交易量" },
    { slug: "closing-soon", label: "即將截止" },
  ],
};

export function getFixtureCategories(): CategoriesResponse {
  return structuredClone(catalog);
}

interface EventSeed {
  id: string;
  slug: string;
  title: string;
  originalTitle: string;
  category: string;
  source: [name: string, url: string];
  rule: string;
  days: number;
  volume: number;
  trend: number;
  tags: string[];
  markets: [id: string, label: string, probability: number][];
}

const seeds: EventSeed[] = [
  {
    id: "fed_rate_cut_next", slug: "fed-interest-rate-decision-next-meeting",
    title: "Fed 下次利率決議動作為何？", originalTitle: "Fed interest rate decision at next FOMC meeting?",
    category: "macro-finance", source: ["Federal Reserve FOMC Official Statement", "https://www.federalreserve.gov/newsevents/pressreleases.htm"],
    rule: "依 FOMC 聲明所載的聯邦基金利率目標區間變動結算。降息 25 個基點、利率不變及其他決議分別對應一個選項。",
    days: 12, volume: 4_825_900, trend: 91, tags: ["featured", "high-volume"],
    markets: [["cut_25bps", "降息 1 碼 (25 bps)", 0.64], ["no_change", "維持利率", 0.31], ["other_rate_decision", "其他決議", 0.05]],
  },
  {
    id: "football_final_total", slug: "football-final-over-two-goals",
    title: "足球決賽正規時間會進至少 3 球嗎？", originalTitle: "At least three goals in regulation in the football final?",
    category: "sports", source: ["FIFA Match Centre", "https://www.fifa.com/en/match-centre"],
    rule: "以官方賽報的正規時間比分為準。計入補時，延長賽與點球大戰另計。",
    days: 0.5, volume: 1_482_000, trend: 98, tags: ["featured", "closing-soon"],
    markets: [["football_total", "正規時間至少 3 球", 0.61]],
  },
  {
    id: "bitcoin_threshold", slug: "bitcoin-above-100000",
    title: "比特幣在截止時會達到 100,000 美元嗎？", originalTitle: "Will Bitcoin reach $100,000 at the cutoff?",
    category: "crypto", source: ["Coinbase Exchange BTC-USD", "https://exchange.coinbase.com/trade/BTC-USD"],
    rule: "以截止時刻或之前最後一筆 BTC-USD 成交價判定。成交價等於門檻亦算達標。",
    days: 2, volume: 5_104_000, trend: 88, tags: ["high-volume", "closing-soon"],
    markets: [["btc_threshold", "達到 100,000 美元", 0.57]],
  },
  {
    id: "g20_statement", slug: "g20-joint-statement",
    title: "G20 峰會會發布聯合聲明嗎？", originalTitle: "Will the G20 summit issue a joint statement?",
    category: "world", source: ["G20", "https://g20.org/"],
    rule: "以峰會官方網站在截止前發布並明示由全體與會成員共同通過的聲明為準。主席摘要另計。",
    days: 6, volume: 620_000, trend: 66, tags: ["featured"],
    markets: [["joint_statement", "發布聯合聲明", 0.43]],
  },
  {
    id: "animation_award", slug: "animated-feature-award",
    title: "哪部作品會拿下最佳動畫長片？", originalTitle: "Which film will win Best Animated Feature?",
    category: "entertainment", source: ["Academy Awards", "https://www.oscars.org/oscars"],
    rule: "以主辦方公布的最佳動畫長片得獎名單為準。展示片名為虛構，其他得獎作品歸入「其他作品」。",
    days: 23, volume: 870_000, trend: 80, tags: ["featured"],
    markets: [["paper_city", "紙上之城", 0.53], ["last_train", "末班列車", 0.33], ["other_film", "其他作品", 0.14]],
  },
  {
    id: "ether_threshold", slug: "ether-above-4000",
    title: "以太幣在截止時會達到 4,000 美元嗎？", originalTitle: "Will Ether reach $4,000 at the cutoff?",
    category: "crypto", source: ["Coinbase Exchange ETH-USD", "https://exchange.coinbase.com/trade/ETH-USD"],
    rule: "以截止時刻或之前最後一筆 ETH-USD 成交價判定。成交價等於門檻亦算達標。",
    days: 4, volume: 1_920_000, trend: 74, tags: ["high-volume"],
    markets: [["eth_threshold", "達到 4,000 美元", 0.46]],
  },
];

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const cents = (value: number): number => Math.round(value * 100) / 100;

function makeBook(mid: number, halfSpread: number, sizes: number[]): NormalizedOrderBook {
  const step = 0.01;
  const ask = clamp(mid + halfSpread, 0.06, 0.95);
  const bid = clamp(mid - halfSpread, 0.05, 0.94);
  return normalizeOrderBook({
    asks: sizes.map((size, i) => ({ price: cents(ask + i * step), size })),
    bids: sizes.map((size, i) => ({ price: cents(bid - i * step), size })),
    lastTradePrice: mid,
  });
}

function makeMarket(seed: EventSeed["markets"][number], index: number): Market {
  const [id, label, mid] = seed;
  const clobTokenIds = JSON.stringify([String(10n ** 75n + BigInt(index * 2)), String(10n ** 75n + BigInt(index * 2 + 1))]);
  const positionIds = JSON.stringify([String(2n * 10n ** 75n + BigInt(index * 2)), String(2n * 10n ** 75n + BigInt(index * 2 + 1))]);
  const ids = normalizeGammaOutcomes({
    outcomes: '["Yes", "No"]', outcomePrices: JSON.stringify([mid, cents(1 - mid)]), clobTokenIds, positionIds,
  });
  const sizes = id === "eth_threshold" ? [24, 38, 56, 72, 85] : [1200, 3500, 8000, 15000, 20000];
  const spread = id === "joint_statement" ? 0.07 : 0.01;
  const orderBookYes = makeBook(mid, spread, sizes);
  const orderBookNo = makeBook(cents(1 - mid), spread, sizes);
  return {
    marketId: `mkt_${id}`, label, tokenIds: ids.tokenIds,
    ...(ids.clobTokenIds && { clobTokenIds: ids.clobTokenIds }),
    ...(ids.positionIds && { positionIds: ids.positionIds }),
    bookVersion: 1, change24hPct: 0, orderBookYes, orderBookNo,
    yesQuote: calculateDisplayQuote(orderBookYes), noQuote: calculateDisplayQuote(orderBookNo),
  };
}

export function createFixtureEvents(now: number): Event[] {
  const day = 86_400_000;
  const end = Math.floor(now / 1000);
  let marketIndex = 0;
  return seeds.map((seed, eventIndex) => {
    const markets = seed.markets.map(market => makeMarket(market, marketIndex++));
    const first = markets[0]!;
    const closesAt = new Date(now + day * seed.days).toISOString();
    const times = [
      ...Array.from({ length: 7 * 48 - 2 }, (_, i) => end - 7 * 86_400 + i * 1800),
      ...Array.from({ length: 61 }, (_, i) => end - 3600 + i * 60),
    ];
    const priceHistory = times.map(t => {
      const swing = Math.sin((end - t) / 1800 + eventIndex) - Math.sin(eventIndex);
      const series = Object.fromEntries(markets.map((market, i) => {
        const mid = market.yesQuote.referencePrice ?? 0.5;
        const weight = markets.length === 1 || i === 0 ? 1 : -1 / (markets.length - 1);
        return [market.marketId, Math.round(clamp(mid + swing * 0.013 * weight, 0, 1) * 1000) / 1000];
      }));
      return { t, series };
    });
    const yesterday = priceHistory.find(point => point.t === end - 86_400)!;
    for (const market of markets) {
      market.change24hPct = cents(((market.yesQuote.referencePrice ?? 0) - yesterday.series[market.marketId]!) * 100);
    }
    return {
      eventId: `evt_${seed.id}`, slug: seed.slug, title: seed.title, originalTitle: seed.originalTitle,
      category: seed.category, categoryLabel: catalog.categories.find(category => category.slug === seed.category)!.label,
      marketType: markets.length === 1 ? "BINARY" : "MULTI_OUTCOME",
      volume24hUsd: seed.volume, totalVolumeUsd: seed.volume * 8, liquidityUsd: Math.round(seed.volume * 0.45),
      closesAt, tags: [...seed.tags], trendingScore: seed.trend,
      platformConfig: { ...PLATFORM_CONFIG },
      resolutionCard: {
        officialSourceName: seed.source[0], officialSourceUrl: seed.source[1], cutoffTime: closesAt,
        summaryBullets: [seed.rule, "展示盤使用模擬資料。截止後依上述來源判定，來源未公布結果時依平台規則處理。"],
      },
      markets, priceHistory,
      recentWhaleTrades: [{
        tradeId: `tr_seed_${eventIndex + 1}`, marketId: first.marketId, marketLabel: first.label,
        side: "BUY", outcome: "YES", price: first.yesQuote.bestAsk!, amountUsd: 12_500 + eventIndex * 1500,
        timestamp: new Date(now - (eventIndex + 1) * 300_000).toISOString(),
      }],
    };
  });
}

export type PositionSeed = Omit<UserPosition, "cashOutQuote" | "canCashOut" | "bookVersion">;

export function createFixturePositions(events: Event[], now: number): PositionSeed[] {
  const sides: Outcome[] = ["YES", "NO"];
  return events.flatMap((event, i) => sides.map((side, j) => {
    const market = event.markets[j % event.markets.length]!;
    return {
      positionId: `pos_seed_${i + 1}_${j + 1}`, eventId: event.eventId, eventSlug: event.slug,
      marketId: market.marketId, marketLabel: market.label, side,
      heldShares: 20 + i * 5 + j * 10, costBasis: 10 + i * 3 + j * 7,
      openedAt: new Date(now - (i + j + 2) * 3_600_000).toISOString(),
    };
  }));
}
