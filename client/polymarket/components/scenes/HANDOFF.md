# Wave 2 scenes: module handoff

Owner: poly-ui-review. Scope: `charts/`, `i18n/`, `components/scenes/`. No frozen file (types, engine, ledger, mocks, app, host HTML, docs) was changed. Not committed, pushed, or deployed.

## Entry

```js
import { mountPmScenes, SCENE_IDS, SCENE_FIXTURES } from "./components/scenes/index.js";
const handle = mountPmScenes(rootElement, { service, locale, scene, onNavigate });
handle.update({ locale: "en", scene: "combo" }); // any subset of the props
handle.destroy();                                // unsubscribes the ledger and clears the root
```

- `service`: the frozen `createBrowserDemoService()` (typed as `ScenesService`, a `Pick<BrowserDemoService, …>` in `context.ts`).
- `locale`: `PmDemoLocale` (`zh-TW` | `zh-CN` | `en`).
- `scene`: one of `SCENE_IDS` = `independent, ranked, deadline, threshold, ordered, sports, combo, orders, positions`.
- `onNavigate({ scene, locale })`: optional; fires when the player changes scene or language.
- Styles: the entry injects one `<link id="pm-scenes-style">` to `./scenes.css`, resolved through `import.meta.url`. Everything is scoped under `.pms-root` / `.pmc-*`. Layout uses container queries on the root: 2 columns from 1024px container width, 1 column below.
- Charts barrel: `charts/index.js`, which exports `EventAnnotatedProbChart`, `RelatedSmallMultiples`, `NegRiskLeaderboardAndTopLines`, `DeadlineTermStepChart`, `FirstOccurrenceBucketChart`, `OrderedMacroBucketAndCountChart`, `StackedUnderlyingAndStrikeChart`, `SportsMatchSuite`, `OrderDepthLadderChart`, `quoteChips`, `setChartWidth`.
- Preview: `components/scenes/preview.html?scene=<id>&lang=<locale>`. It is served by the static root, e.g. `http://127.0.0.1:8767/client/polymarket/components/scenes/preview.html`. The :8784 server serves a pinned v2 build and cannot load these modules.

## Build

Compile with the repo `tsconfig.json` settings into a scratch outDir. Copy only `charts/*.js`, `i18n/*.js` and `components/scenes/*.js` into place. A fresh emit of the frozen `engine/ mocks/ types/ ledger/` JS is byte-identical to the worktree (22/22), so Wave 3 may also emit normally.

## Fixture IDs per scene (`SCENE_FIXTURES`)

| Scene | Fixture cases |
|---|---|
| independent | fx-01-independent-both-true/both-yes, fx-02-wide-spread-vwap/wide-buy |
| ranked | fx-03-negrisk-other/convert-other, plus seed award Top-4 + Other |
| deadline | fx-04-deadline-inversion/skew-then-both-true, fx-05-first-occurrence/february |
| threshold | fx-06-touch-and-close/touch-yes-close-no, fx-07-price-ranges/upper-bound, up-down-tie/tie-at-baseline, plus seed BTC |
| ordered | fx-08-rate-buckets/minus-25, fx-09-temperature-empty/empty, fx-10-mention-count/five |
| sports | fx-11-sports-open-lock/lock, plus seed football heatmap |
| combo | fx-12-combo-half-leg/half, fx-13-combo-void-leg/void, rfq-sell/sell-expire-then-fill |
| orders | fx-14 ×3, fx-15 ×6, fx-02 wide-buy, fx-18-whale-prefill/prefill-then-fok |
| positions | fx-16 ×2, fx-17 ×4, fx-03 convert-other |

Loading a case asks for confirmation, because the frozen `loadDemoFixture` replaces the balance with 100.00 USDT. "Next observation" calls `advanceDemoClock`. "Fixture book steps" applies the case's later books from `fixture-data.js` through `setDemoOrderBook` and `getFixtureBook`.

## Display rules carried

- Reference, ask (buy) and bid (sell) are always separate chips: dashed reference, ▲ ask, ▼ bid.
- SYNTHETIC appears only on illustrative underlying and observation panes. Probability panes have a 0–100% axis only, and the paired panes share time with no second Y axis.
- Sports: 309 registry types are listed as OPEN with no provider coverage. Player props are an explicit empty state. Heatmap cells map a score to a listed market and side, with no invented probabilities. The lock banner follows the service gate; a delayed feed is a data badge only.
- Ledger bar: available, frozen, wallet and conservation difference. Details: open cost, net and gross realized, fees, then `grossFormulaIndicator` on its own row with a "display only" note. Fee and P&L values are never reused for one another.
- Lifecycle controls offer only the transitions the service accepts: trading → pending/proposed → disputed → resolved.
- Typed values are read when the button is pressed, and inputs never re-render while focused. Focus moves through `ctx.focusAfter(key)` after render: Review → review title, Cancel → Review, submit → result.
