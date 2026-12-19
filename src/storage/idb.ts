// Lightweight IndexedDB repository with graceful in-memory fallback for
// private browsing / blocked storage / Node unit tests.
import { IDB_DB_NAME, IDB_DB_VERSION, IDB_STORES, type IdbStoreName } from "./registry";

let dbPromise: Promise<IDBDatabase | null> | null = null;
const memoryFallback = new Map<IdbStoreName, Map<string, unknown>>();

function getMemoryStore(store: IdbStoreName): Map<string, unknown> {
  let m = memoryFallback.get(store);
  if (!m) {
    m = new Map();
    memoryFallback.set(store, m);
  }
  return m;
}

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === "undefined") {
    dbPromise = Promise.resolve(null);
    return dbPromise;
  }
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_DB_NAME, IDB_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of IDB_STORES) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, { keyPath: "id" });
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function idbPut<T extends { id: string }>(
  store: IdbStoreName,
  record: T,
): Promise<void> {
  getMemoryStore(store).set(record.id, record);
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(store, "readwrite");
      tx.objectStore(store).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbGet<T>(store: IdbStoreName, id: string): Promise<T | null> {
  const db = await openDb();
  if (!db) return (getMemoryStore(store).get(id) as T | undefined) ?? null;
  return new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(store, "readonly");
      const req = tx.objectStore(store).get(id);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbGetAll<T>(store: IdbStoreName): Promise<T[]> {
  const db = await openDb();
  if (!db) return Array.from(getMemoryStore(store).values()) as T[];
  return new Promise<T[]>((resolve) => {
    try {
      const tx = db.transaction(store, "readonly");
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function idbDelete(store: IdbStoreName, id: string): Promise<void> {
  getMemoryStore(store).delete(id);
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(store, "readwrite");
      tx.objectStore(store).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
