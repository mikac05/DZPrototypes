import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fixtureDocument } from "../../client/polymarket/mocks/fixture-data.js";
import { SCENE_FIXTURES } from "../../client/polymarket/components/scenes/index.js";

const { chromium } = createRequire(import.meta.url)(process.env.PM_PLAYWRIGHT ?? "playwright");
const origin = process.env.PM_BASE ?? "http://127.0.0.1:8795/DZPrototypes";
const dir = process.env.PM_EVIDENCE;
if (!dir) throw Error("Set PM_EVIDENCE to the local evidence directory");
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.PM_CHROMIUM && { executablePath: process.env.PM_CHROMIUM }) });
const variants = [[1440, "zh-TW"], [390, "en"], [390, "zh-TW"], [1440, "en"], [1176, "zh-CN"], [1189, "en"]];
const selected = variants.filter(([width,lang]) => !process.env.PM_VARIANT || process.env.PM_VARIANT.split(",").includes(width+"-"+lang));
const failed = [];
try { await Promise.all(selected.map(async ([width, lang]) => {
  const key = width+"-"+lang;
  const ctx = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const checks = [], errors = [];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("response",r=>{ if(r.status()>=400) errors.push(r.status()+" "+r.url()); });
  let frame;
  const loc = selector => frame.locator(selector);
  const control = name => loc('[data-focus-key="'+name+'"]');
  const click = async name => { await control(name).click(); await paint(); };
  const paint = () => frame.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const confirm = async () => { await loc("dialog:modal button").last().click(); await paint(); };
  const state = () => frame.evaluate(async () => {
    const {browserDemoService}=await import("./browser-ledger.js");
    const s=await browserDemoService(), rec=s.getLedgerReconciliation();
    if(rec.conservationDifferenceCents || Math.round((rec.availableCash + rec.frozenCash - rec.wallet)*100)) throw Error("Unbalanced ledger");
    const entries=s.getLedgerJournal();
    if(entries.some(e=>e.postings.reduce((n,p)=>n+p.cents,0)!==0)) throw Error("Unbalanced posting");
    return { fixture:s.getActiveDemoFixture()?.caseId, rec, orders:s.getDemoOrders().map(o=>({id:o.orderId,status:o.status,filled:o.filledShares,reason:o.reason})),
      shares:s.getPositions().map(p=>[p.marketId,p.heldShares,p.costBasis]), reserved:s.getDemoReservations(), fees:entries.map(e=>e.feeAmount), journal:entries.length,
      combos:s.getCombos().map(c=>({id:c.comboId,claim:c.claimableAmount})), exits:s.getAutoExits?.() };
  });
  async function mount(scene) {
    await page.goto(origin+"/client/polymarket/index.html?from=in&host=source-themes&lang="+lang+"#/scene/"+scene);
    await page.frameLocator("#pm-viewport").locator(".pms-grid").waitFor();
    frame=page.frames().find(f=>f.url().includes("view.html"));
    assert.equal(await loc("html").getAttribute("lang"),lang==="zh-TW"?"zh-Hant-TW":lang);
    assert.equal(await loc(".pms-title h1").innerText(),lang==="en"?"Prediction market scenes":lang==="zh-TW"?"預測市場玩法場景":"预测市场玩法场景");
  }
  async function load(scene,caseId) {
    if(!page.url().endsWith("/scene/"+scene)) await click("scene-"+scene);
    const [id,c]=SCENE_FIXTURES[scene].find(([,v])=>v===caseId);
    await control("case").selectOption(id+"|"+c);
    await click("case.load"); await confirm();
    await frame.waitForFunction(c=>JSON.parse(localStorage.getItem("ngss3.pm.ledger.v3")).fixture?.caseId===c,c);
    await paint();
    return id+"/"+c;
  }
  async function order(type,qty,price,postOnly=false) {
    await loc(".pms-ticket-form").getByRole("button",{name:type,exact:true}).click(); await paint();
    await control("ticket.shares").fill(String(qty)); await control("ticket.limit").fill(String(price));
    if(postOnly) await control("ticket.postOnly").check();
    await click("ticket.review"); await click("ticket.submit"); await control("ticket.result").waitFor(); await paint();
    return state();
  }
  async function report(name,fn) {try{const result=await fn();checks.push({name,result});}catch(e){failed.push(key+" "+name);checks.push({name,error:String(e.message).slice(0,650)});console.error(key,name,String(e.message).slice(0,240));}}
  try {
    await report("root-scene-link",async()=>{
      await page.goto(origin+"/index.html?lang="+lang);
      const link=page.locator("#pm-index-card [data-pm-scenes]");
      await page.waitForFunction(lang=>new URL(document.querySelector("#pm-index-card [data-pm-scenes]").href).searchParams.get("lang")===lang,lang);
      await link.click();const doc=page.frameLocator("#pm-viewport");
      await doc.locator(".pms-grid").waitFor();
      const title=await doc.locator(".pms-title h1").innerText();
      assert.equal(title,lang==="en"?"Prediction market scenes":lang==="zh-TW"?"預測市場玩法場景":"预测市场玩法场景");
      return {title,docLang:await doc.locator("html").getAttribute("lang")};
    });
    await report("native-host",async()=>{
      await page.goto(origin+"/client/source-themes/index.html?theme=IN&lang="+lang);
      const tile=page.locator("[data-pm-prediction]");await tile.waitFor();
      await page.locator("[data-pm-balance]").waitFor();
      const sizes=await tile.evaluate(el=>{const cards=[...el.parentElement.querySelectorAll(".game")].map(c=>c.getBoundingClientRect());const g=cards[0];return {cols:cards.filter(c=>Math.abs(c.y-g.y)<1).length,width:g.width,height:g.height, equal:cards.every(c=>Math.abs(c.width-g.width)<1&&Math.abs(c.height-g.height)<1),overflow:document.documentElement.scrollWidth-innerWidth};});
      if(width===390) {
        const clearance=await tile.evaluate(el=>{
          const dock=document.querySelector(".bottom-nav"), center=dock.querySelector(".center");
          const hit=center.getBoundingClientRect();
          return {tileBottom:el.getBoundingClientRect().bottom,footerTop:dock.getBoundingClientRect().top,raisedTop:Math.min(hit.top,...[...center.children].map(c=>c.getBoundingClientRect().top))};
        });
        assert.ok(clearance.raisedTop>clearance.tileBottom);sizes.clearance=clearance;
      }
      await page.screenshot({path:join(dir,"host-"+key+".png")});assert.equal(sizes.cols,width===390?4:7);assert.equal(sizes.equal,true);assert.equal(sizes.overflow,0);
      await tile.click();await page.frameLocator("#pm-viewport").locator("#pm-wallet:not([disabled])").waitFor();return sizes;
    });
    await report("primary-host-legacy",async()=>{
      const host=origin+"/client/polymarket/ngss3.html?lang="+lang;
      await page.goto(host);await page.locator("#ng-wallet:not([disabled])").waitFor();
      assert.equal(await page.locator("html").getAttribute("lang"),lang==="zh-TW"?"zh-Hant-TW":lang);
      const tile=page.locator('[data-game=prediction]');
      const columns=await tile.evaluate(el=>[...el.parentElement.children].filter(c=>Math.abs(c.getBoundingClientRect().top-el.getBoundingClientRect().top)<1).length);
      assert.equal(columns,width===390?4:7);
      const hostWidths=[];
      if(width===1440)for(const target of [1176,1189]){
        await page.setViewportSize({width:251+target,height:900});
        hostWidths.push(await page.locator(".ng-main").evaluate(el=>el.getBoundingClientRect().width));
      }
      if(width===1440)assert.deepEqual(hostWidths,[1176,1189]);
      const box=await tile.boundingBox();const neighbor=await page.locator(".ng-card").nth(1).boundingBox();
      assert.ok(Math.abs(box.width-neighbor.width)<1 && Math.abs(box.height-neighbor.height)<1);
      await page.screenshot({path:join(dir,"primary-"+key+".png")});
      await tile.click();await page.frameLocator("#pm-viewport").locator("#pm-wallet:not([disabled])").waitFor();
      frame=page.frames().find(f=>f.url().includes("view.html"));const before=await state();
      if(width===390)assert.equal(await loc(".pm-bs-launcher").isVisible(),false);
      await loc("a[href*='event=football-final-over-two-goals']").first().click();await paint();
      const pick=loc('.pm-detail-quote[data-market-id="mkt_football_total"][data-side="YES"]').first();
      await pick.click();const amount=loc(".pm-bs-amount input");await amount.fill("17");
      await paint();
      const displayed=await loc(".pm-bs-quote [data-field=shares]").innerText();
      assert.match(displayed,/^26[.,]87$/);
      const sheetBounds=await loc(".pm-bs-sheet").evaluate(el=>({sheet:el.getBoundingClientRect().bottom,nav:document.querySelector("#pm-bottom-nav").getBoundingClientRect().top}));
      if(width===390)assert.ok(Math.abs(sheetBounds.nav-sheetBounds.sheet)<1,JSON.stringify(sheetBounds));
      if(width===390){await page.keyboard.press("Escape");assert.ok(await pick.evaluate(e=>e===document.activeElement));await pick.click();}
      await loc("#pm-language select").selectOption(lang==="en"?"zh-TW":"en");assert.equal(await amount.inputValue(),"17");await loc("#pm-language select").selectOption(lang);
      await loc("[data-review]:visible").click();assert.ok(await loc(".pm-bs-review-title").evaluate(e=>e===document.activeElement));
      await loc("[data-cancel]:visible").click();assert.ok(await loc("[data-review]:visible").evaluate(e=>e===document.activeElement));
      await loc("[data-review]:visible").click();await loc("[data-confirm]:visible").click();await loc(".pm-bs-success:visible").waitFor();
      assert.ok(await loc(".pm-bs-success h4").evaluate(e=>e===document.activeElement));
      const bought=await state();assert.equal(bought.rec.wallet,before.rec.wallet-17);assert.equal(bought.rec.openAcquisitionFees,.34);
      async function positions(){if(width===390)await page.keyboard.press("Escape");await loc("#pm-wallet").click();}
      await positions();
      assert.ok(await loc(".pm-bs-positions:visible [data-lot-rule]").isVisible());
      assert.ok(await loc(".pm-bs-positions:visible [data-lot]").count()>0);
      const pid=await frame.evaluate(async()=>{const {browserDemoService}=await import("./browser-ledger.js");return (await browserDemoService()).getTransactions()[0].position.positionId;});
      async function sell(selector){await loc('.pm-bs-positions [data-position-id="'+pid+'"] [data-copy=sell]').first().click();await loc(selector).click();await loc("[data-review]:visible").click();await loc("[data-confirm]:visible").click();await loc(".pm-bs-success:visible").waitFor();await paint();}
      await sell('[data-fraction="0.50"]');const partial=await state();await positions();await sell("[data-all]");const end=await state();
      assert.equal(end.rec.wallet,before.rec.wallet-1.04);assert.equal(end.rec.openAcquisitionFees,0);
      if(width===390)await page.keyboard.press("Escape");await loc("#pm-in-home").click();await page.locator("#ng-wallet:not([disabled])").waitFor();
      assert.equal(await page.locator("#ng-title").innerText(),lang==="en"?"Game Lobby":lang==="zh-TW"?"遊戲大廳":"游戏大厅");
      assert.equal(new URL(page.url()).pathname,"/DZPrototypes/client/polymarket/ngss3.html");assert.equal(new URL(page.url()).searchParams.get("lang"),lang);
      assert.ok((await page.locator("#ng-wallet b").innerText()).replaceAll(",","").includes(end.rec.wallet.toFixed(2)));
      await tile.click();await page.reload();await page.frameLocator("#pm-viewport").locator("#pm-wallet:not([disabled])").waitFor();frame=page.frames().find(f=>f.url().includes("view.html"));assert.equal((await state()).rec.wallet,end.rec.wallet);
      assert.equal(await loc("html").getAttribute("lang"),lang==="zh-TW"?"zh-Hant-TW":lang);
      return {tile:box,columns,hostWidths,sheetBounds,displayed,before,bought,partial,end};
    });
    await mount("independent");
    for(const [scene,cases] of Object.entries(SCENE_FIXTURES)) await report(scene,async()=>{
      const id=await load(scene,cases[0][1]);await page.evaluate(()=>window.scrollTo(0,0));await frame.evaluate(()=>scrollTo(0,0));await paint();
      const bbox=await frame.evaluate(()=>({width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,chart:document.querySelector("#pm-scenes").clientWidth,
        synthetic:/SYNTHETIC/i.test(document.querySelector("#pm-scenes").innerText),fab:document.querySelector(".pm-tool-toggle").getBoundingClientRect().toJSON(),nav:document.querySelector("#pm-bottom-nav").getBoundingClientRect().toJSON()}));
      assert.equal(bbox.overflow,0);if(width===390)assert.ok(bbox.fab.bottom+4<=bbox.nav.top);
      await page.screenshot({path:join(dir,scene+"-"+key+".png")});
      assert.equal(bbox.synthetic,true);
      const snapshots=[];
      if(["independent","ranked","deadline","threshold","ordered"].includes(scene)){
        const trace=fixtureDocument.traces.find(t=>t.id===cases[0][0]);
        for(const cmd of trace.cases[0].commands.filter(cmd=>cmd.op==="buy")){
          await click("pick-"+cmd.market+"-"+cmd.side);
          const bought=await order(cmd.type,cmd.shares,cmd.limitCents/100);
          assert.ok(bought.orders.some(o=>o.filled===cmd.shares));
          snapshots.push(bought);
        }
      }
      return {id,bbox,snapshots,ledger:await state()};
    });
    if(width===1176 || width===1189) await report("constrained-container",async()=>{
      await page.setViewportSize({width:width+36,height:900});await paint();
      const measured=await loc("#pm-scenes").evaluate(el=>el.getBoundingClientRect().width);
      await page.setViewportSize({width,height:900});assert.equal(measured,width);return measured;
    });
    await report("cancel-fixture-load",async()=>{
      const before=await state();await click("case.load");await loc("dialog:modal button").first().click();await paint();
      assert.deepEqual(await state(),before);return before.fixture;
    });
    await report("draft-language",async()=>{
      await load("orders","fok-fill");await control("ticket.shares").fill("7.125");
      const next=lang==="en"?"zh-TW":"en";await control("lang").selectOption(next);await paint();
      assert.equal(await control("ticket.shares").inputValue(),"7.125");assert.equal(await loc("html").getAttribute("lang"),next==="zh-TW"?"zh-Hant-TW":next);
      await control("lang").selectOption(lang);await paint();assert.equal(await control("ticket.shares").inputValue(),"7.125");return page.url();
    });
    await report("orders-and-fees",async()=>{
      const evidence=[];
      for(const [caseId,type] of [["fok-reject","FOK"],["fok-fill","FOK"],["fak-partial","FAK"]]){
        await load("orders",caseId);const s=await order(type,10,0.5);assert.equal(s.orders.length,1);evidence.push([caseId,s]);
      }return evidence;
    });
    await report("gtc-cancel",async()=>{
      await load("orders","gtc-partial-cancel");const opening=await order("GTC",10,0.50);await click("book-b19");await click("orders.tick");const partial=await state();
      await click("cancel-"+partial.orders[0].id);const closed=await state();assert.equal(closed.rec.frozenCash,0);assert.equal(closed.rec.wallet,98.04);return {opening,partial,closed};
    });
    await report("post-only",async()=>{await load("orders","post-only-equal-ask");const s=await order("GTC",1,.42,true);assert.equal(s.orders[0].status,"REJECTED");return s;});
    await report("reject-locales-and-postonly",async()=>{
      const messages=[];
      async function rejected(type,price,expected){
        await loc(".pms-ticket-form").getByRole("button",{name:type,exact:true}).click();await paint();
        await control("ticket.shares").fill("5");await control("ticket.limit").fill(String(price));
        if(type==="GTD")await control("ticket.expiry").fill("2");
        if(expected==="INVALID_REQUEST")await control("ticket.postOnly").check();
        await click("ticket.review");await click("ticket.submit");
        const alert=loc(".pms-side .pms-error").first();await alert.waitFor();const message=await alert.innerText();
        if(lang!=="en")assert.match(message,/[㐀-鿿]/);messages.push({expected,message});
        assert.equal((await state()).rec.wallet,100);
      }
      await load("sports","lock");
      for(const gate of ["DELAYED","SUSPENDED"]){await click("settle-moneyline.gate."+gate);await rejected("FOK",.48,gate);}
      await load("orders","gtd-too-soon");await rejected("GTD",.40,"GTD_TOO_SOON");
      await load("orders","post-only-fok");await rejected("FOK",.4,"INVALID_REQUEST");
      await load("orders","post-only-rest");const rested=await order("GTC",5,.41,true);
      assert.equal(rested.orders[0].filled,0);assert.ok(rested.rec.frozenCash>0);
      return {messages,rested};
    });
    await report("score-and-player",async()=>{
      await load("sports","EXACT_SCORE_MATRIX");
      assert.equal(await loc("details.pms-card li code").count(),309);
      await loc('button[role=gridcell]').filter({hasText:"0.44"}).click();await paint();
      assert.match(await loc(".pms-ticket-head").innerText(),/syn-score-2-1/);const score=await order("FOK",10,.44);assert.equal(score.shares[0][0],"syn-score-2-1");
      await load("sports","PLAYER_PROP_PROGRESS");await click("clock.next");const m=loc('[role=meter][aria-label="demo-player-9"]');assert.equal(await m.getAttribute("aria-valuenow"),"18");await click("clock.next");assert.equal(await m.getAttribute("aria-valuenow"),"22");await page.screenshot({path:join(dir,"player-"+key+".png")});return {score,points:[18,22]};
    });
    async function splitBook(market,shares){await control("split-"+market).fill(String(shares));await click("split-"+market+".go");await confirm();}
    async function settle(market,outcome,dispute=false){await click("settle-"+market+".PROPOSED."+outcome);if(dispute)await click("settle-"+market+".DISPUTED");await click("settle-"+market+".RESOLVED."+outcome);}
    await report("gtd-expiry",async()=>{
      await load("orders","gtd-sell-expire");await splitBook("book",10);
      await loc('.pms-ticket-form [data-focus-key$=":SELL"]').click();await paint();
      await loc(".pms-ticket-form").getByRole("button",{name:"GTD",exact:true}).click();await paint();
      await control("ticket.expiry").fill("3");
      const s=await order("GTD",7,.6);assert.ok(s.reserved.reservedShares.length>0);
      await click("clock.next");const end=await state();assert.equal(end.orders[0].status,"EXPIRED");assert.equal(end.reserved.reservedShares.length,0);return {s,end};
    });
    await report("split-merge-dispute-half-claim",async()=>{
      await load("positions","dispute-half");await splitBook("book",10);await loc('input[data-focus-key$=".sell"]').first().fill("4");
      await loc('button[data-focus-key$=".merge"]').first().click();await confirm();const partial=await state();
      await settle("book","HALF",true);
      const claimKey=await loc('button[data-focus-key$=".claim"]').first().getAttribute("data-focus-key");
      while(await loc('button[data-focus-key$=".claim"]').count()){await loc('button[data-focus-key$=".claim"]').first().click();await paint();}
      const end=await state();assert.equal(end.rec.wallet,100);assert.equal(end.rec.cumulativeFees,0);
      const replay=await frame.evaluate(async positionId=>{
        const {browserDemoService}=await import("./browser-ledger.js");const service=await browserDemoService();
        const receipt=await service.claimPosition({positionId,idempotencyKey:"claim-"+positionId});
        return {credited:receipt.creditedAmount,journal:service.getLedgerJournal().length};
      },claimKey.slice(4,-6));
      assert.equal(replay.journal,end.journal);return {partial,end,replay};
    });
    await report("neg-risk-convert",async()=>{
      await load("positions","convert-other");await splitBook("candidate-a",1);await loc('button[data-focus-key$=".convert"]').first().click();await confirm();
      const end=await state();assert.ok(end.shares.some(p=>p[0]==="other"));assert.equal(end.rec.cumulativeFees,0);return end;
    });
    for(const [caseId,book,trigger] of [["take-profit","b27","TP"],["stop-loss","b28","SL"]])await report("auto-"+trigger,async()=>{
      await load("positions",caseId);await order("FOK",10,.41);await control("auto."+trigger.toLowerCase()).fill(trigger==="TP"?".70":".30");await click("auto.arm");
      await click("book-"+book);await click("auto.check");const end=await state();assert.equal(end.exits[0].trigger,trigger);return end;
    });
    await report("whale",async()=>{
      await load("orders","prefill-then-fok");await click("whale.sweep");await loc('button[data-focus-key^="follow-"]').first().click();await confirm();
      const end=await state();assert.ok(end.orders.some(o=>o.status==="FILLED"));return end;
    });
    async function legs(){for(const id of ["leg-a","leg-b","leg-c"])await click("combo."+id+".YES");}
    for(const [caseId,middle,payout] of [["half","HALF",5],["void","VOID",10]])await report("combo-"+caseId,async()=>{
      await load("combo",caseId);await legs();await click("combo.request");await click("combo.accept");const buy=await state();assert.equal(buy.rec.wallet,98.16);assert.equal(buy.rec.openAcquisitionFees,.04);
      for(const [id,r] of [["leg-a","YES"],["leg-b",middle],["leg-c","YES"]])await settle(id,r);
      assert.equal((await state()).combos[0].claim,payout);await click("combo-"+buy.combos[0].id+".claim");const end=await state();assert.equal(end.rec.wallet,98.16+payout);
      return {buy,end};
    });
    await report("combo-scripted-exit",async()=>{
      await load("combo","sell-expire-then-fill");await legs();await click("clock.next");await click("combo.request");await click("combo.accept");
      const bought=await state();await click("clock.next");await click("combo-"+bought.combos[0].id+".sell");await click("combo.accept");const sold=await state();assert.equal(sold.combos.length,0);assert.equal(sold.rec.wallet,100.34);return {bought,sold};
    });
    await report("all-sports-examples",async()=>{
      const summaries=[];
      for(const [,family] of SCENE_FIXTURES.sports.slice(1)){
        await load("sports",family);if(family==="PLAYER_PROP_PROGRESS"){await click("clock.next");await click("clock.next");}
        const card=loc(".pms-card").filter({has:frame.getByRole("heading",{name:"SYNTHETIC_DEMO · 07",exact:true})});
        const result=await card.innerText();assert.match(result,/syn-/);summaries.push([family,result]);
        const buy=await order("FOK",1,.99);assert.ok(buy.orders[0].filled>0);
        const proposal=card.locator("button").nth(1);await proposal.click();await paint();
        await loc('button[data-focus-key*=".RESOLVED."]').first().click();await paint();
        await loc('button[data-focus-key$=".claim"]').first().click();await paint();
        const end=await state();summaries.at(-1).push({cash:end.rec.wallet,journal:end.journal,fee:end.rec.cumulativeFees});
      }return summaries;
    });
    await report("rfq-expiry-and-races",async()=>{
      await load("combo","half");await legs();await click("combo.request");await control("combo.accept").waitFor();
      await frame.waitForFunction(()=>{const b=document.querySelector('[data-focus-key="combo.accept"]');return !b || b.disabled;},null,{timeout:19500});
      assert.equal((await state()).rec.wallet,100);
      // Verify the public service boundary in the same page and origin as the disabled control.
      const result=await frame.evaluate(async()=>{
        const {browserDemoService}=await import("./browser-ledger.js");const s=await browserDemoService();
        const legs=["leg-a","leg-b","leg-c"].map(marketId=>({marketId,side:"YES"}));
        const conflict=s.quoteCombo({action:"BUY",shares:10,legs:[{marketId:"match-1",side:"YES"},{marketId:"match-1",side:"NO"}]});
        const q=s.quoteCombo({action:"BUY",shares:10,legs});const outcomes=await Promise.allSettled(["race-a","race-b"].map(idempotencyKey=>s.executeCombo({quoteId:q.quoteId,idempotencyKey})));
        return {conflict:conflict.errorCode,results:outcomes.map(o=>o.status==="fulfilled"?"ok":o.reason.code),wallet:s.getWallet().balance};
      });assert.equal(result.conflict,"COMBO_LEG_CONFLICT");assert.deepEqual(result.results.sort(),["STALE_QUOTE","ok"]);assert.equal(result.wallet,98.16);return result;
    });
    await report("host-return-reentry",async()=>{
      await load("orders","fok-fill");const bought=await order("FOK",10,.5);await loc("#pm-in-home").click();await page.locator("[data-pm-balance]").waitFor();
      const amount=await page.locator("[data-pm-balance]").innerText();assert.ok(amount.includes(bought.rec.wallet.toFixed(2)));assert.equal(new URL(page.url()).searchParams.get("lang"),lang);
      await page.locator("[data-pm-prediction]").click();await page.reload();await page.frameLocator("#pm-viewport").locator("#pm-wallet:not([disabled])").waitFor();frame=page.frames().find(f=>f.url().includes("view.html"));
      assert.equal(await loc("html").getAttribute("lang"),lang==="zh-TW"?"zh-Hant-TW":lang);assert.equal((await state()).rec.wallet,bought.rec.wallet);return {amount,lang};
    });
    await report("cutover-restore",async()=>{
      await page.goto(origin+"/client/polymarket/ngss3.html?lang="+lang);await page.locator("#ng-wallet:not([disabled])").waitFor();
      const original=await page.evaluate(()=>{
        const raw=localStorage.getItem("ngss3.pm.ledger.v3");
        localStorage.setItem("ngss3.pm.ledger.v2",'{"version":2,"balance":9999}');
        localStorage.removeItem("ngss3.pm.ledger.v3");window.dispatchEvent(new Event("storage"));return raw;
      });
      const notice=page.locator("#pm-restore-notice");await notice.waitFor();const label=await notice.innerText();
      assert.ok(await page.locator("#ng-wallet").evaluate(el=>!!el.closest("[inert]")));
      assert.equal(await page.evaluate(()=>localStorage.getItem("ngss3.pm.ledger.v3")),null);
      await page.evaluate(raw=>localStorage.setItem("ngss3.pm.ledger.v3",raw),original);
      await page.reload();await page.locator("#ng-wallet:not([disabled])").waitFor();assert.equal(await notice.count(),0);
      return {label,restored:await page.locator("#ng-wallet b").innerText()};
    });
  }finally{
    if(errors.length)failed.push(key+" browser errors");await writeFile(join(dir,key+".json"),JSON.stringify({key,checks,errors},null,2));await ctx.close();
  }
}));}finally{await browser.close();}
if(failed.length){console.error(failed);process.exitCode=1;}
