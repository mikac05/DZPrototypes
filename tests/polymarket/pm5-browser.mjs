import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(
  process.env.PM_PLAYWRIGHT || "playwright",
);
const server = createServer(async (req, res) => {
  const p = new URL(req.url, "http://localhost").pathname;
  if (!/^\/(client|backoffice)\/polymarket\/[a-z0-9-]+\.(css|js|html)$/.test(p))
    return res.writeHead(404).end();
  try {
    res.setHeader(
      "Content-Type",
      { js: "text/javascript", html: "text/html", css: "text/css" }[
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
const browser = await chromium.launch({ headless: true });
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
  assert.equal(await p.locator('#overview table:first-of-type').first().locator("tbody tr").count(),8);
  for(const id of ["system","admin-ui","admin-api","member-ui","member-api"]){
    await p.locator('nav a[href="#'+id+'"]').click();
    await p.locator('#'+id).waitFor();
    assert(!(await p.locator('#'+id).innerText()).includes("|---"));
    await fit(p,390);
    const [download]=await Promise.all([p.waitForEvent("download"),p.locator("#save").click()]);
    assert((await readFile(await download.path(),"utf8")).includes("<article>"));
  }
  const [all]=await Promise.all([p.waitForEvent("download"),p.locator("#all").click()]);
  assert.equal((await readFile(await all.path(),"utf8")).split("<article>").length,7);
  await go(o,"backoffice/polymarket/self.html");
  assert.equal(await o.locator("#site, #zone, .clock-pill").count(),0);
  assert.equal(await o.locator('[data-a^="sim-"]').count(),0);
  await click(o,"fab");
  assert.equal(await o.locator("#demo-panel [data-a^=\"sim-\"]").count(),6);
  assert.equal(await o.locator("#demo-panel #site, #demo-panel #zone").count(),0);
  await o.keyboard.press("Escape");
  assert.equal(await o.locator("#demo-panel").count(),0);
  for (const id of ["reviews","settings","log","help","bets","finance","tree"]){
    await click(o,"nav:"+id);
    await fit(o,1440);
  }
  const state=()=>o.evaluate(()=>JSON.parse(localStorage.getItem("pm5.3-A")));
  await click(o,"tree-select-all");
  await click(o,"publish-preview");
  await click(o,"publish-confirm");
  assert.deepEqual((await state()).ms.map(m=>m.on),[true,true,true,true,false,false,false]);
  await click(o,"nav:events");
  await go(p,"client/polymarket/self.html");
  const action = k=>p.locator('[data-a="'+k+'"]:visible').first().click();
  for(const w of [360,390,768,1440])await fit(p,w);
  await fit(p,390);
  await action("guide");
  await action("guide:close");
  await action("open:0:0");
  await fit(p,390);
  await action("mode:limit");
  await action("mode:quick");
  await action("amt:100");
  await action("review");
  assert.match(await p.locator("dialog").innerText(),/60.96/);
  await action("send");
  assert.equal((await state()).cash[1],939040000);
  await o.getByText(/100 份/).first().waitFor();
  // VERIFY
  await click(o,"nav:betsSite");
  assert.equal(await o.locator(".native tbody tr").count(),2);
  await click(o,"nav:ledgerSite");
  assert.equal(await o.locator(".native tbody tr").count(),3);
  await o.locator('[name=type]').selectOption("手續費");
  await o.locator("#site-filter .primary").click();
  assert.equal(await o.locator(".native tbody tr").count(),1);
  await click(o,"nav:events");
  await click(o,"fab");
  await click(o,"sim-miss");
  await click(o,"fab");
  await click(o,"sync:0");
  assert.equal((await state()).ms[0].paid,null);
  await click(o,"retry-res:0");
  assert.equal((await state()).ms[0].paid.amounts[1],100000000);
  assert.equal((await state()).cash[1],1039040000);
  await click(o,"nav:gamesSite");
  assert.equal(await o.locator(".native tbody td").last().innerText(),"100");
  await click(o,"nav:dailySite");
  assert.equal(await o.locator(".native tbody td").last().innerText(),"2");
  await go(o,"backoffice/polymarket/self.html?site=B");
  await click(o,"nav:betsSite");
  assert.match(await o.locator(".native tbody").innerText(),/查無資料/);
  assert.deepEqual(errors,[]);
  console.log("PM5 routes, downloads, publishing, reports, retry, isolation OK");
} finally {
  await browser.close();
  server.close();
}
