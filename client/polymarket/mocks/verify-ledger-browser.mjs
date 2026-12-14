import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PM_PLAYWRIGHT ?? "playwright");
const origin = "http://127.0.0.1:19482";
const host = "/pages-subpath/client/source-themes/";
const game = "/pages-subpath/client/polymarket/";
const browser = await chromium.launch({
  headless: true, ...(process.env.PM_CHROMIUM && { executablePath: process.env.PM_CHROMIUM }),
});

async function setup(options) {
  const context = await browser.newContext();
  if (options?.disabled) await context.addInitScript(() => {
    Object.defineProperty(navigator, "locks", { value: undefined });
    Object.defineProperty(globalThis, "localStorage", {
      get: () => { throw new DOMException("Storage disabled for test", "SecurityError"); },
    });
  });
  await context.route(`${origin}/**`, async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === host || path === game) {
      return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Trade ledger smoke</title>" });
    }
    if (!path.startsWith(game) || !/^(types|engine|mocks)\/[a-z-]+\.js$/.test(path.slice(game.length))) return route.abort();
    const body = await readFile(new URL(`../${path.slice(game.length)}`, import.meta.url), "utf8");
    return route.fulfill({ body, contentType: "text/javascript; charset=utf-8" });
  });
  return context;
}

async function open(context, path = game) {
  const page = await context.newPage();
  await page.goto(origin + path);
  await connect(page);
  return page;
}

async function connect(page) {
  await page.evaluate(async gamePath => {
    const { createBrowserDemoService, DEMO_LEDGER_KEY } = await import(gamePath + "mocks/index.js");
    window.pmFactory = createBrowserDemoService;
    window.pm = createBrowserDemoService();
    window.pmKey = DEMO_LEDGER_KEY;
    window.pmNotices = [];
    window.pmQuotes = [];
    window.pm.subscribeLedger(() => pmNotices.push(pm.getWallet().balance));
    window.pm.connectQuotes(message => pmQuotes.push(message)).send({
      type: "subscribe", marketIds: ["mkt_football_total"], wallet: true,
    });
  }, game);
}

const buy = { action: "BUY", marketId: "mkt_football_total", side: "YES", input: { kind: "AMOUNT", value: 17 } };

try {
  const context = await setup();
  try {
    const parent = await open(context, host);
    const player = await open(context);
    const locksAvailable = await player.evaluate(() => !!navigator.locks);
    assert.equal(locksAvailable, true);
    assert.equal(await parent.evaluate(() => pm.getWallet().balance), 2500);
    const purchase = await player.evaluate(async request => {
      const quote = pm.quoteTrade(request);
      window.pmBuyCommand = { quoteId: quote.quoteId, idempotencyKey: "buy" };
      const receipt = await pm.executeTrade(pmBuyCommand);
      const localObserver = pmFactory();
      const balance = localObserver.getWallet().balance;
      localObserver.close();
      return { receipt, balance, command: pmBuyCommand };
    }, buy);
    assert.equal(purchase.balance, 2483);
    assert.equal(purchase.receipt.wallet.balance, 2483);
    await parent.waitForFunction(() => pmNotices.includes(2483));
    assert.equal(await parent.evaluate(() => pmQuotes.findLast(message => message.type === "wallet")?.wallet.balance), 2483);
    assert.deepEqual(await parent.evaluate(() => pm.getTransactions()), [purchase.receipt]);
    assert.deepEqual(await parent.evaluate(command => pm.executeTrade(command), purchase.command), purchase.receipt);
    await player.reload();
    await connect(player);
    assert.deepEqual(await player.evaluate(() => pm.getTransactions()), [purchase.receipt]);
    assert.deepEqual(await player.evaluate(id => pm.getPositions().find(p => p.positionId === id), purchase.receipt.position.positionId),
      purchase.receipt.position);
    const beforeWhale = await parent.evaluate(() => pm.getEvent("football-final-over-two-goals").markets[0].bookVersion);
    const whale = await player.evaluate(() => pm.simulateDemoWhaleTrade("mkt_football_total", "YES"));
    assert.ok(whale.sequence > beforeWhale);
    const copied = await parent.evaluate(() => pm.getEvent("football-final-over-two-goals"));
    assert.deepEqual(copied.markets[0], whale.market);
    assert.deepEqual(copied.priceHistory.at(-1), whale.historyPoint);
    assert.deepEqual(copied.recentWhaleTrades[0], whale.whaleTrade);

    // Hold the actual Web Lock. Both consumers enqueue confirmation on independent pages.
    await parent.evaluate(() => {
      window.pmLockReady = new Promise(resolve => {
        void navigator.locks.request(pmKey, () => new Promise(release => {
          window.pmReleaseLock = release;
          resolve();
        }));
      });
      return pmLockReady;
    });
    const sellKind = { kind: "SHARES", value: 5 };
    const contested = {
      action: "SELL", positionId: purchase.receipt.position.positionId, input: sellKind,
    };
    const queue = (page, key) => page.evaluate(({ request, key }) => {
      const quote = pm.quoteTrade(request);
      window.pmOutcome = pm.executeTrade({ quoteId: quote.quoteId, idempotencyKey: key }).then(
        receipt => ({ receipt }), error => ({ code: error.code }),
      );
    }, { request: contested, key });
    await queue(player, "partial-a");
    await queue(parent, "partial-b");
    assert.equal(await player.evaluate(() => pm.getWallet().balance), 2483);
    await parent.evaluate(() => pmReleaseLock());
    const outcomes = await Promise.all([parent.evaluate(() => pmOutcome), player.evaluate(() => pmOutcome)]);
    if (outcomes.filter(result => result.receipt).length !== 1) {
      console.log(await player.evaluate(async gamePath => {
        const { decodeLedger } = await import(gamePath + "mocks/ledger.js");
        const raw = localStorage.getItem(pmKey);
        return [JSON.parse(raw).walletSequence, decodeLedger(raw)?.walletSequence, pm.getWallet().sequence, pm.getTransactions().length];
      }, game));
    }
    assert.equal(outcomes.filter(result => result.receipt).length, 1, JSON.stringify(outcomes.map(result =>
      result.receipt ? { wallet: result.receipt.wallet, book: result.receipt.quote.bookVersion, id: result.receipt.transactionId } : result)));
    assert.equal(outcomes.find(result => result.code)?.code, "STALE_QUOTE");
    const partial = outcomes.find(result => result.receipt).receipt;
    assert.equal(partial.position.heldShares, purchase.receipt.position.heldShares - 5);
    assert.deepEqual(await parent.evaluate(() => pm.getTransactions()), [partial, purchase.receipt]);
    assert.deepEqual(await player.evaluate(command => pm.executeTrade(command), purchase.command), purchase.receipt);
    assert.equal(await player.evaluate(() => pm.getWallet().balance), partial.wallet.balance);

    // A failed persistence write must leave no debit, history entry or changed book.
    const writeFailure = await player.evaluate(async request => {
      const quote = pm.quoteTrade(request);
      const before = localStorage.getItem(pmKey);
      const save = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw new DOMException("quota test", "QuotaExceededError"); };
      try {
        await pm.executeTrade({ quoteId: quote.quoteId, idempotencyKey: "quota" });
        return null;
      } catch (error) {
        return [error.code, pm.getWallet().balance, pm.getTransactions().length, localStorage.getItem(pmKey) === before];
      } finally {
        Storage.prototype.setItem = save;
      }
    }, buy);
    assert.deepEqual(writeFailure, ["INVALID_REQUEST", partial.wallet.balance, 2, true]);
    const oldQuote = await parent.evaluate(request => pm.quoteTrade(request), buy);
    await player.evaluate(() => pm.resetDemoLedger());
    await parent.waitForFunction(() => pmNotices.at(-1) === 2500);
    assert.equal(await parent.evaluate(() => pm.getTransactions().length), 0);
    assert.equal(await parent.evaluate(quoteId => pm.executeTrade({ quoteId, idempotencyKey: "reset-stale" })
      .then(() => null, error => error.code), oldQuote.quoteId), "STALE_QUOTE");

    await parent.evaluate(() => localStorage.setItem(pmKey, "{bad JSON"));
    const recovered = await open(context);
    assert.equal(await recovered.evaluate(() => pm.getWallet().balance), 2500);
    assert.equal(await recovered.evaluate(() => localStorage.getItem(pmKey)), "{bad JSON");
    await recovered.evaluate(() => pm.resetDemoLedger());
    assert.equal(await recovered.evaluate(() => JSON.parse(localStorage.getItem(pmKey)).version), 2);
  } finally {
    await context.close();
  }

  const fallback = await setup({ disabled: true });
  try {
    const page = await open(fallback);
    const balance = await page.evaluate(async request => {
      const second = pmFactory();
      const quote = pm.quoteTrade(request);
      await pm.executeTrade({ quoteId: quote.quoteId, idempotencyKey: "fallback" });
      const wallet = second.getWallet();
      second.close();
      return wallet.balance;
    }, buy);
    assert.equal(balance, 2483);
  } finally {
    await fallback.close();
  }
  console.log("Chromium ledger passed: host/game storage events, refresh, depth/history, Web Lock contention, immutable retries, reset, corruption, write rollback and disabled-storage fallback.");
} finally {
  await browser.close();
}
