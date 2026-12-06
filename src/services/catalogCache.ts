export const CATALOG_CACHE_SCHEMA_VERSION = 1;

export const CATALOG_CACHE_TTL = {
  productListMs: 5 * 60 * 1000,
  productDetailMs: 5 * 60 * 1000,
  productVariationsMs: 5 * 60 * 1000,
  categoriesMs: 30 * 60 * 1000,
  searchMs: 3 * 60 * 1000,
} as const;

type CacheEntry<T = unknown> = {
  key: string;
  data: T;
  expiresAt: number;
  storedAt: number;
  schemaVersion: number;
};

type CacheResult<T> = {
  data: T;
  source: 'memory' | 'idb' | 'network' | 'stale';
};

const DB_NAME = 'shopprime-catalog-cache';
const STORE_NAME = 'entries';
const DB_VERSION = 1;

const memoryCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<CacheResult<any>>>();

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isBrowser()) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB open failed'));
    request.onblocked = () => reject(new Error('IndexedDB blocked'));
  });
}

async function idbGet<T>(key: string): Promise<CacheEntry<T> | null> {
  try {
    const db = await openDb();
    return await new Promise<CacheEntry<T> | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const value = req.result as CacheEntry<T> | undefined;
        resolve(value ?? null);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => { try { db.close(); } catch { /* ignore */ } };
      tx.onabort = () => { try { db.close(); } catch { /* ignore */ } };
    });
  } catch {
    return null;
  }
}

async function idbSet<T>(entry: CacheEntry<T>): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(entry);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { try { db.close(); } catch { /* ignore */ } resolve(); };
      tx.onabort = () => { try { db.close(); } catch { /* ignore */ } resolve(); };
    });
  } catch {
    // Graceful fallback: memory cache still works.
  }
}

async function idbDelete(key: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { try { db.close(); } catch { /* ignore */ } resolve(); };
      tx.onabort = () => { try { db.close(); } catch { /* ignore */ } resolve(); };
    });
  } catch {
    // ignore
  }
}

async function idbClear(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { try { db.close(); } catch { /* ignore */ } resolve(); };
      tx.onabort = () => { try { db.close(); } catch { /* ignore */ } resolve(); };
    });
  } catch {
    // ignore
  }
}

async function idbGetAllKeys(): Promise<string[]> {
  try {
    const db = await openDb();
    return await new Promise<string[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAllKeys();
      req.onsuccess = () => resolve((req.result as string[]) || []);
      req.onerror = () => resolve([]);
      tx.oncomplete = () => db.close();
      tx.onerror = () => { try { db.close(); } catch { /* ignore */ } };
      tx.onabort = () => { try { db.close(); } catch { /* ignore */ } };
    });
  } catch {
    return [];
  }
}

function isValid<T>(entry: CacheEntry<T> | null | undefined, now = Date.now()): entry is CacheEntry<T> {
  return !!entry && entry.schemaVersion === CATALOG_CACHE_SCHEMA_VERSION && typeof entry.expiresAt === 'number' && entry.expiresAt > now;
}

function isUsableStale<T>(entry: CacheEntry<T> | null | undefined): entry is CacheEntry<T> {
  return !!entry && entry.schemaVersion === CATALOG_CACHE_SCHEMA_VERSION && entry.data !== undefined;
}

function stableNormalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableNormalize);
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return Object.keys(obj).sort().reduce<Record<string, unknown>>((acc, key) => {
      const v = obj[key];
      if (v === undefined || v === null || v === '') return acc;
      acc[key] = stableNormalize(v);
      return acc;
    }, {});
  }
  return value;
}

export function buildCatalogCacheKey(namespace: string, params: Record<string, unknown>): string {
  return `v${CATALOG_CACHE_SCHEMA_VERSION}:${namespace}:${JSON.stringify(stableNormalize(params))}`;
}

export async function getCachedCatalogEntry<T>(key: string): Promise<CacheEntry<T> | null> {
  const now = Date.now();
  const mem = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (isValid(mem, now)) return mem;
  const persisted = await idbGet<T>(key);
  if (!persisted) return null;
  if (persisted.schemaVersion !== CATALOG_CACHE_SCHEMA_VERSION) {
    void idbDelete(key);
    return null;
  }
  // Keep stale in memory for stale-if-error decision; caller decides validity.
  memoryCache.set(key, persisted as CacheEntry);
  return persisted;
}

export async function setCachedCatalogEntry<T>(key: string, data: T, ttlMs: number): Promise<void> {
  const entry: CacheEntry<T> = {
    key,
    data,
    storedAt: Date.now(),
    expiresAt: Date.now() + ttlMs,
    schemaVersion: CATALOG_CACHE_SCHEMA_VERSION,
  };
  memoryCache.set(key, entry as CacheEntry);
  await idbSet(entry);
}

export async function invalidateCatalogEntry(key: string): Promise<void> {
  memoryCache.delete(key);
  await idbDelete(key);
}

export async function invalidateCatalogByPrefix(prefix: string): Promise<void> {
  for (const key of memoryCache.keys()) {
    if (key.includes(prefix)) memoryCache.delete(key);
  }
  const keys = await idbGetAllKeys();
  await Promise.all(keys.filter((k) => k.includes(prefix)).map((k) => idbDelete(k)));
}

export async function clearCatalogCache(): Promise<void> {
  memoryCache.clear();
  await idbClear();
}

export function getCatalogCacheDebugInfo() {
  return {
    memoryEntries: memoryCache.size,
    inFlightEntries: inFlight.size,
    schemaVersion: CATALOG_CACHE_SCHEMA_VERSION,
  };
}

export function isRateLimitError(error: any): boolean {
  return error?.response?.status === 429;
}

export function getRetryAfterMs(error: any): number | null {
  const header = error?.response?.headers?.['retry-after'] ?? error?.response?.headers?.['Retry-After'];
  if (header === undefined || header === null) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const dateMs = Date.parse(String(header));
  if (Number.isFinite(dateMs)) return Math.max(0, dateMs - Date.now());
  return null;
}

const retryBlockedUntil = new Map<string, number>();

export async function getOrFetchCached<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  options?: { allowStaleOnError?: boolean }
): Promise<CacheResult<T>> {
  const now = Date.now();
  const mem = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (isValid(mem, now)) return { data: mem.data, source: 'memory' };

  const persisted = await getCachedCatalogEntry<T>(key);
  if (isValid(persisted, now)) return { data: persisted.data, source: 'idb' };

  const staleCandidate = (mem && isUsableStale<T>(mem)) ? mem : ((persisted && isUsableStale<T>(persisted)) ? persisted : null);
  const stale: CacheEntry<T> | null = staleCandidate as CacheEntry<T> | null;
  const blockedUntil = retryBlockedUntil.get(key) || 0;
  if (stale && now < blockedUntil) {
    return { data: stale.data, source: 'stale' };
  }

  const existing = inFlight.get(key) as Promise<CacheResult<T>> | undefined;
  if (existing) return existing;

  const promise = (async () => {
    try {
      const data = await fetcher();
      await setCachedCatalogEntry(key, data, ttlMs);
      retryBlockedUntil.delete(key);
      return { data, source: 'network' as const };
    } catch (error) {
      if (isRateLimitError(error)) {
        const retryAfter = getRetryAfterMs(error);
        retryBlockedUntil.set(key, Date.now() + (retryAfter ?? 30_000));
      } else {
        // avoid tight retry loops on generic failures too
        retryBlockedUntil.set(key, Date.now() + 10_000);
      }
      if (options?.allowStaleOnError && stale) {
        return { data: stale.data, source: 'stale' as const };
      }
      throw error;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, promise as Promise<CacheResult<any>>);
  return promise;
}
