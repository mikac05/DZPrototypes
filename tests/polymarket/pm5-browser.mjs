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
  const check = async (a) => {
    for (const width of [390, 1280]) {
      await a.setViewportSize({ width, height: 850 });
      assert(
        await a.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        a.url(),
      );
    }
  };
  await go(p, "client/polymarket/self.html");
  await check(p);
  if (process.env.PM_SCREEN)
    await p.screenshot({ path: process.env.PM_SCREEN });
  await click(p, "pick:0:0");
  await check(p);
  assert.match(await p.innerText("#preview"), /60.96/);
  await click(p, "review");
  await click(p, "send");
  await p.waitForSelector('[data-a="exit:0:0"]');
  await click(p, "exit:0:0");
  await p.fill("#qty", "10");
  assert.match(await p.innerText("#preview"), /5.401/);
  await click(p, "review");
  await click(p, "send");
  await click(p, "home");
  await click(p, "pick:2:0");
  assert.equal(await p.inputValue("#price"), "");
  await p.fill("#price", "0.60");
  await click(p, "review");
  await click(p, "send");
  await p.selectOption("#user", "0");
  await click(p, "home");
  await click(p, "pick:2:1");
  await p.fill("#price", "0.42");
  await click(p, "review");
  await click(p, "send");
  assert.match(await p.innerText("main"), /0.96/);
  await p.selectOption("#lang", "en");
  assert.match(await p.innerText("main"), /Portfolio/);
  await p.selectOption("#lang", "zh-CN");
  assert.match(await p.innerText("main"), /买入/);
  await go(o, "backoffice/polymarket/self.html");
  await check(o);
  await click(o, "tree");
  await check(o);
  assert(await o.locator('[data-pick="4"]').isDisabled());
  await o.check('[data-pick="3"]');
  await o.selectOption("#budget", "10");
  await click(o, "publish");
  await click(o, "sync:3");
  await o.selectOption("#zone", "Asia/Tokyo");
  await click(p, "home");
  await click(p, "pick:3:0");
  await p.fill("#price", "0.60");
  await p.fill("#qty", "10");
  await click(p, "review");
  await click(p, "send");
  await click(o, "audit");
  assert.match(await o.innerText("main"), /5.904/);
  await click(o, "list");
  await click(o, "miss");
  await click(o, "retry:0");
  assert(await o.locator('[data-a="retry:0"]').isDisabled());
  await click(o, "retry:1");
  await click(o, "audit");
  assert.match(await o.innerText("main"), /帳平/);
  await p.selectOption("#site", "B");
  assert.equal(await p.locator(".grid article").count(), 1);
  await go(p, "client/polymarket/team.html");
  await check(p);
  for (const f of ["learn", "backend", "meeting", "guide", "ngss3", "route", "index", "view"]) {
    const r = await p.request.get(url + "/client/polymarket/" + f + ".html");
    assert.equal(r.status(), 404, f + ".html should not be published");
  }
  assert.deepEqual(errors, []);
  console.log("PASS", url);
} finally {
  await browser.close();
  server.close();
}
