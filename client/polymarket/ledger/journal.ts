import type { LedgerJournalEntry, LedgerReconciliation } from "../types/demo.js";

export interface AuditLot {
  positionId: string;
  shares: number;
  frozenShares: number;
  costCents: number;
  feeBasisCents: number;
}

export interface AuditSnapshot {
  walletCents: number;
  frozenCents: number;
  lots: AuditLot[];
}

export interface JournalState {
  openingAssetsCents: number;
  epoch?: LedgerReconciliation["auditEpoch"];
  startedAt?: string;
  entries: LedgerJournalEntry[];
  acquisitionFees: Record<string, number>;
}

export interface OperationEconomics {
  walletCents: number;
  costCents: number;
  realizedCents: number;
  feeCents: number;
}

const cost = (snapshot: AuditSnapshot) => snapshot.lots.reduce((total, lot) => total + lot.costCents, 0);
const acquisitionFees = (snapshot: AuditSnapshot) => snapshot.lots.reduce((total, lot) => total + lot.feeBasisCents, 0);
const available = (snapshot: AuditSnapshot) => snapshot.walletCents - snapshot.frozenCents;

export function openJournal(snapshot: AuditSnapshot, startedAt: string, epoch: LedgerReconciliation["auditEpoch"] = "DEMO_OPEN"): JournalState {
  return { openingAssetsCents: snapshot.walletCents + cost(snapshot), epoch, startedAt, entries: [], acquisitionFees: {} };
}

export function postJournal(
  state: JournalState, before: AuditSnapshot, after: AuditSnapshot, economics: OperationEconomics, operation: string, timestamp: string,
): void {
  const { walletCents, costCents: costChanged, realizedCents: realized, feeCents } = economics;
  if (after.walletCents - before.walletCents !== walletCents || cost(after) - cost(before) !== costChanged ||
      realized !== walletCents + costChanged || !Number.isSafeInteger(feeCents) || feeCents < 0) {
    throw new RangeError("Ledger mutation disagrees with operation economics");
  }
  const grossRealized = realized + feeCents - (acquisitionFees(after) - acquisitionFees(before));
  const beforeLots = new Map(before.lots.map(lot => [lot.positionId, lot]));
  const afterLots = new Map(after.lots.map(lot => [lot.positionId, lot]));
  const positionDeltas = [...new Set([...beforeLots.keys(), ...afterLots.keys()])].map(positionId => {
    const a = beforeLots.get(positionId);
    const b = afterLots.get(positionId);
    return {
      positionId,
      sharesDelta: (b?.shares ?? 0) - (a?.shares ?? 0),
      frozenSharesDelta: (b?.frozenShares ?? 0) - (a?.frozenShares ?? 0),
      costDeltaCents: (b?.costCents ?? 0) - (a?.costCents ?? 0),
    };
  }).filter(lot => lot.sharesDelta || lot.frozenSharesDelta || lot.costDeltaCents);
  const postings: LedgerJournalEntry["postings"] = [
    { account: "AVAILABLE_CASH", cents: available(after) - available(before) },
    { account: "FROZEN_CASH", cents: after.frozenCents - before.frozenCents },
    { account: "POSITION_COST", cents: costChanged },
    { account: "COLLATERAL_AND_PNL", cents: -realized },
    // Fee attribution is a balanced memo pair. BUY fees are capitalized in POSITION_COST.
    { account: "PLATFORM_FEE", cents: feeCents },
    { account: "FEE_ATTRIBUTION", cents: -feeCents },
  ];
  if (!postings.every(posting => Number.isSafeInteger(posting.cents)) ||
      postings.reduce((total, posting) => total + posting.cents, 0) !== 0 ||
      available(after) < 0 || acquisitionFees(after) < 0 || acquisitionFees(after) > cost(after)) {
    throw new RangeError("Unbalanced synthetic ledger");
  }
  state.entries.push({
    entryId: `journal_${state.entries.length + 1}`, timestamp, operation,
    cashBefore: available(before) / 100, cashAfter: available(after) / 100,
    frozenCashDelta: (after.frozenCents - before.frozenCents) / 100,
    sharesDelta: positionDeltas.reduce((total, lot) => total + lot.sharesDelta, 0),
    frozenSharesDelta: positionDeltas.reduce((total, lot) => total + lot.frozenSharesDelta, 0),
    positionDeltas, feeAmount: feeCents / 100, realizedPnl: realized / 100, grossRealizedPnl: grossRealized / 100,
    postings,
  });
}

export function reconcileJournal(state: JournalState, snapshot: AuditSnapshot): LedgerReconciliation {
  const net = state.entries.reduce((total, entry) => total + Math.round(entry.realizedPnl * 100), 0);
  const gross = state.entries.reduce((total, entry) => total + Math.round(entry.grossRealizedPnl * 100), 0);
  const fees = state.entries.reduce((total, entry) => total + Math.round(entry.feeAmount * 100), 0);
  return {
    availableCash: available(snapshot) / 100, frozenCash: snapshot.frozenCents / 100,
    wallet: snapshot.walletCents / 100, openCost: cost(snapshot) / 100,
    openAcquisitionFees: acquisitionFees(snapshot) / 100,
    netRealizedPnl: net / 100, grossRealizedPnl: gross / 100, cumulativeFees: fees / 100,
    auditEpoch: state.epoch ?? "DEMO_OPEN", auditEpochStartedAt: state.startedAt ?? new Date(0).toISOString(),
    grossFormulaIndicator: (snapshot.walletCents + gross - fees) / 100,
    openingAssets: state.openingAssetsCents / 100,
    conservationDifferenceCents: snapshot.walletCents + cost(snapshot) - net - state.openingAssetsCents,
  };
}

export function validJournal(value: unknown): boolean {
  if (value === undefined) return true;
  if (typeof value !== "object" || value === null) return false;
  const journal = value as JournalState;
  return Number.isSafeInteger(journal.openingAssetsCents) && journal.openingAssetsCents >= 0 &&
    !!journal.acquisitionFees && typeof journal.acquisitionFees === "object" && !Array.isArray(journal.acquisitionFees) &&
    Object.values(journal.acquisitionFees).every(fee => Number.isSafeInteger(fee) && fee >= 0) &&
    Array.isArray(journal.entries) && journal.entries.every(entry => {
      if (!entry || typeof entry.entryId !== "string" || ![entry.cashBefore, entry.cashAfter, entry.frozenCashDelta,
        entry.feeAmount, entry.realizedPnl, entry.grossRealizedPnl].every(value => Number.isFinite(value) &&
          Math.abs(value * 100 - Math.round(value * 100)) <= 1e-8) || entry.feeAmount < 0 ||
          !Array.isArray(entry.postings) || entry.postings.length !== 6 ||
          !entry.postings.every(posting => Number.isSafeInteger(posting?.cents)) ||
          !Array.isArray(entry.positionDeltas) || !entry.positionDeltas.every(delta => Number.isSafeInteger(delta?.costDeltaCents))) return false;
      const postings = new Map(entry.postings.map(posting => [posting.account, posting.cents]));
      return postings.size === 6 &&
        postings.get("AVAILABLE_CASH") === Math.round(entry.cashAfter * 100) - Math.round(entry.cashBefore * 100) &&
        postings.get("FROZEN_CASH") === Math.round(entry.frozenCashDelta * 100) &&
        postings.get("POSITION_COST") === entry.positionDeltas.reduce((total, lot) => total + lot.costDeltaCents, 0) &&
        postings.get("PLATFORM_FEE") === Math.round(entry.feeAmount * 100) &&
        postings.get("FEE_ATTRIBUTION") === -Math.round(entry.feeAmount * 100) &&
        postings.get("COLLATERAL_AND_PNL") === -Math.round(entry.realizedPnl * 100) &&
        entry.postings.reduce((total, posting) => total + posting.cents, 0) === 0;
    });
}

export function verifyJournalState(state: JournalState, snapshot: AuditSnapshot): boolean {
  if (!validJournal(state) || snapshot.frozenCents > snapshot.walletCents) return false;
  const lots = new Map(snapshot.lots.map(lot => [lot.positionId, lot]));
  if (lots.size !== snapshot.lots.length || Object.keys(state.acquisitionFees).some(id => !lots.has(id)) ||
      snapshot.lots.some(lot => !Number.isFinite(lot.shares) || lot.shares <= 0 ||
        !Number.isFinite(lot.frozenShares) || lot.frozenShares < 0 ||
        lot.frozenShares - lot.shares > Math.abs(lot.shares) * Number.EPSILON * 16 ||
        !Number.isSafeInteger(lot.costCents) || lot.costCents < 0 || lot.feeBasisCents > lot.costCents)) return false;
  const summary = reconcileJournal(state, snapshot);
  const last = state.entries.at(-1);
  return summary.conservationDifferenceCents === 0 && (!last || Math.round(last.cashAfter * 100) === available(snapshot)) &&
    Math.round(summary.grossRealizedPnl * 100) === Math.round(summary.netRealizedPnl * 100) +
      Math.round(summary.cumulativeFees * 100) - acquisitionFees(snapshot);
}
