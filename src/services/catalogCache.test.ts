import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('catalogCache', () => {
  beforeEach(async () => {
    vi.resetModules();
    // simple in-memory IndexedDB mock
    const stores = new Map<string, Map<string, any>>();
    const db = {
      objectStoreNames: { contains: (name: string) => stores.has(name) },
      createObjectStore: (name: string) => { stores.set(name, new Map()); },
      transaction: (_name: string) => {
        const store = stores.get('entries') ?? new Map();
        stores.set('entries', store);
        const tx: any = {
          objectStore: () => ({
            get: (key: string) => {
              const req: any = { onsuccess: null, onerror: null, result: undefined };
              queueMicrotask(() => { req.result = store.get(key); req.onsuccess?.(); });
              return req;
            },
            put: (value: any) => { store.set(value.key, value); const req: any = { onsuccess: null, onerror: null }; queueMicrotask(() => req.onsuccess?.()); return req; },
            delete: (key: string) => { store.delete(key); const req: any = { onsuccess: null, onerror: null }; queueMicrotask(() => req.onsuccess?.()); return req; },
            clear: () => { store.clear(); const req: any = { onsuccess: null, onerror: null }; queueMicrotask(() => req.onsuccess?.()); return req; },
            getAllKeys: () => {
              const req: any = { onsuccess: null, onerror: null, result: undefined };
              queueMicrotask(() => { req.result = Array.from(store.keys()); req.onsuccess?.(); });
              return req;
            },
          }),
          oncomplete: null,
          onerror: null,
          onabort: null,
        };
        queueMicrotask(() => tx.oncomplete?.());
        return tx;
      },
      close: () => {},
    };
    (globalThis as any).indexedDB = {
      open: () => {
        const req: any = { onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null, result: null };
        queueMicrotask(() => {
          req.result = db;
          req.onupgradeneeded?.();
          req.onsuccess?.();
        });
        return req;
      },
    };
    (globalThis as any).window = globalThis;
  });

  it('builds deterministic cache keys from normalized params', async () => {
    const { buildCatalogCacheKey } = await import('./catalogCache');
    const a = buildCatalogCacheKey('products', { page: 1, per_page: 12, category: 'chokker', sort: 'price', order: 'asc' });
    const b = buildCatalogCacheKey('products', { order: 'asc', sort: 'price', per_page: 12, page: 1, category: 'chokker' });
    const c = buildCatalogCacheKey('products', { page: 2, per_page: 12, category: 'chokker', sort: 'price', order: 'asc' });
    const d = buildCatalogCacheKey('products', { page: 1, per_page: 12, category: 'earrings', sort: 'price', order: 'asc' });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).not.toBe(d);
  });

  it('fetches once on first request and returns cached on second', async () => {
    const { getOrFetchCached, buildCatalogCacheKey } = await import('./catalogCache');
    const key = buildCatalogCacheKey('products', { page: 1 });
    const fetcher = vi.fn(async () => ({ items: [1] }));
    const first = await getOrFetchCached(key, 60_000, fetcher);
    const second = await getOrFetchCached(key, 60_000, fetcher);
    expect(first.source).toBe('network');
    expect(second.source).toBe('memory');
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(second.data).toEqual({ items: [1] });
  });

  it('dedupes identical concurrent requests', async () => {
    const { getOrFetchCached, buildCatalogCacheKey } = await import('./catalogCache');
    const key = buildCatalogCacheKey('categories', { per_page: 100 });
    let resolve!: (v: any) => void;
    const fetcher = vi.fn(() => new Promise((r) => { resolve = r; }));
    const p1 = getOrFetchCached(key, 60_000, fetcher);
    const p2 = getOrFetchCached(key, 60_000, fetcher);
    for (let i = 0; i < 20 && !resolve; i++) await Promise.resolve();
    resolve(['cat']);
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(r1.data).toEqual(['cat']);
    expect(r2.data).toEqual(['cat']);
  });

  it('uses different keys for different filters/search/sort/pages', async () => {
    const { buildCatalogCacheKey } = await import('./catalogCache');
    const base = { per_page: 12 };
    expect(buildCatalogCacheKey('products', { ...base, page: 1 })).not.toBe(buildCatalogCacheKey('products', { ...base, page: 2 }));
    expect(buildCatalogCacheKey('products', { ...base, search: 'ring' })).not.toBe(buildCatalogCacheKey('products', { ...base, search: 'bangle' }));
    expect(buildCatalogCacheKey('products', { ...base, orderby: 'price', order: 'asc' })).not.toBe(buildCatalogCacheKey('products', { ...base, orderby: 'date', order: 'desc' }));
    expect(buildCatalogCacheKey('products', { ...base, category: '1' })).not.toBe(buildCatalogCacheKey('products', { ...base, category: '2' }));
  });

  it('expires cache and refetches after TTL', async () => {
    vi.useFakeTimers();
    const { getOrFetchCached, buildCatalogCacheKey } = await import('./catalogCache');
    const key = buildCatalogCacheKey('products', { page: 1, sort: 'newest' });
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ v: 1 })
      .mockResolvedValueOnce({ v: 2 });
    const first = await getOrFetchCached(key, 1000, fetcher);
    expect(first.data).toEqual({ v: 1 });
    vi.advanceTimersByTime(1500);
    const second = await getOrFetchCached(key, 1000, fetcher);
    expect(second.data).toEqual({ v: 2 });
    expect(fetcher).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('serves stale data on 429/network refresh failure', async () => {
    vi.useFakeTimers();
    const { getOrFetchCached, buildCatalogCacheKey } = await import('./catalogCache');
    const key = buildCatalogCacheKey('products', { page: 1, x: 'stale' });
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ items: ['cached'] })
      .mockRejectedValueOnce({ response: { status: 429, headers: { 'retry-after': '30' } } });
    const first = await getOrFetchCached(key, 1000, fetcher, { allowStaleOnError: true });
    expect(first.data).toEqual({ items: ['cached'] });
    vi.advanceTimersByTime(1500);
    const second = await getOrFetchCached(key, 1000, fetcher, { allowStaleOnError: true });
    expect(second.source).toBe('stale');
    expect(second.data).toEqual({ items: ['cached'] });
    vi.useRealTimers();
  });

  it('does not cache failed responses', async () => {
    const { getOrFetchCached, buildCatalogCacheKey } = await import('./catalogCache');
    const key = buildCatalogCacheKey('products', { page: 1, fail: true });
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ ok: true });
    await expect(getOrFetchCached(key, 60_000, fetcher)).rejects.toThrow('boom');
    const second = await getOrFetchCached(key, 60_000, fetcher);
    expect(second.source).toBe('network');
    expect(second.data).toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
