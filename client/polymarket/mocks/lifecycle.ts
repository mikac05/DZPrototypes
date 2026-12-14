import { sweepLevels } from "../engine/index.js";
import { moneyCents, sameShares } from "../engine/trade.js";
import type { Event, Market, NormalizedOrderBook, Outcome, UserPosition, WalletSnapshot } from "../types/index.js";
import type {
  DemoLifecycleChange, DemoOrder, DemoOrderRequest, DemoOrderStatus, DemoReservations, MarketLifecycle, PlayFixtureBundle,
  PositionOperationReceipt, PositionOperationRequest,
} from "../types/lifecycle.js";
import type { PositionSeed } from "./fixtures.js";
import { DemoLifecycleError } from "../types/demo.js";
import type { AutoExitRequest, AutoExitRule, PositionEquivalencePreview } from "../types/demo.js";
import type { OperationEconomics } from "../ledger/journal.js";
import type { LifecycleResult, LifecycleState } from "./lifecycle-state.js";
import { PmServiceError } from "./service.js";

export interface LifecycleHost {
  now(): number;
  id(prefix: string): string;
  state(): LifecycleState;
  fixtures(): PlayFixtureBundle;
  market(marketId: string): { event: Event; market: Market };
  position(positionId: string): PositionSeed | undefined;
  positionsForMarket(marketId: string): PositionSeed[];
  savePosition(position: PositionSeed): void;
  removePosition(positionId: string): void;
  viewPosition(position: PositionSeed): UserPosition;
  wallet(): WalletSnapshot;
  moveWallet(cents: number): void;
  positionFee(positionId: string): number;
  setPositionFee(positionId: string, cents: number): void;
  bookEconomics(economics: OperationEconomics): void;
  updateBook(marketId: string, side: Outcome, book: NormalizedOrderBook): void;
}

const active = (order: DemoOrder) => order.status === "OPEN" || order.status === "PARTIAL";
const utc = (now: number) => new Date(now).toISOString();
const finiteShares = (shares: number) => Number.isFinite(shares) && shares > 0;
const ceilCents = (amount: number) => Math.ceil(amount * 100 - Math.abs(amount * 100) * Number.EPSILON * 8);
const enough = (available: number, shares: number) => available >= shares || sameShares(available, shares);

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, canonical(v)]));
}

export class LifecycleDomain {
  constructor(protected readonly host: LifecycleHost) {}

  protected get state(): LifecycleState {
    return this.host.state();
  }

  command<T extends LifecycleResult>(operation: string, request: { idempotencyKey: string }, execute: () => T): {
    result: T; changed: boolean;
  } {
    const key = request?.idempotencyKey;
    if (typeof key !== "string" || !key.trim() || key.length > 128) {
      throw new PmServiceError("INVALID_REQUEST", "Provide an idempotency key of 1–128 characters");
    }
    const scoped = `${operation}:${key}`;
    const fingerprint = JSON.stringify(canonical(request));
    const completed = this.state.recorded.find(item => item.key === scoped);
    if (completed) {
      if (completed.fingerprint !== fingerprint) throw new PmServiceError("IDEMPOTENCY_CONFLICT", "Key already used for a different request");
      return { result: structuredClone(completed.result) as T, changed: false };
    }
    const result = execute();
    this.state.recorded.push({ key: scoped, fingerprint, result: structuredClone(result) });
    return { result: structuredClone(result), changed: true };
  }

  lifecycle(marketId: string): MarketLifecycle {
    this.host.market(marketId);
    return this.state.markets.find(item => item.marketId === marketId) ??
      { marketId, status: "OPEN", resolution: null, version: 1, updatedAt: null };
  }

  assertTradable(marketId: string): void {
    const { event } = this.host.market(marketId);
    if (this.host.fixtures().scenarios.some(scenario => scenario.relationSpec?.negRisk.augmentedPlaceholders.includes(marketId))) {
      throw new DemoLifecycleError("PLACEHOLDER_NOT_TRADEABLE", "The placeholder is unavailable for trading");
    }
    const gate = this.lifecycle(marketId).gate;
    if (gate === "DELAYED" || gate === "SUSPENDED") throw new DemoLifecycleError(gate, "The synthetic market is temporarily gated");
    if (this.lifecycle(marketId).status !== "OPEN" || this.host.now() >= Date.parse(event.closesAt)) {
      throw new PmServiceError("EVENT_CLOSED", "The market is not accepting trades");
    }
  }

  marketGate(marketId: string, gate: NonNullable<MarketLifecycle["gate"]>): MarketLifecycle {
    if (!["AVAILABLE", "DELAYED", "SUSPENDED"].includes(gate)) throw new PmServiceError("INVALID_REQUEST", "Invalid market gate");
    const old = this.lifecycle(marketId);
    const market = { ...old, gate, version: old.version + 1, updatedAt: utc(this.host.now()) };
    this.state.markets = [...this.state.markets.filter(item => item.marketId !== marketId), market];
    this.host.updateBook(marketId, "YES", this.host.market(marketId).market.orderBookYes);
    return market;
  }

  reservations(except?: string): DemoReservations {
    let reservedCents = 0;
    const shares = new Map<string, number>();
    for (const order of this.state.orders) {
      if (!active(order) || order.orderId === except) continue;
      reservedCents += moneyCents(order.reservedAmount);
      const positionId = order.request.positionId;
      if (positionId) shares.set(positionId, (shares.get(positionId) ?? 0) + order.reservedShares);
    }
    return {
      reservedAmount: reservedCents / 100,
      availableAmount: (moneyCents(this.host.wallet().balance) - reservedCents) / 100,
      reservedShares: [...shares].map(([positionId, quantity]) => ({ positionId, shares: quantity })),
    };
  }

  availableShares(position: PositionSeed, except?: string): number {
    return Math.max(0, position.heldShares -
      (this.reservations(except).reservedShares.find(item => item.positionId === position.positionId)?.shares ?? 0));
  }

  orders(): DemoOrder[] {
    return [...this.state.orders].reverse();
  }

  submit(request: DemoOrderRequest): DemoOrder {
    const now = this.host.now();
    const { idempotencyKey: _key, ...instruction } = request;
    const { action, marketId, side, type, shares, limitPrice, expiresAt, postOnly, positionId } = instruction;
    const resting = type === "GTC" || type === "GTD";
    if (!["FOK", "FAK", "GTC", "GTD"].includes(type) || (action !== "BUY" && action !== "SELL") ||
        (side !== "YES" && side !== "NO") || typeof marketId !== "string" || !finiteShares(shares) ||
        (resting && limitPrice === null) || (limitPrice !== null && (!Number.isFinite(limitPrice) || limitPrice <= 0 || limitPrice > 1)) ||
        (postOnly !== undefined && typeof postOnly !== "boolean") || (postOnly && !resting) ||
        (type === "GTD" ? !expiresAt || !Number.isFinite(Date.parse(expiresAt)) : expiresAt !== undefined)) {
      throw new PmServiceError("INVALID_REQUEST", "Invalid order type, price, quantity or expiry");
    }
    if (type === "GTD" && Date.parse(expiresAt!) - now < 180_000) {
      throw new DemoLifecycleError("GTD_TOO_SOON", "Stated expiry requires at least 180 seconds");
    }
    this.assertTradable(marketId);
    if (action === "SELL") {
      const position = this.position(positionId ?? "");
      if (position.marketId !== marketId || position.side !== side) throw new PmServiceError("INVALID_REQUEST", "Position does not match the order");
      if (!enough(this.availableShares(position), shares)) throw new PmServiceError("INVALID_STAKE", "Not enough available shares");
    } else if (positionId !== undefined) {
      throw new PmServiceError("INVALID_REQUEST", "A buy does not select a position");
    }

    const order: DemoOrder = {
      orderId: this.host.id("demo_order"), request: instruction, status: "OPEN", reason: null,
      filledShares: 0, remainingShares: shares, reservedAmount: 0, reservedShares: 0,
      createdAt: utc(now), updatedAt: utc(now), fills: [],
      ...(type === "GTD" && { effectiveExpiresAt: utc(Date.parse(expiresAt!) - 60_000) }),
    };
    const plan = this.plan(order);
    if (postOnly && plan.shares > 0) this.stop(order, "REJECTED", "POST_ONLY_CROSS");
    else if (type === "FOK" && plan.remaining > 0) this.stop(order, "CANCELED", "FOK_UNFILLED");
    else {
      if (resting && action === "BUY") {
        const worst = ceilCents(shares * limitPrice! / this.orderFactor(order));
        if (!Number.isSafeInteger(worst) || worst > moneyCents(this.reservations().availableAmount)) {
          throw new PmServiceError("INSUFFICIENT_BALANCE", "Not enough available wallet balance");
        }
      }
      if (!postOnly) this.applyFill(order, plan);
      if (order.remainingShares === 0) this.stop(order, "FILLED", null);
      else if (!resting) this.stop(order, "CANCELED", order.filledShares ? "IOC_REMAINDER" : "NO_LIQUIDITY");
      else this.reserve(order);
    }
    this.state.orders.push(order);
    return order;
  }

  cancel(orderId: string): DemoOrder {
    const order = this.state.orders.find(item => item.orderId === orderId);
    if (!order) throw new PmServiceError("NOT_FOUND", "Order not found");
    if (active(order)) this.stop(order, order.effectiveExpiresAt && this.host.now() >= Date.parse(order.effectiveExpiresAt)
      ? "EXPIRED" : "CANCELED", null);
    return order;
  }

  advance(marketId?: string): DemoOrder[] {
    if (marketId !== undefined) this.host.market(marketId);
    const now = this.host.now();
    const changed: DemoOrder[] = [];
    for (const order of this.state.orders) {
      if (!active(order) || (marketId !== undefined && marketId !== order.request.marketId)) continue;
      const { event } = this.host.market(order.request.marketId);
      const expiry = order.effectiveExpiresAt ?? (order.request.expiresAt
        ? utc(Date.parse(order.request.expiresAt) - 60_000) : undefined);
      if (expiry && now >= Date.parse(expiry)) {
        this.stop(order, "EXPIRED", null);
      } else if (now >= Date.parse(event.closesAt)) {
        this.stop(order, "CANCELED", "MARKET_CLOSED");
      } else if (this.lifecycle(order.request.marketId).status === "OPEN" &&
          !["DELAYED", "SUSPENDED"].includes(this.lifecycle(order.request.marketId).gate ?? "") &&
          this.applyFill(order, this.plan(order))) {
        if (order.remainingShares === 0) this.stop(order, "FILLED", null);
        else this.reserve(order);
      } else continue;
      changed.push(order);
    }
    return changed;
  }

  private plan(order: DemoOrder) {
    const { marketId, side, action, limitPrice } = order.request;
    const { market } = this.host.market(marketId);
    const book = side === "YES" ? market.orderBookYes : market.orderBookNo;
    const levels = action === "BUY" ? book.asks : book.bids;
    const eligible = levels.filter(level => limitPrice === null ||
      (action === "BUY" ? level.price <= limitPrice : level.price >= limitPrice));
    const fill = sweepLevels(eligible, order.remainingShares, "SHARES");
    const remainder = [...fill.levels, ...levels.slice(eligible.length)];
    return { ...fill, book: { ...book, ...(action === "BUY" ? { asks: remainder } : { bids: remainder }), lastTradePrice: fill.lastPrice } };
  }

  private orderFactor(order: DemoOrder): number {
    const { platformConfig } = this.host.market(order.request.marketId).event;
    return 1 - (order.request.action === "BUY" ? platformConfig.marginRate : platformConfig.cashOutFeeRate);
  }

  private applyFill(order: DemoOrder, fill: ReturnType<LifecycleDomain["plan"]>): boolean {
    if (!fill.shares) return false;
    const { action, marketId, side, positionId } = order.request;
    const previous = this.state.orderNotional[order.orderId] ?? 0;
    const factor = this.orderFactor(order);
    const walletValue = (value: number) => action === "BUY" ? value / factor : value * factor;
    const cents = moneyCents(walletValue(previous + fill.value)) - moneyCents(walletValue(previous));
    if (!Number.isSafeInteger(cents) || cents <= 0) return false;
    let lot: PositionSeed;
    let allocated: number;
    const priorFee = order.fills.reduce((total, item) => total + Math.abs(moneyCents(item.netAmount) - moneyCents(item.grossAmount)), 0);
    const totalFee = Math.abs(moneyCents(walletValue(previous + fill.value)) - moneyCents(previous + fill.value));
    const fee = Math.max(0, totalFee - priorFee);
    const gross = action === "BUY" ? cents - fee : cents + fee;
    if (action === "BUY") {
      if (moneyCents(this.reservations(order.orderId).availableAmount) < cents) {
        throw new PmServiceError("INSUFFICIENT_BALANCE", "Not enough available wallet balance");
      }
      this.host.moveWallet(-cents);
      lot = this.issue(marketId, side, fill.shares, cents);
      this.host.setPositionFee(lot.positionId, fee);
      allocated = cents;
    } else {
      lot = this.position(positionId!);
      if (!enough(this.availableShares(lot, order.orderId), fill.shares)) {
        throw new PmServiceError("INVALID_STAKE", "Not enough available shares");
      }
      allocated = this.consume(lot, fill.shares);
      this.host.moveWallet(cents);
    }
    this.host.bookEconomics(action === "BUY"
      ? { walletCents: -cents, costCents: cents, realizedCents: 0, feeCents: fee }
      : { walletCents: cents, costCents: -allocated, realizedCents: cents - allocated, feeCents: fee });
    this.host.updateBook(marketId, side, fill.book);
    this.state.orderNotional[order.orderId] = previous + fill.value;
    order.filledShares += fill.shares;
    order.remainingShares = fill.remaining;
    order.updatedAt = utc(this.host.now());
    order.fills.push({
      fillId: this.host.id("fill"), timestamp: order.updatedAt, shares: fill.shares, averagePrice: fill.value / fill.shares,
      grossAmount: gross / 100, netAmount: cents / 100,
      allocatedCost: allocated / 100, positionId: lot.positionId,
    });
    return true;
  }

  private reserve(order: DemoOrder): void {
    order.status = order.filledShares ? "PARTIAL" : "OPEN";
    if (order.request.action === "SELL") {
      order.reservedShares = order.remainingShares;
    } else {
      const notional = this.state.orderNotional[order.orderId] ?? 0;
      const factor = this.orderFactor(order);
      order.reservedAmount = Math.max(0, ceilCents((notional + order.remainingShares * order.request.limitPrice!) / factor) -
        moneyCents(notional / factor)) / 100;
    }
  }

  private stop(order: DemoOrder, status: DemoOrderStatus, reason: DemoOrder["reason"]): void {
    order.status = status;
    order.reason = reason;
    order.reservedAmount = 0;
    order.reservedShares = 0;
    order.updatedAt = utc(this.host.now());
  }

  protected position(positionId: string): PositionSeed {
    const position = this.host.position(positionId);
    if (!position) throw new PmServiceError("NOT_FOUND", "Open position not found");
    return position;
  }

  protected issue(marketId: string, side: Outcome, shares: number, cents: number): PositionSeed {
    const { event, market } = this.host.market(marketId);
    const position: PositionSeed = {
      positionId: this.host.id("pos"), eventId: event.eventId, eventSlug: event.slug, marketId, marketLabel: market.label,
      side, heldShares: shares, costBasis: cents / 100, openedAt: utc(this.host.now()),
    };
    this.host.savePosition(position);
    return position;
  }

  protected consume(position: PositionSeed, shares: number): number {
    const cost = moneyCents(position.costBasis);
    const fee = this.host.positionFee(position.positionId);
    if (sameShares(position.heldShares, shares)) {
      this.host.removePosition(position.positionId);
      this.host.setPositionFee(position.positionId, 0);
      return cost;
    }
    const allocated = Math.min(cost, moneyCents(position.costBasis * (shares / position.heldShares)));
    const consumedFee = Math.min(fee, Math.round(fee * shares / position.heldShares), allocated);
    this.host.setPositionFee(position.positionId, Math.min(cost - allocated, fee - consumedFee));
    this.host.savePosition({
      ...position, heldShares: position.heldShares - shares, costBasis: (cost - allocated) / 100,
    });
    return allocated;
  }

  changeLifecycle(request: DemoLifecycleChange): MarketLifecycle {
    const market = this.lifecycle(request.marketId);
    const next = request.status;
    const trading = ["OPEN", "RESTRICTED", "PAUSED"];
    const valid = trading.includes(market.status) ? trading.includes(next) || next === "PENDING" || next === "PROPOSED"
      : market.status === "PENDING" ? next === "PROPOSED" || next === "PAUSED" || next === "OPEN"
      : market.status === "PROPOSED" ? next === "DISPUTED" || next === "RESOLVED"
        : market.status === "DISPUTED" && (next === "PROPOSED" || next === "RESOLVED");
    if (!valid) throw new PmServiceError("INVALID_REQUEST", "Invalid market status transition");
    let resolution = market.resolution;
    if (next === "PROPOSED" || next === "RESOLVED") {
      const proposed = request.resolution;
      const scenario = this.host.fixtures().scenarios.find(item => item.markets.some(entry => entry.marketId === market.marketId));
      if ((proposed !== "YES" && proposed !== "NO" && proposed !== "HALF" && proposed !== "VOID") ||
          (proposed === "HALF" && !scenario?.markets.find(item => item.marketId === market.marketId)?.allowHalf)) {
        throw new PmServiceError("INVALID_REQUEST", "The settlement result is not allowed for this market");
      }
      if (next === "RESOLVED" && market.status === "PROPOSED" && resolution !== proposed) {
        throw new PmServiceError("INVALID_REQUEST", "Dispute a proposal before changing its settlement result");
      }
      if (next === "RESOLVED" && scenario?.relationship === "EXCLUSIVE_EXHAUSTIVE") {
        const others = scenario.markets.filter(item => item.marketId !== market.marketId).map(item => this.lifecycle(item.marketId));
        if ((proposed === "YES" && others.some(item => item.status === "RESOLVED" && item.resolution === "YES")) ||
            (proposed === "NO" && others.every(item => item.status === "RESOLVED" && item.resolution === "NO"))) {
          throw new DemoLifecycleError("EXCLUSIVE_CONFLICT", "Exactly one market can win this outcome group");
        }
      }
      resolution = proposed;
    }
    const changed: MarketLifecycle = {
      ...market, status: next, version: market.version + 1, resolution, updatedAt: utc(this.host.now()),
    };
    this.state.markets = [...this.state.markets.filter(item => item.marketId !== market.marketId), changed];
    if (next === "PENDING" || next === "PROPOSED" || next === "RESOLVED") {
      for (const order of this.state.orders) {
        if (active(order) && order.request.marketId === market.marketId) this.stop(order, "CANCELED", "MARKET_CLOSED");
      }
    }
    if (next === "RESOLVED" && resolution === "HALF") this.allocateHalf(market.marketId);
    const entry = this.host.market(market.marketId);
    this.host.updateBook(market.marketId, "YES", entry.market.orderBookYes);
    return changed;
  }

  split(request: PositionOperationRequest & { marketId: string }): PositionOperationReceipt {
    this.assertTradable(request.marketId);
    const cents = this.collateralShares(request.shares);
    if (cents > moneyCents(this.reservations().availableAmount)) throw new PmServiceError("INSUFFICIENT_BALANCE", "Not enough available wallet balance");
    this.host.moveWallet(-cents);
    this.host.bookEconomics({ walletCents: -cents, costCents: cents, realizedCents: 0, feeCents: 0 });
    const yes = this.issue(request.marketId, "YES", request.shares, Math.floor(cents / 2));
    const no = this.issue(request.marketId, "NO", request.shares, Math.ceil(cents / 2));
    return this.positionReceipt("SPLIT", [yes.positionId, no.positionId], 0, cents, null);
  }

  merge(request: PositionOperationRequest & { yesPositionId: string; noPositionId: string }): PositionOperationReceipt {
    const yes = this.position(request.yesPositionId);
    const no = this.position(request.noPositionId);
    this.assertTradable(yes.marketId);
    if (yes.marketId !== no.marketId || yes.side !== "YES" || no.side !== "NO") {
      throw new PmServiceError("INVALID_REQUEST", "Merge requires equal Yes and No shares from the same market");
    }
    const cents = this.collateralShares(request.shares);
    this.requireShares(yes, request.shares);
    this.requireShares(no, request.shares);
    const cost = this.consume(yes, request.shares) + this.consume(no, request.shares);
    this.host.moveWallet(cents);
    this.host.bookEconomics({ walletCents: cents, costCents: -cost, realizedCents: cents - cost, feeCents: 0 });
    return this.positionReceipt("MERGE", [yes.positionId, no.positionId], cents, 0, cents - cost);
  }

  convert(request: PositionOperationRequest & { positionId: string }): PositionOperationReceipt {
    const position = this.position(request.positionId);
    this.assertTradable(position.marketId);
    this.requireShares(position, request.shares);
    const eligible = this.conversionMarkets(position);
    const targets = eligible.filter(marketId => marketId !== position.marketId);
    for (const marketId of targets) this.assertTradable(marketId);
    const feeBasis = this.host.positionFee(position.positionId);
    const cost = this.consume(position, request.shares);
    let feeToTransfer = feeBasis - this.host.positionFee(position.positionId);
    const each = Math.floor(cost / targets.length);
    const newIds = targets.map((marketId, index) => {
      const allocation = each + (index < cost % targets.length ? 1 : 0);
      const positionId = this.issue(marketId, "YES", request.shares, allocation).positionId;
      const fee = Math.min(feeToTransfer, allocation);
      this.host.setPositionFee(positionId, fee);
      feeToTransfer -= fee;
      return positionId;
    });
    return this.positionReceipt("CONVERT", [position.positionId, ...newIds], 0, 0, null);
  }

  claim(positionId: string): PositionOperationReceipt {
    const position = this.position(positionId);
    const market = this.lifecycle(position.marketId);
    if (market.status !== "RESOLVED" || !market.resolution) throw new DemoLifecycleError("NOT_SETTLED", "The position is not settled");
    const perShare = market.resolution === "HALF" ? 0.5 : market.resolution === position.side ? 1 : 0;
    const credit = market.resolution === "VOID" ? moneyCents(position.costBasis)
      : market.resolution === "HALF" ? this.halfEntitlement(position)
        : moneyCents(position.heldShares * perShare);
    const cost = this.consume(position, position.heldShares);
    this.host.moveWallet(credit);
    this.host.bookEconomics({ walletCents: credit, costCents: -cost, realizedCents: credit - cost, feeCents: 0 });
    return this.positionReceipt("CLAIM", [positionId], credit, 0, credit - cost);
  }

  private allocateHalf(marketId: string): Record<string, number> {
    const positions = this.host.positionsForMarket(marketId).sort((a, b) => a.positionId.localeCompare(b.positionId));
    const cents = new Map<string, number>();
    for (const side of ["YES", "NO"] as const) {
      let accumulated = 0;
      let paid = 0;
      for (const position of positions) {
        if (position.side !== side) continue;
        accumulated += position.heldShares * 50;
        const epsilon = Math.abs(accumulated) * Number.EPSILON * 16;
        // Opposite rounding on complementary outcomes preserves the collateral of a complete set.
        const next = side === "YES" ? Math.floor(accumulated + epsilon) : Math.ceil(accumulated - epsilon);
        cents.set(position.positionId, next - paid);
        paid = next;
      }
    }
    const entitlement = Object.fromEntries(cents);
    (this.state.halfEntitlements ??= {})[marketId] = entitlement;
    return entitlement;
  }

  private halfEntitlement(position: PositionSeed): number {
    const entitlements = this.state.halfEntitlements;
    const frozen = entitlements && Object.hasOwn(entitlements, position.marketId) ? entitlements[position.marketId] : undefined;
    return (frozen ?? this.allocateHalf(position.marketId))[position.positionId] ?? 0;
  }

  preview(request:
    | { kind: "SPLIT"; marketId: string; shares: number }
    | { kind: "MERGE"; yesPositionId: string; noPositionId: string; shares: number }
    | { kind: "CONVERT"; positionId: string; shares: number },
  ): PositionEquivalencePreview {
    const shares = request.shares;
    const allocated = (position: PositionSeed) => moneyCents(position.costBasis * shares / position.heldShares);
    let cost: number;
    let winners: string[];
    let payout: (winner: string) => number;
    if (request.kind === "SPLIT") {
      this.assertTradable(request.marketId);
      cost = this.collateralShares(shares);
      winners = ["YES", "NO"];
      payout = () => shares;
    } else if (request.kind === "MERGE") {
      this.collateralShares(shares);
      const yes = this.position(request.yesPositionId);
      const no = this.position(request.noPositionId);
      if (yes.marketId !== no.marketId || yes.side !== "YES" || no.side !== "NO") {
        throw new PmServiceError("INVALID_REQUEST", "Merge requires a complete Yes/No set");
      }
      this.assertTradable(yes.marketId);
      this.requireShares(yes, shares);
      this.requireShares(no, shares);
      cost = allocated(yes) + allocated(no);
      winners = ["YES", "NO"];
      payout = () => shares;
    } else {
      const source = this.position(request.positionId);
      this.assertTradable(source.marketId);
      this.requireShares(source, shares);
      const eligible = this.conversionMarkets(source);
      cost = allocated(source);
      winners = eligible;
      payout = winner => winner === source.marketId ? 0 : shares;
    }
    return {
      kind: request.kind, shares, feeAmount: 0, allocatedCost: cost / 100,
      rows: winners.map(winningMarketId => {
        const pays = payout(winningMarketId);
        const pnl = (moneyCents(pays) - cost) / 100;
        return { winningMarketId, beforePayout: pays, afterPayout: pays, beforePnl: pnl, afterPnl: pnl };
      }),
    };
  }

  autoExits(): AutoExitRule[] {
    return this.state.autoExits ?? [];
  }

  setAutoExit(request: AutoExitRequest): AutoExitRule {
    const { positionId, shares, takeProfit, stopLoss } = request;
    const lot = this.position(positionId);
    this.assertTradable(lot.marketId);
    this.requireShares(lot, shares);
    const valid = (threshold: number | null) => threshold === null ||
      (Number.isFinite(threshold) && threshold > 0 && threshold <= 1);
    if (!valid(takeProfit) || !valid(stopLoss) || (takeProfit === null && stopLoss === null) ||
        (takeProfit !== null && stopLoss !== null && stopLoss >= takeProfit) ||
        this.autoExits().some(rule => rule.positionId === positionId && (rule.status === "ARMED" || rule.status === "PARTIAL"))) {
      throw new PmServiceError("INVALID_REQUEST", "Invalid exit thresholds or an active rule already exists");
    }
    const rule: AutoExitRule = {
      ruleId: this.host.id("exit"), positionId, shares, takeProfit, stopLoss,
      status: "ARMED", remainingShares: shares, trigger: null, orderIds: [],
    };
    (this.state.autoExits ??= []).push(rule);
    return rule;
  }

  cancelAutoExit(ruleId: string): AutoExitRule {
    const rule = this.autoExits().find(item => item.ruleId === ruleId);
    if (!rule) throw new PmServiceError("NOT_FOUND", "Exit rule not found");
    if (rule.status === "ARMED" || rule.status === "PARTIAL") rule.status = "CANCELED";
    return rule;
  }

  advanceAuto(marketId?: string): AutoExitRule[] {
    const changed: AutoExitRule[] = [];
    for (const rule of this.autoExits()) {
      if (rule.status !== "ARMED" && rule.status !== "PARTIAL") continue;
      const lot = this.host.position(rule.positionId);
      if (!lot) {
        rule.status = "CANCELED";
        changed.push(rule);
        continue;
      }
      if (marketId !== undefined && marketId !== lot.marketId) continue;
      const { market, event } = this.host.market(lot.marketId);
      const state = this.lifecycle(lot.marketId);
      if (state.status !== "OPEN" || ["DELAYED", "SUSPENDED"].includes(state.gate ?? "") ||
          this.host.now() >= Date.parse(event.closesAt)) continue;
      const bestBid = (lot.side === "YES" ? market.orderBookYes : market.orderBookNo).bids[0]?.price;
      if (bestBid === undefined) continue;
      const trigger = rule.takeProfit !== null && bestBid >= rule.takeProfit ? "TP"
        : rule.stopLoss !== null && bestBid <= rule.stopLoss ? "SL" : null;
      const shares = Math.min(rule.remainingShares, this.availableShares(lot));
      if (!trigger || (rule.trigger && rule.trigger !== trigger) || !shares) continue;
      const order = this.submit({
        action: "SELL", marketId: lot.marketId, side: lot.side, type: "FAK", shares, positionId: lot.positionId,
        limitPrice: trigger === "TP" ? rule.takeProfit : null, idempotencyKey: rule.ruleId,
      });
      if (!order.filledShares) continue;
      rule.orderIds.push(order.orderId);
      rule.trigger = trigger;
      rule.remainingShares = sameShares(rule.remainingShares, order.filledShares) ? 0 : rule.remainingShares - order.filledShares;
      rule.status = rule.remainingShares === 0 ? "FILLED" : "PARTIAL";
      changed.push(rule);
    }
    return changed;
  }

  private conversionMarkets(position: PositionSeed): string[] {
    const group = this.host.fixtures().scenarios.find(scenario => scenario.relationship === "EXCLUSIVE_EXHAUSTIVE" &&
      scenario.negativeRisk?.conversionMarketIds.includes(position.marketId));
    const eligible = group?.negativeRisk?.conversionMarketIds;
    const markets = group?.markets.filter(item => !group.relationSpec?.negRisk.augmentedPlaceholders.includes(item.marketId));
    if (position.side !== "NO" || !markets || !eligible || eligible.length < 2 ||
        new Set(eligible).size !== eligible.length || eligible.length !== markets.length ||
        markets.some(market => !eligible.includes(market.marketId))) {
      throw new DemoLifecycleError("NOT_ELIGIBLE", "This position is not eligible for negative-risk conversion");
    }
    return eligible;
  }

  private collateralShares(shares: number): number {
    const cents = moneyCents(shares);
    if (!finiteShares(shares) || !Number.isSafeInteger(cents) || cents <= 0 || Math.abs(cents - shares * 100) > 1e-8) {
      throw new PmServiceError("INVALID_STAKE", "Complete-set operations require cent-sized shares");
    }
    return cents;
  }

  private requireShares(position: PositionSeed, shares: number): void {
    if (!finiteShares(shares) || !enough(this.availableShares(position), shares)) {
      throw new PmServiceError("INVALID_STAKE", "Not enough available shares");
    }
  }

  private positionReceipt(type: PositionOperationReceipt["type"], ids: string[], credit: number, debit: number, pnl: number | null): PositionOperationReceipt {
    return {
      operationId: this.host.id("position_op"), type, timestamp: utc(this.host.now()), wallet: this.host.wallet(),
      affectedPositionIds: ids, creditedAmount: credit / 100, debitedAmount: debit / 100,
      realizedPnl: pnl === null ? null : pnl / 100,
      positions: ids.flatMap(id => {
        const position = this.host.position(id);
        return position ? [this.host.viewPosition(position)] : [];
      }),
    };
  }
}
