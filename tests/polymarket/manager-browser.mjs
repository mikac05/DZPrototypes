import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)(process.env.PM_PLAYWRIGHT ?? "playwright");
const origin = process.env.PM_BASE ?? "http://127.0.0.1:8767";
const browser = await chromium.launch({headless:true});
try {
  for (const [width, lang] of [[390,"en"],[1440,"zh-TW"],[320,"zh-CN"],[375,"en"],[480,"zh-TW"]]) {
    const context = await browser.newContext({viewport:{width,height:width>900?900:844}});
    context.setDefaultTimeout(5500);
    const player = await context.newPage(), manager = await context.newPage();
    const desktop = {width:width===390 ? 1280 : 1440,height:900};
    await manager.setViewportSize(desktop);
    const errors = [];
    for (const page of [player,manager]) {
      page.on("pageerror",e=>errors.push(e.message));
      page.on("response",r=>{if(r.status()>=400) errors.push(r.url());});
    }
    async function check(page, name) {
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), name+" "+width);
      if(process.env.PM_EVIDENCE) await page.screenshot({path:join(process.env.PM_EVIDENCE,name+width+".png")});
    }
    await player.goto(origin+"/client/polymarket/ngss3.html?lang="+lang);
    await player.locator(".ng-event").first().waitFor();
    await check(player,"home");
    await player.locator("#ng-search").fill("Bitcoin");
    assert.equal(await player.locator(".ng-event:visible").count(),1);
    await player.locator("#ng-search").fill("");
    if (width===1440) {
      await manager.goto(origin+"/backoffice/personalization/");
      await manager.locator('summary[data-name="游戏管理"]').click();
      await manager.locator('a[href="../polymarket/"]').click();
    } else await manager.goto(origin+"/backoffice/polymarket/");
    const row = manager.locator("tbody tr").first();
    await row.waitFor();
    await check(manager,"manager");
    await player.locator(".ng-event").first().click();
    const frame = player.frameLocator("#pm-viewport");
    const yes = frame.locator('.pm-detail-quote[data-market-id="mkt_football_total"][data-side="YES"]');
    await yes.waitFor();
    await check(player,"event");
    assert.ok(await yes.evaluate(el=>el.ownerDocument.documentElement.scrollWidth<=el.ownerDocument.defaultView.innerWidth));
    await yes.click();
    await frame.locator(".pm-bs-amount input").fill("17");
    await frame.locator("[data-review]:visible").click();
    const balance = await frame.locator("#pm-wallet").innerText();
    async function moderate(label) {
      await row.getByText(label,{exact:true}).click();
      await manager.locator("textarea").fill("测试核对 " + label);
      await manager.locator("dialog .primary").click();
      await manager.locator("dialog").waitFor({state:"hidden"});
    }
    const other = await context.newPage();
    await other.setViewportSize(desktop);
    await other.goto(origin+"/backoffice/polymarket/");
    await other.locator("tbody tr").first().getByText("暂停",{exact:true}).click();
    await moderate("暂停");
    await other.getByText(/盘口状态已变更/).waitFor();
    assert.ok(await other.locator("dialog .primary").isDisabled());
    await other.close();
    await frame.locator('.pm-detail-quote[data-market-id="mkt_football_total"][aria-disabled=true]').first().waitFor();
    await frame.locator("form[data-paused] .pm-bs-edit[inert]").waitFor({state:"attached"});
    const confirm = frame.locator("[data-confirm]");
    assert.ok(!await confirm.isVisible() || await confirm.isDisabled() || await confirm.getAttribute("aria-disabled")==="true");
    assert.equal(await frame.locator("#pm-wallet").innerText(),balance);
    await manager.reload();
    await moderate("恢复");
    await frame.locator('.pm-detail-quote[data-market-id="mkt_football_total"][aria-disabled=false]').first().waitFor();
    await manager.locator('a[href="#history"]').click();
    await manager.getByText("测试核对 暂停").waitFor();
    assert.equal(await manager.locator("tbody tr").count(),2);
    await manager.locator('a[href="#review"]').click();
    await manager.getByText(/账本差额 0.00/).waitFor();
    await manager.locator(".tabs a").first().click();
    await player.goBack();
    await player.locator(".ng-event").first().waitFor();
    await manager.locator("tbody tr").last().getByText("推荐",{exact:true}).click();
    await manager.locator("dialog .primary").click();
    await player.locator(".ng-event:first-child[href*=g20]").waitFor();
    await player.locator("#ng-tabs .ng-market-link").click();
    const lobby = player.locator("#ng-lobby-card");
    await lobby.waitFor();
    const start = await lobby.boundingBox();
    await player.locator("#ng-next").click();
    await player.waitForFunction(()=>document.querySelector(".ng-events").scrollLeft>5);
    assert.deepEqual(await lobby.boundingBox(),start);
    await player.locator("#ng-play").click();
    await player.locator(".ng-event").nth(1).click();
    assert.ok(new URL(player.url()).searchParams.has("event"));
    await frame.locator("#pm-event-title").waitFor();
    await player.goBack();
    await lobby.click();
    await frame.locator("#pm-lobby").waitFor();
    assert.deepEqual(errors,[]);
    await context.close();
    console.log("OK",width,lang);
  }
} finally {await browser.close();}
