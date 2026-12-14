import { createDevXRayMetadata } from "../../../tests/polymarket/contract-metadata.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_PM_LOCALE, normalizePmLocale } from "../types/locale.js";
import { createFixtureEvents, getFixtureCategories } from "./fixtures.js";
import { createMockPolymarketService } from "./index.js";
import { getPmDisplayCopy } from "./locale.js";

const now = Date.parse("2026-12-11T08:00:00Z");
const events = createFixtureEvents(now);
const { categories, popularTags } = getFixtureCategories();
const fallback = "[missing localization]";
const han = /\p{Script=Han}/u;

test("supported Polymarket locales normalize to the public union", () => {
  assert.equal(DEFAULT_PM_LOCALE, "zh-CN");
  assert.equal(normalizePmLocale("zh-CN"), "zh-CN");
  assert.equal(normalizePmLocale("en"), "en");
  for (const invalid of [undefined, null, 42, {}, "fr"]) {
    assert.equal(normalizePmLocale(invalid), "zh-CN");
  }
});

test("both locales cover all fixture slugs, market IDs and settlement cards", () => {
  assert.equal(events.length, 6);
  assert.equal(events.flatMap(event => event.markets).length, 10);
  assert.equal(categories.length, 5);
  assert.equal(popularTags.length, 3);
  for (const locale of ["zh-CN", "en"]) {
    const copy = getPmDisplayCopy(locale);
    const assertLocalized = (value, key) => {
      assert.ok(value.trim() && value !== fallback, key);
      assert.equal(han.test(value), locale === "zh-CN", key);
    };
    for (const { slug } of [...categories, ...popularTags]) {
      assertLocalized(copy.categoryLabel(slug, fallback), slug);
    }
    for (const event of events) {
      assertLocalized(copy.eventTitle(event.slug, fallback), event.slug);
      for (const { marketId } of event.markets) {
        assertLocalized(copy.marketLabel(marketId, fallback), marketId);
      }
      const resolution = copy.resolution(event);
      assertLocalized(resolution.officialSourceName, event.slug);
      assert.equal(resolution.officialSourceUrl, event.resolutionCard.officialSourceUrl);
      assert.equal(resolution.cutoffTime, event.resolutionCard.cutoffTime);
      assert.equal(resolution.summaryBullets.length, event.resolutionCard.summaryBullets.length);
      for (const bullet of resolution.summaryBullets) assertLocalized(bullet, event.slug);
    }
  }
  assert.equal(getPmDisplayCopy("zh-CN").categoryLabel("sports", fallback), "体育");
  assert.equal(getPmDisplayCopy("zh-CN").marketLabel("mkt_last_train", fallback), "末班列车");
});

test("lookup fallbacks and returned settlement cards do not mutate fixture copy", () => {
  const copy = getPmDisplayCopy("en");
  for (const key of ["missing", "constructor", "toString", "__proto__"]) {
    assert.equal(copy.categoryLabel(key, fallback), fallback);
    assert.equal(copy.eventTitle(key, fallback), fallback);
    assert.equal(copy.marketLabel(key, fallback), fallback);
  }
  const [event] = events;
  const custom = { ...event, slug: "unmapped-event" };
  assert.deepEqual(copy.resolution(custom), event.resolutionCard);
  assert.notEqual(copy.resolution(custom).summaryBullets, event.resolutionCard.summaryBullets);
  const card = copy.resolution(event);
  const original = structuredClone(event);
  card.summaryBullets[0] = "Changed by caller";
  card.officialSourceName = "Changed by caller";
  assert.deepEqual(event, original);
  assert.notEqual(copy.resolution(event).summaryBullets[0], "Changed by caller");
});

test("localized searches preserve filters, raw fixture values and X-Ray JSON", () => {
  const service = createMockPolymarketService({ now: () => now, tickIntervalMs: 0 });
  try {
    const unfiltered = service.listEvents();
    const examples = [
      ["美联储", "fed-interest-rate-decision-next-meeting"],
      ["  WHAT WILL THE FED  ", "fed-interest-rate-decision-next-meeting"],
      ["末班列车", "animated-feature-award"],
      ["The Last Train", "animated-feature-award"],
      ["末班列車", "animated-feature-award"],
      ["FOMC", "fed-interest-rate-decision-next-meeting"],
    ];
    for (const [search, slug] of examples) {
      const raw = unfiltered.find(event => event.slug === slug);
      assert.ok(raw, slug);
      assert.deepEqual(service.listEvents({ search, category: raw.category, tag: raw.tags[0], sort: "volume_24h" }), [raw]);
    }
    assert.deepEqual(service.listEvents({ search: "The Last Train", category: "sports" }), []);
    assert.deepEqual(service.listEvents({ search: "The Last Train", tag: "closing-soon" }), []);
    assert.deepEqual(service.listEvents({ search: "  " }), unfiltered);
    assert.deepEqual(service.getCategories(), { categories, popularTags });
    for (const event of events) assert.deepEqual(service.getEvent(event.slug), event);

    const request = { search: "The Last Train", category: "entertainment" };
    const raw = service.listEvents(request);
    const xray = createDevXRayMetadata("events", request, raw);
    assert.deepEqual(xray.request, request);
    assert.deepEqual(xray.response, raw);
    assert.equal(xray.response[0].title, "哪部作品會拿下最佳動畫長片？");
    assert.equal(xray.response[0].markets[1].label, "末班列車");
  } finally {
    service.close();
  }
});
