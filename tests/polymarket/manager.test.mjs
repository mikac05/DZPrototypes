import assert from "node:assert/strict";
import test from "node:test";
import { MockPolymarketService } from "../../client/polymarket/mocks/service.js";

test("manager pause invalidates pending trades, survives replay and keeps a versioned audit trail", async () => {
  const service = new MockPolymarketService({tickIntervalMs:0});
  const marketId = "mkt_football_total";
  const order = {action:"BUY", marketId, side:"YES", input:{kind:"AMOUNT",value:17}};
  const quote = service.quoteTrade(order);
  assert.equal(quote.executable,true);
  const wallet = service.getWallet();
  const positions = service.getPositions().map(p=>p.positionId);
  const pause = {marketId, version:1, status:"PAUSED", reason:"Review source", idempotencyKey:"pause"};
  const receipt = await service.moderateMarket(pause);
  assert.deepEqual(await service.moderateMarket(pause),receipt);
  assert.equal(service.getManagerHistory().length,1);
  assert.equal(service.quoteTrade(order).executable,false);
  await assert.rejects(service.executeTrade({quoteId:quote.quoteId,idempotencyKey:"stale"}),{code:"EVENT_CLOSED"});
  await assert.rejects(service.moderateMarket({...pause,idempotencyKey:"concurrent"}),{code:"INVALID_REQUEST"});
  assert.deepEqual(service.getPositions().map(p=>p.positionId),positions);
  assert.deepEqual(service.getWallet(),wallet);
  await service.moderateMarket({...pause,version:2,status:"OPEN",reason:"Verified",idempotencyKey:"resume"});
  await assert.rejects(service.executeTrade({quoteId:quote.quoteId,idempotencyKey:"old"}),{code:"STALE_QUOTE"});
  assert.equal(service.quoteTrade(order).executable,true);
  assert.deepEqual(service.getManagerHistory().map(h=>[h.previous,h.status,h.version]),[["PAUSED","OPEN",3],["OPEN","PAUSED",2]]);
  assert.equal(service.getLedgerReconciliation().conservationDifferenceCents,0);
  service.close();
});

test("manager cannot invent results, pause without reason or affect sibling markets", async () => {
  const service = new MockPolymarketService({tickIntervalMs:0});
  const pause = {marketId:"mkt_cut_25bps",status:"PAUSED",version:1,reason:"Review",idempotencyKey:"check"};
  await assert.rejects(service.moderateMarket({...pause,reason:"  "}),{code:"INVALID_REQUEST"});
  await assert.rejects(service.moderateMarket({...pause,status:"RESOLVED",resolution:"YES"}),{code:"INVALID_REQUEST"});
  await service.moderateMarket(pause);
  assert.equal(service.getMarketLifecycle("mkt_no_change").status,"OPEN");
  assert.equal(service.getManagerHistory().length,1);
  service.close();
});
