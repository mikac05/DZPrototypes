import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(
  process.env.PM_PLAYWRIGHT || "playwright",
);
const dir = resolve(".");
const server = createServer(async (req, res) => {
  try {
    const file = resolve(
      dir,
      "." +
        new URL(req.url, "http://localhost").pathname.replace(
          /^\/DZPrototypes/,
          "",
        ),
    );
    if (
      !file.startsWith(dir + sep) ||
      ![
        ".js",
        ".css",
        ".html",
        ".jpg",
        ".webp",
        ".svg",
        ".png",
        ".woff2",
      ].includes(extname(file))
    )
      throw Error();
    const data = await readFile(file);
    res.setHeader(
      "Content-Type",
      { ".js": "text/javascript", ".html": "text/html", ".css": "text/css" }[
        extname(file)
      ] || "application/octet-stream",
    );
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
if (!process.env.PM_BASE)
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const root =
  process.env.PM_BASE ||
  "http://127.0.0.1:" + server.address().port + "/DZPrototypes";
const base = root + "/client/polymarket/";
const browser = await chromium.launch();
try {
  const c = await browser.newContext({
      viewport: { width: 1440, height: 950 },
    }),
    errors = [];
  c.setDefaultTimeout(12000);
  c.setDefaultNavigationTimeout(45000);
  c.on("page", (p) =>
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    }),
  );
  const p = await c.newPage(),
    a = await c.newPage();
  const goto = async (p, url) => {
    const r = await p.goto(url);
    assert.ok(r.ok(), url);
  };
  const act = (p, k) =>
    p
      .locator('[data-a="' + k + '"]')
      .first()
      .click();
  const shot = async (p, n) => {
    if (process.env.PM_EVIDENCE)
      await p.screenshot({ path: process.env.PM_EVIDENCE + "/" + n + ".png" });
  };
  const fit = async (p, w) => {
    await p.setViewportSize({ width: w, height: 900 });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      p.url() + " " + w,
    );
  };
  await goto(
    p,
    base + "ngss3.html?mode=self-v3&category=prediction&lang=zh-TW",
  );
  await p.locator('[data-m="0"]').first().click();
  await p.locator("#qty").waitFor();
  await p.waitForLoadState("load");
  await act(p, "auto");
  await p
    .locator("[data-a=auto]")
    .getByText("切自動")
    .or(p.getByText("切自動"))
    .first()
    .waitFor();
  await p.fill("#qty", "100");
  await p.fill("#limit", "0.600");
  await act(p, "preview");
  await act(p, "place");
  await p.locator("dialog").waitFor({ state: "hidden" });
  await p.getByText("乙 · 錢包 940.00 U").first().waitFor();
  await act(p, "batch");
  await p.getByText("乙 · 錢包 948.70 U").first().waitFor();
  await p.evaluate(() => window.scrollTo(0, 0));
  await shot(p, "trade");
  await act(p, "mine");
  await act(p, "exit:0:0");
  await act(p, "preview");
  await act(p, "place");
  await p.locator("dialog").waitFor({ state: "hidden" });
  await act(p, "batch");
  await p.getByText("乙 · 錢包 953.93 U").first().waitFor();
  await act(p, "play");
  await act(p, "pick:0");
  await act(p, "drill:0:0");
  await act(p, "batch");
  await p.getByText("虛擬收入").first().waitFor();
  await act(p, "switch");
  await act(p, "pick:0");
  await act(p, "home");
  await p.waitForTimeout(400);
  await shot(p, "home");
  await goto(a, root + "/backoffice/polymarket/self.html");
  for (const w of [1280, 1440, 1920]) await fit(a, w);
  for (let k = 0; k < 15; k++) {
    await act(a, "tab:" + k);
    await fit(a, 1280);
  }
  await act(a, "tab:3");
  await shot(a, "ops");
  await a.selectOption("#role", "財務");
  await act(a, "tune:5");
  await act(a, "cap:5");
  await a.getByText("50 份 / 批", { exact: true }).first().waitFor();
  await act(a, "tune:10");
  await act(a, "cap:10");
  await a.selectOption("#role", "值班");
  await act(a, "delay");
  await act(a, "health");
  await act(a, "advance:60");
  await a.selectOption("#role", "財務");
  await act(a, "resume");
  await a.selectOption("#role", "值班");
  await act(a, "tab:7");
  await act(a, "close");
  await a.selectOption("#role", "裁定");
  await act(a, "propose:2");
  await a.selectOption("#role", "覆核");
  await act(a, "approve");
  await act(p, "trade:0");
  await act(p, "appeal");
  await act(a, "uphold");
  await act(a, "advance:86400");
  await a.selectOption("#role", "財務");
  await act(a, "settle");
  await p.selectOption("#user", "beta");
  await p.getByText("乙 · 錢包 998.93 U").first().waitFor();
  await goto(
    p,
    base + "ngss3.html?mode=self-v3&category=prediction&lang=zh-TW",
  );
  await p.locator("#ng-wallet b").getByText("998.93 U").waitFor();
  await goto(p, base + "self.html?site=B&m=1");
  await p.locator("#qty").waitFor();
  await p.waitForLoadState("load");
  await act(p, "preview");
  await act(p, "place");
  await p.getByText("乙 · 錢包 993.98 U").first().waitFor({ timeout: 10000 });
  for (const w of [320, 375, 390, 480, 1280]) {
    for (const l of ["0", "1", "2"]) {
      await p.selectOption("#lang", l);
      for (const k of ["home", "play", "mine", "home", "trade:1"]) {
        await act(p, k);
        await fit(p, w);
      }
    }
    if (w === 390) await shot(p, "mobile");
  }
  await goto(p, base + "self.html?site=B&m=1");
  await act(p, "auto");
  await act(p, "side:1");
  await act(p, "preview");
  await act(p, "place");
  await act(p, "batch");
  await act(p, "pairReview");
  await act(p, "merge");
  await p.getByText("交易回顧", { exact: false }).first().waitFor();
  await p.locator("#pairs").waitFor({ state: "detached" });
  await act(p, "side:0");
  await act(p, "qty:100");
  await act(p, "preview");
  await act(p, "place");
  await act(p, "batch");
  await act(p, "sell:1");
  await act(p, "qty:50");
  assert.equal(await p.inputValue("#qty"), "50");
  await p.fill("#limit", "0.99");
  await p.check("#keep");
  await act(p, "preview");
  await act(p, "place");
  await p.locator('[data-a^="edit:"]').first().click();
  await p.fill("#reprice", "0.55");
  await act(p, "replace");
  await act(p, "batch");
  await p.getByText("收回成本 / 已實現損益").first().waitFor();
  await fit(p, 320);
  await shot(p, "exit");
  await goto(p, base + "team.html#exit");
  await p.locator("#exit").waitFor();
  await p
    .locator("#numbers")
    .getByText("51.20 U", { exact: false })
    .first()
    .waitFor();
  await p.click('[data-tier="0"]');
  assert.match(await p.innerText("#numbers"), /空倉只降險/);
  await p.click('[data-n="100"][data-y="100"]');
  assert.match(await p.innerText("#numbers"), /0.500/);
  await p.click('[data-tier="5"]');
  await p.click('[data-n="0"][data-y="100"]');
  assert.match(await p.innerText("#numbers"), /0.507/);
  await p.locator("#tuning").scrollIntoViewIfNeeded();
  await shot(p, "tuning");
  await fit(p, 320);
  await goto(p, base + "learn.html");
  for (const w of [320, 390, 1440]) {
    await fit(p, w);
    await shot(p, "guide" + w);
  }
  await p.locator("#curve").scrollIntoViewIfNeeded();
  await shot(p, "curve");
  await p.locator('[data-n="100"]').click();
  await p.click("#go");
  await p.locator('#out [data-v="0.5"],#out [data-v=".5"]').first().click();
  await p.click("#fin");
  assert.match(await p.innerText("#tot"), /998.70/);
  await goto(p, base + "backend.html");
  await fit(p, 320);
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    root,
    "wallet, trade, 15 ops, dispute, settlement, i18n, layouts, Claude guide",
  );
} finally {
  await browser.close();
  server.close();
}
