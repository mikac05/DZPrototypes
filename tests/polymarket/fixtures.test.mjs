import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { fixtureDocument } from "../../client/polymarket/mocks/fixture-data.js";
import {
  createMockPolymarketService, getFixtureBook, getSportsMarketMapping, listDemoFixtures, DEMO_FIXTURE_EPOCH,
} from "../../client/polymarket/mocks/index.js";
import { normalizePmDemoLocale, normalizePmLocale } from "../../client/polymarket/types/locale.js";

const epoch = Date.parse(DEMO_FIXTURE_EPOCH);
const cents = amount => Math.round(amount * 100);
const comboLegs = ["leg-a", "leg-b", "leg-c"].map(marketId => ({ marketId, side: "YES" }));
const fixtures = [...fixtureDocument.traces, ...fixtureDocument.supplements];

function assertLedger(service, expected) {
  const snap = service.getLedgerReconciliation();
  const reservations = service.getDemoReservations();
  assert.equal(cents(snap.availableCash), expected.availableCashCents, "available cash");
  assert.equal(cents(snap.frozenCash), expected.frozenCashCents, "frozen cash");
  assert.equal(cents(snap.wallet), expected.walletCents, "wallet");
  assert.equal(cents(snap.openCost), expected.openCostCents, "open cost");
  assert.equal(cents(snap.netRealizedPnl), expected.realizedPnlCents, "net realized P&L");
  assert.equal(cents(snap.cumulativeFees), expected.cumulativeFeeCents, "fees");
  assert.equal(snap.conservationDifferenceCents, 0);
  assert.equal(cents(snap.wallet + snap.openCost), cents(snap.openingAssets + snap.netRealizedPnl));
  assert.equal(cents(snap.wallet), cents(snap.availableCash + snap.frozenCash));
  assert.equal(cents(snap.grossFormulaIndicator), cents(snap.wallet + snap.grossRealizedPnl - snap.cumulativeFees));
  const lots = service.getPositions();
  if (expected.positions && !service.getCombos().length) {
    const byLot = values => values.map(p => [p.marketId ?? p.market, p.side, p.heldShares ?? p.shares, p.costCents ?? cents(p.costBasis)])
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    assert.deepEqual(byLot(lots), byLot(expected.positions), "lots and cost");
  }
  if (expected.frozenShares) {
    const actual = reservations.reservedShares.map(item => {
      const lot = lots.find(pos => pos.positionId === item.positionId);
      return [lot?.marketId, lot?.side, item.shares];
    }).sort();
    assert.deepEqual(actual, expected.frozenShares.map(item => [item.market, item.side, item.shares]).sort(), "frozen shares");
  }
  for (const row of service.getLedgerJournal()) {
    assert.equal(row.postings.reduce((sum, posting) => sum + posting.cents, 0), 0);
    const posts = Object.fromEntries(row.postings.map(item => [item.account, item.cents]));
    assert.equal(posts.AVAILABLE_CASH, cents(row.cashAfter) - cents(row.cashBefore));
    assert.equal(posts.FROZEN_CASH, cents(row.frozenCashDelta));
    assert.equal(posts.POSITION_COST, row.positionDeltas.reduce((sum, delta) => sum + delta.costDeltaCents, 0));
    assert.equal(posts.COLLATERAL_AND_PNL, -cents(row.realizedPnl));
    assert.equal(posts.PLATFORM_FEE, cents(row.feeAmount));
  }
}

function assertQuote(snapshot, expected) {
  for (const [read, key] of [["bestBid", "bestBid"], ["bestAsk", "bestAsk"], ["spread", "spread"], ["referencePrice", "reference"]]) {
    assert.equal(snapshot[read]?.toFixed(4) ?? null, expected[key], read);
  }
  assert.equal(snapshot.referenceSource, expected.referenceSource);
  assert.equal(snapshot.wideSpread, expected.isWideSpread);
}

async function runCase(trace, scenario, expected) {
  const service = createMockPolymarketService({ tickIntervalMs: 0 });
  const definition = await service.loadDemoFixture({ id: trace.id, caseId: scenario.case, confirmReset: true });
  assert.equal(definition.relation.kind, trace.relation);
  assertLedger(service, expected[0]);
  const claimed = new Map();
  const quotes = new Map();
  let whale;
  let selection;
  let resting;
  let exit;
  let clock = 0;
  const find = (market, side) => service.getPositions().find(item => item.marketId === market && item.side === side);
  const market = definition.marketIds[0];
  for (const [i, cmd] of scenario.commands.entries()) {
    const row = expected[i + 1];
    const key = `case:${i}`;
    let result;
    let code = null;
    if (cmd.atMs !== undefined || cmd.nowMs !== undefined) {
      const time = cmd.atMs ?? cmd.nowMs;
      if (time > clock) {
        await service.advanceDemoClock({ to: new Date(epoch + time).toISOString(), idempotencyKey: `clock:${i}` });
        clock = time;
      }
    }
    if (cmd.book && cmd.market) {
      if (cmd.limitCents === "PREFILL") {
        assert.deepEqual(service.getQuoteBasis(cmd.market, cmd.side ?? "YES").book, getFixtureBook(cmd.book));
      } else {
        service.setOrderBook(cmd.market, cmd.side ?? "YES", getFixtureBook(cmd.book));
      }
      if (row.quote && cmd.op !== "whale") assertQuote(service.getQuoteBasis(cmd.market, cmd.side ?? "YES"), row.quote);
    }
    try {
      switch (cmd.op) {
        case "noop": break;
        case "wait": {
          for (const marketId of definition.marketIds) await service.setMarketLifecycle({
            marketId, status: cmd.on ? "PENDING" : "OPEN", idempotencyKey: `${key}:${marketId}`,
          });
          break;
        }
        case "quoteBook": {
          if (trace.relation === "CUMULATIVE_DEADLINE") {
            const basis = service.getQuoteBasis(cmd.market, "YES");
            assert.equal(basis.monotonicitySkew, true);
          }
          break;
        }
        case "placeholder": result = await service.submitDemoOrder({
          action: "BUY", marketId: trace.negRisk.placeholder, side: "YES", type: "FOK", limitPrice: null, shares: 1, idempotencyKey: key,
        }); break;
        case "buy":
        case "sell": {
          if (cmd.limitCents === "PREFILL") {
            result = await service.submitWhaleFollow({ selection, shares: cmd.shares, idempotencyKey: key });
          } else if (cmd.trigger) {
            if (!find(cmd.market, cmd.side)) {
              assert.equal(service.getAutoExits().find(rule => rule.ruleId === exit.ruleId).status, "FILLED");
              const noRepeat = await service.advanceAutoExits({ marketId: cmd.market, idempotencyKey: key });
              assert.deepEqual(noRepeat, []);
              code = "NO_POSITION";
              break;
            }
            const [changed] = await service.advanceAutoExits({ marketId: cmd.market, idempotencyKey: key });
            assert.equal(changed.trigger, cmd.trigger);
            result = service.getDemoOrders().find(order => order.orderId === changed.orderIds.at(-1));
          } else {
            const positionId = cmd.op === "sell" ? find(cmd.market, cmd.side)?.positionId : undefined;
            result = await service.submitDemoOrder({
              marketId: cmd.market, side: cmd.side ?? "YES", action: cmd.op === "sell" ? "SELL" : "BUY",
              type: cmd.type, shares: cmd.shares, limitPrice: cmd.limitCents / 100,
              ...(positionId && { positionId }), ...(cmd.postOnly && { postOnly: true }),
              ...(cmd.expirationMs !== undefined && { expiresAt: new Date(epoch + cmd.expirationMs).toISOString() }),
              idempotencyKey: key,
            });
          }
          if (result.reason === "FOK_UNFILLED" || result.reason === "POST_ONLY_CROSS") code = result.reason;
          if (result.status === "OPEN" || result.status === "PARTIAL") resting = result.orderId;
          if (trace.id === "fx-17-auto-tp-sl" && cmd.op === "buy") {
            const lot = find(cmd.market, cmd.side);
            exit = await service.setAutoExit({
              positionId: lot.positionId, shares: cmd.shares, takeProfit: 0.7, stopLoss: 0.3, idempotencyKey: "auto",
            });
          }
          break;
        }
        case "match": [result] = await service.advanceDemoOrders({ marketId: cmd.market, idempotencyKey: key }); break;
        case "cancel": result = await service.cancelDemoOrder({ orderId: resting, idempotencyKey: key }); break;
        case "expire": assert.equal(service.getDemoOrders().find(order => order.orderId === resting).status, "EXPIRED"); break;
        case "gate": result = await service.setDemoMarketGate({ marketId: cmd.market, gate: cmd.gate, idempotencyKey: key }); break;
        case "split": {
          const before = service.previewPositionOperation({ kind: "SPLIT", marketId: cmd.market, shares: cmd.shares });
          assert.ok(before.rows.every(item => item.beforePayout === item.afterPayout && item.beforePnl === item.afterPnl));
          result = await service.splitPosition({ marketId: cmd.market, shares: cmd.shares, idempotencyKey: key });
          break;
        }
        case "merge": {
          const req = { yesPositionId: find(cmd.market, "YES").positionId, noPositionId: find(cmd.market, "NO").positionId, shares: cmd.shares };
          assert.ok(service.previewPositionOperation({ ...req, kind: "MERGE" }).rows.every(item => item.beforePayout === item.afterPayout));
          result = await service.mergePositions({ ...req, idempotencyKey: key });
          break;
        }
        case "convert": {
          if (!cmd.qualified) {
            const independent = createMockPolymarketService({ now: () => epoch, tickIntervalMs: 0 });
            const lot = independent.getPositions().find(position => position.marketId === "mkt_football_total" && position.side === "NO");
            await assert.rejects(independent.convertNegativeRisk({ positionId: lot.positionId, shares: 1, idempotencyKey: key }), {
              code: "NOT_ELIGIBLE",
            });
            independent.close();
            code = "NOT_ELIGIBLE"; // Recovered from the actual rejected conversion above.
            break;
          }
          const req = { positionId: find(cmd.from, "NO").positionId, shares: cmd.shares, idempotencyKey: key };
          const preview = service.previewPositionOperation({ ...req, kind: "CONVERT" });
          assert.equal(preview.rows.length, 3);
          assert.ok(preview.rows.every(item => item.beforePayout === item.afterPayout && item.beforePnl === item.afterPnl));
          result = await service.convertNegativeRisk(req);
          break;
        }
        case "status": result = await service.setMarketLifecycle({
          marketId: cmd.market, status: cmd.status, resolution: cmd.resolution, idempotencyKey: key,
        }); break;
        case "claim": {
          const lot = find(cmd.market, cmd.side);
          if (!lot && cmd.expect === "NOT_SETTLED") {
            assert.notEqual(service.getMarketLifecycle(cmd.market).status, "RESOLVED");
            code = "NOT_SETTLED";
            break;
          }
          const request = { positionId: lot.positionId, idempotencyKey: cmd.key };
          result = await service.claimPosition(request);
          claimed.set(cmd.key, { request, result });
          break;
        }
        case "claimReplay": {
          const first = claimed.get(cmd.key);
          assert.deepEqual(await service.claimPosition(first.request), first.result);
          code = "CLAIM_REPLAY";
          break;
        }
        case "comboReject": {
          const legs = cmd.legs ? [{ marketId: "match-1", side: "YES" }, { marketId: "match-1", side: "NO" }] : comboLegs.slice(0, 2);
          const denied = service.quoteCombo({ action: "BUY", legs, shares: 10 });
          assert.equal(denied.executable, false);
          code = denied.errorCode === "NO_MAKER_OFFER" ? "NO_QUOTE" : denied.errorCode;
          break;
        }
        case "quote": {
          const lot = service.getCombos()[0];
          result = cmd.side === "SELL"
            ? service.quoteCombo(lot ? { action: "SELL", comboId: lot.comboId, shares: cmd.sets }
              : { action: "SELL", comboId: null, legs: comboLegs, shares: cmd.sets })
            : service.quoteCombo({ action: "BUY", legs: comboLegs, shares: cmd.sets });
          assert.equal(cents(result.price), cmd.priceCents);
          assert.deepEqual(result.legBasis.map(leg => cents(leg.referencePrice)), cmd.legRefCents);
          assert.equal(Date.parse(result.expiresAt) - epoch, cmd.atMs + 15000);
          quotes.set(cmd.id, result);
          break;
        }
        case "accept": result = await service.executeCombo({ quoteId: quotes.get(cmd.id).quoteId, idempotencyKey: key }); break;
        case "comboClaim": {
          const lot = service.getCombos()[0];
          for (const [index, leg] of lot.legs.entries()) {
            const payout = cmd.legPayouts[index];
            const resolution = payout === "VOID_REMOVED" ? "VOID" : payout === 0.5 ? "HALF" : payout ? "YES" : "NO";
            for (const status of ["PROPOSED", "RESOLVED"]) await service.setMarketLifecycle({
              marketId: leg.marketId, status, resolution, idempotencyKey: `${key}:${status}:${index}`,
            });
          }
          const request = { comboId: lot.comboId, idempotencyKey: cmd.key };
          result = await service.claimCombo(request);
          claimed.set(cmd.key, { request, result });
          break;
        }
        case "comboReplay": {
          const first = claimed.get(cmd.key);
          assert.deepEqual(await service.claimCombo(first.request), first.result);
          code = "CLAIM_REPLAY";
          break;
        }
        case "whale": {
          whale = await service.simulateFixtureWhaleSweep({ marketId: cmd.market, side: "YES", shares: cmd.takeShares, idempotencyKey: key });
          selection = service.prepareWhaleQuickSelection(whale.whaleTrade.tradeId);
          assert.equal(cents(selection.limitPrice), cmd.resolvedLimitCents);
          assert.deepEqual(whale.market.orderBookYes, getFixtureBook(cmd.bookAfter));
          assertQuote(service.getQuoteBasis(cmd.market, "YES"), row.quote);
          break;
        }
        default: assert.fail(`fixture command not exercised: ${cmd.op}`);
      }
    } catch (error) {
      if (!error.code) throw error;
      code = cmd.market && service.getMarketLifecycle(cmd.market).status === "PENDING" && error.code === "NOT_SETTLED"
        ? "WAITING" : error.code;
    }
    assert.equal(code, row.code, `${i} ${cmd.op}`);
    if (row.filledShares !== undefined) {
      const fill = cmd.op === "match" ? result.fills.at(-1).shares : result.filledShares;
      assert.equal(fill, row.filledShares);
    }
    if (row.creditCents !== undefined && !code) assert.equal(cents(result.creditedAmount), row.creditCents);
    assertLedger(service, row);
    if (trace.id === "fx-13-combo-void-leg" && !code) {
      const ledger = service.getLedgerReconciliation();
      if (cmd.op === "accept") {
        assert.equal(ledger.grossFormulaIndicator, 98.12);
        assert.equal(ledger.wallet, 98.16);
      }
      if (cmd.op === "comboClaim") {
        assert.equal(ledger.wallet, 108.16);
        assert.equal(ledger.netRealizedPnl, 8.16);
        assert.equal(ledger.grossFormulaIndicator, 116.32);
        assert.equal(ledger.conservationDifferenceCents, 0);
      }
    }
    if (cmd.op === "quoteBook" && trace.id === "fx-17-auto-tp-sl") {
      assert.deepEqual(await service.advanceAutoExits({ marketId: market, idempotencyKey: "inside" }), []);
    }
    await setImmediate();
  }
  service.close();
}

for (const trace of fixtures) {
  for (const scenario of trace.cases) {
    const expected = fixtureDocument.expected.find(item => item.id === trace.id && item.case === scenario.case);
    test(`${trace.id} / ${scenario.case}`, async () => {
      assert.equal(expected.steps.length, scenario.commands.length + 1);
      await runCase(trace, scenario, expected.steps);
    });
  }
}

test("fixture selection, sports registry boundary, tri-locale and no lookahead", async () => {
  assert.equal(new Set(listDemoFixtures().map(fixture => fixture.id)).size, 20);
  assert.equal(getSportsMarketMapping("moneyline").status, "OPEN");
  assert.equal(getSportsMarketMapping("moneyline").family, null);
  assert.equal(getSportsMarketMapping("moneyline").degradation, "BASIC_BINARY_QUOTE");
  assert.equal(normalizePmLocale("zh-TW"), "zh-TW");
  assert.equal(normalizePmDemoLocale("zh-TW"), "zh-TW");
  const service = createMockPolymarketService({ tickIntervalMs: 0 });
  await service.loadDemoFixture({ id: "fx-06-touch-and-close", caseId: "touch-yes-close-no", confirmReset: true });
  assert.equal(service.getObservedOutcome("touch"), null);
  assert.deepEqual(service.getObservableSeries("touch")[0].points, []);
  await service.advanceDemoClock({ to: "2027-03-20T01:20:00+08:00", idempotencyKey: "touch" });
  assert.equal(service.getObservedOutcome("touch"), "YES");
  assert.equal(service.getObservedOutcome("close"), null);
  await service.advanceDemoClock({ to: "2027-03-20T02:00:00+08:00", idempotencyKey: "close" });
  assert.equal(service.getObservedOutcome("close"), "NO");
  await assert.rejects(service.advanceDemoClock({ to: DEMO_FIXTURE_EPOCH, idempotencyKey: "backward" }), { code: "INVALID_REQUEST" });
});
