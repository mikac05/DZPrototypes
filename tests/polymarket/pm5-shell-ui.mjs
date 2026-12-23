// Site home entry, back flow and Prediction Market chrome (User-confirmed 2026-12-23).
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(process.env.PM_PLAYWRIGHT || "playwright");
const TYPES = { js: "text/javascript", html: "text/html", css: "text/css" };
const server = createServer(async (req, res) => {
  const p = new URL(req.url, "http://localhost").pathname;
  if (!/^\/client\/polymarket\/[a-z0-9-]+\.(css|js|html)$/.test(p)) return res.writeHead(404).end();
  try {
    res.setHeader("Content-Type", TYPES[p.split(".").pop()] + ";charset=utf-8");
    res.end(await readFile("." + p));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/client/polymarket/self.html?site=A&user=beta`;
const browser = await chromium.launch({ headless: true });
const errors = [];
const open = async (width, height, q = "", pref) => {
  const p = await (await browser.newContext({ viewport: { width, height } })).newPage();
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errors.push(e.message));
  if (pref) await p.addInitScript((v) => localStorage.setItem("pm5.6-pref", v), JSON.stringify(pref));
  await p.goto(base + q);
  await p.waitForSelector("main");
  return p;
};
const lum = (c) => {
  const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
try {
  await Promise.all([
    (async () => { // category order and home chrome
      for (const w of [390, 1440]) {
        const p = await open(w, 844);
        const cats = await p.locator(".g-menu button span").allInnerTexts();
        assert.deepEqual(cats, ["熱門", "特色", "推薦", "預測市場", "電子", "彩票", "捕魚", "真人", "體育", "棋牌"]);
        assert.equal(await p.locator(".stop").count(), 1);
        assert.equal(await p.locator(".bottom").isVisible(), w < 1024);
        assert.equal(await p.locator(".rail").isVisible(), w >= 1024);
        assert.deepEqual(await p.locator(".bottom button span").allTextContents(), ["首頁", "活動", "推廣", "錢包", "帳戶"]);
        assert.ok((await p.locator(".pm-card").count()) >= 3);
        assert.equal(await p.locator(".pm-card .px").first().isVisible(), true);
      }
    })(),
    (async () => { // home -> list -> question -> list -> home, each at its old position
      for (const w of [390, 1440]) {
        const p = await open(w, 700);
        await p.locator('#cat-pm [data-a="sn:market"]').scrollIntoViewIfNeeded();
        const y = await p.evaluate(() => scrollY);
        assert.ok(y > 100);
        await p.locator('#cat-pm [data-a="sn:market"]').click();
        await p.waitForSelector("#list");
        assert.match(p.url(), /view=market/);
        assert.equal(await p.locator(".stop, .bottom").count(), 0);
        assert.equal(await p.locator(".rail").isVisible(), w >= 1024);
        assert.ok((await p.locator(".pm-back").boundingBox()).x < (w >= 1024 ? 330 : 40));
        await p.locator("button.q-title").first().click();
        await p.waitForSelector(".d-h1");
        await p.locator(".pm-back").click();
        await p.waitForSelector("#list");
        await p.locator(".pm-back").click();
        await p.waitForSelector(".g-menu");
        assert.ok(Math.abs((await p.evaluate(() => scrollY)) - y) <= 2, "home scroll restored");
        assert.doesNotMatch(p.url(), /view=|m=/);
        // browser Back walks the same history
        await p.goBack();
        await p.waitForSelector("#list");
      }
    })(),
    (async () => { // home card and price open the question; direct links still lead home
      const p = await open(390, 844);
      await p.locator('.pm-card [data-a="open:0:1:t"]').click();
      await p.waitForSelector("#amt");
      assert.match(p.url(), /m=0&side=NO/);
      await p.goBack();
      await p.waitForSelector(".pm-card");
      const q = await open(390, 844, "&m=1");
      await q.locator(".pm-back").click();
      await q.waitForSelector("#list");
      await q.locator(".pm-back").click();
      await q.waitForSelector(".g-menu");
    })(),
    (async () => { // no Markets / My trades tabs; My trades returns to where it was opened
      const p = await open(390, 844, "&view=market");
      assert.equal(await p.locator('.itabs, [data-a="nav:home"]').count(), 0);
      assert.equal(await p.locator(".pos-line").count(), 0, "no holdings, no line");
      await p.locator("button.q-title").first().click();
      assert.equal(await p.locator(".buybar .px").count(), 2);
      assert.equal(await p.locator("#amt").isVisible(), false);
      await p.locator('.buybar [data-a="open:0:0:t"]').click(); // question -> order page
      await p.locator('[data-a="amt:10"]').click();
      await p.locator('[data-a="review"]').click();
      await p.locator('[data-a="send"]').click();
      await p.locator(".result.ok").waitFor();
      await p.locator(".pm-back").click(); // order page -> question
      await p.locator(".mypos").waitFor();
      assert.doesNotMatch(p.url(), /ticket=/);
      await p.locator(".to-my").click(); // question -> My trades -> question
      await p.locator(".my-hero").waitFor();
      await p.locator(".pm-back").click();
      await p.locator(".mypos").waitFor();
      await p.locator(".pm-back").click(); // question -> list, holdings line -> My trades -> list
      await p.locator(".pos-line").click();
      assert.equal(await p.locator(".prow").count(), 1);
      await p.locator(".pm-back").click();
      await p.waitForSelector("#list");
      await p.locator(".to-my").click(); // leaving on My trades never changes the entry page
      await p.goto(base);
      await p.locator('#cat-pm [data-a="sn:market"]').click();
      await p.waitForSelector("#list");
      // price tap opens the order page; Back closes to the question, browser Back to the list
      await p.locator('[data-a="open:0:1:t"]').first().click();
      assert.equal(await p.locator("#amt").isVisible(), true);
      assert.equal(await p.locator('.side.no').getAttribute("aria-pressed"), "true");
      await p.locator(".pm-back").click();
      await p.locator(".buybar").waitFor();
      await p.goBack();
      await p.waitForSelector("#list");
    })(),
    (async () => { // full rules start open; closing them survives a live update, the next question opens again
      const p = await open(1280, 900, "&m=0"), rules = (j) => p.locator(`details[data-k="rules-${j}"]`);
      assert.equal(await rules(0).evaluate((e) => e.open), true);
      await rules(0).locator("summary").click();
      await p.locator('.d-info').waitFor();
      await p.locator('[data-a^="star:0"]').first().focus();
      await p.evaluate(() => window.dispatchEvent(new StorageEvent("storage", { key: "pm5.6-A" })));
      await p.locator('[data-a="amt:10"]').click();
      assert.equal(await rules(0).evaluate((e) => e.open), false);
      await p.locator(".pm-back").click();
      await p.locator('[data-a="open:1:0"]').click();
      assert.equal(await rules(1).evaluate((e) => e.open), true);
      await p.goBack();
      await p.waitForSelector("#list");
      const size = (q) => p.locator(q).first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
      assert(await size(".ev > header b") > await size(".q-title"), "event outranks its questions");
    })(),
    (async () => { // no seller: a deep link and a card tap both open the limit form
      const p = await open(1280, 800, "&m=2");
      assert.equal(await p.locator("#price").inputValue(), "");
      const q = await open(1280, 800, "&view=market");
      await q.locator('[data-a="open:2:0"]').first().click();
      assert.equal(await q.locator("#price").inputValue(), "");
    })(),
    ...[["dark", "&m=0&ticket=1"], ["light", "&m=0&ticket=1"]].map(async ([theme, q]) => { // primary buttons readable
      const p = await open(390, 844, q, { theme });
      await p.locator('[data-a="review"]').click();
      const c = await p.locator('dialog [data-a="send"]').evaluate((e) => { const s = getComputedStyle(e); return [s.color, s.backgroundColor]; });
      assert.ok(ratio(...c) >= 4.5, `${theme} submit contrast ${ratio(...c)} ${c}`);
      await p.goto(base.replace("beta", "guest") + "&view=my");
      const g = await p.locator('.emptybox [data-a="login"]').evaluate((e) => { const s = getComputedStyle(e); return [s.color, s.backgroundColor]; });
      assert.ok(ratio(...g) >= 4.5, `${theme} login contrast ${ratio(...g)} ${g}`);
    }),
    ...["zh-TW", "zh-CN", "en"].map(async (loc) => { // widths
      const p = await open(320, 800);
      for (const q of ["", "&view=market", "&m=0", "&m=0&ticket=1", "&m=2&ticket=1", "&view=my", "&view=wallet", "&view=account"]) {
        await p.goto(`${base}&lang=${loc}${q}`);
        for (const w of [320, 375, 390, 768, 1024, 1280, 1440]) {
          await p.setViewportSize({ width: w, height: 800 });
          const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          assert.ok(o <= 0, `overflow ${o}px at ${w} ${loc} ${q}`);
        }
      }
    }),
  ]);
  assert.deepEqual(errors, []);
  console.log("PM5_SHELL_UI_OK");
} finally {
  await browser.close();
  server.close();
}
