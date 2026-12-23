import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  order,
  audit,
  advance,
  catalog,
  settle,
  available,
  publish,
  marketGate, setDisplay, setHold, updateSource, retryPayout, closeAt, runSchedules, localInstant, scheduleDisplay,
  memberLeg, positionSummary, marketAccounting, cancelOrders, chargedOpen, free, setSuspended, quarantined, addRevision, syncCatalog,
  U,
} from "../../client/polymarket/pm5-book.js";
import { applyVoid, voidPlan, applyD2, recover, d2Members, retroTrace, orderCheck, enforceLimits, DEFAULT_LIMITS } from "../../client/polymarket/pm5-rules.js";
const withOps = (s) => {
  s.ops = { markets: Object.fromEntries(s.ms.map((m) => [m.id, { mode: "normal", version: 1 }])), cfg: { feeModel: "curve", feeK: 0.04, feeR: 0.02, limits: { ...DEFAULT_LIMITS }, marketLimits: {} } };
  return s;
};
const mine = (s, u) => s.ledger.filter((e) => e.u === u).reverse().map((e) => [e.type, e.why, e.delta, e.after]);
test("partial fill, taker fee and retained maker, both sides held", () => {
  const s = initial(),
    m = s.ms[2];
  order(s, 2, 0, 0, false, 60, 70);
  const a = order(s, 2, 1, 1, false, 42, 100);
  assert.deepEqual(a, { q: 70, fees: 672000, left: 30, cost: 28 * U, charge: 42974400, refund: 1702400 });
  assert.equal(available(s, 1), 958728000);
  order(s, 2, 0, 0, false, 58, 30);
  order(s, 2, 1, 1, true, 45, 10);
  order(s, 2, 0, 1, false, 50, 10);
  // YES and NO stay as two holdings; the pot only shrinks at payout (R1223.21).
  assert.deepEqual(m.pos[0], [100, 10]);
  assert(audit(s));
  assert.equal(m.pot, 100 * U);
});
test("no self fill, no synthetic liquidity, bad fields fail closed", () => {
  const s = initial();
  for (const i of [4, 5, 6]) assert.throws(() => publish(s, i, true));
  order(s, 2, 0, 0, false, 60, 10);
  assert.equal(order(s, 2, 0, 1, false, 40, 10, true).q, 0);
  assert.equal(order(s, 2, 1, 1, false, 39, 10, true).q, 0);
  assert.equal(s.fees, 0);
});
test("cutoff, missing result, conflict and repeated payout", () => {
  const s = initial(),
    m = s.ms[0];
  order(s, 0, 0, 0, false, 60, 100);
  advance(s, Date.parse(catalog[0].endDate));
  assert.equal(s.ms[1].orders.length, 0);
  assert.throws(() => order(s, 0, 0, 0, true, 60, 100));
  assert(!settle(s, m, null));
  assert(settle(s, m, catalog[0].result));
  assert(!settle(s, m, catalog[0].result));
  assert.throws(() => settle(s, m, "0-1"));
  assert.equal(s.cash[0], 1039040000);
  assert(audit(s));
});
test("first release has no pool funding or tenant order", () => {
  const s = initial();
  assert.throws(() => publish(s,3,true,10));
  assert.throws(() => order(s,0,3,0,false,60,1));
  assert.equal(s.ms[3].pot,0);
  assert.ok(audit(s));
});

test("S01 settlement follows immutable option mapping, reject changed meaning", () => {
  const s = initial(), m = s.ms[2], c = catalog[2];
  order(s,2,0,0,false,60,10);
  order(s,2,1,1,false,40,10);
  advance(s,Date.parse(c.endDate));
  const original=c.options;
  try {
    c.options=structuredClone(original).reverse();
    c.options[0].outcome="changed";
    assert.throws(()=>settle(s,m,original[0].id));
    c.options[0].outcome=original[1].outcome;
    settle(s,m,original[0].id);
    assert.deepEqual(m.paid.amounts,[10*U,0,0,0]);
    assert(audit(s));
    for(let u=0;u<4;u++)assert.equal(s.ledger.filter(e=>e.u===u).reduce((v,e)=>v+e.delta,1000*U),s.cash[u]);
  } finally { c.options=original; }
});
test("D1 unlisted with holders: orders refunded, no buys or sells, relisting restores trading",()=>{
  const s=initial(), m=s.ms[0];
  order(s,0,0,0,false,60,10);
  order(s,0,1,0,false,50,20);
  order(s,0,0,0,true,70,4);
  const held=structuredClone(m.pos), charged=chargedOpen(s,1), cash=s.cash[1];
  setDisplay(s,m,false);
  assert.equal(marketGate(s,m).code,"held");
  assert.equal(m.orders.length,0);
  assert.equal(s.cash[1],cash+charged);
  assert.equal(free(m,0,0),10);
  const before=JSON.stringify(s);
  for(const d of [0,1]) for(const sell of [false,true]) for(const u of [0,1])
    assert.throws(()=>order(s,0,u,d,sell,50,1),/invalid/);
  assert.equal(JSON.stringify(s),before);
  assert.deepEqual(m.pos,held);assert.equal(m.pot,10*U);
  setDisplay(s,m,true);
  assert.equal(marketGate(s,m).code,"open");
  assert.equal(m.orders.length,0);
  assert.equal(order(s,0,0,0,true,70,4).left,4);
  assert(audit(s));
});
test("D1 without holders the question is taken down",()=>{
  const s=initial(), m=s.ms[0];
  setDisplay(s,m,false);
  assert.equal(marketGate(s,m).code,"off");
  assert.equal(m.orders.length,0);assert(audit(s));
});
test("D1 held shares pay out on a result and on a void",()=>{
  for(const voided of [false,true]){
    const s=initial(), m=s.ms[0];
    order(s,0,0,0,false,60,10);
    setDisplay(s,m,false);
    const cash=s.cash[0];
    advance(s,m.source.officialEnd);
    if(voided) applyVoid(s,m,voidPlan(s,m)); else settle(s,m,"0-0");
    assert.equal(marketGate(s,m).code,"settled");
    const paid=s.ledger.filter(e=>e.u===0&&e.type==="派付").reduce((a,e)=>a+e.delta,0);
    assert.equal(paid,voided?5*U:10*U);
    assert.ok(s.cash[0]>=cash+paid);
    assert.equal(m.pot,0);assert(audit(s));
  }
});

test("L01 schedule uses tenant time, rejects early execution, duplicates and stale work",()=>{
  const s=initial(), m=s.ms[3], at=localInstant("2027-01-01T20:30",s.zone);
  assert.equal(at,s.now+30*60000);
  assert.equal(localInstant("2027-01-01T07:30","America/New_York"),at);
  assert.throws(()=>localInstant("2027-03-14T02:30","America/New_York"));
  assert.throws(()=>localInstant("2027-11-07T01:30","America/New_York"));
  assert.throws(()=>scheduleDisplay(s,[3],Date.parse(catalog[3].endDate)));
  const sc=scheduleDisplay(s,[3],at);
  assert.throws(()=>scheduleDisplay(s,[3],at));
  assert.equal(runSchedules(s).length,0);
  assert.equal(m.on,false);
  advance(s,at);
  assert.equal(sc.status,"executed");
  assert.equal(m.on,true);
  assert.equal(marketGate(s,m).code,"preopen");
  assert.throws(()=>order(s,3,0,0,false,50,1));
  advance(s,marketGate(s,m).start);
  assert.equal(marketGate(s,m).code,"open");
  assert.equal(runSchedules(s).length,0);
  const b=initial();
  scheduleDisplay(b,[3],at).status="cancelled";
  advance(b,at);
  assert.equal(b.ms[3].on,false);
});
test("L02 source flags cannot enable trade or authorize a winner",()=>{
  for(const key of ["enabled","closed","start"]){
    const s=initial(),m=s.ms[0];
    updateSource(s,m,{[key]:null},2);
    assert.throws(()=>order(s,0,1,0,false,60,5));
    assert.equal(m.orders.length,0);
  }
  const s=initial(),m=s.ms[0];
  updateSource(s,m,{closed:true,ongoing:true,featured:true},3);
  assert.equal(marketGate(s,m).code,"paused");
  assert.equal(m.paid,null);
  assert.equal(updateSource(s,m,{closed:false},2),false);
  assert.throws(()=>setHold(s,m,false));
  updateSource(s,m,{closed:false,ongoing:false},4);
  assert.equal(marketGate(s,m).code,"paused");
  setHold(s,m,false);
  assert.equal(marketGate(s,m).code,"open");
  assert.equal(m.orders.length,0);
});
test("T04 hold > visibility, lifting a halt never reopens an unlisted question",()=>{
  const s=initial(),m=s.ms[0];
  order(s,0,0,0,false,60,10);
  setHold(s,m,true);
  setDisplay(s,m,false);
  assert.equal(marketGate(s,m).code,"paused");
  assert.equal(marketGate(s,m).listed,false);
  setHold(s,m,false);
  assert.equal(marketGate(s,m).code,"held");
  assert.equal(m.orders.length,0);
  assert.throws(()=>order(s,0,0,0,true,55,4),/invalid/);
  assert.throws(()=>order(s,0,1,0,false,55,8),/invalid/);
  assert.equal(m.pot,10*U);
  advance(s,closeAt(s,m));
  assert.throws(()=>setDisplay(s,m,true));
  settle(s,m,"0-0");
  assert.deepEqual(m.paid.amounts,[10*U,0,0,0]);
  assert(audit(s));
});
test("hold blocks selling even when both sides are held",()=>{
  const s=initial(),m=s.ms[2];
  for(const d of [0,1]){order(s,2,0,d,false,50,2);order(s,2,1,1-d,false,50,2)}
  setHold(s,m,true);
  assert.throws(()=>order(s,2,0,0,true,50,1));
  assert.equal(m.pot,4*U);
  assert(audit(s));
});
test("S02 pay only on confirmation, no replay or duplicate credits",()=>{
  const s=initial(),m=s.ms[0];
  for(const u of [0,1]) order(s,0,u,0,false,60,5);
  advance(s,closeAt(s,m));
  const before=[...s.cash];
  assert(settle(s,m,'0-0',{0:'unknown',1:'failed'}));
  assert.deepEqual(s.cash,before);
  assert.equal(m.pot,10*U);
  assert(audit(s));
  assert.equal(retryPayout(s,m,0,'unknown'),false);
  assert.equal(retryPayout(s,m,0,'retry'),false);
  assert.equal(retryPayout(s,m,0,'confirmed'),true);
  assert.equal(retryPayout(s,m,0,'confirmed'),false);
  assert.equal(retryPayout(s,m,1,'retry'),true);
  assert.equal(retryPayout(s,m,1,'retry'),false);
  assert.equal(m.pot,0);
  assert.equal(s.ledger.filter(e=>e.type==="派付").length,2);
  assert(audit(s));
});

test("V04 one resting order, three fills, six sides, one cancelled share",()=>{
  const s=initial(),m=s.ms[2];
  order(s,2,0,0,false,60,10);
  const original=m.orders[0].n;
  for(const q of [3,4,2])order(s,2,1,1,false,40,q);
  assert.equal(m.orders[0].q,1);
  assert.equal(m.fills.length,3);
  assert.equal(new Set(m.fills.map(f=>f.ref)).size,3);
  assert.equal(m.fills.flatMap(f=>[memberLeg(f,0),memberLeg(f,1)]).length,6);
  assert(m.fills.every(f=>memberLeg(f,0).seq===original));
  assert.equal(positionSummary(m,0).S[0].q,9);
  setDisplay(s,m,false);
  assert.equal(m.orders.length,0);
  assert.equal(m.pot,9*U);
  assert.equal(available(s,0),s.cash[0]);
  assert(audit(s));
});
test("V06 opening, resale and current owners reconcile with fees for either winner",()=>{
  for(const side of [0,1]){
    const s=initial(),m=s.ms[0];
    order(s,0,1,0,false,60,100,true);
    order(s,0,0,0,false,75,40);
    order(s,0,1,0,true,75,40,true);
    assert.equal(positionSummary(m,1).resale,5316000);
    assert.equal(positionSummary(m,1).netSales,29700000);
    assert.equal(m.pot,100*U);
    advance(s,closeAt(s,m));
    settle(s,m,"0-"+side);
    const a=marketAccounting(m);
    assert.deepEqual([a.opening,a.payouts,a.buyFees,a.sellFees,a.netFees,a.difference],
      [100*U,100*U,960000,300000,1260000,0]);
    const pnl=[0,1,2].map(u=>{const r=positionSummary(m,u);return r.realized+r.settle});
    assert.deepEqual(pnl,side?[-30*U,-31260000,60*U]:[10*U,28740000,-40*U]);
    assert.equal(pnl.reduce((a,b)=>a+b,0)+s.fees,0);
    assert(audit(s));
    s.ledger[0].delta++;
    assert(!audit(s));
  }
});
test("V05 unsettled receivable is neither a loss nor cash",()=>{
  const s=initial(),m=s.ms[0];
  order(s,0,1,0,false,60,100,true);
  advance(s,m.source.officialEnd);
  settle(s,m,"0-0",{1:"unknown"});
  const r=positionSummary(m,1);
  assert.equal(r.receivable,100*U);
  assert.equal(r.settlement,null);
  assert.equal(r.settle,0);
  assert.equal(s.cash[1],939040000);
  assert.equal(marketAccounting(m).awaiting,100*U);
  const ref=m.paid.refs[1];
  assert(retryPayout(s,m,1,"not_credited"));
  assert.equal(s.cash[1],939040000);
  assert.equal(m.paid.states[1],"failed");
  assert(retryPayout(s,m,1,"retry"));
  assert.equal(s.ledger[0].ref,ref);
  assert(!retryPayout(s,m,1,"retry"));
  assert.equal(positionSummary(m,1).settlement,39040000);
  assert(audit(s));
});
test("V02 independent clocks, optional flags, no earlier payout or late resurrection",()=>{
  const s=initial(),m=s.ms[2];
  updateSource(s,m,{featured:null,ongoing:null},2);
  assert.equal(marketGate(s,m).code,"open");
  advance(s,closeAt(s,m));
  assert.equal(marketGate(s,m).code,"pending");
  assert.throws(()=>settle(s,m,catalog[2].result));
  assert.equal(updateSource(s,m,{tradeClose:m.source.officialEnd},3),false);
  advance(s,m.source.officialEnd);
  assert(settle(s,m,catalog[2].result));
  const b=initial(),n=b.ms[0];
  updateSource(b,n,{allowInPlay:false,ongoing:null},2);
  assert.equal(marketGate(b,n).code,"paused");
  assert.equal(n.orders.length,0);
});

test("V10 the wallet ledger shows the charge and both refunds, and always equals the balance",()=>{
  const s=initial(),m=s.ms[2];
  s.cash[0]=100*U;s.cash[3]+=900*U; // same total
  order(s,2,1,1,false,45,4);
  const r=order(s,2,0,0,false,60,10);
  assert.deepEqual([r.charge,r.cost+r.fees,r.refund],[6100000,2239600,260400]);
  assert.equal(chargedOpen(s,0),3600000);
  assert.equal(cancelOrders(s,m,o=>o.u===0,"user").length,1);
  assert.deepEqual(mine(s,0),[
    ["下單",undefined,-6100000,93900000],
    ["退款","fill",260400,94160400],
    ["退款","user",3600000,97760400],
  ]);
  assert.equal(new Set(s.ledger.filter(e=>e.u===0).map(e=>e.ref)).size,1); // one order number finds all three
  assert.equal(s.cash[0],97760400);
  assert.deepEqual(m.canceled.map(o=>[o.why,o.q,o.qty0,o.refund]),[["user",6,10,3600000]]);
  assert.equal(cancelOrders(s,m,o=>o.u===0,"user").length,0);
});
test("R1222.9 IOC and quick buys charge first, a budget caps the charge",()=>{
  const s=initial(),before=s.cash[1];
  const none=order(s,2,1,0,false,50,10,true);
  assert.equal(none.q,0);assert.equal(s.cash[1],before);
  assert.deepEqual(mine(s,1).map(e=>e.slice(0,2)),[["下單",undefined],["退款","ioc"]]);
  const quick=order(s,0,1,0,false,60,120,true,75*U);
  assert.equal(quick.q,100);assert.equal(quick.charge,73200000);
  assert.equal(before-s.cash[1],quick.cost+quick.fees);
  const tight=order(s,1,1,0,false,68,10,true,7*U);
  assert.equal(tight.charge,Math.min(7*U,6900000));
  s.cash[1]=5*U;
  assert.throws(()=>order(s,0,1,0,false,60,10),/balance/);
  assert(s.ms[2].canceled.some(o=>o.why==="ioc"&&o.q===10));
});
test("every cancellation refunds once and keeps its reason",()=>{
  const cases={
    halt:s=>setHold(s,s.ms[0],true), hidden:s=>setDisplay(s,s.ms[0],false), suspended:s=>setSuspended(s,1,true),
    limit:s=>enforceLimits(s,{...DEFAULT_LIMITS,maxOrderShares:1}), closed:s=>advance(s,closeAt(s,s.ms[0])),
    source:s=>updateSource(s,s.ms[0],{fresh:false},2),
    expired:s=>{s.ms[0].orders.forEach(o=>o.exp=s.now+1000);advance(s,s.now+2000)},
  };
  for(const [why,run] of Object.entries(cases)){
    const s=withOps(initial());
    order(s,0,1,0,false,50,20);
    assert.equal(s.cash[1],990*U);
    run(s);
    assert.equal(s.cash[1],1000*U,why);
    const row=s.ms[0].canceled.find(o=>o.u===1);
    assert.deepEqual([row.why,row.q,row.refund],[why,20,10*U]);
    assert(audit(s),why);
  }
});
test("the share cap covers sells, resting or not",()=>{
  const s=withOps(initial()),m=s.ms[0];
  order(s,0,1,0,false,60,10);
  s.ops.cfg.limits.maxOrderShares=2;
  assert.equal(orderCheck(s,m,1,0,true,70,4,false).code,"ORDER_LIMIT");
  assert.equal(orderCheck(s,m,1,0,true,70,4,true).code,"ORDER_LIMIT");
  assert.equal(orderCheck(s,m,1,0,true,70,2,true),null);
  order(s,0,1,0,true,70,4);
  assert.equal(enforceLimits(s,s.ops.cfg.limits).filter(x=>x.u===1).length,1);
  assert.equal(m.pos[1][0],10);
});
test("08A an official void waits for the official time",()=>{
  const s=withOps(initial()),m=s.ms[2];
  order(s,2,0,0,false,60,10);order(s,2,1,1,false,40,10);
  advance(s,closeAt(s,m));
  assert.throws(()=>applyVoid(s,m,voidPlan(s,m)),/官方開獎時刻/);
  assert.equal(m.paid,null);
  advance(s,m.source.officialEnd);
  applyVoid(s,m,voidPlan(s,m));
  assert.deepEqual(s.ledger.filter(e=>e.type==="派付").map(e=>[e.why,e.delta]),[["void",5*U],["void",5*U]]);
  assert(audit(s));
});
test("V13 invalid fills: no payout until every member is decided, then holdings pay as usual",()=>{
  const s=withOps(initial()),m=s.ms[0],x=s.ops.markets[0];
  order(s,0,0,0,false,60,10);
  s.now+=1000;
  const from=s.now;
  order(s,0,0,0,true,59,4);order(s,0,1,0,false,59,4);
  const tr=retroTrace(m,from);
  x.mode="retro_close";
  x.retroCloseInfo={newClose:from,suspectFills:tr.fills,links:tr.links,status:"adjusted"};
  const info=x.retroCloseInfo;
  assert.deepEqual(d2Members(m,info),[0,1]);
  advance(s,m.source.officialEnd);
  assert.throws(()=>settle(s,m,catalog[0].result),/conflict/);
  const item=(u,amount)=>({u,amount,note:"依原約核定"});
  assert.throws(()=>applyD2(s,m,info,[item(0,-U)],500*U),/每位/);
  assert.throws(()=>applyD2(s,m,info,[item(0,-U),{u:1,amount:U,note:" "}],500*U),/說明/);
  assert.throws(()=>applyD2(s,m,info,[item(0,-U),item(1,600*U)],500*U),/預備款不足/);
  const pot=m.pot,pos=structuredClone(m.pos),fills=m.fills.length,cash=[...s.cash];
  assert.equal(applyD2(s,m,info,[item(0,-28*U/10),item(1,28*U/10)],500*U),500*U-28*U/10);
  assert.deepEqual([m.pot,m.pos,m.fills.length,s.cash[0]],[pot,pos,fills,cash[0]]); // nobody is debited, nothing is rolled back
  assert.equal(s.cash[1],cash[1]+28*U/10);
  assert.throws(()=>applyD2(s,m,info,[item(0,0),item(1,0)],500*U));
  x.mode="normal";
  assert(!quarantined(s,m));
  assert(settle(s,m,catalog[0].result));
  assert.deepEqual(m.paid.amounts,[6*U,4*U,0,0]);
  assert(audit(s));
  recover(s,m,0,U,s.cash[0],{basis:"case note"},true);
  assert.throws(()=>recover(s,m,0,2*U,s.cash[0],{basis:"case note"},true),/待追回/);
  assert(audit(s));
});
test("2.3 a changed question: the original settles on confirmation, the new version trades apart",()=>{
  const s=withOps(initial()),m=s.ms[0],x=s.ops.markets[0],size=catalog.length;
  order(s,0,1,0,false,60,10);
  setHold(s,m,true);
  x.ruleChange={status:"review"};
  const id=addRevision(s,m,{zh:"新版題目？",en:"Revised?"});
  s.ops.markets[id]={mode:"normal",version:2};
  assert.equal(catalog.length,size+1);
  publish(s,id,true);
  assert.equal(order(s,id,1,0,false,60,5).q,0);
  assert.equal(m.pos[1][0],10);assert.equal(s.ms[id].pot,0);
  advance(s,m.source.officialEnd);
  assert.throws(()=>settle(s,m,catalog[0].result),/conflict/);
  x.ruleChange.status="confirmed";
  assert(settle(s,m,catalog[0].result));
  assert(settle(s,s.ms[id],catalog[id].result));
  assert(audit(s));
  const other=initial();
  syncCatalog(other);
  assert.equal(catalog.length,size);assert.equal(other.ms.length,size);
  syncCatalog(s);
  assert.equal(catalog[id].title,"新版題目？");
  syncCatalog(null);
});
test("L01 a schedule with no usable open time is skipped with the reason",()=>{
  const s=initial();
  updateSource(s,s.ms[3],{start:null},2);
  const sc=scheduleDisplay(s,[3],s.now+60000);
  advance(s,s.now+60000);
  assert.equal(sc.status,"skipped");
  assert.equal(sc.results[0].reason,"交易時間待確認");
  assert.equal(s.ms[3].on,false);
});
test("13.11 a scheduled market keeps the fee it was published with",()=>{
  const s=initial("A"),m=s.ms[3];
  s.ops={...s.ops,cfg:{feeModel:"fixed",feeK:.04,feeR:.03}};
  scheduleDisplay(s,[3],s.now+60000);
  s.ops.cfg.feeR=.05;
  advance(s,s.now+60000);
  assert.equal(m.on,true);
  assert.deepEqual(m.terms,{model:"fixed",k:.04,r:.03});
});
