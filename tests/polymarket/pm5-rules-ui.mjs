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
const U = 1000000;
async function scene(name, fn) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), errors = [];
  const p = await ctx.newPage(), o = await ctx.newPage();
  for (const a of [p, o]) { a.on("pageerror", (e) => errors.push(e.message)); a.setDefaultTimeout(5000); }
  await p.clock.install();
  const member = (q = "&view=market") => p.goto(`${url}/client/polymarket/self.html?site=A&user=beta${q}`);
  await member();
  await o.goto(`${url}/backoffice/polymarket/self.html`);
  const on = (a) => (v) => v.startsWith("mode:") ? a.selectOption("#ordtype", v.slice(5)) : a.locator(`[data-a="${v}"]`).first().click();
  const state = () => o.evaluate(() => JSON.parse(localStorage.getItem("pm5.4-A")));
  const buy = async (m = 0) => { for (const a of [`open:${m}:0`, "amt:100", "review", "send"]) await on(p)(a); };
  await fn({ p, o, act: on(p), op: on(o), state, buy, member, text: (sel) => p.locator(sel).innerText() });
  assert.deepEqual(errors, [], name);
  await ctx.close();
  console.log("ok", name);
}
try {
  await Promise.all([
    scene("correction reaches the member", async ({ p, o, act, op, state, buy, member, text }) => {
      await buy();
      await op("fab"); await op("sim-time"); await op("notice:1"); await op("fab");
      await member("&view=my"); await act("mytab:settle");
      assert.match(await text(".mybody"), /官方已更正為 NO，本站處理中/);
      await op("nav:reviews"); await op("rev-tab:correct");
      await o.locator("#revReason").fill("Synthetic correction");
      await op("exec-preview:correct:0"); await op("exec-confirm");
      const z = await state();
      assert.equal(z.ms[0].adjust.d, 1);
      await member("&view=my"); await act("mytab:settle");
      const body = await text(".mybody");
      assert.match(body, /結果改為 NO/);
      assert.match(body, /多領 100\.00 U，客服會聯繫，不自動扣款/);
      await member("&m=0");
      assert.match(await text(".d-ticket"), /官方結果為 NO/);
      // The other side of the trade was underpaid and sees the credit in the wallet ledger.
      await op("rev-tab:tickets"); await op("recover-case:0:1");
      await member("&view=wallet");
      assert.match(await text(".wallet"), /授權返還/);
      assert.equal((await state()).cash[1], z.cash[1] - 30 * U);
      await p.goto(`${url}/client/polymarket/self.html?site=A&user=beta&view=my&lang=en`); await act("mytab:settle");
      assert.match(await text(".mybody"), /result is now NO/);
    }),
    scene("limits and trading rights", async ({ p, o, act, op, state, buy, member, text }) => {
      await op("nav:settings");
      await o.locator("#limOrderAmt").fill("50"); await op("save-limits");
      await member("&m=0"); await act("mode:quick").catch(() => {});
      await p.locator("#amt").fill("100");
      assert.match(await text("#preview"), /超過單筆上限/);
      assert.ok(await p.locator('[data-a="amt:100"]').isDisabled());
      await o.locator("#limOrderAmt").fill("500"); await o.locator("#limPos").fill("120"); await op("save-limits");
      await member("&m=0"); await p.locator("#amt").fill("100");
      assert.match(await text("#preview"), /超過 120 份上限/);
      await o.locator("#limPos").fill("2000"); await op("save-limits");
      await member(); await buy();
      // A resting order is cancelled when rights are removed, and the confirm dialog turns invalid live.
      await act("mode:limit"); await p.locator("#price").fill("0.30"); await p.locator("#qty").fill("10");
      await act("review"); await act("send");
      assert.equal((await state()).ms[0].orders.filter((x) => x.u === 1).length, 1);
      await p.locator("#price").fill("0.31"); await act("review");
      await op("suspend:1");
      await p.waitForFunction(() => /交易權已停用/.test(document.querySelector("#dlg-live-msg")?.textContent || ""));
      const z = await state();
      assert.equal(z.ms[0].orders.filter((x) => x.u === 1).length, 0);
      assert.ok(z.ms[0].pos[1][0] > 0);
      await member("&m=0"); await act("mode:quick"); await p.locator("#amt").fill("10");
      assert.match(await text("#preview"), /交易權已停用/);
      await op("suspend:1");
      await member("&m=0"); await act("mode:quick"); await p.locator("#amt").fill("10");
      assert.doesNotMatch(await text("#preview"), /停用/);
    }),
    scene("quote lifetime", async ({ p, act, state, text }) => {
      await act("open:0:0"); await act("amt:50"); await act("review");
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
      await o.locator("#riskMarket").selectOption("0"); await o.locator("#riskMinutes").fill("10"); await op("save-risk");
      await member("&m=0"); await act("mode:limit");
      assert.match(await text(".d-ticket"), /掛單只保留 10 分鐘/);
      await p.locator("#price").fill("0.30"); await p.locator("#qty").fill("10");
      await act("review");
      assert.match(await text("#dlg-preview"), /掛單有效至/);
      await act("send");
      const order = (await state()).ms[0].orders.find((x) => x.u === 1);
      assert.equal(order.exp, (await state()).ms[0].source.eventStart + 600000);
      await op("fab"); for (let i = 0; i < 3; i++) await op("clock-step:30");
      assert.equal((await state()).ms[0].orders.filter((x) => x.u === 1).length, 0);
      await member("&view=my"); await act("mytab:orders");
      assert.match(await text(".mybody"), /到期撤銷的委託/);
    }),
    scene("quick buy stays inside the budget", async ({ p, act, state, member, buy }) => {
      await buy();
      await p.evaluate(() => {
        const z = JSON.parse(localStorage.getItem("pm5.4-A")), m = z.ms[0];
        m.terms = { model: "curve", k: 0.001, r: 0 };
        m.orders = [{ n: ++z.seq, u: 0, d: 1, sell: false, p: 86, q: 250, qty0: 250, time: z.now, exp: null }];
        localStorage.setItem("pm5.4-A", JSON.stringify(z));
      });
      await member("&m=0");
      const before = (await state()).cash[1];
      await p.locator("#amt").fill("35.03");
      await act("review"); await act("send");
      const spent = before - (await state()).cash[1];
      assert.ok(spent > 34 * U && spent <= 35.03 * U, String(spent));
    }),
    scene("stopping a quarantined market keeps it unpaid", async ({ o, op, state, buy }) => {
      await buy();
      await op("fab"); await op("sim-retro-close"); await op("fab");
      await op("nav:reviews"); await op("d2-resolve:0:adjusted");
      assert.equal((await state()).ops.markets[0].mode, "retro_close");
      await op("fab"); await op("sim-time");
      assert.equal((await state()).ms[0].paid ?? null, null);
    }),
    scene("fee terms lock at listing", async ({ o, op, state, member, text }) => {
      await op("nav:settings");
      await o.locator("#cfgFeeModel").selectOption("fixed"); await o.locator("#cfgFeeR").fill("0.03"); await op("save-fee-cfg");
      // A question never shown before takes the new terms; a listed one keeps its own.
      await op("nav:tree");
      await o.locator('[data-pick="3"]').check();
      await o.locator("#publishMode").selectOption("now").catch(() => {});
      await op("publish-preview"); assert.match(await o.locator("dialog").innerText(), /固定 r = 0.03/);
      await op("publish-confirm");
      const z = await state();
      assert.deepEqual(z.ms[3].terms, { model: "fixed", k: 0.04, r: 0.03 });
      assert.equal(z.ms[0].terms, undefined);
      await member("&m=0");
      assert.match(await o.locator("body").innerText(), /預測市場/);
    }),
  ]);
  console.log("PM5 rules UI OK");
} finally { await browser.close(); server.close(); }
