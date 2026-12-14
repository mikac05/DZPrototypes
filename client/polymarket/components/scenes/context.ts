import type { BrowserDemoService } from "../../mocks/browser.js";
import type { DemoFixtureDefinition } from "../../types/demo.js";
import type { Outcome } from "../../types/index.js";
import type { PmDemoLocale } from "../../types/locale.js";
import type { SceneStrings } from "../../i18n/scenes.js";

/** The frozen Wave 1 browser service surface used by the scenes. */
export type ScenesService = Pick<BrowserDemoService,
  | "listEvents" | "getEvent" | "getWallet" | "getPositions" | "quoteTrade" | "executeTrade" | "getTransactions"
  | "subscribeLedger" | "getDemoLedgerStatus" | "loadDemoFixture" | "resetDemoLedger" | "getActiveDemoFixture"
  | "advanceDemoClock" | "getSettlementRelation" | "getObservableSeries" | "getObservedOutcome" | "getQuoteBasis"
  | "submitDemoOrder" | "cancelDemoOrder" | "advanceDemoOrders" | "getDemoOrders" | "getDemoReservations"
  | "setAutoExit" | "cancelAutoExit" | "advanceAutoExits" | "getAutoExits" | "prepareWhaleQuickSelection"
  | "submitWhaleFollow" | "simulateFixtureWhaleSweep" | "getMarketLifecycle" | "setMarketLifecycle" | "setDemoMarketGate"
  | "previewPositionOperation" | "splitPosition" | "mergePositions" | "convertNegativeRisk" | "claimPosition"
  | "quoteCombo" | "executeCombo" | "getCombos" | "getComboTransactions" | "claimCombo"
  | "getLedgerJournal" | "getLedgerReconciliation" | "getPlayScenarios" | "setDemoOrderBook">;

export const SCENE_IDS = ["independent", "ranked", "deadline", "threshold", "ordered", "sports", "combo", "orders", "positions"] as const;
export type SceneId = typeof SCENE_IDS[number];

export interface Selection { marketId: string; side: Outcome }

export interface ActiveFixture {
  id: string;
  caseId: string;
  nowMs: number;
  definition: DemoFixtureDefinition;
}

export interface SceneContext {
  svc: ScenesService;
  locale: PmDemoLocale;
  t: SceneStrings;
  fixture: ActiveFixture | null;
  selection: Selection | null;
  select(selection: Selection | null): void;
  /** Runs a ledger mutation, shows its error next to the action, then re-renders. */
  run<T>(key: string, task: () => Promise<T>): Promise<T | undefined>;
  error(key: string): string | null;
  remember(receipt: { kind: string; at: string; text: string }): void;
  confirm(options: { title: string; body: HTMLElement | string; confirmLabel?: string }): Promise<boolean>;
  rerender(): void;
  /** Re-render, then move focus to the element carrying this data-focus-key. */
  focusAfter(key: string): void;
  keyFor(scope: string): string;
  forgetKey(scope: string): void;
  draft: Record<string, string>;
}

export function sideLabel(t: SceneStrings, side: Outcome) {
  return side === "YES" ? t.yes : t.no;
}
