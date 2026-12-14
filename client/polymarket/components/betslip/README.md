# Phase 2C integration

Mount `AdaptiveBetSlipContainer(host, options)` with the shell’s existing `PmService`. The visible trade path uses `quoteTrade`, async `executeTrade`, and `getTransactions`. It uses the shared wallet and positions supplied in `BetSlipState`.
The shell can also pass an authoritative `transactions` snapshot and shared `quoteMode` in `BetSlipState`. Without overrides, the panel reads history from the supplied service and displays both probability and decimal odds.

- After syncing a lobby or detail selection, call `open("order", outcomeButton)` to start BUY. The same entry supports `open("positions", trigger)` and `open("history", trigger)`.
- `openSell(positionId, trigger?)` opens a specific holding in SELL.
- `onTransaction(receipt: TradeReceipt, trace: DevXRayMetadata)` forwards the raw execution trace and receipt. The shell should apply the wallet by sequence and refresh positions from the service.
- `onOpenChange?(open: boolean)` and `isOpen()` report mobile sheet visibility. Hide or restore floating tools accordingly. Desktop tabs do not emit a sheet-open event.
- `onBrowse?(trigger: HTMLElement)` lets the shell return to the lobby from empty history. The empty message works without the callback.
- `MyPositionsCashOutList` is the positions view. Its `onSell(positionId, trigger)` delegates to the unified ticket so sale confirmation and async submission share one path.

The host can set `--pm-bs-sticky-top`, `--pm-bs-mobile-top` and `--pm-bs-layer`. Provide the actual bottom-nav element with `bottomNav` or `setBottomNav`. Keep the fixed sheet outside transformed or clipping ancestors. Arrow keys move between tabs. On a phone, Tab stays in the visible sheet and Escape returns focus to the opener.

Locale defaults to `zh-CN`. Update the mounted handle with `update({ ...state, locale: "en" })`. A locale-only update retains the ticket draft and current step.

## Verification

```powershell
npx.cmd --offline --yes --package typescript@5.9.3 tsc -p client/polymarket/tsconfig.json --noEmit --noUnusedLocals --noUnusedParameters
node --test client/polymarket/mocks/trade.test.mjs
```

The coordinated run’s scratch harnesses are `verify-trade-ui.mjs` and `verify-betslip-shell.mjs`. The first exercises both trade directions and history against the real synthetic service in Edge at 1440px and 390px. The second loads the Phase 3 shell from a scratch TypeScript build and verifies an actual mobile buy, header wallet update, and history entry. Keyboard clearance is exercised with a simulated visual viewport.
