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
  const state = () => o.evaluate(() => JSON.parse(localStorage.getItem("pm5.6-A")));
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
      await op("nav:reviews"); await op("case-dlg:correct:0");
      assert.doesNotMatch(await o.locator("dialog").innerText(), /M-100/, "members stay masked");
      await o.locator("#caseReason").fill("Synthetic correction");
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
      await op("rev-tab:claims"); await op("claim-dlg:back:adj:0:1");
      await o.locator("#claimAmount").fill("30"); await op("claim-save:back:adj:0:1");
      assert.equal((await state()).cash[1], z.cash[1], "consent evidence is required");
      await o.locator("#caseReason").fill("Synthetic consent"); await o.locator("#claimAck").check(); await op("claim-save:back:adj:0:1");
      await member("&view=wallet");
      assert.match(await text(".wallet"), /追回/);
      assert.match(await text(".wallet"), /會員同意返還/);
      assert.equal((await state()).cash[1], z.cash[1] - 30 * U);
      assert.equal((await state()).ops.auditLog[0].reason, "Synthetic consent");
      await op("claim-dlg:plan:adj:0:1"); await o.locator("#caseReason").fill("Synthetic plan"); await o.locator("#claimAck").check(); await op("claim-save:plan:adj:0:1");
      const pl = await state();
      assert.equal(pl.ms[0].adjust.cases[1].manual, true); assert.equal(pl.cash[1], z.cash[1] - 30 * U, "a plan never touches the wallet");
      await op("claim-dlg:off:adj:0:1"); await o.locator("#caseReason").fill("Synthetic write-off"); await o.locator("#claimAck").check(); await op("claim-save:off:adj:0:1");
      const w = await state();
      assert.equal(w.ms[0].adjust.cases[1].writtenOff, 70 * U); assert.equal(w.cash[1], z.cash[1] - 30 * U, "a write-off never touches the wallet");
      assert.deepEqual(w.ops.reviews.map((r) => r.type), ["claim", "claim", "claim", "correct"], "every step leaves a record");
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
      assert.match(await text(".mybody"), /已撤銷的委託[\s\S]*掛單到期[\s\S]*撤銷 10 \/ 10 份 · 退回 3\.00 U/);
    }),
    scene("quick buy stays inside the budget", async ({ p, act, state, member, buy }) => {
      await buy();
      await p.evaluate(async () => {
        const { order, cancelOrders } = await import("/client/polymarket/pm5-book.js");
        const z = JSON.parse(localStorage.getItem("pm5.6-A")), m = z.ms[0];
        m.terms = { model: "curve", k: 0.001, r: 0 };
        cancelOrders(z, m, () => true, "user");
        order(z, 0, 0, 1, false, 86, 250);
        localStorage.setItem("pm5.6-A", JSON.stringify(z));
      });
      await member("&m=0");
      const before = (await state()).cash[1];
      await p.locator("#amt").fill("35.03");
      await act("review"); await act("send");
      const spent = before - (await state()).cash[1];
      assert.ok(spent > 34 * U && spent <= 35.03 * U, String(spent));
    }),
    scene("early close: reason, manual completion, then payout", async ({ o, op, act, state, buy, member, text }) => {
      await buy();
      await op("fab"); await op("sim-retro-close"); await op("fab");
      await op("nav:reviews"); await op("case-dlg:d2-invalid:0");
      await op("case-confirm:d2-invalid:0");
      assert.equal((await state()).ops.markets[0].retroCloseInfo.status, "pending", "a reason is required");
      await o.locator("#caseReason").fill("Synthetic: void after the new close"); await op("case-confirm:d2-invalid:0");
      assert.equal((await state()).ops.markets[0].retroCloseInfo.status, "adjusted");
      assert.equal((await state()).ops.markets[0].mode, "retro_close");
      await op("fab"); await op("sim-time"); await op("fab");
      const before = await state();
      assert.equal(before.ms[0].paid ?? null, null);
      // Each member needs an amount and a note, then the tick.
      await op("case-dlg:d2-close:0");
      await o.locator("#caseReason").fill("Synthetic settlement");
      await o.locator("#d2Ack").check(); await op("case-confirm:d2-close:0");
      assert.equal((await state()).ops.markets[0].retroCloseInfo.status, "adjusted");
      for (const row of await o.locator("[data-d2]").all()) {
        const u = await row.getAttribute("data-d2");
        await row.locator(".d2-amount").fill(u === "1" ? "2.5" : "-1.25"); await row.locator(".d2-note").fill("Synthetic note");
      }
      await op("case-confirm:d2-close:0");
      const z = await state();
      assert.equal(z.ops.markets[0].retroCloseInfo.status, "completed");
      assert.equal(z.cash[1] - before.cash[1], 2.5 * U);
      assert.equal(z.cash[2], before.cash[2], "a claim is never debited");
      assert.equal(z.ops.auditLog[0].reason, "Synthetic settlement");
      await op("rev-tab:claims"); await op("claim-dlg:back:d2:0:2");
      await o.locator("#claimAmount").fill("1.25"); await o.locator("#caseReason").fill("Synthetic consent"); await o.locator("#claimAck").check(); await op("claim-save:back:d2:0:2");
      assert.equal((await state()).ms[0].d2.cases[2].recovered, 1.25 * U);
      await op("nav:events"); await op("retry-res:0");
      const y = await state();
      assert.equal(y.cash[1] - z.cash[1], 100 * U, "the market pays by holdings");
      await member("&view=my"); await act("mytab:settle");
      assert.match(await text(".mybody"), /截止提前，已逐筆核定；補派 2\.50 U/);
      await op("nav:finance"); await op("fin-tab:crosscheck");
      assert.match(await o.locator(".finance-table").innerText(), /2\.50/);
    }),
    scene("changed question: original settles, new version is its own market", async ({ p, o, op, state, buy, member, text }) => {
      await buy();
      await op("fab"); await op("sim-rule-change"); await op("fab");
      await op("nav:events"); await op("sync:0");
      let z = await state();
      assert.equal(z.ops.markets[0].ruleChange.status, "review"); assert.ok(z.ms[0].paused);
      assert.equal(await o.locator('[data-a="resume-preview:0"]').count(), 0);
      await op("nav:reviews");
      await op("case-dlg:rule-publish:0"); await o.locator("#caseReason").fill("Synthetic relist"); await op("case-confirm:rule-publish:0");
      z = await state();
      const id = z.ops.markets[0].draftV2.newId;
      assert.equal(await o.locator('[data-a="case-dlg:rule-drop:0"]').count(), 0);
      assert.equal(z.ms.length, 8); assert.ok(z.ms[id].on); assert.equal(z.ms[id].orders.length, 0);
      await op("case-dlg:rule-settle:0"); await o.locator("#caseReason").fill("Synthetic official note"); await op("case-confirm:rule-settle:0");
      await member(); // the member page loads the added question
      assert.ok(await p.locator(`[data-a^="open:${id}:"]`).count());
      await member(`&m=${id}`);
      assert.match(await text("body"), /（新版|新版|改/);
      await op("fab"); await op("sim-time"); await op("fab");
      z = await state();
      assert.equal(z.ms[0].paid.amounts[1], 100 * U);
    }),
    scene("a draft can still be closed after the original paid", async ({ o, op, state, buy }) => {
      await buy();
      await op("fab"); await op("sim-rule-change"); await op("fab");
      await op("nav:events"); await op("sync:0"); await op("nav:reviews");
      await op("case-dlg:rule-settle:0"); await o.locator("#caseReason").fill("Synthetic official note"); await op("case-confirm:rule-settle:0");
      await op("fab"); await op("sim-time"); await op("fab");
      const before = await state();
      assert.ok(before.ms[0].paid);
      await op("nav:reviews");
      assert.equal(await o.locator('[data-a="case-dlg:rule-publish:0"]').count(), 0);
      await op("case-dlg:rule-drop:0"); await o.locator("#caseReason").fill("Synthetic drop"); await op("case-confirm:rule-drop:0");
      const z = await state();
      assert.equal(z.ops.markets[0].draftV2.state, "dropped");
      assert.deepEqual(z.ledger, before.ledger);
      assert.equal(await o.locator("[data-case]").count(), 0);
    }),
    scene("example cases: every type can be worked, filters narrow the lists", async ({ o, op }) => {
      const normal = await o.evaluate(() => localStorage.getItem("pm5.6-A"));
      await o.goto(`${url}/backoffice/polymarket/self.html?state=reviews`);
      const kinds = () => o.locator("[data-case]").evaluateAll((x) => x.map((r) => r.dataset.case).sort());
      assert.deepEqual(await kinds(), ["conflict", "correct", "d2", "rule", "void"]);
      await op("rev-tab:claims");
      const rows = () => o.locator("tbody tr").count();
      assert.equal(await rows(), 4);
      await o.locator("#revMember").selectOption("0"); assert.equal(await rows(), 2);
      await o.locator("#revSearch").fill("延長賽"); assert.equal(await rows(), 1);
      await o.locator("#revSearch").fill("zzz"); assert.match(await o.locator("tbody").innerText(), /沒有符合條件/);
      await op("rev-tab:done"); assert.equal(await rows(), 7, "changing tabs clears the filter");
      await o.locator("#revSearch").fill("CORR-"); assert.equal(await rows(), 3);
      await op("rev-tab:todo");
      const run = async (kind, id) => { await op(`case-dlg:${kind}:${id}`); await o.locator("#caseReason").fill("Synthetic"); await op(`case-confirm:${kind}:${id}`); };
      for (const [type, id] of [["correct", 0], ["void", 1]]) {
        await op(`case-dlg:${type}:${id}`); await o.locator("#caseReason").fill("Synthetic"); await op(`exec-preview:${type}:${id}`); await op("exec-confirm");
      }
      await run("d2-valid", 2); await run("rule-settle", 3); await run("rule-drop", 3); await run("conflict", 7);
      assert.deepEqual(await kinds(), []);
      assert.equal(await o.evaluate(() => localStorage.getItem("pm5.6-A")), normal, "the normal demo is untouched");
      await o.reload();
      assert.equal((await kinds()).length, 5, "a reload restores the example");
    }),
    scene("result conflict needs a reason", async ({ o, op, state, buy }) => {
      await buy();
      await op("fab"); await op("sim-miss"); await op("sim-conflict"); await op("fab");
      await op("nav:reviews"); await op("case-dlg:conflict:0"); await op("case-confirm:conflict:0");
      assert.equal((await state()).ops.markets[0].mode, "conflict");
      await o.locator("#caseReason").fill("Synthetic final revision"); await op("case-confirm:conflict:0");
      const z = await state();
      assert.equal(z.ops.markets[0].mode, "normal");
      assert.ok(z.ops.auditLog[0].after.officialResult);
    }),
    scene("saved question stays with its status, sells obey the share cap", async ({ p, o, act, op, state, member, buy, text }) => {
      await buy();
      await member(); await act("star:0");
      await op("nav:settings"); await o.locator("#limOrderShares").fill("50"); await op("save-limits");
      await member("&m=0"); await act("sell"); await act("mode:limit");
      await p.locator("#price").fill("0.90"); await p.locator("#qty").fill("60");
      assert.match(await text("#preview"), /單筆最多賣 50 份/);
      await p.locator("#qty").fill("50"); await act("review"); await act("send");
      assert.equal((await state()).ms[0].orders.filter((x) => x.u === 1 && x.sell).length, 1);
      // A saved question stays in Saved, with its status, after the site stops listing it.
      await p.evaluate(async () => {
        const B = await import("/client/polymarket/pm5-book.js"), z = JSON.parse(localStorage.getItem("pm5.6-A"));
        B.setDisplay(z, z.ms[0], false); localStorage.setItem("pm5.6-A", JSON.stringify(z));
      });
      await member(); await act("fav");
      assert.match(await text("#list"), /持有至結算/);
      assert.equal(await p.locator("#list .px").count(), 0);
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
