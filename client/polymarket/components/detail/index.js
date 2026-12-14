import { OrderBookAndWhalesAccordion } from "./OrderBookAndWhalesAccordion.js";
import { OutcomeMarketRows } from "./OutcomeMarketRows.js";
import { ProbabilityHistoryChart } from "./ProbabilityHistoryChart.js";
import { ResolutionTrustCard } from "./ResolutionTrustCard.js";
import { node } from "./dom.js";
import { normalizePmLocale } from "../../types/locale.js";
export { ResolutionTrustCard } from "./ResolutionTrustCard.js";
export { CHART_RANGES, ProbabilityHistoryChart } from "./ProbabilityHistoryChart.js";
export { OutcomeMarketRows } from "./OutcomeMarketRows.js";
export { OrderBookAndWhalesAccordion } from "./OrderBookAndWhalesAccordion.js";
/** Keep one mounted instance and call update after the parent applies route, selection, or data changes. */
export function PmDetailView(initial) {
    const element = node("div", "pm-detail pm-detail-view");
    element.lang = normalizePmLocale(initial.locale);
    const rule = ResolutionTrustCard(initial);
    const chart = ProbabilityHistoryChart(initial);
    const outcomes = OutcomeMarketRows(initial);
    const depth = OrderBookAndWhalesAccordion(initial);
    const market = node("div", "pm-detail-market-layout");
    market.append(outcomes.element, chart.element);
    element.append(rule.element, market, depth.element);
    return {
        element,
        update(props) {
            element.lang = normalizePmLocale(props.locale);
            rule.update(props);
            chart.update(props);
            outcomes.update(props);
            depth.update(props);
        },
    };
}
