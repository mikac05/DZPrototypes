// Member and back-office flows for corrections, limits, quote lifetime, order lifetime, trading rights and fee terms.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(process.env.PM_PLAYWRIGHT || "playwright");
const server = createServer(async (req, res) => {
  const p = new URL(req.url, "http://localhost").pathname;
  if (!/^\/(client|backoffice)\/polymarket\/[a-z0-9-]+\.(css|js|html)$/.test(p)) return res.writeHead(404).end();
  const type = { js: "text/javascript", html: "text/html", css: "text/css" }[p.split(".").pop()];
  try { res.setHeader("Content-Type", type + ";charset=utf-8"); res.end(await readFile("." + p)); } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "msedge" })).catch(() => chromium.launch({ channel: "chrome" }));
const U = 10000000; // one share on site A pays 10 INR, so amounts below read in face values
// Optional argument: part of a scene name, to run only that scene.
async function scene(name, fn) {
  if (process.argv[2] && !name.includes(process.argv[2])) return;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), errors = [];
  const p = await ctx.newPage(), o = await ctx.newPage();
  for (const a of [p, o]) { a.on("pageerror", (e) => errors.push(e.message)); a.setDefaultTimeout(5000); }
  await p.clock.install();
  const member = (q = "&view=market") => p.goto(`${url}/client/polymarket/self.html?site=A&user=beta${q}`);
  await member();
  await o.goto(`${url}/backoffice/polymarket/self.html`);
  const on = (a) => (v) => v.startsWith("mode:") ? a.selectOption("#ordtype", v.slice(5)) : a.locator(`[data-a="${v}"]`).first().click();
  const state = () => o.evaluate(() => JSON.parse(localStorage.getItem("pm5.8-A")));
  const buy = async (m = 0) => { for (const a of [`open:${m}:0`, "amt:1000", "review", "send"]) await on(p)(a); };
  // One case step in the back office: open the case, choose the action, fill the reason, confirm.
  const open = async (id) => { const back = o.locator(`dialog[open] [data-a="case-open:${id}"]`); await ((await back.count()) ? back : o.locator(`tr [data-a="case-open:${id}"]`)).click(); };
  const step = async (act, id, { d, reason = "Synthetic", fill } = {}) => {
    const tail = d === undefined ? "" : ":" + d;
    if (!(await o.locator(`dialog [data-a="case-act:${act}:${id}${tail}"]`).count())) await open(id);
    await on(o)(`case-act:${act}:${id}${tail}`);
    for (const [u, amount, basis] of fill || []) { const row = o.locator(`[data-member="${u}"]`); await row.locator(".adj-amount").fill(amount); if (basis) await row.locator(".adj-basis").fill(basis); }
    if (reason) await o.locator("#caseReason").fill(reason);
    if (await o.locator("#caseAck").count()) await o.locator("#caseAck").check();
    await on(o)(`case-do:${act}:${id}${tail}`);
  };
  const exit = () => o.keyboard.press("Escape");
  await fn({ p, o, step, open, exit, act: on(p), op: on(o), state, buy, member, text: (sel) => p.locator(sel).innerText() });
  assert.deepEqual(errors, [], name);
  await ctx.close();
  console.log("ok", name);
}
try {
  await Promise.all([
    scene("correction reaches the member", async ({ p, o, act, step, open, exit, op, state, buy, member, text }) => {
      await buy();
      await op("fab"); await op("sim-time"); await op("notice:1"); await op("fab");
      await member("&view=my"); await act("mytab:settle");
      assert.match(await text(".mybody"), /官方已更正為 NO，本站處理中/);
      await op("nav:reviews");
      const id = (await state()).cases[0].id;
      await open(id);
      assert.doesNotMatch(await o.locator("dialog").innerText(), /M-100/, "members stay masked");
      await step("adopt", id, { d: 1 });
      const z = await state();
      assert.equal(z.ms[0].final.d, 1);
      await step("adjust", id);
      const paid = await state();
      assert.equal(paid.cash[2] - z.cash[2], 100 * U, "the underpaid side is credited");
      assert.equal(paid.cash[1], z.cash[1], "the overpaid side is never debited by itself");
      await member("&view=my"); await act("mytab:settle");
      const body = await text(".mybody");
      assert.match(body, /結果改為 NO/);
      assert.match(body, /多領 ₹1,000\.00，不會自動扣款/);
      assert.doesNotMatch(body, /客服|申訴/); // no support cases or appeals (R1229.3)
      await member("&m=0");
      assert.match(await text(".d-ticket"), /官方結果為 NO/);
      await step("adjust", id, { fill: [[1, "-300"]] });
      assert.equal((await state()).cash[1], z.cash[1], "consent evidence is required");
      await open(id);
      await step("adjust", id, { reason: "Synthetic consent", fill: [[1, "-300", "Written consent"]] });
      await member("&view=wallet");
      assert.match(await text(".wallet"), /追回/);
      assert.match(await text(".wallet"), /會員同意返還/);
      assert.equal((await state()).cash[1], z.cash[1] - 30 * U);
      assert.equal((await state()).ops.auditLog[0].reason, "Synthetic consent");
      await op("case-act:close:" + id);
      assert.match(await o.locator("dialog").innerText(), /-₹700\.00[\s\S]*由租戶承擔/);
      await open(id);
      await step("close", id);
      const w = await state();
      assert.ok(w.cases[0].closedAt); assert.equal(w.cash[1], z.cash[1] - 30 * U, "closing never touches the wallet");
      assert.deepEqual(w.cases[0].log.map((e) => e.act), ["notice", "adopt", "adjust", "adjust", "close"], "every step leaves a record");
      assert.match(await o.locator(".case-log").innerText(), /結案[\s\S]*追回 ₹300\.00（Written consent）[\s\S]*補派 ₹1,000\.00[\s\S]*採用官方結果：NO[\s\S]*YES → NO/);
      assert.equal(await o.locator('[data-a^="case-act"]').count(), 0);
      await exit();
      await p.goto(`${url}/client/polymarket/self.html?site=A&user=beta&view=my&lang=en`); await act("mytab:settle");
      assert.match(await text(".mybody"), /result is now NO/);
    }),
    scene("rupee site: percent quotes, 10 INR a share (V33, V34)", async ({ p, o, act, op, text }) => {
      await p.goto(`${url}/client/polymarket/self.html?site=C&user=beta&lang=zh-TW&m=0&side=YES&ticket=1`);
      assert.match(await text("main"), /60%[\s\S]*₹6\.00[\s\S]*45%[\s\S]*₹4\.50/);
      assert.deepEqual(await p.locator('[data-a^="amt:"]').allInnerTexts(), ["100", "500", "1,000", "2,000"]);
      await act("mode:limit"); await p.locator("#qty").fill("5");
      for (const bad of ["42.5", "0", "100", ""]) {
        await p.locator("#price").fill(bad);
        assert.match(await text("#price-amt"), /一份總值 ₹10/, bad);
        const go = p.locator('[data-a="review"]').first();
        if (await go.isEnabled()) await go.click();
        assert.equal(await p.locator('dialog[open] [data-a="send"]').count(), 0, `limit "${bad}" must not reach the confirm dialog`);
      }
      await p.locator("#price").fill("42"); assert.match(await text("#price-amt"), /每份 ₹4\.20/);
      await act("mode:quick"); await act("amt:100"); await act("review");
      assert.match(await text("dialog[open]"), /60% · ₹6\.00[\s\S]*97\.54[\s\S]*2\.46/);
      await act("send");
      const z = await p.evaluate(() => JSON.parse(localStorage.getItem("pm5.8-C")));
      assert.equal(z.cash[1], (10000 - 97.536) * 1e6);
      await o.goto(`${url}/backoffice/polymarket/self.html?site=C&page=events`);
      assert.deepEqual((await o.locator("td.quotes").allInnerTexts()).map((x) => x.replace(/\s+/g, " ").trim()), ["YES 60% NO 45%", "YES 68% NO 37%", "YES — NO —"]);
      await op("nav:bets"); assert.match(await o.locator("main").innerText(), /60% × 16[\s\S]*每份 ₹6\.00/);
    }),
    scene("order details are read-only: no support cases or appeals (R1229.3)", async ({ p, o, act, op, state, buy, member, text }) => {
      await buy();
      const before = await state();
      await op("nav:bets");
      assert.doesNotMatch(await o.locator("body").innerText(), /客服|追單/);
      await o.locator('[data-a^="trace-order:"]').first().click();
      const d = o.locator("dialog[open]");
      assert.match(await d.innerText(), /委託明細[\s\S]*目前持倉[\s\S]*關聯成交明細/);
      assert.doesNotMatch(await d.innerText(), /客服|申訴/);
      assert.equal(await d.locator("input, textarea, .btn.primary").count(), 0);
      assert.deepEqual((await state()).ms, before.ms); assert.equal((await state()).ops?.tickets, undefined);
      await member("&view=my"); await act("mytab:settle");
      assert.equal(await p.locator('[data-a="appeal"]').count(), 0);
      assert.match(await text(".r-service"), /客服/, "the site's own contact link stays");
    }),
    scene("limits", async ({ p, o, act, op, state, buy, member, text }) => {
      await op("nav:settings"); await op("cfg-tab:limits");
      await o.locator("#limOrderAmt").fill("500"); await op("save-limits");
      await member("&m=0"); await act("mode:quick").catch(() => {});
      await p.locator("#amt").fill("1000");
      assert.match(await text("#preview"), /超過單筆上限/);
      assert.ok(await p.locator('[data-a="amt:1000"]').isDisabled());
      await o.locator("#limOrderAmt").fill("5000"); await o.locator("#limPos").fill("120"); await op("save-limits");
      await member("&m=0"); await p.locator("#amt").fill("1000");
      assert.match(await text("#preview"), /超過 120 份上限/);
      await o.locator("#limPos").fill("2000"); await op("save-limits");
      await member(); await buy();
      // A resting order is cancelled when the limit drops, and the confirm dialog turns invalid live.
      await act("mode:limit"); await p.locator("#price").fill("30"); await p.locator("#qty").fill("10");
      await act("review"); await act("send");
      assert.equal((await state()).ms[0].orders.filter((x) => x.u === 1).length, 1);
      await p.locator("#price").fill("31"); await act("review");
      await o.locator("#limOrderAmt").fill("10"); await op("save-limits");
      await p.waitForFunction(() => /超過單筆上限/.test(document.querySelector("#dlg-live-msg")?.textContent || ""));
      const z = await state();
      assert.equal(z.ms[0].orders.filter((x) => x.u === 1).length, 0);
      assert.ok(z.ms[0].pos[1][0] > 0);
    }),
    scene("quote lifetime", async ({ p, act, state, text }) => {
      await act("open:0:0"); await act("amt:500"); await act("review");
      assert.match(await text("#dlg-quote"), /試算 \d+ 秒內有效/);
      await p.clock.runFor(31000);
      assert.match(await text("#dlg-live-msg"), /試算已過期/);
      assert.ok(await p.locator('[data-a="send"]').isDisabled());
      const fills = (await state())?.ms[0].fills.length || 0;
      await act("recalc"); await act("send");
      assert.ok((await state()).ms[0].fills.length > fills);
    }),
    scene("short-lived live orders", async ({ p, o, act, op, state, member, text }) => {
      await op("nav:settings");
      await op("cfg-tab:market"); await o.locator("#selMarketLimit").selectOption("0"); await o.locator("#riskMinutes").fill("10"); await op("save-risk");
      await member("&m=0"); await act("mode:limit");
      assert.match(await text(".d-ticket"), /掛單只保留 10 分鐘/);
      await p.locator("#price").fill("30"); await p.locator("#qty").fill("10");
      await act("review");
      assert.match(await text("#dlg-preview"), /掛單有效至/);
      await act("send");
      const order = (await state()).ms[0].orders.find((x) => x.u === 1);
      assert.equal(order.exp, (await state()).ms[0].source.eventStart + 600000);
      await op("fab"); for (let i = 0; i < 3; i++) await op("clock-step:30");
      assert.equal((await state()).ms[0].orders.filter((x) => x.u === 1).length, 0);
      await member("&view=my"); await act("mytab:orders");
      assert.match(await text(".mybody"), /已撤銷的委託[\s\S]*掛單到期[\s\S]*撤銷 10 \/ 10 份 · 退回 ₹30\.00/);
    }),
    scene("quick buy stays inside the budget", async ({ p, act, state, member, buy }) => {
      await buy();
      await p.evaluate(async () => {
        const { order, cancelOrders } = await import("/client/polymarket/pm5-book.js");
        const z = JSON.parse(localStorage.getItem("pm5.8-A")), m = z.ms[0];
        m.terms = { model: "curve", k: 0.001, r: 0, face: 10 };
        cancelOrders(z, m, () => true, "user");
        order(z, 0, 0, 1, false, 86, 250);
        localStorage.setItem("pm5.8-A", JSON.stringify(z));
      });
      await member("&m=0");
      const before = (await state()).cash[1];
      await p.locator("#amt").fill("350.3");
      await act("review"); await act("send");
      const spent = before - (await state()).cash[1];
      assert.ok(spent > 34 * U && spent <= 35.03 * U, String(spent));
    }),
    scene("early close: held until a person releases it, then payout", async ({ o, op, act, step, exit, state, buy, member, text }) => {
      await buy();
      await op("fab"); await op("sim-retro-close"); await op("fab");
      await op("nav:reviews");
      const id = (await state()).cases[0].id;
      await step("release", id, { reason: "" });
      assert.equal((await state()).cases[0].hold, true, "a reason is required");
      await exit();
      await op("fab"); await op("sim-time"); await op("fab");
      const before = await state();
      assert.equal(before.ms[0].paid ?? null, null);
      await step("adjust", id, { fill: [[1, "25"], [2, "-12.5", "CS-2"]] });
      await step("release", id);
      const z = await state();
      assert.equal(z.cash[1] - before.cash[1], 2.5 * U);
      assert.equal(z.cash[2] - before.cash[2], -1.25 * U);
      await step("close", id); await exit();
      await op("nav:events"); await op("retry-res:0");
      const y = await state();
      assert.equal(y.cash[1] - z.cash[1], 100 * U, "the market pays by holdings");
      await member("&view=my"); await act("mytab:settle");
      assert.match(await text(".mybody"), /人工核定；補派 ₹25\.00/);
      await op("nav:finance"); await op("fin-tab:crosscheck");
      assert.match(await o.locator(".finance-table").innerText(), /25\.00[\s\S]*12\.50/);
    }),
    scene("changed question: no trading again, pays on its own terms", async ({ o, op, step, exit, state, buy }) => {
      await buy();
      await op("fab"); await op("sim-rule-change"); await op("fab");
      let z = await state();
      const id = z.cases[0].id;
      assert.ok(z.ms[0].paused); assert.equal(z.ms.length, 7);
      await op("nav:reviews"); await step("release", id); await step("close", id); await exit();
      await op("nav:events");
      assert.equal(await o.locator('[data-a="resume-dlg:0"]').count(), 0);
      await op("fab"); await op("sim-time"); await op("fab");
      assert.equal((await state()).ms[0].paid.amounts[1], 100 * U);
    }),
    scene("a manual case holds the market; one market, one case", async ({ o, op, step, exit, state, buy }) => {
      await buy();
      await op("nav:reviews"); await op("case-new"); await o.locator("#caseMarket").selectOption("0"); await op("case-new-save");
      assert.equal((await state()).cases.length, 0, "a reason is required");
      await o.locator("#caseReason").fill("Synthetic complaint"); await op("case-new-save");
      const z = await state(), id = z.cases[0].id;
      assert.ok(z.ms[0].paused); assert.equal(z.cases[0].log[0].reason, "Synthetic complaint");
      await step("note", id); await exit();
      await op("fab"); await op("sim-retro-close"); await op("fab");
      assert.equal((await state()).cases.length, 1);
      assert.match(await o.locator("[data-case]").innerText(), /Synthetic complaint[\s\S]*後續通知 1 則，最新：交易截止/);
    }),
    scene("example cases: every type can be worked, filters narrow the lists", async ({ o, op, step, exit }) => {
      const normal = await o.evaluate(() => localStorage.getItem("pm5.8-A"));
      await o.goto(`${url}/backoffice/polymarket/self.html?state=reviews`);
      const rows = () => o.locator("[data-case]").count(), find = async (word) => { await o.locator("#revSearch").fill(word); return o.locator("[data-case]").first().getAttribute("data-case"); };
      const kinds = () => o.locator("[data-case]").evaluateAll((x) => x.map((r) => r.dataset.kind).sort());
      assert.deepEqual(await kinds(), ["close", "question", "result", "result", "result", "result"]);
      await o.locator("#revSearch").fill("延長賽嗎"); assert.equal(await rows(), 1);
      await o.locator("#revSearch").fill("zzz"); assert.match(await o.locator("tbody").innerText(), /沒有符合條件/);
      await op("rev-tab:done"); assert.equal(await rows(), 2, "changing tabs clears the filter");
      await op("rev-tab:todo");
      const ids = await o.evaluate(() => JSON.parse(localStorage.getItem("pm5.8-map-reviews-A")).cases.filter((c) => !c.closedAt).map((c) => [c.id, c.kind, c.market, c.hold, c.results.at(-1)?.d]));
      for (const [id, kind, market, hold, d] of ids) {
        if (kind !== "result") await step("release", id);
        else if (market === 0 || hold) await step("adopt", id, { d });
        await step("close", id); await exit();
      }
      assert.equal(await rows(), 0);
      assert.equal(await o.evaluate(() => localStorage.getItem("pm5.8-A")), normal, "the normal demo is untouched");
      await o.reload();
      assert.equal(await rows(), 6, "a reload restores the example");
    }),
    scene("two results before payout: staff pick one that was received", async ({ o, op, step, open, state, buy }) => {
      await buy();
      await op("fab"); await op("sim-miss"); await op("sim-conflict"); await op("fab");
      await op("nav:reviews");
      const id = (await state()).cases[0].id;
      await open(id);
      assert.equal(await o.locator('[data-a^="case-act:adopt"]').count(), 2);
      assert.equal(await o.locator('[data-a^="case-act:release"]').count(), 0);
      await step("adopt", id, { d: 0, reason: "" });
      assert.equal((await state()).ms[0].paid ?? null, null);
      await o.locator("#caseReason").fill("Synthetic final revision"); await op(`case-do:adopt:${id}:0`);
      const z = await state();
      assert.equal(z.ms[0].paid.d, 0);
      assert.equal(z.ops.auditLog[0].after.result, "YES");
    }),
    scene("saved question stays with its status, sells obey the share cap", async ({ p, o, act, op, state, member, buy, text }) => {
      await buy();
      await member(); await act("star:0");
      await op("nav:settings"); await op("cfg-tab:limits"); await o.locator("#limOrderShares").fill("50"); await op("save-limits");
      await member("&m=0"); await act("sell"); await act("mode:limit");
      await p.locator("#price").fill("90"); await p.locator("#qty").fill("60");
      assert.match(await text("#preview"), /單筆最多賣 50 份/);
      await p.locator("#qty").fill("50"); await act("review"); await act("send");
      assert.equal((await state()).ms[0].orders.filter((x) => x.u === 1 && x.sell).length, 1);
      // A saved question stays in Saved, with its status, after the site stops listing it.
      await p.evaluate(async () => {
        const B = await import("/client/polymarket/pm5-book.js"), z = JSON.parse(localStorage.getItem("pm5.8-A"));
        B.setDisplay(z, z.ms[0], false); localStorage.setItem("pm5.8-A", JSON.stringify(z));
      });
      await member(); await act("fav");
      assert.match(await text("#list"), /持有至結算/);
      assert.equal(await p.locator("#list .px").count(), 0);
    }),
    scene("fee terms lock at listing", async ({ p, o, op, state, member, text }) => {
      await op("nav:settings");
      await o.locator("#cfgFeeModel").selectOption("fixed"); await o.locator("#cfgFeeR").fill("0.03");
      // The currency follows the site. A face value is whole, defaults to 10 and is the only price setting (R1228.6).
      assert.match(await o.locator(".page-head").innerText(), /幣別 INR（₹），跟隨站點/); assert.equal(await o.locator('#cfgCurrency, [id^="cfgQuick"], [data-a^="face:"]').count(), 0);
      assert.equal(await o.locator("#cfgFaceValue").inputValue(), "10");
      const face = async () => (await state())?.ops?.cfg?.faceValue ?? 10;
      for (const [id, v, back] of [["#cfgFaceValue", "1.5", "10"], ["#cfgFaceValue", "6000", "10"], ["#cfgFeeR", "0.03005", "0.03"]]) {
        await o.locator(id).fill(v); await op("save-fee-cfg"); assert.equal(await face(), 10); await o.locator(id).fill(back);
      }
      await o.locator("#cfgFaceValue").fill("20"); assert.match(await o.locator("#faceNote").innerText(), /每份領 ₹20，價格每格 1%（₹0\.20）/);
      assert.match(await o.locator("#pricePreview").innerText(), /₹200／₹1,000／₹2,000／₹4,000/, "quick amounts follow the face value");
      // Typed values survive another save and a redraw from the member side.
      await op("cfg-tab:limits"); await o.locator("#limOpenOrders").fill("19"); await op("save-limits");
      await op("cfg-tab:price"); assert.equal(await o.locator("#cfgFaceValue").inputValue(), "20"); assert.equal(await face(), 10);
      assert.ok(await o.locator('[data-form="price"] .draft-note').isVisible());
      // A new face value needs a second look; the listed questions keep theirs (R1228.5).
      await op("save-fee-cfg"); assert.equal(await face(), 10);
      assert.match(await o.locator("dialog").innerText(), /₹10 → ₹20[\s\S]*3 題/);
      await op("save-fee-ok"); assert.equal(await face(), 20);
      assert.ok(await o.locator('[data-form="price"] .draft-note').isHidden());
      // A question never shown before takes the new terms; a listed one keeps its own.
      await op("nav:tree");
      await o.locator('[data-pick="3"]').check();
      await o.locator("#publishMode").selectOption("now").catch(() => {});
      await op("publish-preview"); assert.match(await o.locator("dialog").innerText(), /一份 ₹20 · 固定 r = 0.03/);
      await op("publish-confirm");
      const z = await state();
      assert.deepEqual(z.ms[3].terms, { model: "fixed", k: 0.04, r: 0.03, face: 20 });
      assert.equal(z.ms[0].terms.face, 10);
      await member("&m=0"); assert.match(await text(".rules-brief"), /猜對每份 ₹10，/); assert.deepEqual(await p.locator('[data-a^="amt:"]').allInnerTexts(), ["100", "500", "1,000", "2,000"]);
      await member("&m=3"); assert.match(await text(".rules-brief"), /猜對每份 ₹20，/);
      assert.match(await o.locator("body").innerText(), /預測市場/);
    }),
  ]);
  console.log("PM5 rules UI OK");
} finally { await browser.close(); server.close(); }
