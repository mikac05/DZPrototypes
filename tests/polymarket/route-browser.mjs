import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(process.env.PM_PLAYWRIGHT ?? "playwright");
const root = process.env.PM_BASE || "http://127.0.0.1:8767";
const base = root + "/client/polymarket/",
  admin = root + "/backoffice/polymarket/ops.html";
const browser = await chromium.launch(),
  errors = [];
const context = await browser.newContext({ reducedMotion: "reduce" });
context.setDefaultTimeout(6000);
context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
const p = await context.newPage(),
  a = await context.newPage(),
  b = await context.newPage();
const button = (p, act, m) => p.locator(`[data-act="${act}"]${m ? '[data-m="' + m + '"]' : ""}`).first();
const click = (p, act, m) => button(p, act, m).click();
const text = async (p, sel, term) => {
  await p.locator(sel).filter({ hasText: term }).first().waitFor();
};
const snap = async (p, name) => {
  if (process.env.PM_EVIDENCE)
    await p.screenshot({ path: process.env.PM_EVIDENCE + "/" + name + ".png" });
};
const noOverflow = async (p) =>
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    p.url() + " " + p.viewportSize().width,
  );
const nav = async (p, i) => p.locator('aside [data-m="' + i + '"]').click();
const confirm = async (p) => {
  await p.fill("textarea", "Demo handoff");
  await click(p, "confirm");
};
const ops = async (p, k, i) => {
  await click(p, k, i);
  await confirm(p);
  await p.locator("dialog").waitFor({ state: "hidden" });
};
try {
  await p.goto(root + "/index.html?lang=zh-TW");
  await p.locator('a[href*="guide.html"]').first().click();
  await text(p, "#result", "-1500.00");
  await p.click("#two");
  await text(p, "#result", "500.00");
  await p.locator("form input").nth(2).fill("0");
  await text(p, "#result", "無有限損平點");
  console.log("T01/T20 guide and scenarios");
  for (const w of [320, 375, 390, 480, 768, 1024, 1280, 1440]) {
    await p.setViewportSize({ width: w, height: w === 320 ? 568 : 900 });
    await p.goto(
      base +
        "ngss3.html?mode=route-v2&category=prediction&lang=" +
        (w === 375 ? "en" : w === 480 ? "zh-CN" : "zh-TW"),
    );
    await p.waitForSelector(".route-card");
    assert.equal(await p.evaluate(() => localStorage.getItem("ngss3.pm.ledger.v3")), null);
    await text(p, "#ng-wallet", "100.00 U");
    await noOverflow(p);
    await snap(p, "category-" + w);
    await p.locator(".route-card").first().click();
    await text(p, ".metric", "61%");
    await noOverflow(p);
    await snap(p, "event-" + w);
    await click(p, "Y");
    await p.fill("#amount", "63.49");
    await click(p, "preview");
    await text(p, "dialog", "36.51");
    await noOverflow(p);
    await snap(p, "confirm-" + w);
    await p.keyboard.press("Escape");
    await p.keyboard.press("Escape");
    await p.locator("dialog").waitFor({ state: "hidden" });
    await p.locator("[data-act=explore]:visible").first().click();
    await p.waitForSelector("article");
    await noOverflow(p);
  }
  console.log("T02/T21 eight widths, three languages, preview");
  await click(p, "detail", 3);
  await click(p, "predict");
  await click(p, "saveY");
  await text(p, "main", "晨光");
  await click(p, "detail", 3);
  await click(p, "predict");
  await click(p, "saveN");
  await text(p, "main", "2 · N");
  await p.goto(base + "route.html?m=1");
  await click(p, "Y");
  await p.fill("#amount", "63.49");
  await click(p, "preview");
  await a.goto(admin);
  await b.goto(admin);
  for (const width of [1280, 1440, 1920]) {
    await a.setViewportSize({ width, height: 900 });
    for (let i = 1; i <= 15; i++) {
      await nav(a, i);
      await noOverflow(a);
    }
    await nav(a, 1);
    await snap(a, "overview-" + width);
  }
  await nav(a, 4);
  await nav(b, 4);
  await click(b, "pause", 1);
  await ops(a, "pause", 1);
  await confirm(b);
  await text(b, "#err", "409");
  await click(b, "back");
  await p.waitForFunction(() => document.querySelector('aside [data-act="Y"]').disabled);
  await click(p, "sign");
  await text(p, "dialog", "報價失效");
  await ops(a, "resume", 1);
  await b.selectOption("#actor", "D2");
  await b.selectOption("#role", "reviewer");
  await ops(b, "approve");
  await p.waitForFunction(() => !document.querySelector('aside [data-act="Y"]').disabled);
  await click(p, "ticket");
  await click(p, "preview");
  await click(p, "sign");
  await text(p, "header", "86.51");
  await ops(a, "move", 1);
  await click(p, "sellY");
  await p.fill("#amount", "40");
  await click(p, "preview");
  await text(p, "dialog", "27.44");
  await click(p, "sign");
  await text(p, "main", "38.09");
  console.log("T04/T05/T08/T12/T15 cross-window, stale quote and conflict");
  await nav(a, 3);
  await a.selectOption("#role", "editor");
  await ops(a, "feature", 6);
  for (const site of ["A", "B"]) {
    await p.goto(base + "ngss3.html?mode=route-v2&category=prediction&site=" + site);
    assert.match(
      await p.locator(".route-card").first().getAttribute("href"),
      new RegExp("m=" + (site === "A" ? 6 : 3) + "$"),
    );
  }
  await a.selectOption("#site", "B");
  await text(a, "h1", "值班");
  await a.selectOption("#site", "A");
  await a.selectOption("#role", "admin");
  await nav(a, 11);
  await ops(a, "sample");
  assert.deepEqual(await a.locator(".metric").allTextContents(), ["17", "5", "3", "75"]);
  await p.goto(base + "route.html?user=alpha&m=1");
  await click(p, "fund");
  await click(p, "link");
  await p.fill("#funds", "50");
  await click(p, "in");
  await click(p, "transfer");
  await text(p, "dialog", "UNKNOWN");
  await p.reload();
  await click(p, "fund");
  await click(p, "receipt");
  await text(p, "dialog", "49.70");
  console.log("T03/T06/T18/T19 site, transfer and sample");
  await click(p, "back");
  await p.locator("dialog").waitFor({ state: "hidden" });
  await p.evaluate(() => localStorage.setItem("ngss3.pm.ledger.v3", "legacy-marker"));
  await p.locator("main details").last().locator("summary").click();
  p.once("dialog", (d) => d.accept());
  await click(p, "reset");
  await text(p, "header", "0.00 U");
  assert.equal(await p.evaluate(() => localStorage.getItem("ngss3.pm.ledger.v3")), "legacy-marker");
  await nav(a, 11);
  await text(a, "main", "0");
  await p.goto(base + "route.html?m=1");
  await click(p, "help");
  await p.frameLocator("iframe").locator("#learn").waitFor();
  assert.equal(await p.frameLocator("iframe").locator("a").count(), 0);
  await p.keyboard.press("Escape");
  await p.goto(base + "route.html?m=1");
  await click(p, "Y");
  await p.fill("#amount", "63.49");
  await p.press("#amount", "Enter");
  await text(p, "dialog", "36.51");
  await p.goBack();
  await p.waitForSelector("#amount");
  assert.equal(await p.inputValue("#amount"), "63.49");
  await p.goBack();
  await p.locator("dialog").waitFor({ state: "hidden" });
  console.log("T01/T21/T22 public help, keyboard, Back and isolated reset");
  assert.deepEqual(errors, []);
  console.log("PASS", root);
} finally {
  if (errors.length) console.error(errors);
  await browser.close();
}
