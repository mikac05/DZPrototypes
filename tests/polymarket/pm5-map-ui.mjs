// Opens every screen-map state on mobile (and desktop where listed) and checks that it really shows.
// PM_SHOTS=1 also refreshes client/polymarket/screens/*.jpg, the pictures used by team.html.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { groups } from "../../client/polymarket/pm5-map.js";

const require = createRequire(import.meta.url),
  { chromium } = require(process.env.PM_PLAYWRIGHT || "playwright"),
  root = fileURLToPath(new URL("../../client/polymarket/", import.meta.url)),
  out = process.env.PM_SHOTS && root + "screens/",
  types = { html: "text/html", js: "text/javascript", css: "text/css" };
const server = createServer(async (q, r) => {
  try {
    const name = new URL(q.url, "http://x").pathname.slice(1), b = await readFile(root + name);
    r.setHeader("Content-Type", types[name.split(".").pop()] + ";charset=utf-8");
    r.end(b);
  } catch { r.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/self.html?`,
  browser = await chromium.launch(),
  items = groups.flatMap((g) => g.items),
  only = process.argv[2]?.split(","),
  jobs = items.filter((x) => !only || only.includes(x.id)).flatMap((x) => [[x, "m"], ...(x.pc ? [[x, "d"]] : [])]),
  bad = [], text = {}, total = jobs.length;
assert.equal(new Set(items.map((x) => x.id)).size, items.length);
if (out) await mkdir(out, { recursive: true });

const look = () => (document.querySelector("dialog[open]") || document.querySelector("#app")).innerText + scrollY + document.documentElement.className + document.querySelector("output").textContent;
async function worker() {
  for (let job; (job = jobs.shift()); ) {
    const [x, k] = job, errors = [],
      c = await browser.newContext({ viewport: k === "m" ? { width: 390, height: 844 } : { width: 1280, height: 800 }, deviceScaleFactor: k === "m" ? 1.5 : 1, reducedMotion: "reduce" }),
      p = await c.newPage();
    p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => errors.push(e.message));
    try {
      let plain;
      if (x.run && k === "m") {
        await p.goto(base + x.q);
        await p.waitForSelector("#app main");
        plain = await p.evaluate(look);
      }
      await p.goto(`${base}state=${x.id}&${x.q}`);
      await p.waitForSelector(`html[data-state="${x.id}"]`, { state: "attached" });
      await p.waitForTimeout(150);
      const now = await p.evaluate(look);
      if (plain === now) errors.push("looks the same as the page without the state");
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) errors.push("sideways overflow");
      if (await p.evaluate(() => Object.keys(localStorage).some((key) => /^pm5\.6-(A|B)$/.test(key))) && !plain) errors.push("touched the normal demo data");
      if (k === "m") text[x.id] = now.replace(/\s+/g, " ").slice(0, 400);
      if (out) await p.screenshot({ path: `${out}${x.id}-${k}.jpg`, type: "jpeg", quality: 70 });
    } catch (e) { errors.push(e.message.split("\n")[0]); }
    if (errors.length) bad.push(`${x.id}-${k}: ${errors.join(" | ")}`);
    await c.close();
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
await browser.close();
server.close();
if (process.env.PM_TEXT) await writeFile(process.env.PM_TEXT, JSON.stringify(text, null, 1));
assert.deepEqual(bad, []);
console.log(`map: ${items.length} states, ${total} views OK`);
