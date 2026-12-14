export function tradingNotice(market, locale = "zh-CN") {
    if (!market.tradingStatus || market.tradingStatus === "OPEN")
        return "";
    return market.tradingStatus === "PAUSED"
        ? { en: "Trading paused", "zh-CN": "暂停交易", "zh-TW": "暫停交易" }[locale]
        : { en: "Trading closed", "zh-CN": "交易已关闭", "zh-TW": "交易已關閉" }[locale];
}
