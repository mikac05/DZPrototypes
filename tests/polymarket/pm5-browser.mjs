import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(
  process.env.PM_PLAYWRIGHT || "playwright",
);
const server = createServer(async (req, res) => {
  const p = new URL(req.url, "http://localhost").pathname;
  if (!/^\/(client|backoffice)\/polymarket\/(screens\/)?[a-z0-9-]+\.(css|js|html|jpg)$/.test(p))
    return res.writeHead(404).end();
  try {
    res.setHeader(
      "Content-Type",
      { js: "text/javascript", html: "text/html", css: "text/css", jpg: "image/jpeg" }[
        p.split(".").pop()
      ] + ";charset=utf-8",
    );
    res.end(await readFile("." + p));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = process.env.PM_URL || "http://127.0.0.1:" + server.address().port;
// Falls back to installed Edge or Chrome when the bundled browser is missing.
const browser = await chromium.launch({ headless: true })
  .catch(() => chromium.launch({ channel: "msedge" }))
  .catch(() => chromium.launch({ channel: "chrome" }));
try {
  const ctx = await browser.newContext(),
    p = await ctx.newPage(),
    o = await ctx.newPage(),
    errors = [];
  for (const a of [p, o]) {
    a.on("pageerror", (e) => errors.push(e.message));
    a.setDefaultTimeout(process.env.PM_URL ? 30000 : 3500);
  }
  const go = async (a, path) => {
    assert.ok((await a.goto(url + "/" + path)).ok());
    await a.waitForSelector("main");
  };
  const click = (a, v) =>
    a
      .locator('[data-a="' + v + '"]')
      .first()
      .click();
  const fit = async (a,width) => {
    await a.setViewportSize({width,height:850});
    assert(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), "overflow "+width+" "+a.url());
  };
  await go(p,"client/polymarket/team.html");
  assert.equal(await p.locator('#overview table:first-of-type').first().locator("tbody tr").count(),13);
  for(const id of ["rules","lab","qa","system","admin-ui","admin-api","member-ui","member-api"]){
    await p.locator('nav a[href="#'+id+'"]').click();
    await p.locator('#'+id).waitFor();
    assert(!(await p.locator('#'+id).innerText()).includes("|---"));
    for(const width of [1280,1920]) await fit(p,width); // the team page is PC only
    const [download]=await Promise.all([p.waitForEvent("download"),p.locator("#save").click()]);
    assert((await readFile(await download.path(),"utf8")).includes("<article id="));
  }
  // Screen map: deep link, pictures, checklist, filter and a state link that opens the demo.
  await go(p,"client/polymarket/team.html?#s-my");
  assert(await p.locator("#member-ui").isVisible());
  const states=await p.locator(".scr").count();
  assert(states>80);
  assert.equal(await p.evaluate(async()=>(await Promise.all([...new Set([...document.querySelectorAll('.scr a[href^="screens/"]')].map(a=>a.href))].map(u=>fetch(u).then(r=>r.ok)))).every(Boolean)),true);
  await p.locator("#s-my input").check();
  await p.locator("#map-f").selectOption("todo");
  assert.equal(await p.locator("#s-my").isVisible(),false);
  await p.reload();
  assert.equal(await p.locator("#map-n").innerText(),"已完成 1 / "+states);
  const [tab]=await Promise.all([p.waitForEvent("popup"),p.locator("#s-my-orders div a").first().click()]);
  await tab.waitForSelector('html[data-state="my-orders"]',{state:"attached"});
  assert.equal(await tab.evaluate(()=>localStorage.getItem("pm5.8-A")),null);
  await tab.close();
  const [all]=await Promise.all([p.waitForEvent("download"),p.locator("#all").click()]);
  assert.equal((await readFile(await all.path(),"utf8")).split("<article id=").length,10);
  await go(o,"backoffice/polymarket/self.html");
  assert.equal(await o.locator("#site, #zone, .clock-pill").count(),0);
  assert.equal(await o.locator('[data-a^="sim-"]').count(),0);
  await click(o,"fab");
  assert.equal(await o.locator("#demo-panel [data-a^=\"sim-\"]").count(),7);
  assert.equal(await o.locator("#demo-panel #site, #demo-panel #zone").count(),0);
  await o.keyboard.press("Escape");
  assert.equal(await o.locator("#demo-panel").count(),0);
  for (const id of ["reviews","settings","log","help","bets","finance","tree"]){
    await click(o,"nav:"+id);
    await fit(o,1440);
  }
  const state=()=>o.evaluate(()=>JSON.parse(localStorage.getItem("pm5.8-A")));
  await click(o,"tree-select-all");
  await click(o,"publish-preview");
  await click(o,"publish-confirm");
  assert.deepEqual((await state()).ms.map(m=>m.on),[true,true,true,true,false,false,false]);
  await click(o,"nav:events");
  await go(p,"client/polymarket/self.html?view=market");
  const action = k=>k.startsWith("mode:")?p.selectOption("#ordtype",k.slice(5)):p.locator('[data-a="'+k+'"]:visible').first().click();
  // Plan 1221: one status select, no chart or quote table, one-line time, history link, preset default.
  assert.equal(await p.locator("#status").count(),1);
  assert.equal(await p.locator(".st-row").count(),0);
  await p.locator("button.q-title").first().click();
  assert.equal(await p.locator(".chart, table.quote, dl.times").count(),0);
  assert.equal(await p.locator("p.when").count(),1);
  assert.equal(await p.locator('[data-a="history"]').count(),1);
  assert.equal(await p.locator("#amt").inputValue(),"500");
  await go(p,"client/polymarket/self.html?view=market");
  for(const w of [320,360,375,390,480,768,1440])await fit(p,w);
  await fit(p,390);
  const price=await p.locator(".px").first().boundingBox();
  assert(price.y+price.height<740);
  await action("guide");
  await action("guide:close");
  await action("open:0:0");
  await fit(p,390);
  assert.equal(await p.locator("#amt").isVisible(),false); // mobile: question first, order page on tap
  await action("open:0:0:t");
  await fit(p,390);
  await action("mode:limit");
  await action("mode:quick");
  await action("amt:1000");
  await action("review");
  assert.match(await p.locator("dialog").innerText(),/₹609\.60/);
  await action("send");
  assert.equal((await state()).cash[1],9390400000);
  await o.getByText(/100 份/).first().waitFor();
  await action("sn:wallet"); // no bottom nav inside the market: balance chip, then site nav
  await action("sn:account");
  assert.equal(await p.locator(".acct tbody tr").count(),1);
  await p.locator(".acct .order-link").click();
  assert.equal(await p.locator("#fills tbody tr").count(),1);
  // Only member fills appear in the prediction-market product tab.
  await click(o,"nav:betsSite");
  assert.equal(await o.locator(".native tbody tr").count(),2);
  await o.locator('[data-report="game"]').click();
  assert.equal(await o.locator(".native tbody tr").count(),0);
  await o.locator('[data-report="pm"]').click();
  await o.locator(".native tbody button").first().click();
  assert.match(await o.locator("dialog").innerText(),/關聯成交明細/);
  await o.keyboard.press("Escape");
  await click(o,"nav:ledgerSite");
  // One order number finds the charge and both refunds: 1000.00 charged, 390.40 back, 609.60 spent.
  await o.locator('[name=ref]').fill("A-O5");
  await o.locator("#site-filter .primary").click();
  assert.equal(await o.locator(".native tbody tr").count(),3);
  await o.locator('[name=type]').selectOption("退款");
  await o.locator("#site-filter .primary").click();
  assert.equal(await o.locator(".native tbody tr").count(),2);
  assert.match(await o.locator(".native tbody").innerText(),/384/);
  // The size filter finds debits too.
  await o.locator('[name=type]').selectOption("下單");
  await o.locator('[name=min]').fill("500");
  await o.locator("#site-filter .primary").click();
  assert.equal(await o.locator(".native tbody tr").count(),1);
  await click(o,"nav:events");
  await click(o,"fab");
  await click(o,"sim-miss");
  await click(o,"fab");
  await click(o,"more:0");
  await click(o,"sync:0");
  assert.equal((await state()).ms[0].paid,null);
  await click(o,"retry-res:0");
  assert.equal((await state()).ms[0].paid.amounts[1],1000000000);
  assert.equal((await state()).cash[1],10390400000);
  await click(o,"nav:gamesSite");
  assert.deepEqual((await o.locator(".native tbody td").allInnerTexts()).slice(-3).map(x=>Number(x.replaceAll(",",""))),[1000,0,0]);
  await click(o,"nav:dailySite");
  assert.equal(await o.locator(".native tbody td").last().innerText(),"2");
  // Reset only this disposable test context.
  const reset=async()=>{
    await o.evaluate(()=>localStorage.removeItem("pm5.8-A"));
    await o.reload();
    await go(p,"client/polymarket/self.html?view=market");
  };
  await reset();
  await click(o,"nav:tree");
  await click(o,"tree-select-all");
  await o.locator("#publishMode").selectOption("schedule");
  await o.locator("#scheduleAt").fill("2027-01-01T20:30");
  await o.locator("#scheduleAt").dispatchEvent("change");
  await click(o,"publish-preview");
  await click(o,"publish-confirm");
  assert.equal((await state()).ms[3].on,false);
  await click(o,"schedule-view:3");
  assert.equal(await o.locator('[data-a^="sched-run"]').count(),0);
  await o.keyboard.press("Escape");
  await click(o,"fab");
  await click(o,"clock-next");
  assert.equal((await state()).ms[3].on,true);
  assert.equal((await state()).now,(await state()).ms[3].source.start-1800000);
  await click(o,"clock-step:30");
  assert.equal((await state()).now,(await state()).ms[3].source.start);
  await click(o,"fab");
  for(const kind of ["fail","unknown","void"]){
    await reset();
    for(const step of ["open:0:0:t","amt:1000","review","send"])await action(step);
    await click(o,"fab");
    await click(o,kind==="void"?"sim-miss":"sim-payout-"+kind);
    await click(o,"fab");
    assert.equal((await state()).cash[1],9390400000);
    if(kind==="void"){
      await click(o,"fab");
      await click(o,"notice:-1");
      await click(o,"fab");
      await click(o,"nav:reviews");
      const row=o.locator("[data-case]"), id=await row.getAttribute("data-case");
      assert.match(await row.innerText(),/官方結果異動[\s\S]*未定 → 作廢[\s\S]*待處理/);
      await click(o,"case-open:"+id);
      await click(o,`case-act:adopt:${id}:-1`);
      await o.locator("#caseAck").check();
      await click(o,`case-do:adopt:${id}:-1`);
      assert.equal((await state()).ms[0].paid,null); // a reason is required
      await o.locator("#caseReason").fill("Synthetic void result");
      await o.locator("#caseAck").uncheck();
      await click(o,`case-do:adopt:${id}:-1`);
      assert.equal((await state()).ms[0].paid,null); // and the amounts must be ticked as checked
      await o.locator("#caseAck").check();
      await click(o,`case-do:adopt:${id}:-1`);
      const z=await state();
      assert(z.ms[0].paid.void);
      assert.equal(z.cash[1],9900000000);
      assert.equal(z.fees,0);
      assert.equal(z.ledger.filter(e=>e.type==="退款"&&e.why==="fee").length,1);
      assert.equal(z.ops.auditLog[0].op,"異常案件 · 採用官方結果");
      // Official correction to YES: the result changes first, then a person credits the winner from the reserve.
      await o.keyboard.press("Escape");
      await click(o,"fab");
      await click(o,"notice:0");
      await click(o,"fab");
      await click(o,"case-open:"+id);
      await click(o,`case-act:adopt:${id}:0`);
      await o.locator("#caseReason").fill("Synthetic official correction");
      await o.locator("#caseAck").check();
      await click(o,`case-do:adopt:${id}:0`);
      assert.deepEqual((await state()).cash,z.cash); // a new result alone moves no wallet
      await click(o,"case-act:adjust:"+id);
      assert.equal(await o.locator('[data-member="1"] .adj-amount').inputValue(),"500"); // underpaid is filled in, overpaid never is
      assert.equal(await o.locator('[data-member="2"] .adj-amount').inputValue(),"");
      await o.locator("#caseReason").fill("Synthetic credit");
      await o.locator("#caseAck").check();
      await click(o,"case-do:adjust:"+id);
      const y=await state();
      assert.equal(y.ms[0].final.d,0);
      assert.equal(y.cash[1],10400000000);
      assert.equal(y.cash[2],z.cash[2]);
      assert.equal(z.ops.cfg.reserveBalance-y.ops.cfg.reserveBalance,500);
      assert.deepEqual(y.cases[0].log.map(e=>e.act),["notice","adopt","notice","adopt","adjust"]);
      continue;
    }
    await click(o,"nav:finance");
    await click(o,"fin-tab:pnl");
    assert.match(await o.locator(".finance-table").innerText(),/待入帳 1000.00/);
    await click(o,"nav:events");
    await click(o,"retry-pay:0");
    await click(o,"retry-pay-confirm:0");
    assert.equal((await state()).cash[1],10390400000);
    assert.equal((await state()).ledger.filter(e=>e.type==="派付"&&e.u===1).length,1);
  }
  await go(o,"backoffice/polymarket/self.html?site=B");
  await click(o,"nav:betsSite");
  assert.match(await o.locator(".native tbody").innerText(),/查無資料/);
  assert.deepEqual(errors,[]);
  console.log("PM5 routes, downloads, publishing, reports, retry, isolation OK");
} finally {
  await browser.close();
  server.close();
}
