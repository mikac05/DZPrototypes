import type { ExecuteTradeRequest, NormalizedOrderBook, Outcome, QuotesSnapshot, TradeReceipt } from "../types/index.js";
import { DEMO_LEDGER_AUTHORITY_KEY, DEMO_LEDGER_KEY, LEGACY_DEMO_LEDGER_KEY } from "./ledger.js";
import type { LedgerPort } from "./ledger.js";
import { MockPolymarketService, PmServiceError } from "./service.js";
import type { MockPmOptions } from "./service.js";
import { withStorageFence } from "./storage-fence.js";

const changes = new EventTarget();
let memoryLedger: string | null = null;
let fallbackTail: Promise<unknown> = Promise.resolve();

function resolveStorage(): Storage | null {
  try {
    const storage = globalThis.localStorage;
    storage?.getItem(DEMO_LEDGER_KEY);
    return storage ?? null;
  } catch {
    return null;
  }
}

function browserLedger(): LedgerPort {
  let storage = resolveStorage();
  let v3Seen = false;
  let persisted = false;
  return {
    read() {
      if (!storage) return memoryLedger;
      const v3 = storage.getItem(DEMO_LEDGER_KEY);
      if (v3 !== null) v3Seen = persisted = true;
      if (v3 === null && (v3Seen || storage.getItem(DEMO_LEDGER_AUTHORITY_KEY) !== null)) {
        return "missing-authoritative-v3";
      }
      const raw = v3Seen ? v3 : storage.getItem(LEGACY_DEMO_LEDGER_KEY);
      if (raw !== null) persisted = true;
      // The authoritative key cannot contain v2 or resume from v2 after removal.
      if (v3 !== null && !/^\{"version":3(?:,|\})/.test(v3)) {
        try {
          if (JSON.parse(v3)?.version !== 3) return "invalid-v3";
        } catch {
          return "invalid-v3";
        }
      }
      return raw;
    },
    write(raw) {
      if (storage) {
        let newAuthority = false;
        try {
          if (storage.getItem(DEMO_LEDGER_AUTHORITY_KEY) === null) {
            storage.setItem(DEMO_LEDGER_AUTHORITY_KEY, "V3_PENDING");
            newAuthority = true;
          }
          storage.setItem(DEMO_LEDGER_KEY, raw);
          v3Seen = persisted = true;
        } catch (error) {
          // A returned write failure is reversible. A process interruption leaves the marker and fails closed on reload.
          if (newAuthority) {
            try {
              if (storage.getItem(DEMO_LEDGER_KEY) === null && storage.getItem(DEMO_LEDGER_AUTHORITY_KEY) === "V3_PENDING") {
                storage.removeItem(DEMO_LEDGER_AUTHORITY_KEY);
              }
            } catch { /* The remaining marker blocks a return to the legacy snapshot. */ }
          }
          if (persisted || !(error instanceof DOMException) || error.name !== "SecurityError") throw error;
          storage = null;
        }
        if (storage) {
          try { storage.setItem(DEMO_LEDGER_AUTHORITY_KEY, "V3"); } catch { /* V3_PENDING also establishes authority. */ }
        }
      }
      if (!storage) memoryLedger = raw;
      queueMicrotask(() => changes.dispatchEvent(new globalThis.Event("ledger")));
    },
    subscribe(listener) {
      const onStorage = (event: StorageEvent) => {
        if (storage && event.storageArea === storage && (event.key === DEMO_LEDGER_KEY || event.key === DEMO_LEDGER_AUTHORITY_KEY ||
            (!v3Seen && event.key === LEGACY_DEMO_LEDGER_KEY) || event.key === null)) listener();
      };
      changes.addEventListener("ledger", listener);
      globalThis.addEventListener?.("storage", onStorage);
      return () => {
        changes.removeEventListener("ledger", listener);
        globalThis.removeEventListener?.("storage", onStorage);
      };
    },
  };
}

function runFallback<T>(task: () => T | Promise<T>): Promise<T> {
  const result = fallbackTail.then(task);
  fallbackTail = result.catch(() => undefined);
  return result;
}

async function withLedgerLock<T>(task: () => T | Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks;
  const storage = resolveStorage();
  if (!storage) return runFallback(task);
  if (!locks) throw new PmServiceError("INVALID_REQUEST", "Persistent demo trading requires browser storage locking");
  let entered = false;
  try {
    return await locks.request(LEGACY_DEMO_LEDGER_KEY, { mode: "exclusive" }, async () => {
      entered = true;
      return withStorageFence(storage, task);
    });
  } catch (error) {
    if (entered || !(error instanceof DOMException) ||
        (error.name !== "SecurityError" && error.name !== "NotSupportedError")) throw error;
    throw new PmServiceError("INVALID_REQUEST", "Persistent demo trading requires browser storage locking");
  }
}

export class BrowserDemoService extends MockPolymarketService {
  private insideWrite = false;
  constructor(options: MockPmOptions = {}) {
    super({ ...options, tickIntervalMs: 0 }, browserLedger());
  }

  override executeTrade(request: ExecuteTradeRequest): Promise<TradeReceipt> {
    return this.write(() => super.executeTrade(request));
  }

  protected override runLedgerMutation<T>(task: () => T): Promise<T> {
    return this.write(task);
  }

  protected override assertLedgerWrite(): void {
    super.assertLedgerWrite();
    if (resolveStorage() && !this.insideWrite) {
      throw new PmServiceError("INVALID_REQUEST", "Use a locked demo mutation for persistent writes");
    }
  }

  private write<T>(task: () => T | Promise<T>): Promise<T> {
    return withLedgerLock(async () => {
      this.insideWrite = true;
      try {
        return await task();
      } finally {
        this.insideWrite = false;
      }
    });
  }

  migrateDemoLedger(): Promise<void> {
    return this.write(() => {
      const storage = resolveStorage();
      if (storage?.getItem(DEMO_LEDGER_KEY) == null || storage?.getItem(DEMO_LEDGER_AUTHORITY_KEY) == null) this.persistLedger();
      else this.assertLedgerWrite();
    });
  }

  resetDemoLedger(): Promise<void> {
    return this.write(() => this.resetLedger());
  }

  simulateDemoWhaleTrade(marketId: string, side: Outcome = "YES"): Promise<QuotesSnapshot> {
    return this.write(() => super.simulateWhaleTrade(marketId, side, true));
  }

  setDemoOrderBook(marketId: string, side: Outcome, book: NormalizedOrderBook): Promise<QuotesSnapshot> {
    return this.write(() => super.setOrderBook(marketId, side, book, true));
  }
}

export function createBrowserDemoService(options?: MockPmOptions): BrowserDemoService {
  return new BrowserDemoService(options);
}
