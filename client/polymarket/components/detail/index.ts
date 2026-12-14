import { OrderBookAndWhalesAccordion } from "./OrderBookAndWhalesAccordion.js";
import { OutcomeMarketRows, type OutcomeMarketRowsProps } from "./OutcomeMarketRows.js";
import { ProbabilityHistoryChart } from "./ProbabilityHistoryChart.js";
import { ResolutionTrustCard } from "./ResolutionTrustCard.js";
import { node, type DetailComponent } from "./dom.js";
import { normalizePmLocale } from "../../types/locale.js";

export { ResolutionTrustCard } from "./ResolutionTrustCard.js";
export { CHART_RANGES, ProbabilityHistoryChart } from "./ProbabilityHistoryChart.js";
export { OutcomeMarketRows } from "./OutcomeMarketRows.js";
export { OrderBookAndWhalesAccordion } from "./OrderBookAndWhalesAccordion.js";
export type { ResolutionTrustCardProps } from "./ResolutionTrustCard.js";
export type { ChartRange, ProbabilityHistoryChartProps } from "./ProbabilityHistoryChart.js";
export type { OutcomeMarketRowsProps } from "./OutcomeMarketRows.js";
export type { OrderBookAndWhalesAccordionProps } from "./OrderBookAndWhalesAccordion.js";
export type { DetailComponent, DetailSelection } from "./dom.js";

export type PmDetailViewProps = OutcomeMarketRowsProps;

/** Keep one mounted instance and call update after the parent applies route, selection, or data changes. */
export function PmDetailView(initial: PmDetailViewProps): DetailComponent<PmDetailViewProps> {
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

