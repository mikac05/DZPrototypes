import { createDevXRayMetadata } from "../../../tests/polymarket/contract-metadata.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createMockPolymarketService, PM_ENDPOINTS } from "./index.js";

const require = createRequire(import.meta.url);
const yaml = require(process.env.PM_YAML ?? "js-yaml");
const Ajv = require(process.env.PM_AJV ?? "ajv");
const doc = yaml.load(readFileSync(new URL("../../../docs/pm-integration/03-BFF_OPENAPI.yaml", import.meta.url), "utf8"));
const origin = "https://contract.invalid/polymarket";
const ajv = new Ajv({ allErrors: true, nullable: true, format: "full" });
let checked = 0;

// Translate the OpenAPI 3.0 boolean exclusivity keywords to JSON Schema draft 7 for Ajv.
function convert(value) {
  if (Array.isArray(value)) return value.map(convert);
  if (value === null || typeof value !== "object") return value;
  const result = Object.fromEntries(Object.entries(value).filter(([key]) => key !== "example").map(([key, child]) => [key, convert(child)]));
  for (const bound of ["Minimum", "Maximum"]) {
    const key = `exclusive${bound}`;
    if (result[key] === true) {
      result[key] = result[bound.toLowerCase()];
      delete result[bound.toLowerCase()];
    } else if (result[key] === false) {
      delete result[key];
    }
  }
  if (typeof result.$ref === "string") result.$ref = origin + result.$ref;
  return result;
}

const schemaRef = name => ({ $ref: `#/components/schemas/${name}` });
function check(schema, example, location) {
  assert.ok(ajv.validate(convert(schema), example), `${location}: ${ajv.errorsText()}`);
  checked++;
}

function verifyReferences(value) {
  if (!value || typeof value !== "object") return;
  if (typeof value.$ref === "string") {
    assert.match(value.$ref, /^#\//);
    assert.ok(value.$ref.slice(2).split("/").reduce((target, key) => target?.[key], doc), value.$ref);
  }
  for (const child of Object.values(value)) verifyReferences(child);
}

assert.equal(doc.openapi, "3.0.3");
assert.deepEqual(Object.keys(doc.paths).sort(), Object.values(PM_ENDPOINTS).sort());
verifyReferences(doc);
ajv.addSchema({ $id: origin, components: { schemas: convert(doc.components.schemas) } });
for (const [name, schema] of Object.entries(doc.components.schemas)) {
  assert.ok(ajv.getSchema(`${origin}#/components/schemas/${name}`), name);
  if (Object.hasOwn(schema, "example")) check(schemaRef(name), schema.example, name);
}
const operations = new Set();
for (const path of Object.values(doc.paths)) {
  for (const operation of Object.values(path)) {
    assert.ok(operation.operationId && !operations.has(operation.operationId));
    operations.add(operation.operationId);
    for (const entry of [operation.requestBody, ...Object.values(operation.responses)]) {
      const json = entry?.content?.["application/json"];
      if (json) check(json.schema, json.example, operation.operationId);
    }
  }
}
const ws = doc.paths[PM_ENDPOINTS.quotes].get["x-websocket"];
for (const example of Object.values(ws.examples)) {
  check(["subscribe", "unsubscribe"].includes(example.type) ? ws.clientMessage : ws.serverMessage, example, example.type);
}
const examplesChecked = checked;

const service = createMockPolymarketService({ now: () => Date.parse("2026-12-11T07:00:00Z"), tickIntervalMs: 0 });
const events = service.listEvents();
check(schemaRef("CategoriesResponse"), service.getCategories(), "live mock categories");
check({ type: "array", items: schemaRef("EventSummary") }, events, "live mock cards");
for (const card of events) check(schemaRef("Event"), service.getEvent(card.slug), card.slug);
check({ type: "array", items: schemaRef("UserPosition") }, service.getPositions(), "live mock positions");
check(schemaRef("WalletSnapshot"), service.getWallet(), "live mock wallet");
const marketId = events[0].markets[0].marketId;
const messages = [];
const socket = service.connectQuotes(msg => messages.push(msg));
socket.send({ type: "subscribe", marketIds: [marketId], wallet: true });
const request = { marketId, side: "NO", stakeAmount: 10 };
const quote = service.quoteOrder(request);
check(schemaRef("OrderQuote"), quote, "live mock order quote");
check(schemaRef("DevXRayMetadata"), createDevXRayMetadata("orderQuote", request, quote), "live mock X-Ray");
const receipt = service.placeOrder({ quoteId: quote.quoteId, idempotencyKey: "buy" });
check(schemaRef("PlaceOrderResult"), receipt, "live mock buy");
const { positionId, bookVersion } = receipt.position;
check(schemaRef("CashOutResult"), service.cashOut(positionId, { bookVersion, idempotencyKey: "sell" }), "live mock cash out");
service.simulateWhaleTrade(marketId);
for (const msg of messages) check(ws.serverMessage, msg, `live mock WS ${msg.type}`);
socket.close();
const tradeInput = { action: "BUY", marketId, side: "YES", input: { kind: "AMOUNT", value: 17 } };
check(schemaRef("TradeQuoteRequest"), tradeInput, "v2 buy input");
const tradeQuote = service.quoteTrade(tradeInput);
check(schemaRef("TradeQuote"), tradeQuote, "v2 buy quote");
const tradeReceipt = await service.executeTrade({ quoteId: tradeQuote.quoteId, idempotencyKey: "v2-buy" });
check(schemaRef("TradeReceipt"), tradeReceipt, "v2 buy receipt");
const partialInput = { action: "SELL", positionId: tradeReceipt.position.positionId, input: { kind: "SHARES", value: 5 } };
check(schemaRef("TradeQuoteRequest"), partialInput, "v2 partial sell input");
const partialQuote = service.quoteTrade(partialInput);
check(schemaRef("TradeQuote"), partialQuote, "v2 partial sell quote");
const partialReceipt = await service.executeTrade({ quoteId: partialQuote.quoteId, idempotencyKey: "v2-partial" });
check(schemaRef("TradeReceipt"), partialReceipt, "v2 partial sell receipt");
assert.ok(partialReceipt.position);
const allInput = { ...partialInput, input: { kind: "ALL" } };
check(schemaRef("TradeQuoteRequest"), allInput, "v2 full sell input");
const allQuote = service.quoteTrade(allInput);
check(schemaRef("TradeQuote"), allQuote, "v2 full sell quote");
const allReceipt = await service.executeTrade({ quoteId: allQuote.quoteId, idempotencyKey: "v2-all" });
check(schemaRef("TradeReceipt"), allReceipt, "v2 full sell receipt");
assert.equal(allReceipt.position, null);
check({ type: "array", items: schemaRef("TradeReceipt") }, service.getTransactions(), "v2 history");
const invalidTrade = ajv.compile(convert(schemaRef("TradeQuoteRequest")));
assert.equal(invalidTrade({ ...tradeInput, input: { kind: "ALL" } }), false);
console.log(`OpenAPI ${doc.openapi}: ${operations.size} operations, ${examplesChecked} valid documentation examples, ${checked - examplesChecked} valid mock payloads.`);
