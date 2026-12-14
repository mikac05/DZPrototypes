# Wave 1 consumer contract

Import `createBrowserDemoService`, `listDemoFixtures`, `getFixtureBook`, `getSportsMarketMapping`,
`DEMO_FIXTURE_EPOCH`, and `COMBO_RFQ_TTL_MS` from `client/polymarket/mocks/index.js`.
Import `SettlementRelationSpec`, `ObservableSeriesSpec`, `QuoteBasisSnapshot`, `OrderLifecycleState`,
`ComboRfqQuote`, `SportsMarketMapping`, `PmLifecycleService`, and `PM_DEMO_PRECISION` from
`client/polymarket/types/index.js`. Use `PmDemoLocale` and `normalizePmDemoLocale` from
`types/locale.js` for the three-locale UI. Existing `PmLocale` and `normalizePmLocale` serve the
two-locale compatibility path.

- Call `await service.migrateDemoLedger()` at preview cutover and inspect `getDemoLedgerStatus()`.
  Refresh pages still running the old shell at that cutover. The old code can still write to the
  retained v2 key. Once v3 exists, v3 never imports those writes. IndexedDB stores a revision fence.
  All positions, cash, market depths, receipts and journal data live in the v3 localStorage entry.
  A missing authoritative v3 entry or an invalid saved journal blocks reads of financial state and
  further writes. Restore a valid v3 backup before reopening the preview.
- List cases with `listDemoFixtures()`. An explicitly confirmed
  `loadDemoFixture({ id, caseId, confirmReset: true })` replaces the demo balance with 100 USDT and
  uses the fixture clock. Call `getActiveDemoFixture()`, `advanceDemoClock({ to, idempotencyKey })`,
  `getSettlementRelation(marketId)`, `getObservableSeries(marketId)`, `getObservedOutcome(marketId)`,
  and `getQuoteBasis(marketId, side, shares?)`. Observation reads only expose points reached by the
  clock. Executable VWAP uses the order book. Use `resetDemoLedger()` after explicit confirmation
  to restore the ordinary demo seed.
- Use `quoteTrade` / `executeTrade` / `getTransactions` for v2 interactions. The new order surface is
  `submitDemoOrder`, `cancelDemoOrder`, `advanceDemoOrders`, `getDemoOrders`, `getDemoReservations`.
  A GTD order requires a stated expiry at least 180 seconds away. Its effective expiry is 60 seconds
  before the stated time. Use `setDemoOrderBook` for a locked book update and matching tick.
  `setAutoExit`, `cancelAutoExit`, `advanceAutoExits`, and `getAutoExits` expose TP/SL rules.
  `prepareWhaleQuickSelection` returns an executable-side prefill from a committed whale trade.
  `submitWhaleFollow` rechecks its book revision and uses the FOK order path.
- Use `getMarketLifecycle`, `setMarketLifecycle`, and `setDemoMarketGate` for local settlement control.
  `previewPositionOperation`, `splitPosition`, `mergePositions`, `convertNegativeRisk`, and
  `claimPosition` expose position operations. Use `quoteCombo`, `executeCombo`, `getCombos`,
  `getComboTransactions`, and `claimCombo` for RFQ. Demo quotes last up to 15 seconds.
  Maker prices come from fixed offers. In settlement, a void leg drops out, a HALF leg contributes
  0.50, a lost leg contributes zero, and an all-void selection returns its remaining cost.
  The market judge catalogue contains eight explicit synthetic rules. The 309 upstream registry rows
  remain OPEN, with three permitting basic binary presentation.
- Observe wallet and market updates through `subscribeLedger` or the existing quote connection.
  Keep a request's idempotency key for retries. Browser financial mutations use async methods.
  The old synchronous browser methods can replay their v2 receipts. Use the old in-memory mock for
  synchronous legacy compatibility tests.

Money and cost use integer cents. Complete-set quantities accept hundredths of a share. Display
currency to two places, shares and price to at most eight, probabilities to one, and decimal odds
to two. Order levels and fills retain full internal precision. `getLedgerJournal()` exposes cash,
reservation, share, fee and realized-P&L postings. `getLedgerReconciliation()` exposes the actual
wallet, current cost, opening assets, and zero conservation difference under
`wallet + openCost = openingAssets + netRealizedPnl`. `grossFormulaIndicator` is the separate
display calculation `availableCash + frozenCash + grossRealizedPnl - cumulativeFees`. Its value is
an indicator with its own label. `auditEpoch: "V2_MIGRATION"` means fee and journal totals start
at migration. Historical v2 receipts retain their original fee amounts.
