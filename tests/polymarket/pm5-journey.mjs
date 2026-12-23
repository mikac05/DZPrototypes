import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)(
  process.env.PM_PLAYWRIGHT || "playwright",
);
const url = (process.env.PM_URL || "http://127.0.0.1:58765").replace(/\/$/, "");
const stateOf = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("pm5.5-A")));
const click = (page, a) =>
  a.startsWith("mode:") ? page.selectOption("#ordtype", a.slice(5)) :
  page.locator(`[data-a="${a}"]:visible`).first().click();

async function openFreshContext(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  const attach = (p) => {
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(15000);
    return p;
  };
  return { ctx, errors, attach };
}

async function buyQuickYes100(p) {
  await p.goto(`${url}/client/polymarket/self.html?site=A&user=beta&view=market`);
  await p.waitForSelector('[data-a="open:0:0"]');
  await click(p, "open:0:0");
  await click(p, "mode:quick");
  await click(p, "amt:100");
  await click(p, "review");
  assert.match(await p.locator("dialog").innerText(), /60\.96/);
  await click(p, "send");
  await p.locator(".result.ok").waitFor();
}

const browser = await chromium.launch({ headless: true }).catch(() => chromium.launch({ channel: "msedge" })).catch(() => chromium.launch({ channel: "chrome" }));
try {
  // Scenario 1: 乙 quick YES 100 -> 甲 limit buy YES 40@0.75 resting -> 乙 sells 40 ->
  // ops sim-time -> finance table (+10, +28.74, -40, fees 1.26, payout 100) + account drill + maker history.
  {
    const { ctx, errors, attach } = await openFreshContext(browser);
    try {
      const beta = attach(await ctx.newPage());
      const alpha = attach(await ctx.newPage());
      const ops = attach(await ctx.newPage());

      // Seed clean state via ops reset/load
      await ops.goto(`${url}/backoffice/polymarket/self.html?site=A`);
      await ops.evaluate(() => localStorage.removeItem("pm5.5-A"));
      await ops.reload();
      await ops.waitForSelector("main");

      // 1) Member 乙 quick buys YES 100 U budget on m0 (fills 100 @ 0.60, fee 0.96, pot 100 U)
      await buyQuickYes100(beta);
      let s = await stateOf(beta);
      assert.equal(s.cash[1], 939040000);
      assert.equal(s.ms[0].pot, 100000000);
      assert.equal(s.ms[0].pos[1][0], 100);
      assert.equal(s.ms[0].pos[2][1], 100);

      // 2) Member 甲 limit buys YES 40 @ 0.75 resting
      await alpha.goto(`${url}/client/polymarket/self.html?site=A&user=alpha&view=market`);
      await alpha.waitForSelector('[data-a="open:0:0"]');
      await click(alpha, "open:0:0");
      await click(alpha, "mode:limit");
      await alpha.locator("#price").fill("0.75");
      await alpha.locator("#qty").fill("40");
      await click(alpha, "review");
      assert.match(await alpha.locator("dialog").innerText(), /30\.00/);
      await click(alpha, "send");
      await alpha.locator(".result.wait").waitFor();

      s = await stateOf(alpha);
      const makerOrder = s.ms[0].orders.find((o) => o.u === 0 && o.d === 0 && !o.sell);
      assert.ok(makerOrder, "alpha resting limit buy should exist");
      assert.equal(makerOrder.q, 40);
      assert.equal(makerOrder.p, 75);

      // 3) Member 乙 sells 40 YES (matches alpha @ 0.75, fee 0.30, total fees 1.26)
      await beta.bringToFront();
      await click(beta, "sell");
      await click(beta, "mode:quick");
      await beta.locator("#qty").fill("40");
      await click(beta, "review");
      assert.match(await beta.locator("dialog").innerText(), /29\.70/);
      await click(beta, "send");
      await beta.locator(".result.ok").waitFor();

      s = await stateOf(beta);
      assert.equal(s.ms[0].pos[0][0], 40);
      assert.equal(s.ms[0].pos[1][0], 60);
      assert.equal(s.ms[0].pos[2][1], 100);
      assert.equal(s.ms[0].pot, 100000000);
      assert.equal(s.fees, 1260000);

      // 4) Ops sim-time settles m0 (YES wins -> payouts: 甲 40, 乙 60, 丙 0)
      await ops.reload();
      await ops.waitForSelector("main");
      await click(ops, "fab");
      await click(ops, "sim-time");
      s = await stateOf(ops);
      assert.ok(s.ms[0].paid, "m0 should be settled");
      assert.deepEqual(s.ms[0].paid.amounts.slice(0, 3), [40000000, 60000000, 0]);
      assert.equal(s.fees, 1260000);

      // 5) Finance table checks: member P&L (+10, +28.74, -40), fees (1.26), total payouts (100.00)
      await click(ops, "nav:finance");
      const mktRow = ops.locator(".finance-table tbody tr").filter({ hasText: "藍隊會贏得冠軍嗎？" }).first();
      const mktCells = await mktRow.locator("td").allInnerTexts();
      assert.equal(mktCells[4], "100.00", `expected payout 100.00, got ${mktCells.join(" | ")}`);
      assert.equal(mktCells[8], "0.00", `expected diff 0.00, got ${mktCells.join(" | ")}`);

      await click(ops, "fin-tab:fees");
      const feeRow = ops.locator(".finance-table tbody tr").filter({ hasText: "藍隊會贏得冠軍嗎？" }).first();
      const feeCells = await feeRow.locator("td").allInnerTexts();
      assert.equal(feeCells[5], "1.26", `expected net fees 1.26, got ${feeCells.join(" | ")}`);

      await click(ops, "fin-tab:pnl");
      const pnlRows = await ops
        .locator(".finance-table tbody tr")
        .filter({ hasText: "藍隊會贏得冠軍嗎？" })
        .allInnerTexts();
      const pnlFor = (who) => {
        const line = pnlRows.find((r) => r.includes(who));
        assert.ok(line, `missing PnL row for ${who}: ${pnlRows.join(" || ")}`);
        return line.split(/\t|\s{2,}/).at(-1).trim();
      };
      assert.equal(pnlFor("會員甲"), "10.00");
      assert.equal(pnlFor("會員乙"), "28.74");
      assert.equal(pnlFor("會員丙"), "-40.00");

      // 6) Account drill & maker history on Member 甲
      await alpha.reload();
      await click(alpha, "sn:account");
      const acctText = await alpha.locator("#acct-bets").innerText();
      assert.match(acctText, new RegExp(`F\\d+-${makerOrder.n}-0`));
      assert.match(acctText, /0\.75\s*U/);
      assert.match(acctText, /−30\.00\s*U/);
      assert.equal(await alpha.locator("#acct-bets tbody tr").count(), 1);

      await alpha.locator(`#acct-bets [data-a="fq:${makerOrder.n}"]`).click();
      await alpha.locator("#fills").waitFor();
      assert.match(await alpha.locator("#fills").innerText(), new RegExp(`A-O${makerOrder.n}`));
      assert.equal(await alpha.locator("#fills tbody tr").count(), 1);

      await click(alpha, "mytab:orders");
      const pastText = await alpha.locator(".mybody").innerText();
      assert.match(pastText, new RegExp(`#A-O${makerOrder.n}`));
      assert.match(pastText, /40/);

      assert.deepEqual(errors, []);
      console.log("SCENARIO 1 OK");
    } finally {
      await ctx.close();
    }
  }

  // Scenario 2: after first buy only -> ops hide (D1 transfer-only) -> no bid possible ->
  // seller lists 5 from positions -> other member takes -> no added pot.
  {
    const { ctx, errors, attach } = await openFreshContext(browser);
    try {
      const beta = attach(await ctx.newPage());
      const alpha = attach(await ctx.newPage());
      const ops = attach(await ctx.newPage());
      const guestPage = attach(await ctx.newPage());

      await ops.goto(`${url}/backoffice/polymarket/self.html?site=A`);
      await ops.evaluate(() => localStorage.removeItem("pm5.5-A"));
      await ops.reload();
      await ops.waitForSelector("main");

      // First buy only: Member 乙 holds 100 YES, m0.pot = 100 U
      await buyQuickYes100(beta);

      // Ops hides m0 -> D1 transfer-only
      await ops.reload();
      await ops.waitForSelector('[data-a="unlist-dlg:0"]');
      await click(ops, "unlist-dlg:0");
      await click(ops, "unlist-confirm:0");
      let s = await stateOf(ops);
      assert.equal(s.ms[0].transferOnly, true);
      assert.equal(s.ms[0].visible, false);
      assert.equal(s.ms[0].on, true);
      assert.equal(s.ms[0].orders.length, 0);
      assert.equal(s.ms[0].pot, 100000000);

      // Guest must not see transfer filter or m0
      await guestPage.goto(`${url}/client/polymarket/self.html?site=A&user=guest&view=market`);
      await guestPage.waitForSelector("main");
      assert.equal(await guestPage.locator('#status option[value="transfer"]').count(), 0);
      assert.doesNotMatch(await guestPage.locator("#list").innerText(), /藍隊會贏得冠軍嗎？/);

      // Member 甲: m0 absent from normal list, disabled with no asks in transfer tab, cannot bid on either mode
      await alpha.goto(`${url}/client/polymarket/self.html?site=A&user=alpha&view=market`);
      await alpha.waitForSelector("main");
      assert.doesNotMatch(await alpha.locator("#list").innerText(), /藍隊會贏得冠軍嗎？/);
      await alpha.selectOption("#status", "transfer");
      assert.match(await alpha.locator("#list").innerText(), /藍隊會贏得冠軍嗎？/);
      assert.equal(await alpha.locator('.q-px button[disabled]').count(), 2);

      await alpha.locator('.q-title[data-a="open:0:0"]').click();
      await click(alpha, "mode:quick");
      assert.equal(await alpha.locator("#amt").isDisabled(), true);
      assert.equal(await alpha.locator('[data-a="review"]').isDisabled(), true);
      await click(alpha, "mode:limit");
      assert.equal(await alpha.locator("#price").isDisabled(), true);
      assert.equal(await alpha.locator("#qty").isDisabled(), true);
      assert.equal(await alpha.locator('[data-a="review"]').isDisabled(), true);

      // Seller (Member 乙) lists 5 YES @ 0.70 from My trades -> Positions
      await beta.reload();
      await click(beta, "nav:my");
      await click(beta, "mytab:pos");
      await beta.locator(".prow summary").first().click();
      await click(beta, "exit:0:0");
      await click(beta, "mode:limit");
      await beta.locator("#price").fill("0.70");
      await beta.locator("#qty").fill("5");
      await click(beta, "review");
      await click(beta, "send");
      await beta.locator(".result.wait").waitFor();

      s = await stateOf(beta);
      assert.equal(s.ms[0].orders.length, 1);
      assert.equal(s.ms[0].orders[0].sell, true);
      assert.equal(s.ms[0].orders[0].q, 5);
      assert.equal(s.ms[0].orders[0].p, 70);
      assert.equal(s.ms[0].pot, 100000000);

      // Other member (Member 甲) takes the 5 YES ask via transfer filter (forced IOC, no added pot)
      await alpha.goto(`${url}/client/polymarket/self.html?site=A&user=alpha&view=market`);
      await alpha.selectOption("#status", "transfer");
      const buyBtn = alpha.locator('[data-a="open:0:0:t"].px');
      assert.equal(await buyBtn.isDisabled(), false);
      assert.match(await buyBtn.innerText(), /0\.70/);
      await buyBtn.click();
      await click(alpha, "mode:limit");
      assert.equal(await alpha.locator("#ioc").count(), 0, "IOC checkbox should be hidden and forced");
      await alpha.locator("#price").fill("0.70");
      await alpha.locator("#qty").fill("10");
      await click(alpha, "review");
      assert.match(await alpha.locator("dialog").innerText(), /5\s*\/\s*10/);
      await click(alpha, "send");
      await alpha.locator(".result.ok").waitFor();

      s = await stateOf(alpha);
      assert.equal(s.ms[0].pos[0][0], 5);
      assert.equal(s.ms[0].pos[1][0], 95);
      assert.equal(s.ms[0].pos[2][1], 100);
      assert.equal(s.ms[0].orders.length, 0);
      assert.equal(s.ms[0].pot, 100000000, "transfer must not add pot");

      assert.deepEqual(errors, []);
      console.log("SCENARIO 2 OK");
    } finally {
      await ctx.close();
    }
  }

  console.log("PM5_JOURNEY_OK");
} finally {
  await browser.close();
}
