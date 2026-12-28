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
  if (pref) await p.addInitScript((v) => localStorage.setItem("pm5.8-pref", v), JSON.stringify(pref));
  await p.goto(base + q);
  await p.waitForSelector("main");
  return p;
};
// Enter through the side menu, as a member would.
const enter = async (p) => {
  if (await p.locator(".s-menu").isVisible()) await p.locator(".s-menu").click();
  await p.locator('.rail [data-a="sn:market"]').click();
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
        assert.deepEqual(cats, ["熱門", "特色", "推薦", "電子", "彩票", "捕魚", "真人", "體育", "棋牌"]);
        assert.equal(await p.locator(".stop").count(), 1);
        assert.equal(await p.locator(".bottom").isVisible(), w < 1024);
        assert.equal(await p.locator(".rail").isVisible(), w >= 1024);
        assert.deepEqual(await p.locator(".bottom button span").allTextContents(), ["首頁", "活動", "推廣", "錢包", "帳戶"]);
        assert.equal(await p.locator('main [data-a="sn:market"], main [data-a^="open:"]').count(), 0, "not in the game area");
        assert.equal(await p.locator(".s-menu").isVisible(), w < 1024);
        assert.equal(await p.locator('.rail [data-a="sn:market"]').isVisible(), w >= 1024);
      }
    })(),
    (async () => { // mobile side menu: opens, traps focus, closes three ways, leads to the list
      const p = await open(390, 844), rail = p.locator(".rail"), focused = () => p.evaluate(() => document.activeElement.className);
      const openMenu = async () => { await p.locator(".s-menu").click(); assert.equal(await rail.isVisible(), true); };
      await openMenu();
      const pm = rail.locator('[data-a="sn:market"]'), box = await pm.boundingBox();
      assert.ok(box.height >= 44 && box.y < 300, "entry is in the first screen of the menu");
      assert.ok(box.y < (await rail.locator(".r-menu").boundingBox()).y);
      assert.equal((await rail.boundingBox()).width, 260); // live drawer: no banners
      assert.match(await rail.locator(".r-user").innerText(), /ID：\d+/);
      assert.ok(await rail.locator(".r-user").evaluate((c) => { const o = c.getBoundingClientRect(); return [...c.querySelectorAll("*")].every((e) => { const r = e.getBoundingClientRect(); return r.top >= o.top && r.bottom <= o.bottom; }); }), "card content stays inside the card");
      assert.equal(await rail.locator(".promo, .event, .r-fold").evaluateAll((l) => l.some((e) => e.offsetWidth)), false);
      assert.equal(await focused(), "r-close");
      await p.keyboard.press("Shift+Tab");
      assert.equal(await p.evaluate(() => document.querySelector(".rail").contains(document.activeElement)), true);
      await p.keyboard.press("Escape");
      assert.equal(await rail.isVisible(), false);
      assert.equal(await focused(), "s-menu");
      await openMenu();
      await p.mouse.click(370, 600);
      assert.equal(await rail.isVisible(), false);
      await openMenu();
      await p.locator(".r-close").click();
      assert.equal(await rail.isVisible(), false);
      await openMenu();
      await pm.click();
      await p.waitForSelector("#list");
      assert.equal(await p.locator(".rail").isVisible(), false);
      assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).overflowY === "hidden"), false);
      await p.goBack();
      await p.waitForSelector(".g-menu");
      assert.equal(await rail.isVisible(), false);
      // a guest can open the entry too, and sees no member card
      await p.goto(base.replace("beta", "guest"));
      await openMenu();
      assert.equal(await rail.locator(".r-user").isVisible(), false);
      await pm.click();
      await p.waitForSelector("#list");
    })(),
    (async () => { // desktop: the entry stays marked on every Prediction Market page
      const p = await open(1440, 844), cur = () => p.locator('.rail [data-a="sn:market"]').getAttribute("aria-current");
      assert.equal(await cur(), null);
      for (const q of ["&view=market", "&m=0", "&view=my"]) { await p.goto(base + q); assert.equal(await cur(), "page", q); }
      // collapsed like the live rail: icon only, still named, content moves over, survives navigation
      await p.goto(base);
      await p.locator(".r-fold").click();
      const e = p.getByRole("button", { name: "預測市場", exact: true }), w = async (q) => (await p.locator(q).boundingBox()).width;
      assert.equal(await w(".rail"), 69);
      assert.ok((await w(".r-ban.pm")) >= 44 && await e.locator(".ic").first().isVisible());
      assert.equal(await e.getAttribute("title"), "預測市場");
      assert.equal(await p.locator(".rail .r-go").evaluateAll((l) => l.some((x) => x.getBoundingClientRect().width)), false);
      assert.equal((await p.locator(".stop").boundingBox()).x, 69);
      await e.click();
      await p.waitForSelector("#list");
      assert.equal(await w(".rail"), 69);
      await p.locator(".r-fold").click();
      assert.equal(await w(".rail"), 251);
    })(),
    (async () => { // home -> list -> question -> list -> home, each at its old position
      for (const w of [390, 1440]) {
        const p = await open(w, 700);
        await p.evaluate(() => scrollTo(0, 400));
        const y = await p.evaluate(() => scrollY);
        assert.ok(y > 100);
        await enter(p);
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
    (async () => { // direct links still lead home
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
      await p.locator('[data-a="amt:100"]').click();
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
      await enter(p);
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
      await p.evaluate(() => window.dispatchEvent(new StorageEvent("storage", { key: "pm5.8-A" })));
      await p.locator('[data-a="amt:100"]').click();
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
      await p.setViewportSize({ width: 320, height: 568 });
      await p.goto(`${base}&lang=${loc}`);
      await p.locator(".s-menu").click();
      const cut = await p.locator(".r-ban.pm span").evaluate((e) => e.scrollWidth - e.clientWidth);
      assert.ok(cut <= 0, `entry label cut ${cut}px in ${loc}`);
    }),
  ]);
  assert.deepEqual(errors, []);
  console.log("PM5_SHELL_UI_OK");
} finally {
  await browser.close();
  server.close();
}
