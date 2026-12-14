import { getPmDisplayCopy } from "../../mocks/locale.js";
import { DEFAULT_PM_LOCALE, normalizePmLocale, type PmLocale } from "../../types/locale.js";

export interface DetailLocaleProps {
  locale?: PmLocale;
}

const strings = {
  "zh-TW": {
    resolution: "結算規則",
    cutoff: "截止時間",
    source: "官方來源",
    unavailable: "未提供",
    newTab: "（在新標籤頁打開）",
    history: "歷史機率（是）",
    ranges: "走勢時間范圍",
    rangeLabel: { "1H": "1小時", "1D": "1天", "1W": "1周", ALL: "全部" },
    rangeName: { "1H": "近1小時", "1D": "近1天", "1W": "近1周", ALL: "全部歷史" },
    historyPoint: "歷史走勢時間點",
    estimated: "約 ",
    oddsNote: "歷史賠率按參考價估算",
    noHistory: "暫無歷史走勢",
    quotes: "盤口報價",
    buy: { YES: "買入 是", NO: "買入 否" },
    sellFromPositions: "前往持倉賣出",
    probabilityMove: { up: "機率上升", down: "機率下降" },
    oddsMove: { up: "賠率上升", down: "賠率下降" },
    noMarkets: "暫無盤口",
    closed: "已截止",
    side: { YES: "是", NO: "否" },
    spreadWithLast: "價差較大，機率按最近成交價計算",
    spreadWithoutLast: "價差較大，暫無參考機率",
    noAsks: "暫無賣單",
    change: (delta: string) => "是 · 24小時 " + delta + " 個百分點",
    depth: "訂單簿深度",
    noBook: "暫無訂單簿",
    bids: "買單",
    asks: "賣單",
    price: "價格",
    quantity: "股數",
    noLevels: "暫無掛單",
    whales: "近期大額成交",
    noWhales: "暫無大額成交",
    trade: { BUY: "買入", SELL: "賣出" },
    separator: "，",
  },
  "zh-CN": {
    resolution: "结算规则",
    cutoff: "截止时间",
    source: "官方来源",
    unavailable: "未提供",
    newTab: "（在新标签页打开）",
    history: "历史概率（是）",
    ranges: "走势时间范围",
    rangeLabel: { "1H": "1小时", "1D": "1天", "1W": "1周", ALL: "全部" },
    rangeName: { "1H": "近1小时", "1D": "近1天", "1W": "近1周", ALL: "全部历史" },
    historyPoint: "历史走势时间点",
    estimated: "约 ",
    oddsNote: "历史赔率按参考价估算",
    noHistory: "暂无历史走势",
    quotes: "盘口报价",
    buy: { YES: "买入 是", NO: "买入 否" },
    sellFromPositions: "前往持仓卖出",
    probabilityMove: { up: "概率上升", down: "概率下降" },
    oddsMove: { up: "赔率上升", down: "赔率下降" },
    noMarkets: "暂无盘口",
    closed: "已截止",
    side: { YES: "是", NO: "否" },
    spreadWithLast: "价差较大，概率按最近成交价计算",
    spreadWithoutLast: "价差较大，暂无参考概率",
    noAsks: "暂无卖单",
    change: (delta: string) => "是 · 24小时 " + delta + " 个百分点",
    depth: "订单簿深度",
    noBook: "暂无订单簿",
    bids: "买单",
    asks: "卖单",
    price: "价格",
    quantity: "股数",
    noLevels: "暂无挂单",
    whales: "近期大额成交",
    noWhales: "暂无大额成交",
    trade: { BUY: "买入", SELL: "卖出" },
    separator: "，",
  },
  en: {
    resolution: "Resolution rules",
    cutoff: "Cutoff time",
    source: "Official source",
    unavailable: "Unavailable",
    newTab: " (opens in a new tab)",
    history: "Historical probability (Yes)",
    ranges: "Chart time range",
    rangeLabel: { "1H": "1h", "1D": "1d", "1W": "1w", ALL: "All" },
    rangeName: { "1H": "Last hour", "1D": "Last day", "1W": "Last week", ALL: "All history" },
    historyPoint: "Historical chart time",
    estimated: "Approx. ",
    oddsNote: "Historical odds use the reference price.",
    noHistory: "No price history",
    quotes: "Market quotes",
    buy: { YES: "Buy Yes", NO: "Buy No" },
    sellFromPositions: "Sell from positions",
    probabilityMove: { up: "Probability rose", down: "Probability fell" },
    oddsMove: { up: "Odds rose", down: "Odds fell" },
    noMarkets: "No markets",
    closed: "Market closed",
    side: { YES: "Yes", NO: "No" },
    spreadWithLast: "Wide spread. Probability uses the last trade.",
    spreadWithoutLast: "Wide spread. Probability unavailable.",
    noAsks: "No asks",
    change: (delta: string) => "Yes · 24h " + delta + " pp",
    depth: "Order book depth",
    noBook: "No order book",
    bids: "Bids",
    asks: "Asks",
    price: "Price",
    quantity: "Shares",
    noLevels: "No orders",
    whales: "Recent large trades",
    noWhales: "No large trades",
    trade: { BUY: "Buy", SELL: "Sell" },
    separator: ", ",
  },
} as const;

function formatters(locale: PmLocale) {
  return {
    time: new Intl.DateTimeFormat(locale, {
      year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
    }),
    axisTime: new Intl.DateTimeFormat(locale, {
      month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
    }),
    probability: new Intl.NumberFormat(locale, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    ticks: new Intl.NumberFormat(locale, { style: "percent" }),
    odds: new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    change: new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "exceptZero" }),
    price: new Intl.NumberFormat(locale, { minimumFractionDigits: 3, maximumFractionDigits: 3 }),
    quantity: new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }),
    usd: new Intl.NumberFormat(locale, { style: "currency", currency: "USD", currencyDisplay: "code" }),
  };
}

const formats = { "zh-TW": formatters("zh-TW"),
"zh-CN": formatters("zh-CN"), en: formatters("en") };

export function detailLanguage(element: HTMLElement, value: PmLocale = DEFAULT_PM_LOCALE) {
  const locale = normalizePmLocale(value);
  element.lang = locale;
  return {
    locale,
    text: strings[locale],
    format: formats[locale],
    copy: getPmDisplayCopy(locale),
  };
}

export type DetailLanguage = ReturnType<typeof detailLanguage>;

