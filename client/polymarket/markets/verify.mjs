import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [, , entry, option] = process.argv;
assert.ok(entry, "Pass the compiled markets/index.js");
const { modesFixtures, sportsMarketMap, sportsTypesSnapshot, chartForMode, chartForSportsRule, chartContractExample } =
  await import(pathToFileURL(resolve(entry)).href);

const ids = sportsTypesSnapshot.marketTypes;
const checksum = createHash("sha256").update(ids.join("\n") + "\n").digest("hex");
assert.equal(checksum, sportsTypesSnapshot.sha256OfLfSeparatedIds);
assert.equal(new Set(ids).size, ids.length);
assert.deepEqual(sportsMarketMap.map(row => row.upstreamId), ids);
if (option) {
  let payload;
  if (option === "--live") {
    const response = await fetch(sportsTypesSnapshot.endpoint);
    assert.equal(response.status, 200);
    payload = await response.json();
  } else {
    payload = JSON.parse(await readFile(option, "utf8"));
  }
  assert.deepEqual(payload.marketTypes, ids, "Upstream IDs and order must match the captured snapshot");
  console.log("HTTP listing equals exact snapshot sequence, including spelling");
}

const cases = new Map(modesFixtures.map(fixture => [fixture.id, fixture]));
assert.equal(cases.size, modesFixtures.length);
const mapped = sportsMarketMap.filter(row => row.status === "MAPPED_SYNTHETIC");
const open = sportsMarketMap.filter(row => row.status === "OPEN");
assert.equal(mapped.length + open.length, ids.length);
for (const row of sportsMarketMap) {
  assert.ok(row.reason["zh-CN"] && row.reason.en && row.label["zh-CN"] && row.label.en);
  assert.equal(row.source, sportsTypesSnapshot.endpoint);
  if (row.status === "MAPPED_SYNTHETIC") {
    assert.ok(row.fixtureIds.length && row.fixtureSource.en && row.data === "SYNTHETIC");
    for (const fixtureId of row.fixtureIds) {
      const fixture = cases.get(fixtureId);
      assert.equal(fixture?.kind, "SPORTS");
      assert.equal(fixture.rule.kind, row.rule);
    }
  }
}

const compare = (a, b, cmp) => ({ GT: a > b, GTE: a >= b, LT: a < b, LTE: a <= b })[cmp];
const direction = (a, b, tie) => a === b ? tie : a > b ? "YES" : "NO";
const rounded = amount => Math.round(amount * 1e8) / 1e8;
const scopeContains = (win, instant) => win.start <= instant &&
  (win.bounds === "[start,end]" ? instant <= win.end : instant < win.end);

function expectedSports(rule, input) {
  if (input.status !== "FINAL") return "WAITING";
  const [home, away] = input.score;
  const own = rule.pick === "HOME" ? home : away;
  const opponent = rule.pick === "HOME" ? away : home;
  switch (rule.kind) {
    case "SPORTS_MONEYLINE": return direction(own, opponent, rule.tie);
    case "SPORTS_THREE_WAY": return rule.pick === (home === away ? "DRAW" : home > away ? "HOME" : "AWAY") ? "YES" : "NO";
    case "SPORTS_SPREAD": return direction(own + rule.handicap, opponent, rule.push);
    case "SPORTS_TOTAL": {
      const total = rule.subject === "BOTH" ? home + away : rule.subject === "HOME" ? home : away;
      return rule.pick === "OVER" ? direction(total, rule.line, rule.push) : direction(rule.line, total, rule.push);
    }
    case "SPORTS_EXACT_SCORE": return home === rule.home && away === rule.away ? "YES" : "NO";
    case "SPORTS_PLAYER_STAT": {
      const player = input.player;
      assert.equal(player.id, rule.playerId);
      return !player.played ? rule.didNotPlay : compare(player.value, rule.line, rule.comparison) ? "YES" : "NO";
    }
    case "SPORTS_SCORE_BOOLEAN": return (rule.test === "BOTH_SCORED" ? home > 0 && away > 0 : input.overtimePlayed) ? "YES" : "NO";
    case "SPORTS_SERIES": return input.mapWinners.filter(side => side === rule.pick).length >= rule.targetWins ? "YES" : "NO";
    default: assert.fail("Unknown sports fixture rule: " + rule.kind);
  }
}

const kinds = {};
for (const fixture of modesFixtures) {
  assert.equal(fixture.evidence.data, "SYNTHETIC");
  assert.ok(fixture.evidence.source["zh-CN"] && fixture.evidence.source.en && fixture.reason.en && fixture.label.en);
  assert.ok(fixture.evidence.window.start < fixture.evidence.window.end && fixture.evidence.window.timeZone);
  kinds[fixture.kind] = (kinds[fixture.kind] ?? 0) + 1;
  assert.ok(chartForMode[fixture.kind]);
  if (fixture.kind === "INDEPENDENT_BOOLEAN") {
    assert.equal(fixture.markets.filter(market => market.observed).length, 2);
    assert.ok(fixture.markets.reduce((sum, market) => sum + market.yesPrice, 0) > 1);
  }
  if (fixture.kind === "EXCLUSIVE") {
    const other = fixture.choices.find(choice => choice.type === "OTHER");
    assert.ok(other && fixture.exhaustive);
    const winner = fixture.choices.find(choice => choice.type === "NAMED" && choice.id === fixture.reportedWinner);
    assert.equal(fixture.expectedWinner, winner?.id ?? other.id);
    assert.ok(fixture.choices.every(choice => choice.type !== "PLACEHOLDER" || !choice.tradeable));
  }
  if (fixture.kind === "NESTED_DEADLINES") {
    for (const market of fixture.markets) assert.equal(market.expected, fixture.firstAt < market.cutoff ? "YES" : "NO");
  }
  if (fixture.kind === "FIRST_IN_INTERVAL") {
    for (const sample of fixture.intervals) assert.equal(sample.expected, scopeContains(sample.window, fixture.firstAt) ? "YES" : "NO");
    assert.equal(fixture.expectedOther, fixture.intervals.every(sample => sample.expected === "NO"));
  }
  if (fixture.kind === "OBSERVATION") {
    const points = fixture.points;
    assert.ok(points.length && fixture.unit);
    assert.ok(points.every(point => scopeContains(fixture.evidence.window, point.at)));
    assert.ok(points.every((point, index) => !index || points[index - 1].at < point.at));
    const close = points.at(-1).value;
    const { rule } = fixture;
    const pass = rule.kind === "UP_DOWN" ? (close === rule.start ? rule.onEqual : direction(...(rule.direction === "UP"
      ? [close, rule.start, rule.onEqual] : [rule.start, close, rule.onEqual]))) :
      rule.kind === "THRESHOLD" ? compare(close, rule.boundary, rule.comparison) ? "YES" : "NO" :
      rule.kind === "TOUCH" ? points.some(point => compare(point.value, rule.boundary, rule.comparison)) ? "YES" : "NO" :
      close >= rule.lower && close < rule.upper ? "YES" : "NO";
    assert.equal(pass, fixture.expected, fixture.id);
  }
  if (fixture.kind === "ORDERED_BUCKETS") {
    const { observed, buckets } = fixture;
    for (let i = 1; i < buckets.length; i++) assert.equal(buckets[i - 1].to, buckets[i].from);
    const winners = observed === null ? [] : buckets.filter(bucket =>
      (bucket.from === null || observed >= bucket.from) && (bucket.to === null || observed < bucket.to));
    assert.ok(winners.length <= 1);
    assert.equal(winners[0]?.id ?? null, fixture.expectedBucket);
  }
  if (fixture.kind === "SPORTS") {
    assert.ok(chartForSportsRule[fixture.rule.kind]);
    assert.equal(mapped.find(row => row.upstreamId === fixture.upstreamId)?.rule, fixture.rule.kind);
    for (const sample of fixture.samples) assert.equal(expectedSports(fixture.rule, sample.input), sample.expected, fixture.id);
  }
  if (fixture.kind === "ORDER") {
    const { order, initialLedger } = fixture;
    for (const step of fixture.steps) {
      assert.equal(step.filledShares + step.remainingShares + (step.cancelledShares ?? 0), order.quantity);
      const gross = rounded((step.avgPrice ?? 0) * step.filledShares);
      const expected = step.expectedLedger;
      if (order.side === "BUY") {
        assert.equal(expected.availableShares, initialLedger.availableShares + step.filledShares);
        assert.equal(expected.reservedUSDT, rounded(step.remainingShares * order.limit));
        assert.equal(rounded(expected.availableUSDT + expected.reservedUSDT + gross), initialLedger.availableUSDT);
      } else {
        assert.equal(expected.reservedShares, step.remainingShares);
        assert.equal(expected.availableShares + expected.reservedShares + step.filledShares, initialLedger.availableShares);
        assert.equal(expected.availableUSDT, rounded(initialLedger.availableUSDT + gross));
      }
    }
  }
  if (fixture.kind === "COMBO_RFQ") {
    const quoted = fixture.steps.find(step => step.state === "QUOTED");
    const accepted = fixture.steps.find(step => step.state === "ACCEPTED");
    const filled = fixture.steps.find(step => step.state === "FILLED");
    const settled = fixture.steps.find(step => step.state === "SETTLED");
    if (accepted) assert.ok(accepted.at < quoted.expiresAt && accepted.quoteId === quoted.quoteId);
    if (filled) {
      assert.ok(accepted);
      assert.equal(filled.ledgerDeltaUSDT, rounded(quoted.quantity * quoted.executablePrice * (fixture.side === "BUY" ? -1 : 1)));
    }
    if (settled) assert.equal(settled.ledgerDeltaUSDT, fixture.legs.every(leg => leg.side === leg.finalResult) ? quoted.quantity : 0);
    assert.equal(fixture.finalLedger.availableUSDT, rounded(fixture.initialLedger.availableUSDT +
      fixture.steps.reduce((sum, step) => sum + step.ledgerDeltaUSDT, 0)));
  }
  if (fixture.kind === "SETTLEMENT") {
    assert.equal(rounded(fixture.steps.reduce((sum, step) => sum + step.cashDelta, 0)), fixture.expectedCashDeltaUSDT);
    const claims = new Set();
    const payout = fixture.steps.find(step => step.action === "RESOLVE");
    for (const step of fixture.steps) {
      if (step.action === "CLAIM") {
        const expected = claims.has(step.idempotencyKey) ? 0 :
          fixture.initialInventory.yesShares * payout.payoutYes + fixture.initialInventory.noShares * payout.payoutNo;
        assert.equal(step.cashDelta, rounded(expected));
        claims.add(step.idempotencyKey);
      }
      if (step.action === "CONVERT") {
        assert.equal(step.remainingInputNo, step.qualified ? 0 : step.inputShares);
        assert.equal(step.outputYes.length > 0, step.qualified);
      }
      if (step.action === "FULL_SELL" || step.action === "PARTIAL_SELL") assert.equal(step.cashDelta, rounded(step.gross - step.fee));
    }
  }
}

assert.deepEqual(Object.keys(kinds).sort(), Object.keys(chartForMode).sort());
const anchor = cases.get("price-up-twap-equal");
assert.equal(anchor.rule.onEqual, "YES");
assert.equal(anchor.points.at(-1).value, anchor.rule.start);
assert.deepEqual(chartContractExample.points, anchor.points);
assert.deepEqual(chartContractExample.window, anchor.evidence.window);
assert.equal(chartContractExample.axis, anchor.unit);
console.log(JSON.stringify({
  sportsIds: ids.length, syntheticMapped: mapped.length, open: open.length,
  families: Object.fromEntries([...new Set(mapped.map(row => row.rule))].map(rule => [rule, mapped.filter(row => row.rule === rule).length])),
  fixtures: modesFixtures.length, casesByKind: kinds, checksum,
}, null, 2));

