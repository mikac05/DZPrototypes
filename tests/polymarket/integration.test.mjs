import assert from "node:assert/strict";
import test from "node:test";
import { createMockPolymarketService, DEMO_FIXTURE_EPOCH } from "../../client/polymarket/mocks/index.js";
import { sportsExamples, sportsResult, sportsRows, playerSamples } from "../../client/polymarket/mocks/sports-examples.js";

const legs = ["leg-a","leg-b","leg-c"].map(marketId => ({ marketId, side: "YES" }));

test("all eight synthetic sports examples produce the 21 documented market outcomes", () => {
  assert.equal(sportsExamples.length, 8);
  assert.equal(sportsExamples.flatMap(sportsRows).length, 21);
  for (const example of sportsExamples) {
    for (const row of sportsRows(example)) {
      assert.equal(sportsResult(example, row, Infinity), row.result === "PUSH" ? "HALF" : row.result, row.id);
      const first = playerSamples(example)[0];
      if (first) assert.equal(sportsResult(example, row, Date.parse(first.at)), null);
    }
  }
});

test("scripted entry and exit cannot both execute at a phase boundary", async () => {
  const service = createMockPolymarketService({tickIntervalMs:0});
  try {
    await service.loadDemoFixture({id:"rfq-sell", caseId:"sell-expire-then-fill", confirmReset:true});
    const tick = ms => service.advanceDemoClock({to:new Date(Date.parse(DEMO_FIXTURE_EPOCH)+ms).toISOString(),idempotencyKey:"time-"+ms});
    await tick(20000);
    const request = {action:"BUY",legs,shares:10};
    const opening = service.quoteCombo(request);
    await service.executeCombo({quoteId:opening.quoteId,idempotencyKey:"entry"});
    const exit = {action:"SELL",comboId:service.getCombos()[0].comboId,shares:10};
    await tick(39999);
    assert.equal(service.quoteCombo(exit).executable,false);
    const lastEntry = service.quoteCombo(request);
    assert.equal(lastEntry.price,.18);
    await tick(40000);
    await assert.rejects(service.executeCombo({quoteId:lastEntry.quoteId,idempotencyKey:"late"}),{code:"QUOTE_EXPIRED"});
    assert.equal(service.quoteCombo(request).executable,false);
    assert.equal(service.quoteCombo(exit).price,.22);
  } finally { service.close(); }
});

test("all-void refund returns the 1.84 acquisition cost once including the entry fee",async()=>{
  const service = createMockPolymarketService({tickIntervalMs:0});
  try {
    await service.loadDemoFixture({id:"fx-13-combo-void-leg",caseId:"void",confirmReset:true});
    const quote=service.quoteCombo({action:"BUY",legs,shares:10});
    await service.executeCombo({quoteId:quote.quoteId,idempotencyKey:"entry"});
    for(const {marketId} of legs) for(const status of ["PROPOSED","RESOLVED"]) {
      await service.setMarketLifecycle({marketId,status,resolution:"VOID",idempotencyKey:marketId+"-"+status});
    }
    const claim={comboId:service.getCombos()[0].comboId,idempotencyKey:"refund"};
    const receipt=await service.claimCombo(claim);
    assert.equal(receipt.creditedAmount,1.84);
    assert.deepEqual(await service.claimCombo(claim),receipt);
    assert.equal(service.getWallet().balance,100);
    assert.equal(service.getLedgerReconciliation().conservationDifferenceCents,0);
  } finally { service.close(); }
});
