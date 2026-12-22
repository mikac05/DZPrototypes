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
const baseUrl = "http://127.0.0.1:" + server.address().port;

function parseRgb(str) {
  const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return m ? [+m[1], +m[2], +m[3]] : [0, 0, 0];
}
function relLum([r, g, b]) {
  const f = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrastRatio(fgStr, bgStr) {
  const l1 = relLum(parseRgb(fgStr));
  const l2 = relLum(parseRgb(bgStr));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const browser = await chromium.launch({ headless: true }).catch(() => chromium.launch({ channel: "msedge" })).catch(() => chromium.launch({ channel: "chrome" }));
const metrics = {};

try {
  // ------------------------------------------------------------
  // 1) Batch 1: renderKeep focus, pv-more open, #pairs-* preservation, popstate Back, P0-10 unpriced, P1-15 aria-labelledby
  // ------------------------------------------------------------
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));

    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta`);
    await p.waitForSelector("#status");

    // P0-01: Focus stays on #status across change renders
    await p.locator("#status").focus();
    await p.selectOption("#status", "settled");
    assert.equal(await p.evaluate(() => document.activeElement?.id), "status");
    await p.selectOption("#status", "open");
    assert.equal(await p.evaluate(() => document.activeElement?.id), "status");

    // P0-01: Focus stays on category chip after click
    await p.locator('[data-a="cat:體育"]').click();
    assert.equal(
      await p.evaluate(() => document.activeElement?.getAttribute("data-a")),
      "cat:體育",
    );

    // P0-04: Browser Back (popstate) from detail restores home filters & scroll
    await p.locator('[data-a="open:0:0"]').first().click();
    await p.waitForSelector(".d-h1");
    assert.match(p.url(), /m=0/);
    await p.goBack();
    await p.waitForSelector("#list");
    assert.doesNotMatch(p.url(), /m=0/);
    assert.equal(
      await p.locator('[data-a="cat:體育"]').getAttribute("aria-pressed"),
      "true",
    );

    // P0-02: pv-more stays open while typing, compact aria-live on #pv-live
    await p.locator('[data-a="open:0:0"]').first().click();
    await p.waitForSelector("#amt");
    assert.equal(await p.locator("#preview").getAttribute("aria-live"), null);
    assert.equal(await p.locator("#pv-live").getAttribute("aria-live"), "polite");
    await p.locator("details.pv-more summary").click();
    assert.equal(await p.locator("details.pv-more").evaluate((e) => e.open), true);
    await p.locator("#amt").fill("30");
    assert.equal(await p.locator("details.pv-more").evaluate((e) => e.open), true);
    assert.ok((await p.locator("#pv-live").textContent()).trim().length > 0);

    // P1-15: Open modal has aria-labelledby="dlg-title"
    await p.locator('[data-a="review"]').click();
    await p.locator("dialog[open]").waitFor();
    assert.equal(await p.locator("dialog").getAttribute("aria-labelledby"), "dlg-title");
    assert.equal(await p.locator("dialog #dlg-title").count(), 1);
    await p.keyboard.press("Escape");

    // P0-03 & P1-20: #pairs-* value preserved across storage refresh + inline validation
    await p.locator('[data-a="amt:10"]').click();
    await p.locator('[data-a="review"]').click();
    await p.locator('[data-a="send"]').click();
    await p.locator(".result.ok").waitFor();
    await p.locator('[data-a="side:1"]').click();
    await p.locator('[data-a="amt:10"]').click();
    await p.locator('[data-a="review"]').click();
    await p.locator('[data-a="send"]').click();
    await p.locator(".result.ok").waitFor();

    await p.locator('[data-a="nav:my"]').click();
    await p.waitForSelector("#pairs-0");
    await p.locator("#pairs-0").fill("2");
    await p.evaluate(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "pm5.4-A" }));
    });
    assert.equal(await p.locator("#pairs-0").inputValue(), "2");

    // P1-20 invalid merge value disables button & shows inline error
    await p.locator("#pairs-0").fill("999");
    assert.equal(await p.locator('[data-a="mergeDlg:0"]').isDisabled(), true);
    assert.equal(await p.locator("#pairs-err-0").isVisible(), true);
    await p.locator("#pairs-0").fill("2");
    assert.equal(await p.locator('[data-a="mergeDlg:0"]').isDisabled(), false);

    // P0-10: Unpriced positions show "—" + "無參考價" (never "0.00 U") in both my() and wallet()
    await p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pm5.4-A"));
      // Keep beta's position on m0, remove fills & opposing bids so both last and sell are unpriced
      s.ms[0].fills = [];
      s.ms[0].orders = [];
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
      window.dispatchEvent(new StorageEvent("storage", { key: "pm5.4-A" }));
    });
    const mySumText = await p.locator(".sum").innerText();
    assert.match(mySumText, /—/);
    assert.match(mySumText, /個部位無參考價/);
    assert.doesNotMatch(
      await p.locator(".sum > div").nth(2).innerText(),
      /0\.00\s*U/,
    );
    await p.locator('[data-a="sn:wallet"]:visible').first().click();
    await p.waitForSelector(".wallet");
    const walRefText = await p.locator(".wallet .sum > div").nth(1).innerText();
    assert.match(walRefText, /—/);
    assert.match(walRefText, /無參考價/);

    assert.deepEqual(errors, []);
    await ctx.close();
    console.log("BATCH 1 TESTS OK");
  }

  // ------------------------------------------------------------
  // 2) Batch 2: Cancel & Edit confirm dialogs + races, 3-row live-update matrix + concurrent commit,
  //             Guest login price preservation, ?m=0 defaultBudget, P1-08/09/10/12/13
  // ------------------------------------------------------------
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const p = await ctx.newPage();
    const p2 = await ctx.newPage();
    const errors = [];
    for (const pg of [p, p2]) pg.on("pageerror", (e) => errors.push(e.message));

    // P0-08 & P1-13: Guest login preserves typed limit price & qty; hides 0.00 U balance in limit mode
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=guest&m=0`);
    await p.waitForSelector('[data-a="mode:limit"]');
    await p.locator('[data-a="mode:limit"]').click();
    assert.doesNotMatch(await p.locator(".ticket").innerText(), /可用\s*0\.00\s*U/);
    await p.locator("#price").fill("0.42");
    await p.locator("#qty").fill("33");
    await p.locator('.ticket [data-a="login"]').click();
    assert.equal(await p.locator("#price").inputValue(), "0.42");
    assert.equal(await p.locator("#qty").inputValue(), "33");

    // P1-08: YES <-> NO keeps qty & ioc, refreshes price; Buy <-> Sell resets
    await p.locator("#ioc").check();
    await p.locator('[data-a="side:1"]').click();
    assert.equal(await p.locator("#qty").inputValue(), "33");
    assert.equal(await p.locator("#ioc").isChecked(), true);
    assert.notEqual(await p.locator("#price").inputValue(), "0.42");
    const look = () => p.evaluate(() => {
      const css = (q, k) => getComputedStyle(document.querySelector(q))[k];
      return {
        edge: css(".ticket", "borderTopColor"), wash: css(".ticket", "backgroundColor"),
        seg: css('.seg.big [aria-pressed="true"]', "backgroundImage"),
        tab: css('.mode-tabs [aria-pressed="true"]', "backgroundColor"),
        panel: css(".mode-panel", "backgroundColor"),
        cta: document.querySelector('[data-a="review"]').textContent,
      };
    });
    const buyLook = await look();
    await p.locator('[data-a="sell"]').click();
    // Direction recolors the whole ticket; the order-type tab stays neutral and joined to its fields.
    const sellLook = await look();
    for (const k of ["edge", "wash", "seg", "cta"]) assert.notEqual(buyLook[k], sellLook[k], `${k} must change with direction`);
    assert.equal(buyLook.tab, sellLook.tab);
    assert.equal(sellLook.tab, sellLook.panel);
    assert.match(sellLook.cta, /賣出 NO|sell NO/);
    // P1-09: freeQ === 0 disables sell #qty input
    assert.equal(await p.locator("#qty").isDisabled(), true);

    // P1-10 / R1222.9: a limit buy is charged up front incl. peak fee (10 @ 0.60 => 6.10 U), unused part refunded
    await p.locator('[data-a="buy"]').click();
    await p.locator('[data-a="side:0"]').click();
    await p.locator("#ioc").uncheck();
    await p.locator("#price").fill("0.60");
    await p.locator("#qty").fill("10");
    await p.locator('[data-a="review"]').click();
    const dlgTxt = await p.locator("dialog").innerText();
    assert.match(dlgTxt, /先扣款|Charged on submit/);
    assert.doesNotMatch(dlgTxt, /本次支出[^\n]*\n?\s*0\.00/);
    assert.doesNotMatch(dlgTxt, /凍結|保留款|freeze|reserved/i);
    assert.match(dlgTxt, /6\.10\s*U/);
    assert.match(dlgTxt, /0\.10/);
    await p.keyboard.press("Escape");

    // P1-10: balance check in pm5-book.js (6.05 U fails for 10@0.60; 6.10 U succeeds & rests principal 6.00 U)
    const peakCheck = await p.evaluate(async () => {
      const { initial, order, available, U } = await import("/client/polymarket/pm5-book.js");
      const s1 = initial("A");
      s1.ms[2].orders = [];
      s1.cash[0] = 6050000;
      let rejected = false;
      try { order(s1, 2, 0, 0, false, 60, 10, false); } catch (e) { rejected = e.message === "balance"; }
      const s2 = initial("A");
      s2.ms[2].orders = [];
      s2.cash[0] = 6100000;
      const r2 = order(s2, 2, 0, 0, false, 60, 10, false);
      return { rejected, left: r2.left, availAfter: available(s2, 0), qty0: s2.ms[2].orders[0]?.qty0 };
    });
    assert.equal(peakCheck.rejected, true, "6.05 U must reject 10@0.60 limit buy (needs a 6.10 U charge)");
    assert.equal(peakCheck.left, 10);
    assert.equal(peakCheck.availAfter, 100000, "Resting order must hold principal 6.00 U only, releasing 0.10 U");
    assert.equal(peakCheck.qty0, 10, "Order must track original qty0");

    // P0-09: ?m=0 deep link uses defaultBudget() when balance is 15 U
    await p.evaluate(async () => {
      const { initial } = await import("/client/polymarket/pm5-book.js");
      const s = JSON.parse(localStorage.getItem("pm5.4-A") || "null") || initial("A");
      s.cash[1] = 15 * 1000000;
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
    });
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta&m=0`);
    await p.waitForSelector("#amt");
    assert.equal(await p.locator("#amt").inputValue(), "10");

    // Reset state for cancel/edit/concurrent tests
    await p.evaluate(() => localStorage.removeItem("pm5.4-A"));
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta&m=0`);
    await p.waitForSelector('[data-a="mode:limit"]');

    // Place resting limit buy (20 @ 0.50)
    await p.locator('[data-a="mode:limit"]').click();
    await p.locator("#price").fill("0.50");
    await p.locator("#qty").fill("20");
    await p.locator('[data-a="review"]').click();
    await p.locator('[data-a="send"]').click();
    await p.locator(".result.wait").waitFor();

    // P0-05: Single-order cancel opens confirmation dialog (does NOT silently cancel)
    await p.locator('[data-a="mytab:orders"]').click();
    await p.waitForSelector('[data-a^="cancel:0:"]');
    const ordTxt = await p.locator(".mybody").innerText();
    assert.match(ordTxt, /已成交\s*0\s*\/\s*20/); // P1-21
    await p.locator('[data-a^="cancel:0:"]').first().click();
    await p.locator("dialog[open]").waitFor();
    assert.match(await p.locator("dialog").innerText(), /確認撤銷/);
    assert.equal(
      await p.evaluate(() => JSON.parse(localStorage.getItem("pm5.4-A")).ms[0].orders.filter((o) => o.u === 1).length),
      1,
    );
    await p.locator('dialog button[value="x"]').last().click(); // Keep order
    assert.equal(
      await p.evaluate(() => JSON.parse(localStorage.getItem("pm5.4-A")).ms[0].orders.filter((o) => o.u === 1).length),
      1,
    );

    // P0-06: Edit opens confirm dialog + handles fully-filled race cleanly
    await p.locator('[data-a^="edit:0:"]').first().click();
    await p.locator("dialog[open]").waitFor();
    assert.match(await p.locator("dialog").innerText(), /重新排隊/);
    assert.equal(
      await p.evaluate(() => JSON.parse(localStorage.getItem("pm5.4-A")).ms[0].orders.filter((o) => o.u === 1).length),
      1,
    );
    // Simulate order fully filling before user confirms edit
    await p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pm5.4-A"));
      const o = s.ms[0].orders.find((x) => x.u === 1);
      s.ms[0].orders = s.ms[0].orders.filter((x) => x !== o);
      s.ms[0].fills.unshift({
        ref: "F99-" + o.n,
        makerOrder: o.n,
        revision: 1,
        source: "member",
        maker: 1,
        makerSide: o.d,
        makerSell: false,
        taker: 0,
        d: 1 - o.d,
        sell: false,
        p: 50,
        q: o.q,
        f: 200000,
        seq: 99,
        time: s.now,
      });
      s.ms[0].pos[1][o.d] += o.q;
      s.ms[0].pos[0][1 - o.d] += o.q;
      s.ms[0].pot += o.q * 1000000;
      const cost = o.q * 50 * 10000;
      s.ledger.unshift({ u: 1, type: "買入", delta: -cost, before: s.cash[1], after: s.cash[1] - cost, ref: "F99-" + o.n, time: s.now, market: 0 });
      s.cash[1] -= cost;
      const cost0 = o.q * 50 * 10000;
      s.ledger.unshift({ u: 0, type: "買入", delta: -cost0, before: s.cash[0], after: s.cash[0] - cost0, ref: "F99-" + o.n, time: s.now, market: 0 });
      s.cash[0] -= cost0;
      s.ledger.unshift({ u: 0, type: "手續費", delta: -200000, before: s.cash[0], after: s.cash[0] - 200000, ref: "F99-" + o.n, time: s.now, market: 0 });
      s.cash[0] -= 200000;
      s.fees += 200000;
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
    });
    await p.locator('[data-a^="doEdit:0:"]').click();
    await p.locator("dialog[open]").waitFor();
    assert.match(await p.locator("dialog").innerText(), /已全部成交/);
    assert.equal(await p.locator('dialog [data-a^="fq:"]').count(), 1);
    await p.keyboard.press("Escape");

    // P0-06 partly-filled edit race: prefills remaining qty only + explains in #ticket-msg
    await p.evaluate(() => localStorage.removeItem("pm5.4-A"));
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta&m=2`);
    await p.locator('[data-a="mode:limit"]').first().click();
    await p.locator("#price").fill("0.50");
    await p.locator("#qty").fill("20");
    await p.locator('[data-a="review"]').click();
    await p.locator('[data-a="send"]').click();
    await p.locator(".result.wait").waitFor();
    await p.locator('[data-a="mytab:orders"]').click();
    await p.locator('[data-a^="edit:2:"]').first().click();
    await p.locator("dialog[open]").waitFor();
    await p.evaluate(async () => {
      const { order } = await import("/client/polymarket/pm5-book.js");
      const s = JSON.parse(localStorage.getItem("pm5.4-A"));
      order(s, 2, 0, 1, false, 50, 5, true); // fills 5 of beta's 20 resting YES@0.50
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
    });
    await p.locator('[data-a^="doEdit:2:"]').click();
    await p.waitForSelector("#qty");
    assert.equal(await p.locator("#qty").inputValue(), "15");
    assert.match(await p.locator("#ticket-msg").innerText(), /已先成交\s*5\s*份/);

    // P2-13: Demo reset uses <dialog> instead of window.confirm
    await p.locator("#demo-fab").click();
    await p.locator('[data-a="reset"]').click();
    await p.locator("dialog[open]").waitFor();
    assert.equal(await p.locator('dialog [data-a="doReset"]').count(), 1);
    await p.locator('dialog [data-a="doReset"]').click();
    await p.waitForSelector("#list");

    // P0-07: 3-row live-update matrix + concurrent two-tab commit()
    await p.evaluate(() => localStorage.removeItem("pm5.4-A"));
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta&m=0`);
    await p.waitForSelector('[data-a="review"]');
    await p2.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=alpha&m=1`);
    await p2.waitForSelector('[data-a="review"]');

    // Both tabs open review modal on DIFFERENT markets (m0 vs m1)
    await p.locator('[data-a="amt:10"]').click();
    await p.locator('[data-a="review"]').click();
    await p.locator("dialog[open]").waitFor();

    await p2.locator('[data-a="amt:10"]').click();
    await p2.locator('[data-a="review"]').click();
    await p2.locator("dialog[open]").waitFor();

    // Tab 2 submits on m1 -> storage event fires on Tab 1 (unrelated market m1)
    await p2.locator('[data-a="send"]').click();
    await p2.locator(".result.ok").waitFor();

    // Row (a): Tab 1's confirm modal on m0 MUST remain open and submit enabled!
    assert.equal(await p.locator("dialog").evaluate((d) => d.open), true);
    assert.equal(await p.locator('dialog [data-a="send"]').isDisabled(), false);

    // Concurrent commit: Tab 1 submits m0 -> BOTH m0 and m1 trades must exist!
    await p.locator('dialog [data-a="send"]').click();
    await p.locator(".result.ok").waitFor();
    const afterBoth = await p.evaluate(() => JSON.parse(localStorage.getItem("pm5.4-A")));
    assert.ok(afterBoth.ms[0].fills.length > 0, "m0 fill kept");
    assert.ok(afterBoth.ms[1].fills.length > 0, "m1 fill kept");

    // Row (c): Same-market pause invalidates open modal & moves focus to inline reason
    await p.locator('[data-a="amt:10"]').click();
    await p.locator('[data-a="review"]').click();
    await p.locator('dialog [data-a="send"]').focus();
    await p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pm5.4-A"));
      s.ms[0].paused = true;
      s.ms[0].hold = true;
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
      window.dispatchEvent(new StorageEvent("storage", { key: "pm5.4-A" }));
    });
    assert.equal(await p.locator("dialog").evaluate((d) => d.open), true);
    assert.equal(await p.locator('dialog [data-a="send"]').count(), 0);
    assert.equal(await p.evaluate(() => document.activeElement?.id), "dlg-live-msg");
    await p.keyboard.press("Escape");

    // P1-12: PENDING_HOLD state helper renders card & disables review
    await p.evaluate(() => localStorage.removeItem("pm5.4-A"));
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta&m=0`);
    await p.evaluate(() => {
      window.__pm5PendingHold({ i: 0, ref: "A-H99", d: 0, sell: false, p: 60, q: 10, startedAt: Date.now(), status: "checking" });
    });
    assert.equal(await p.locator(".pending-hold").count(), 1);
    assert.equal(await p.locator('[data-a="review"]').isDisabled(), true);

    assert.deepEqual(errors, []);
    await ctx.close();
    console.log("BATCH 2 TESTS OK");
  }

  // ------------------------------------------------------------
  // 3) Batch 4: Void card label (P1-02), Rules metadata (P1-03), Orphan filter (P1-04),
  //             Loading/error (P1-05), IME + Esc (P1-16/P2-05), Unified countdown (P1-17), lang attr (P1-22)
  // ------------------------------------------------------------
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));

    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta`);
    await p.waitForSelector("#list");

    // P1-02: Void card checks m.paid.void before m.paid.d (-1 is truthy!)
    await p.evaluate(async () => {
      const { initial } = await import("/client/polymarket/pm5-book.js");
      const s = JSON.parse(localStorage.getItem("pm5.4-A") || "null") || initial("A");
      s.ms[0].paid = { id: "void", d: -1, void: true, due: [0, 0, 0, 0], amounts: [0, 0, 0, 0], states: ["paid", "paid", "paid", "paid"], at: s.now };
      s.ms[1].paid = { id: "1-1", d: 1, due: [0, 0, 0, 0], amounts: [0, 0, 0, 0], states: ["paid", "paid", "paid", "paid"], at: s.now };
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
      window.dispatchEvent(new StorageEvent("storage", { key: "pm5.4-A" }));
    });
    await p.selectOption("#status", "settled");
    const bands = await p.locator(".q-band").allInnerTexts();
    assert.ok(bands.some((t) => /已作廢.*0\.50 U/.test(t)), "Void band should render void text, got: " + bands.join(" | "));
    assert.ok(bands.some((t) => /✓ 結果 NO.*1\.00 U/.test(t)), "Settled band should show winner NO, got: " + bands.join(" | "));

    // P1-04: Orphan cat resets to All when entering transfer
    await p.evaluate(() => localStorage.removeItem("pm5.4-A"));
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta`);
    await p.evaluate(async () => {
      const { initial } = await import("/client/polymarket/pm5-book.js");
      const s = JSON.parse(localStorage.getItem("pm5.4-A") || "null") || initial("A");
      s.ms[0].visible = false;
      s.ms[0].transferOnly = true;
      s.ms[0].pot = 10 * 1000000;
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
      window.dispatchEvent(new StorageEvent("storage", { key: "pm5.4-A" }));
    });
    await p.locator('[data-a="cat:娛樂"]').click();
    await p.selectOption("#status", "transfer");
    assert.match(await p.locator("#list").innerText(), /藍隊會贏得冠軍嗎？/);

    // P1-05: Loading skeleton & error retry
    await p.evaluate(() => window.__pm5SetLoadState("loading"));
    assert.equal(await p.locator(".ev.skel").count(), 3);
    await p.evaluate(() => window.__pm5SetLoadState("error"));
    await p.locator('[data-a="retryLoad"]').click();
    assert.ok((await p.locator(".ev:not(.skel)").count()) >= 1);

    // P1-16 & P2-05: IME guard & Esc clear
    await p.evaluate(() => localStorage.removeItem("pm5.4-A"));
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta`);
    await p.locator("#q").focus();
    await p.evaluate(() => {
      const q = document.getElementById("q");
      q.dispatchEvent(new CompositionEvent("compositionstart"));
      q.value = "ㄌㄢ";
      q.dispatchEvent(new InputEvent("input", { bubbles: true, isComposing: true }));
    });
    await p.waitForTimeout(250);
    assert.ok((await p.locator(".ev").count()) >= 1, "IME composing must not flash empty");
    await p.locator("#q").fill("藍隊");
    await p.locator("#q").press("Enter");
    assert.equal(await p.locator(".q-title").count(), 1);
    await p.locator("#q").press("Escape");
    assert.equal(await p.locator("#q").inputValue(), "");
    assert.ok((await p.locator(".q-title").count()) >= 2);

    // P1-17: Unified final-hour countdown (<1 分) on card & detail
    await p.evaluate(async () => {
      const { initial } = await import("/client/polymarket/pm5-book.js");
      const s = JSON.parse(localStorage.getItem("pm5.4-A") || "null") || initial("A");
      s.now = s.ms[0].source.tradeClose - 30000;
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
      window.dispatchEvent(new StorageEvent("storage", { key: "pm5.4-A" }));
    });
    assert.match(await p.locator(".q-meta").first().innerText(), /<1 分後截止/);
    await p.locator('[data-a="open:0:0"]').first().click();
    assert.match(await p.locator("p.when").innerText(), /<1 分後截止/);

    // P1-03: Full rules show eventStart, receivedAt, and resolution criteria placeholder
    await p.locator('details[data-k="rules"] summary').click();
    const rulesTxt = await p.locator('details[data-k="rules"]').innerText();
    assert.match(rulesTxt, /判定規則待供應商提供/);
    assert.match(rulesTxt, /事件開始/);
    assert.match(rulesTxt, /來源更新/);

    // P1-22: lang="zh-TW" on title when UI is EN on Site A
    await p.selectOption("#top-lang", "en");
    assert.equal(await p.locator("h1.d-h1").getAttribute("lang"), "zh-TW");

    assert.deepEqual(errors, []);
    await ctx.close();
    console.log("BATCH 4 TESTS OK");
  }

  // ------------------------------------------------------------
  // 4) Batch 3: Viewports (320-1440), mobile detail fold, desktop sticky CTA,
  //             confirm dialog sticky footer, 0px CLS, touch targets, WCAG AA contrast
  // ------------------------------------------------------------
  {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));

    // Overflow across 320, 375, 390, 768, 1024, 1280, 1440 (zh-TW & en)
    for (const loc of ["zh-TW", "en"]) {
      await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta&lang=${loc}`);
      for (const w of [320, 375, 390, 768, 1024, 1280, 1440]) {
        await p.setViewportSize({ width: w, height: 800 });
        const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(ov <= 0, `Horizontal overflow ${ov}px at ${w}px (${loc})`);
      }
    }

    // P0-16: 320x568 EN search width & first card YES/NO above nav (507px)
    await p.setViewportSize({ width: 320, height: 568 });
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta&lang=en`);
    const qBox320 = await p.locator("#q").boundingBox();
    const pxBox320 = await p.locator(".px").first().boundingBox();
    metrics.en320SearchWidth = Math.round(qBox320.width);
    metrics.en320FirstPxBottom = Math.round(pxBox320.y + pxBox320.height);
    assert.ok(qBox320.width >= 180, `Expected #q >= 180px at 320px EN, got ${qBox320.width}`);
    assert.ok(pxBox320.y + pxBox320.height <= 507, `First card YES/NO bottom ${pxBox320.y + pxBox320.height} > 507`);

    // P1-06: 0 px CLS when list-bar flips normal <-> dirty
    const gridBefore = await p.locator(".grid").boundingBox();
    await p.evaluate(async () => {
      const { initial } = await import("/client/polymarket/pm5-book.js");
      const s = JSON.parse(localStorage.getItem("pm5.4-A") || "null") || initial("A");
      // Swap m0 and m1 volume/ask to force dirty reorder banner
      s.ms[0].orders = [];
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
      window.dispatchEvent(new StorageEvent("storage", { key: "pm5.4-A" }));
    });
    const gridAfter = await p.locator(".grid").boundingBox();
    metrics.dirtyClsPx = Math.abs(Math.round(gridAfter.y - gridBefore.y));
    assert.equal(metrics.dirtyClsPx, 0, `Expected 0px CLS on dirty update, got ${metrics.dirtyClsPx}`);

    // Reset state
    await p.evaluate(() => localStorage.removeItem("pm5.4-A"));

    // P0-11: Mobile detail 375x667 (zh-TW & en): BOTH YES & NO .side buttons above bottom nav (607px)
    for (const loc of ["zh-TW", "en"]) {
      await p.setViewportSize({ width: 375, height: 667 });
      await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta&lang=${loc}&m=0`);
      await p.waitForSelector(".side");
      const sides = await p.locator(".side").evaluateAll((els) => els.map((e) => {
        const r = e.getBoundingClientRect();
        return { top: Math.round(r.top), bottom: Math.round(r.bottom) };
      }));
      const navTop = await p.locator(".bottom").evaluate((e) => Math.round(e.getBoundingClientRect().top));
      metrics[`mobile375_${loc}_sidesBottom`] = Math.max(...sides.map((s) => s.bottom));
      metrics[`mobile375_${loc}_navTop`] = navTop;
      assert.ok(
        sides.every((s) => s.bottom <= navTop),
        `At 375x667 (${loc}), YES/NO side bottom ${JSON.stringify(sides)} exceeds navTop ${navTop}`,
      );
    }

    // P0-13: Confirm dialog submit button visible at 375x667 EN limit
    await p.setViewportSize({ width: 375, height: 667 });
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta&lang=en&m=0`);
    await p.locator('[data-a="mode:limit"]').click();
    await p.locator('[data-a="review"]').click();
    await p.locator("dialog[open]").waitFor();
    const sendBox375 = await p.locator('dialog [data-a="send"]').boundingBox();
    metrics.dlg375EnLimitSendBottom = Math.round(sendBox375.y + sendBox375.height);
    assert.ok(sendBox375.y + sendBox375.height <= 667, `Confirm CTA bottom ${sendBox375.y + sendBox375.height} > 667`);
    await p.keyboard.press("Escape");

    // P0-12: Desktop .d-ticket CTA visible at 1280x720, 1024x768, 1280x800 EN limit, 1280x900
    for (const [w, h, loc, lim] of [
      [1280, 720, "zh-TW", false],
      [1024, 768, "zh-TW", false],
      [1280, 800, "en", true],
      [1280, 900, "zh-TW", false],
    ]) {
      await p.setViewportSize({ width: w, height: h });
      await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta&lang=${loc}&m=0`);
      if (lim) await p.locator('[data-a="mode:limit"]').click();
      const btnBox = await p.locator('[data-a="review"]').boundingBox();
      metrics[`desktop_${w}x${h}_${loc}${lim ? "_lim" : ""}_ctaBottom`] = Math.round(btnBox.y + btnBox.height);
      assert.ok(
        btnBox.y + btnBox.height <= h,
        `Desktop CTA bottom ${btnBox.y + btnBox.height} exceeds ${h} at ${w}x${h}`,
      );
    }

    // P0-15 & P1-01: Touch targets >= 44px on tablet (768px) & min label >= 12px
    await p.setViewportSize({ width: 768, height: 1024 });
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta`);
    const chipH768 = (await p.locator(".chip").first().boundingBox()).height;
    const itabH768 = (await p.locator(".itabs button").first().boundingBox()).height;
    metrics.tablet768ChipHeight = Math.round(chipH768);
    assert.ok(chipH768 >= 44, `Tablet chip height ${chipH768} < 44`);
    assert.ok(itabH768 >= 44, `Tablet itab height ${itabH768} < 44`);
    const minFont = await p.evaluate(() => {
      const els = [...document.querySelectorAll("span.st, .bottom button, .q-meta, .list-foot, .chip")];
      return Math.min(...els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
    });
    metrics.minLabelFontPx = Math.round(minFont * 10) / 10;
    assert.ok(minFont >= 12, `Min label font ${minFont}px < 12px`);

    // P0-14: Contrast checks in dark & light themes (unselected .side, gold on gold-bg, muted on panel)
    await p.setViewportSize({ width: 1280, height: 800 });
    for (const theme of ["dark", "light"]) {
      await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta&m=0`);
      await p.evaluate((th) => {
        const pref = JSON.parse(localStorage.getItem("pm5.4-pref") || "{}");
        pref.theme = th;
        localStorage.setItem("pm5.4-pref", JSON.stringify(pref));
      }, theme);
      await p.reload();
      await p.waitForSelector(".side");
      const c = await p.evaluate(() => {
        const unsel = document.querySelector('.side[aria-pressed="false"]');
        const unselB = unsel.querySelector("b");
        const unselSm = unsel.querySelector("small");
        const itabAct = document.querySelector('.itabs [aria-current]');
        return {
          sideBg: getComputedStyle(unsel).backgroundColor,
          sideValFg: getComputedStyle(unselB).color,
          sideSmFg: getComputedStyle(unselSm).color,
          sideOpacity: parseFloat(getComputedStyle(unsel).opacity),
          tabFg: getComputedStyle(itabAct).color,
          tabBg: getComputedStyle(itabAct).backgroundColor,
        };
      });
      const sideValRatio = contrastRatio(c.sideValFg, c.sideBg);
      const sideSmRatio = contrastRatio(c.sideSmFg, c.sideBg);
      const tabRatio = contrastRatio(c.tabFg, c.tabBg);
      metrics[`contrast_${theme}_unselSideVal`] = Math.round(sideValRatio * 100) / 100;
      metrics[`contrast_${theme}_unselSideSm`] = Math.round(sideSmRatio * 100) / 100;
      metrics[`contrast_${theme}_activeTabGold`] = Math.round(tabRatio * 100) / 100;
      assert.equal(c.sideOpacity, 1, `Unselected .side opacity must be 1 (${theme})`);
      assert.ok(sideValRatio >= 4.5, `${theme} unselected .side price contrast ${sideValRatio} < 4.5`);
      assert.ok(sideSmRatio >= 4.5, `${theme} unselected .side small contrast ${sideSmRatio} < 4.5`);
      assert.ok(tabRatio >= 4.5, `${theme} active gold tab contrast ${tabRatio} < 4.5`);
    }

    assert.deepEqual(errors, []);
    await ctx.close();
    console.log("BATCH 3 & METRICS OK:", JSON.stringify(metrics));
  }

  // ------------------------------------------------------------
  // 5) Claude Diff Review Regressions: S1-S6 + M1-M5
  // ------------------------------------------------------------
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 500 } });
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));

    // S6: Browser Back returns to saved scroll offset (250px), not 0; M2: .q-title >= 44px at 390px
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta`);
    await p.waitForSelector(".q-title");
    const qTitleBox = await p.locator(".q-title").first().boundingBox();
    assert.ok(qTitleBox.height >= 44, `M2: .q-title height ${qTitleBox.height} < 44 at 390px`);
    await p.evaluate(() => window.scrollTo(0, 250));
    const beforeScroll = await p.evaluate(() => window.scrollY);
    assert.ok(beforeScroll >= 180, `Expected scrollable list >= 180px at 390x500, got ${beforeScroll}`);
    await p.locator('[data-a="open:0:0"]').first().click();
    await p.waitForSelector(".d-h1");
    await p.goBack();
    await p.waitForSelector("#list");
    await p.waitForTimeout(80);
    const afterBackScroll = await p.evaluate(() => window.scrollY);
    assert.ok(
      Math.abs(afterBackScroll - beforeScroll) <= 20,
      `S6: Expected Back scrollY near ${beforeScroll}, got ${afterBackScroll}`,
    );

    // S5: Browser Back never carries market 2's limit price/qty onto market 0
    await p.setViewportSize({ width: 1280, height: 800 });
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta`);
    await p.locator('[data-a="open:0:0"]').first().click();
    await p.locator('[data-a="mode:limit"]').first().click();
    await p.locator("#price").fill("0.42");
    await p.locator("#qty").fill("33");
    await p.locator('[data-a="nav:home"]').first().click();
    await p.locator('[data-a="open:2:0"]').first().click();
    await p.locator('[data-a="mode:limit"]').first().click();
    await p.locator("#price").fill("0.91");
    await p.locator("#qty").fill("7");
    await p.goBack(); // back to home
    await p.waitForSelector("#list");
    await p.goBack(); // back to m0
    await p.waitForSelector("#price");
    assert.equal(await p.locator("#price").inputValue(), "0.42", "S5: m0 must keep its own 0.42 price");
    assert.equal(await p.locator("#qty").inputValue(), "33", "S5: m0 must keep its own 33 qty");

    // S1: Once p.invalid is true (e.g. visibilitychange), a later valid storage update NEVER re-enables submit
    await p.evaluate(() => localStorage.removeItem("pm5.4-A"));
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta&m=0`);
    await p.locator('[data-a="amt:10"]').click();
    await p.locator('[data-a="review"]').click();
    await p.locator("dialog[open]").waitFor();
    await p.evaluate(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    assert.equal(await p.locator('dialog [data-a="send"]').isDisabled(), true);
    assert.equal(await p.locator('dialog [data-a="recalc"]').count(), 1);
    // Add another member's valid order on m0 and fire storage event
    await p.evaluate(async () => {
      const { initial, order } = await import("/client/polymarket/pm5-book.js");
      const s = JSON.parse(localStorage.getItem("pm5.4-A") || "null") || initial("A");
      order(s, 0, 0, 1, false, 45, 20, false);
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
      window.dispatchEvent(new StorageEvent("storage", { key: "pm5.4-A" }));
    });
    assert.equal(
      await p.locator('dialog [data-a="send"]').isDisabled(),
      true,
      "S1: Submit must remain disabled after storage update until recalc is clicked",
    );
    await p.locator('dialog [data-a="recalc"]').click();
    assert.equal(await p.locator('dialog [data-a="send"]').isDisabled(), false);

    // S2: PENDING_HOLD blocks open review modal & checkHold does NOT unlock on unrelated fill
    await p.evaluate(() => {
      window.__pm5PendingHold({ i: 0, ref: "REQ-HOLD-999", d: 1, sell: false, p: 33, q: 99, startedAt: Date.now() - 5000, status: "checking" });
    });
    assert.equal(
      await p.locator('dialog [data-a="send"]').count(),
      0,
      "S2: Pending hold must disable/block open review modal submit",
    );
    await p.keyboard.press("Escape");
    // Unrelated YES fill on m0 must NOT unlock REQ-HOLD-999
    await p.evaluate(async () => {
      const { order } = await import("/client/polymarket/pm5-book.js");
      const s = JSON.parse(localStorage.getItem("pm5.4-A"));
      order(s, 0, 1, 0, false, 60, 5, true);
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
    });
    await p.locator('[data-a="checkHold"]').click();
    assert.equal(await p.locator(".pending-hold").count(), 1, "S2: Unrelated fill must not clear pending hold");
    assert.equal(await p.locator('[data-a="review"]').isDisabled(), true);
    // Matching ref clears hold
    await p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pm5.4-A"));
      s.ms[0].fills[0].clientRef = "REQ-HOLD-999";
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
    });
    await p.locator('[data-a="checkHold"]').click();
    assert.equal(await p.locator(".pending-hold").count(), 0, "S2: Matching request ref clears pending hold");

    // S3: Merge drafts stay clean after merge, after share lock, and never cross accounts
    await p.evaluate(async () => {
      const { initial, order } = await import("/client/polymarket/pm5-book.js");
      const s = initial("A");
      // Give beta 9 YES and 9 NO on m0, and alpha 5 YES and 5 NO on m0
      order(s, 0, 1, 0, false, 60, 9, true);
      order(s, 0, 1, 1, false, 45, 9, true);
      order(s, 0, 0, 0, false, 60, 5, true);
      order(s, 0, 0, 1, false, 45, 5, true);
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
    });
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta`);
    await p.locator('[data-a="nav:my"]').click();
    await p.waitForSelector("#pairs-0");
    assert.equal(await p.locator("#pairs-0").inputValue(), "9");
    // Lock 3 YES shares while #pairs-0 is untouched -> must update to 6 with no error
    await p.evaluate(async () => {
      const { order } = await import("/client/polymarket/pm5-book.js");
      const s = JSON.parse(localStorage.getItem("pm5.4-A"));
      order(s, 0, 1, 0, true, 90, 3, false);
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
      window.dispatchEvent(new StorageEvent("storage", { key: "pm5.4-A" }));
    });
    assert.equal(await p.locator("#pairs-0").inputValue(), "6", "S3: Untouched field updates when shares lock");
    assert.equal(await p.locator('[data-a="mergeDlg:0"]').isDisabled(), false);
    // Merge 4 of 6 -> field must update to remaining 2 (not stay stuck at 4!)
    await p.locator("#pairs-0").fill("4");
    await p.locator('[data-a="mergeDlg:0"]').click();
    await p.locator('[data-a="doMerge:0:4"]').click();
    await p.waitForSelector("#pairs-0");
    assert.equal(await p.locator("#pairs-0").inputValue(), "2", "S3: After merging 4/6, input updates to 2");
    // Type 1 as beta, switch to alpha via demo panel -> alpha must see 5 (never beta's 1!)
    await p.locator("#pairs-0").fill("1");
    await p.locator("#demo-fab").click();
    await p.selectOption("#user", "0");
    await p.locator('[data-a="demo:close"]').click();
    assert.equal(await p.locator("#pairs-0").inputValue(), "5", "S3: Switching user must never leak merge draft");

    // M3: Focus after single-order cancel does not fall to <body>
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta`);
    await p.locator('[data-a="nav:my"]').click();
    await p.locator('[data-a="mytab:orders"]').click();
    await p.locator('[data-a^="cancel:0:"]').first().click();
    await p.locator('[data-a^="doCancel:0:"]').click();
    const activeTagAfterCancel = await p.evaluate(() => document.activeElement?.tagName);
    assert.notEqual(activeTagAfterCancel, "BODY", "M3: Focus must not drop to <body> after cancel");

    // S4: Mid-debounce storage update keeps raw typed text in #q; IME never gets stuck
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta`);
    await p.locator("#q").focus();
    await p.locator("#q").fill("藍隊");
    // Immediately trigger storage update BEFORE 180ms debounce fires
    await p.evaluate(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "pm5.4-A" }));
    });
    assert.equal(await p.locator("#q").inputValue(), "藍隊", "S4: Mid-debounce re-render must not wipe #q");
    await p.waitForTimeout(240);
    assert.equal(await p.locator("#q").inputValue(), "藍隊");
    assert.equal(await p.locator(".q-title").count(), 1);
    // Simulate compositionstart + forced re-render -> composing resets and typing still works
    await p.evaluate(() => {
      const q = document.getElementById("q");
      q.dispatchEvent(new CompositionEvent("compositionstart"));
    });
    await p.locator('[data-a="adv"]').click();
    await p.locator("#q").fill("晨光");
    await p.locator("#q").press("Enter");
    assert.equal(await p.locator(".q-title").count(), 1, "S4: Search works after re-render during composition");

    // M1: Leaving transfer via Saved (收藏) prunes orphaned hidden category
    await p.evaluate(async () => {
      const { initial } = await import("/client/polymarket/pm5-book.js");
      const s = initial("A");
      for (const idx of [0, 1]) {
        s.ms[idx].visible = false;
        s.ms[idx].transferOnly = true;
        s.ms[idx].pot = 10 * 1000000;
      }
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
      const pref = JSON.parse(localStorage.getItem("pm5.4-pref") || "{}");
      pref.fav = { "A:1": [2] }; // favorited m2 (娛樂); 體育 is absent from pub
      localStorage.setItem("pm5.4-pref", JSON.stringify(pref));
    });
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta`);
    await p.selectOption("#status", "transfer");
    await p.locator('[data-a="cat:體育"]').click();
    await p.locator('[data-a="fav"]').click();
    assert.equal(await p.locator(".q-title").count(), 1, "M1: Favorite in 娛樂 visible after leaving transfer");

    // M5: Switching sell side from 0-share side to held side repopulates default qty "1"
    await p.evaluate(async () => {
      const { initial, order } = await import("/client/polymarket/pm5-book.js");
      const s = initial("A");
      order(s, 0, 1, 0, false, 60, 5, true); // beta holds 5 YES, 0 NO
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
    });
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta&m=0&side=NO`);
    await p.locator('[data-a="sell"]').click();
    assert.equal(await p.locator("#qty").inputValue(), "");
    await p.locator('[data-a="side:0"]').click();
    assert.equal(await p.locator("#qty").inputValue(), "1", "M5: Switching from 0-share NO to held YES repopulates qty=1");

    // M4: Same-timestamp settlement payout sorts above earlier buy in wallet ledger
    await p.evaluate(async () => {
      const { initial, order, settle, advance } = await import("/client/polymarket/pm5-book.js");
      const s = initial("A");
      order(s, 0, 1, 0, false, 60, 10, true);
      const tBuy = s.ms[0].fills[0].time;
      advance(s, s.ms[0].source.officialEnd);
      settle(s, s.ms[0], "0-0");
      s.ms[0].paid.creditedAt[1] = tBuy;
      s.ms[0].paid.at = tBuy;
      localStorage.setItem("pm5.4-A", JSON.stringify(s));
    });
    await p.goto(`${baseUrl}/client/polymarket/self.html?site=A&user=beta&view=wallet`);
    const firstLedgerRow = await p.locator(".wallet tbody tr").first().innerText();
    assert.match(firstLedgerRow, /結算派付/, "M4: Same-timestamp payout should sort above buy");

    assert.deepEqual(errors, []);
    await ctx.close();
    console.log("S1-S6 + M1-M5 REGRESSION TESTS OK");
  }

  console.log("PM5_CLIENT_UI_ALL_OK");
} finally {
  await browser.close();
  server.close();
}
