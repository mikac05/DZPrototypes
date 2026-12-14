import { DEMO_LEDGER_KEY } from "./ledger.js";
import { PmServiceError } from "./service.js";
const store = "revision";
const connections = new Map();
function openFence(key) {
    const existing = connections.get(key);
    if (existing)
        return existing;
    const connection = new Promise(resolve => {
        try {
            const request = globalThis.indexedDB?.open(key, 1);
            if (!request) {
                resolve(null);
                return;
            }
            request.onupgradeneeded = () => request.result.createObjectStore(store);
            request.onsuccess = () => resolve(request.result);
            request.onerror = request.onblocked = () => resolve(null);
        }
        catch {
            resolve(null);
        }
    });
    connections.set(key, connection);
    return connection;
}
function readRevision(storage, key) {
    try {
        const value = JSON.parse(storage.getItem(key) ?? "null");
        return typeof value?.commitId === "string" && Number.isSafeInteger(value.sequence) &&
            Number.isSafeInteger(value.walletSequence) ? value : null;
    }
    catch {
        return null;
    }
}
async function readFence(db) {
    return new Promise((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).get(store);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}
async function writeFence(db, revision) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(store, "readwrite");
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error);
        transaction.objectStore(store).put({
            commitId: revision.commitId, sequence: revision.sequence, walletSequence: revision.walletSequence,
        }, store);
    });
}
const nextTurn = () => new Promise(resolve => setTimeout(resolve, 10));
/** Fence Chromium's per-document storage cache without storing wallet or trade data outside localStorage. */
export async function withStorageFence(storage, task, key = DEMO_LEDGER_KEY) {
    const db = await openFence(key);
    const marked = db ? await readFence(db).catch(() => undefined) : undefined;
    let before = readRevision(storage, key);
    if (marked) {
        for (let attempt = 0; attempt < 60; attempt++) {
            if (before?.commitId === marked.commitId || (before && before.sequence >= marked.sequence &&
                before.walletSequence >= marked.walletSequence &&
                (before.sequence > marked.sequence || before.walletSequence > marked.walletSequence)))
                break;
            if (attempt === 59)
                throw new PmServiceError("STALE_QUOTE", "Waiting for the latest demo ledger revision");
            await nextTurn();
            before = readRevision(storage, key);
        }
    }
    const result = await task();
    const after = readRevision(storage, key);
    if (after && after.commitId !== before?.commitId) {
        // The financial commit already succeeded. A marker error must not change its receipt.
        if (db)
            await writeFence(db, after).catch(nextTurn);
        else
            await nextTurn();
    }
    return result;
}
