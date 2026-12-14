import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PM_PLAYWRIGHT ?? "playwright");
const origin = "http://127.0.0.1:19481";
const base = "/pages-subpath/client/polymarket/";
const browser = await chromium.launch({
  headless: true, ...(process.env.PM_CHROMIUM && { executablePath: process.env.PM_CHROMIUM }),
});
try {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error));
  await page.route(`${origin}/**`, async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === base) return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Phase 1 smoke</title>" });
    const modulePath = pathname.slice(base.length);
    if (!pathname.startsWith(base) || !/^(engine|types|mocks)\/[a-z]+\.js$/.test(modulePath)) return route.abort();
    const body = await readFile(new URL(`../${modulePath}`, import.meta.url), "utf8");
    return route.fulfill({ contentType: "text/javascript; charset=utf-8", body });
  });
  await page.goto(origin + base);
  const result = await page.evaluate(async () => {
    const { DEFAULT_QUOTE_MODE } = await import("./types/index.js");
    const { DEFAULT_PM_LOCALE, normalizePmLocale } = await import("./types/locale.js");
    const { calculateDisplayQuote } = await import("./engine/index.js");
    const { createMockPolymarketService } = await import("./mocks/index.js");
    const { getPmDisplayCopy } = await import("./mocks/locale.js");
    const service = createMockPolymarketService({ tickIntervalMs: 10 });
    const events = service.listEvents();
    const marketId = events[0].markets[0].marketId;
    let update;
    const tick = new Promise(resolve => { update = resolve; });
    const messages = [];
    const socket = service.connectQuotes(message => {
      messages.push(message);
      if (message.type === "quote" && message.whaleTrade) update(message);
    });
    socket.send({ type: "subscribe", marketIds: [marketId], wallet: true });
    const whale = await Promise.race([tick, new Promise((_, reject) => {
      setTimeout(() => reject(new Error("No scheduled quote update")), 3000);
    })]);
    const quote = service.quoteOrder({ marketId, side: "YES", stakeAmount: 10 });
    const buy = service.placeOrder({ quoteId: quote.quoteId, idempotencyKey: "browser" });
    const walletSequences = messages.filter(msg => msg.type === "wallet").map(msg => msg.wallet.sequence);
    socket.close();
    service.close();
    return {
      quoteMode: DEFAULT_QUOTE_MODE, events: events.length, positions: service.getPositions().length,
      walletBalance: buy.wallet.balance, walletSequences, whale: whale.sequence,
      midpoint: calculateDisplayQuote(whale.market.orderBookYes).referenceSource,
      defaultLocale: normalizePmLocale(undefined),
      defaultSportsLabel: getPmDisplayCopy(DEFAULT_PM_LOCALE).categoryLabel("sports", ""),
      englishSportsLabel: getPmDisplayCopy(normalizePmLocale("en")).categoryLabel("sports", ""),
      englishMarketSearch: service.listEvents({ search: "The Last Train" })[0]?.slug,
    };
  });
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(result, {
    quoteMode: "DUAL", events: 6, positions: 13, walletBalance: 2490, walletSequences: [1, 2], whale: 2, midpoint: "MIDPOINT",
    defaultLocale: "zh-CN", defaultSportsLabel: "体育", englishSportsLabel: "Sports", englishMarketSearch: "animated-feature-award",
  });
  console.log(`Chromium ES modules under ${base} ${JSON.stringify(result)}`);
} finally {
  await browser.close();
}
