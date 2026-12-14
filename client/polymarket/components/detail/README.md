# Phase 2B detail components

Import from `client/polymarket/components/detail/index.ts` during integration. Browser imports target the emitted `index.js`. Load `components/detail/detail.css` once in the host.

| Export | Props |
| --- | --- |
| `ResolutionTrustCard` | `{ event: Event }` |
| `ProbabilityHistoryChart` | `{ event: Event; quoteMode?: QuoteMode; selection?: DetailSelection \| null }` |
| `OutcomeMarketRows` | `{ event: Event; quoteMode?: QuoteMode; selection?: DetailSelection \| null; onSelect(selection: DetailSelection, trigger?: HTMLElement): void; onOpenPositions?(trigger: HTMLElement): void; nowMs?: number }` |
| `OrderBookAndWhalesAccordion` | `{ event: Event; selection?: DetailSelection \| null }` |
| `PmDetailView` | Same props as `OutcomeMarketRows`. Composes the four sections in acceptance order. |

Each factory returns `{ element: HTMLElement; update(props): void }`. `DetailSelection` is `{ marketId: string; side: Outcome }`. `QuoteMode` defaults to `DUAL`. Pass updated snapshots as immutable inputs. Keep the instance mounted and call `update` on route, selection, odds mode, clock, or data changes. Chart range and each disclosure's open state live in the instance. Chart hover/keyboard/touch inspection holds its timestamp through a refresh while the timestamp remains in range, and resets on an event change. The unpinned readout follows the latest point.

All factories accept optional `locale?: PmLocale` from `../../types/locale.js` relative to the detail directory. The default is `zh-CN`. Pass `en` to the same instance through `update` to change labels, numbers, and accessible names. The chart range, inspected timestamp, and open disclosures carry over. Phase 1 display helpers supply event-specific copy. Payload fields and X-Ray identifiers retain their original values.

```ts
import { PmDetailView, type PmDetailViewProps } from "./components/detail/index.js";

// detailProps reads the event, selection, mode and optional clock from the shell.
// Its onSelect opens the buy order for the selected outcome.
const view = PmDetailView({
  ...detailProps(),
  onOpenPositions: trigger => betSlip.open("positions", trigger),
});
host.replaceChildren(view.element);

function refreshDetail(next: PmDetailViewProps): void {
  view.update({ ...next, onOpenPositions: trigger => betSlip.open("positions", trigger) });
}
```

On an accepted `QuotesSnapshot`, the shell updates the current event and calls `refreshDetail`. Phase 1 ships a full market in each snapshot, along with an optional history point and whale trade. In the mock integration the shell can reread `service.getEvent(eventSlug)` after accepting a message. Route changes, selection reconciliation, quote sequence checks, subscriptions, and timers belong to the shell. Use `nowMs` when the service clock is controlled. Refresh at cutoff for the expired display. Quote buttons keep focus when unavailable and suppress selection. If selection is absent or no longer matches an event market, depth opens on the first market.

Cutoff and official source stay visible; the rules expand in place. The Buy Yes/No buttons forward the current selection and trigger to the shell. The optional Sell from positions button opens holdings via the shell. The slip determines which positions can be sold and owns the sell flow.

The chart draws each market's YES reference price on a probability axis in every quote mode. Each legend swatch uses its series' line pattern. The readout uses the selected quote mode. Historical decimal odds are estimates using the history price and the platform margin because the history payload has no best ask. Live quote buttons use the independent `yesQuote` and `noQuote` values from Phase 1. Depth displays up to five bid and ask levels for each side. Timestamps use UTC.

Detail data regions retain event, market, side, range, timestamp, and trade identifiers as applicable. `data-pm-source-endpoint` identifies the event source for provenance. Detail controls are excluded from the legacy API inspector.

