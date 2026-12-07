export interface OfflineMutation {
  id: string;
  url: string;
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  createdAt: number;
}

const DB_NAME = "notion-clone-offline-v1";
const DB_VERSION = 1;
const STORE_CACHE = "kv_cache";
const STORE_QUEUE = "mutation_queue";

const memoryFallbackCache = new Map<string, unknown>();
const memoryFallbackQueue: OfflineMutation[] = [];

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CACHE)) {
          db.createObjectStore(STORE_CACHE);
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          db.createObjectStore(STORE_QUEUE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setOfflineCache<T>(key: string, value: T): Promise<void> {
  memoryFallbackCache.set(key, value);
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_CACHE, "readwrite");
    tx.objectStore(STORE_CACHE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function getOfflineCache<T>(key: string): Promise<T | null> {
  const db = await openOfflineDb();
  if (!db) {
    return (memoryFallbackCache.get(key) as T | undefined) ?? null;
  }
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_CACHE, "readonly");
    const req = tx.objectStore(STORE_CACHE).get(key);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
    req.onerror = () => resolve((memoryFallbackCache.get(key) as T | undefined) ?? null);
  });
}

export async function cachePageTree(workspaceId: string, tree: unknown): Promise<void> {
  await setOfflineCache(`page-tree:${workspaceId}`, tree);
}

export async function getCachedPageTree<T>(workspaceId: string): Promise<T | null> {
  return getOfflineCache<T>(`page-tree:${workspaceId}`);
}

export async function cacheDatabase(databaseId: string, data: unknown): Promise<void> {
  await setOfflineCache(`database:${databaseId}`, data);
}

export async function getCachedDatabase<T>(databaseId: string): Promise<T | null> {
  return getOfflineCache<T>(`database:${databaseId}`);
}

export async function enqueueOfflineMutation(
  mutation: Omit<OfflineMutation, "id" | "createdAt">
): Promise<OfflineMutation> {
  const item: OfflineMutation = {
    ...mutation,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
  };
  memoryFallbackQueue.push(item);

  const db = await openOfflineDb();
  if (!db) return item;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_QUEUE, "readwrite");
    tx.objectStore(STORE_QUEUE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
  return item;
}

export async function listOfflineMutations(): Promise<OfflineMutation[]> {
  const db = await openOfflineDb();
  if (!db) {
    return [...memoryFallbackQueue].sort((a, b) => a.createdAt - b.createdAt);
  }
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_QUEUE, "readonly");
    const req = tx.objectStore(STORE_QUEUE).getAll();
    req.onsuccess = () => {
      const items = ((req.result as OfflineMutation[]) ?? []).sort(
        (a, b) => a.createdAt - b.createdAt
      );
      resolve(items);
    };
    req.onerror = () => resolve([...memoryFallbackQueue]);
  });
}

export async function removeOfflineMutation(id: string): Promise<void> {
  const idx = memoryFallbackQueue.findIndex((m) => m.id === id);
  if (idx !== -1) memoryFallbackQueue.splice(idx, 1);

  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_QUEUE, "readwrite");
    tx.objectStore(STORE_QUEUE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

/**
 * Replays queued offline mutations sequentially in creation order.
 */
export async function flushOfflineMutations(
  fetchImpl: typeof fetch = fetch
): Promise<{ replayed: number; remaining: number }> {
  const items = await listOfflineMutations();
  let replayed = 0;

  for (const item of items) {
    try {
      const res = await fetchImpl(item.url, {
        method: item.method,
        headers: item.body !== undefined ? { "Content-Type": "application/json" } : undefined,
        body: item.body !== undefined ? JSON.stringify(item.body) : undefined,
      });
      if (res.ok || (res.status >= 400 && res.status < 500)) {
        // Remove succeeded mutations and non-retryable 4xx conflicts
        await removeOfflineMutation(item.id);
        replayed++;
      } else {
        break;
      }
    } catch {
      break;
    }
  }

  const left = await listOfflineMutations();
  return { replayed, remaining: left.length };
}
