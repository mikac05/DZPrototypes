// 主頁遊戲區管理 drives the home sections; the Prediction Market side-menu entry has its own switch.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(process.env.PM_PLAYWRIGHT || "playwright");
const TYPES = { js: "text/javascript", html: "text/html", css: "text/css" };
const server = createServer(async (req, res) => {
  const p = new URL(req.url, "http://localhost").pathname;
  if (!/^\/(client|backoffice)\/polymarket\/[a-z0-9-]+\.(css|js|html)$/.test(p)) return res.writeHead(404).end();
  try {
    res.setHeader("Content-Type", TYPES[p.split(".").pop()] + ";charset=utf-8");
    res.end(await readFile("." + p));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const root = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ headless: true });
const errors = [];
const shots = process.env.PM_EVIDENCE;
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const [ops, home] = [await ctx.newPage(), await ctx.newPage()];
  for (const p of [ops, home]) {
    p.setDefaultTimeout(5000);
    p.on("pageerror", (e) => errors.push(e.message));
  }
  await ops.goto(root + "backoffice/polymarket/self.html?site=A&page=homeAreas");
  await home.goto(root + "client/polymarket/self.html?site=A&user=beta");
  const act = (a) => ops.locator(`[data-a="${a}"]`).first().click();
  const names = () => ops.locator("tr[data-area] td:first-child").allInnerTexts();
  const cats = async (want) => {
    await home.waitForFunction((w) => [...document.querySelectorAll(".g-menu button span")].map((x) => x.textContent).join() === w, want.join())
      .catch(() => {});
    assert.deepEqual(await home.locator(".g-menu button span").allInnerTexts(), want);
    // Section order must match the category buttons.
    assert.deepEqual(await home.locator(".g-sec h2").allInnerTexts(), want);
  };
  const shot = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png` });
  const base = ["熱門", "特色", "推薦", "電子", "彩票", "捕魚", "真人", "體育", "棋牌"];
  const noRec = base.filter((x) => x !== "推薦");

  assert.deepEqual(await names(), ["熱門", "精選", "推薦", "電子", "彩票", "捕魚", "真人", "體育", "電競", "棋牌"]);
  await cats(base);
  await shot(ops, "areas");

  // Sort: validation, then first place
  await act("area-form:rec");
  await shot(ops, "area-edit");
  for (const bad of ["", "0", "1.5"]) {
    await ops.fill("#areaSort", bad);
    await act("area-save:rec");
    assert.match(await ops.locator("#areaError").innerText(), /大於 0 的整數/);
  }
  await ops.fill("#areaSort", "99");
  await act("area-save:rec");
  await cats([...noRec, "推薦"]);
  await act("area-switch:rec");
  await cats(noRec);
  await act("area-switch:rec");
  await cats([...noRec, "推薦"]);

  // Side-menu entry: confirmation first, trading untouched, positions stay reachable
  const entry = home.locator('.rail [data-a="sn:market"]');
  await act("nav:settings");
  assert.equal(await entry.count(), 1);
  const money = () => ops.evaluate(() => { const { ms, ledger } = JSON.parse(localStorage["pm5.7-A"]); return JSON.stringify([ms, ledger]); });
  const before = await money();
  await act("entry-switch");
  await shot(ops, "entry-off");
  assert.match(await ops.locator("dialog").innerText(), /照常交易/);
  await act("dlg-close");
  assert.equal(await entry.count(), 1);
  await act("entry-switch");
  await act("entry-switch:ok");
  await entry.waitFor({ state: "detached" });
  assert.equal(await money(), before);
  const direct = await ctx.newPage();
  await direct.goto(root + "client/polymarket/self.html?site=A&user=beta&view=account");
  await direct.locator('[data-a="mytab:pos"]').first().click();
  await direct.waitForSelector("#mytabs");
  await direct.close();
  await act("entry-switch");
  await entry.waitFor();
  await shot(ops, "entry-on");
  await act("nav:homeAreas");

  // Delete, then add back; only unused sections are offered
  await act("area-del:rec");
  await act("area-del-ok:rec");
  await cats(noRec);
  await act("area-form");
  assert.deepEqual(await ops.locator("#areaKey option").allInnerTexts(), ["請選擇遊戲區", "推薦", "彩金", "自研", "新遊"]);
  await act("area-save:");
  assert.match(await ops.locator("#areaError").innerText(), /請選擇遊戲區/);
  await ops.selectOption("#areaKey", "rec");
  await ops.fill("#areaSort", "3");
  await act("area-save:");
  await cats(base);

  // Filter and reset
  await ops.selectOption('#area-filter [name="status"]', "off");
  await ops.locator("#area-filter .primary").click();
  assert.equal((await names()).length, 0);
  await ops.locator('#area-filter [type="reset"]').click();
  assert.equal((await names()).length, 10);
  await act("area-tab:areaGames");

  // Every change is logged under 遊戲管理
  await act("nav:log");
  const log = await ops.locator(".el-table tbody").innerText();
  for (const op of ["新增", "修改", "關閉", "開啟", "刪除"]) assert.ok(log.includes(op + "主頁遊戲區"), op);
  for (const op of ["關閉會員端入口", "開啟會員端入口"]) assert.ok(log.includes(op), op);
  assert.ok(log.includes("AREA-rec") && log.includes("遊戲管理"));

  // The other site keeps its own setting; Simplified Chinese leaves nothing in Traditional
  const b = await ctx.newPage();
  await b.goto(root + "backoffice/polymarket/self.html?site=B&page=homeAreas&lang=zh-CN");
  assert.equal(await b.locator('[data-a="area-switch:rec"]').getAttribute("aria-checked"), "true");
  const text = await b.locator(".areas").innerText();
  const { toZhCN } = await import("../../client/polymarket/zh-cn.js");
  assert.equal(text, toZhCN(text));
  for (const w of ["主页游戏区管理", "创建时间", "电竞"]) assert.ok(text.includes(w), w);
  await shot(b, "areas-cn");
  // Narrow screen: no sideways page scroll
  await b.setViewportSize({ width: 390, height: 844 });
  assert.ok(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await shot(b, "areas-390");
  await shot(home, "home");
  assert.deepEqual(errors, []);
  console.log("pm5-areas-ui: ok");
} finally {
  await browser.close();
  server.close();
}
