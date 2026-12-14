import type { Event, ResolutionCard } from "../../types/index.js";
import { markData, node, setTime, type DetailComponent } from "./dom.js";
import { detailLanguage, type DetailLocaleProps } from "./locale.js";

export interface ResolutionTrustCardProps extends DetailLocaleProps {
  event: Event;
}

export function ResolutionTrustCard(initial: ResolutionTrustCardProps): DetailComponent<ResolutionTrustCardProps> {
  const element = node("section", "pm-detail pm-detail-card pm-detail-trust");
  const rules = node("details", "pm-detail-rule-disclosure");
  const toggle = node("summary");
  const deadlineLabel = node("dt");
  const sourceLabel = node("dt");
  const time = node("time");
  const source = node("a", "pm-detail-source");
  const unavailable = node("span");
  const bullets = node("ul", "pm-detail-rules");
  const facts = node("dl", "pm-detail-facts");
  const deadline = node("dd");
  const sources = node("dd");
  deadline.append(time);
  source.target = "_blank";
  source.rel = "noopener noreferrer";
  sources.append(source, unavailable);
  const deadlineFact = node("div");
  deadlineFact.append(deadlineLabel, deadline);
  const sourceFact = node("div");
  sourceFact.append(sourceLabel, sources);
  facts.append(deadlineFact, sourceFact);
  rules.append(toggle, bullets);
  const guide = node("details", "pm-detail-rule-disclosure");
  const how = node("summary");
  const steps = node("p");
  guide.append(how, steps);
  element.append(facts, rules, guide);

  let previous: ResolutionCard | undefined;
  function update({ event, locale }: ResolutionTrustCardProps): void {
    const { text, copy, format } = detailLanguage(element, locale);
    toggle.textContent = text.resolution;
    const lang = locale ?? "zh-CN";
    how.textContent = {en:"Trading and data sources", "zh-TW":"交易方式與資料來源 · 模擬", "zh-CN":"交易方式与数据来源 · 模拟"}[lang];
    steps.textContent = {
      en:"Check the rules and cutoff. Choose Yes or No, enter an amount and review the price, fees and payout before confirming. The chart shows a reference price. Your order depends on available depth. Check Positions to sell if bids are available. All events and prices are simulated. NGSS3 tracks your demo balance and orders. Nothing is sent to Polymarket.",
      "zh-TW":"先看結算規則與截止時間。選擇「是」或「否」，輸入金額，核對成交價、費用與預估派彩後再確認。圖表顯示參考價，成交價會隨掛單深度變動。若有足夠買單，可到「持倉」提前兌現。事件與報價均為模擬資料，NGSS3 記錄模擬餘額與訂單，不會向 Polymarket 下單。",
      "zh-CN":"先看结算规则与截止时间。选择「是」或「否」，输入金额，核对成交价、费用与预估派彩后再确认。图表显示参考价，成交价会随挂单深度变动。若有足够买单，可到「持仓」提前兑现。事件与报价均为模拟数据，NGSS3 记录模拟余额与订单，不会向 Polymarket 下单。"
    }[lang];
    deadlineLabel.textContent = text.cutoff;
    sourceLabel.textContent = {en:"Resolution reference", "zh-TW":"結算依據", "zh-CN":"结算依据"}[lang];
    unavailable.textContent = text.unavailable;
    markData(element, event, "resolutionCard");
    markData(source, event, "resolutionCard.officialSourceUrl");
    const resolution = copy.resolution(event);
    setTime(time, event.resolutionCard.cutoffTime, format.time);
    const sourceUrl = event.resolutionCard.officialSourceUrl;
    if (source.getAttribute("href") !== sourceUrl || previous?.officialSourceName !== resolution.officialSourceName) {
      let officialUrl: URL | undefined;
      try {
        const candidate = new URL(sourceUrl);
        if (candidate.protocol === "https:" || candidate.protocol === "http:") officialUrl = candidate;
      } catch {
        // An omitted or invalid source is displayed as unavailable.
      }
      source.hidden = !officialUrl;
      unavailable.hidden = Boolean(officialUrl);
      if (officialUrl) {
        source.href = officialUrl.href;
        source.textContent = resolution.officialSourceName || officialUrl.hostname;
      } else {
        source.removeAttribute("href");
      }
    }
    if (!source.hidden) source.setAttribute("aria-label", source.textContent + text.newTab);
    if (previous?.summaryBullets.length !== resolution.summaryBullets.length ||
        resolution.summaryBullets.some((bullet, index) => bullet !== previous?.summaryBullets[index])) {
      bullets.replaceChildren(...resolution.summaryBullets.map(bullet => node("li", "", bullet)));
    }
    previous = resolution;
  }

  update(initial);
  return { element, update };
}

