import { DEMO_LEDGER_KEY } from "./ledger.js";
import { PmServiceError } from "./service.js";

interface Revision {
  commitId: string;
  sequence: number;
  walletSequence: number;
}

const store = "revision";
const connections = new Map<string, Promise<IDBDatabase | null>>();

function openFence(key: string): Promise<IDBDatabase | null> {
  const existing = connections.get(key);
  if (existing) return existing;
  const connection = new Promise<IDBDatabase | null>(resolve => {
    try {
      const request = globalThis.indexedDB?.open(key, 1);
      if (!request) {
        resolve(null);
        return;
      }
      request.onupgradeneeded = () => request.result.createObjectStore(store);
      request.onsuccess = () => resolve(request.result);
      request.onerror = request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  connections.set(key, connection);
  return connection;
}

function readRevision(storage: Storage, key: string): Revision | null {
  try {
    const value = JSON.parse(storage.getItem(key) ?? "null") as Revision | null;
    return typeof value?.commitId === "string" && Number.isSafeInteger(value.sequence) &&
      Number.isSafeInteger(value.walletSequence) ? value : null;
  } catch {
    return null;
  }
}

async function readFence(db: IDBDatabase): Promise<Revision | undefined> {
  return new Promise((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).get(store);
    request.onsuccess = () => resolve(request.result as Revision | undefined);
    request.onerror = () => reject(request.error);
  });
}

async function writeFence(db: IDBDatabase, revision: Revision): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, "readwrite");
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    transaction.objectStore(store).put({
      commitId: revision.commitId, sequence: revision.sequence, walletSequence: revision.walletSequence,
    }, store);
  });
}

const nextTurn = () => new Promise<void>(resolve => setTimeout(resolve, 10));

/** Fence Chromium's per-document storage cache without storing wallet or trade data outside localStorage. */
export async function withStorageFence<T>(
  storage: Storage, task: () => T | Promise<T>, key = DEMO_LEDGER_KEY,
): Promise<T> {
  const db = await openFence(key);
  const marked = db ? await readFence(db).catch(() => undefined) : undefined;
  let before = readRevision(storage, key);
  if (marked) {
    for (let attempt = 0; attempt < 60; attempt++) {
      if (before?.commitId === marked.commitId || (before && before.sequence >= marked.sequence &&
          before.walletSequence >= marked.walletSequence &&
          (before.sequence > marked.sequence || before.walletSequence > marked.walletSequence))) break;
      if (attempt === 59) throw new PmServiceError("STALE_QUOTE", "Waiting for the latest demo ledger revision");
      await nextTurn();
      before = readRevision(storage, key);
    }
  }
  const result = await task();
  const after = readRevision(storage, key);
  if (after && after.commitId !== before?.commitId) {
    // The financial commit already succeeded. A marker error must not change its receipt.
    if (db) await writeFence(db, after).catch(nextTurn);
    else await nextTurn();
  }
  return result;
}
