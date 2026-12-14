import type { PmErrorCode } from "../../types/index.js";
import type { PmLocale } from "../../types/locale.js";

const labels = {
  order: ["注单", "Ticket", "注單"],
  positions: ["持仓", "Positions", "持倉"],
  history: ["交易记录", "History", "交易記錄"],
  sheet: ["交易面板", "Trade panel", "交易面板"],
  close: ["关闭交易面板", "Close trade panel", "關閉交易面板"],
  noSelection: ["选择盘口后即可买入。", "Select an outcome to buy.", "選擇盤口后即可買入。"],
  noPositions: ["暂无持仓。", "You have no open positions.", "暫無持倉。"],
  noHistory: ["暂无交易记录。", "No trades yet.", "暫無交易記錄。"],
  noFilteredHistory: ["此筛选下暂无交易。", "No trades match this filter.", "此篩選下暫無交易。"],
  browse: ["去大厅", "Browse markets", "去大廳"],
  actions: ["交易方向", "Trade action", "交易方向"],
  inputType: ["输入方式", "Order input", "輸入方式"],
  stake: ["投注金额", "Stake", "投注金額"],
  receiveAmount: ["目标到账金额", "Amount to receive", "目標到帳金額"],
  amount: ["金额", "Amount", "金額"],
  shares: ["股数", "Shares", "股數"],
  holdings: ["选择持仓", "Select position", "選擇持倉"],
  shortcuts: ["快捷输入", "Quick amounts", "快捷輸入"],
  allShares: ["全部卖出", "Sell all", "全部賣出"],
  fullSell: ["全部卖出", "Full sale", "全部賣出"],
  partialSell: ["部分卖出", "Partial sale", "部分賣出"],
  sell: ["卖出", "Sell", "賣出"],
  buy: ["买入", "Buy", "買入"],
  yes: ["是", "Yes", "是"],
  no: ["否", "No", "否"],
  wallet: ["钱包（Wallet）", "Wallet", "錢包（Wallet）"],
  reference: ["参考报价", "Reference quote", "參考報價"],
  average: ["成交均价", "Average fill price", "成交均價"],
  impact: ["滑价", "Price impact", "滑價"],
  fee: ["手续费", "Fee", "手續費"],
  gross: ["成交额", "Gross amount", "成交額"],
  debit: ["钱包扣款", "Wallet debit", "錢包扣款"],
  credit: ["到账金额", "Wallet credit", "到帳金額"],
  depth: ["可成交股数上限", "Available shares", "可成交股數上限"],
  amountLimit: ["可成交金额上限", "Available amount", "可成交金額上限"],
  heldShares: ["剩余股数", "Remaining shares", "剩余股數"],
  cost: ["剩余成本", "Remaining cost", "剩余成本"],
  unitCost: ["每股成本", "Cost per share", "每股成本"],
  currentValue: ["预估现值", "Estimated value", "預估現值"],
  pnl: ["预估损益", "Estimated P&L", "預估損益"],
  realized: ["本次实现损益", "Realized P&L", "本次實現損益"],
  payout: ["命中总派彩", "Potential payout", "命中總派彩"],
  profit: ["命中净利", "Potential profit", "命中凈利"],
  holdShallow: ["当前买盘不足以全部卖出。", "Current depth cannot fill a full sale.", "當前買盤不足以全部賣出。"],
  tradeTitle: ["交易详情", "Trade details", "交易詳情"],
  quotePrompt: ["输入金额或股数即可试算。", "Enter an amount or share quantity for a quote.", "輸入金額或股數即可試算。"],
  invalidAmount: ["输入大于零的金额，最多两位小数。", "Enter a positive amount with up to two decimal places.", "輸入大于零的金額，最多兩位小數。"],
  invalidShares: ["输入大于零的股数。", "Enter a positive share quantity.", "輸入大于零的股數。"],
  stakeRange: ["投注金额范围", "Stake range", "投注金額范圍"],
  sellRange: ["持有股数", "Shares held", "持有股數"],
  review: ["核对订单", "Review order", "核對訂單"],
  reviewBuy: ["确认买入", "Review buy", "確認買入"],
  reviewSell: ["确认卖出", "Review sale", "確認賣出"],
  confirmBuy: ["确认买入", "Confirm buy", "確認買入"],
  confirmSell: ["确认卖出", "Confirm sale", "確認賣出"],
  confirmAll: ["确认全部卖出", "Confirm full sale", "確認全部賣出"],
  cancel: ["取消", "Cancel", "取消"],
  refresh: ["重新报价", "Refresh quote", "重新報價"],
  pending: ["提交中…", "Submitting…", "提交中…"],
  quoteLimit: ["使用可成交上限", "Use available limit", "使用可成交上限"],
  buySuccess: ["买入成功", "Buy complete", "買入成功"],
  sellSuccess: ["卖出成功", "Sale complete", "賣出成功"],
  showPositions: ["查看持仓", "View positions", "查看持倉"],
  nextTrade: ["继续下单", "Place another order", "繼續下單"],
  historyFilter: ["筛选交易", "Filter trades", "篩選交易"],
  all: ["全部", "All", "全部"],
  postBalance: ["交易后余额", "Balance after trade", "交易后餘額"],
  highImpact: ["高滑价", "High price impact", "高滑價"],
  shownImpact: ["滑价", "Price impact", "滑價"],
} as const;
type CopyKey = keyof typeof labels;

export function copy(locale: PmLocale, key: CopyKey): string {
  return labels[key][locale === "en" ? 1 : locale === "zh-TW" ? 2 : 0];
}

export function applyCopy(root: HTMLElement, locale: PmLocale): void {
  for (const element of Array.from(root.querySelectorAll<HTMLElement>("[data-copy]"))) {
    const label = copy(locale, element.dataset.copy as CopyKey);
    if (element.textContent !== label) element.textContent = label;
  }
  for (const element of Array.from(root.querySelectorAll<HTMLElement>("[data-copy-aria]"))) {
    element.setAttribute("aria-label", copy(locale, element.dataset.copyAria as CopyKey));
  }
}

export const errors: Record<PmLocale, Record<PmErrorCode, string>> = {
  "zh-TW": {
    INVALID_REQUEST: "交易未完成，請重試。",
    NOT_FOUND: "這筆持倉已更新，請查看持倉列表。",
    EVENT_CLOSED: "此事件已截止。",
    INVALID_STAKE: "請調整金額或股數。",
    INSUFFICIENT_LIQUIDITY: "當前掛單深度不足，請降低交易量。",
    INSUFFICIENT_BALANCE: "錢包餘額不足。",
    STALE_QUOTE: "報價已失效，請重新報價。",
    IDEMPOTENCY_CONFLICT: "交易編號已使用，請重新報價。",
  },
  "zh-CN": {
    INVALID_REQUEST: "交易未完成，请重试。",
    NOT_FOUND: "这笔持仓已更新，请查看持仓列表。",
    EVENT_CLOSED: "此事件已截止。",
    INVALID_STAKE: "请调整金额或股数。",
    INSUFFICIENT_LIQUIDITY: "当前挂单深度不足，请降低交易量。",
    INSUFFICIENT_BALANCE: "钱包余额不足。",
    STALE_QUOTE: "报价已失效，请重新报价。",
    IDEMPOTENCY_CONFLICT: "交易编号已使用，请重新报价。",
  },
  en: {
    INVALID_REQUEST: "The trade could not be completed. Try again.",
    NOT_FOUND: "This position has changed. Check your positions.",
    EVENT_CLOSED: "This event has closed.",
    INVALID_STAKE: "Adjust the amount or share quantity.",
    INSUFFICIENT_LIQUIDITY: "Current depth is too thin. Reduce the trade size.",
    INSUFFICIENT_BALANCE: "Your wallet balance is too low.",
    STALE_QUOTE: "Quote expired. Refresh it to continue.",
    IDEMPOTENCY_CONFLICT: "This transaction key was already used. Refresh the quote.",
  },
};
