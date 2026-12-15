import fs from 'node:fs';
import path from 'node:path';
import type { CrawlResult } from './scraper.ts';

export const DOMAIN_CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

interface StoredCacheRecord {
  domain: string;
  cachedAt: string;
  expiresAt: number;
  sourceUrls: string[];
  pages: Record<string, string>;
  crawlDurationMs: number;
}

interface PersistedCacheFile {
  version: 1;
  entries: Record<string, StoredCacheRecord>;
}

export interface CacheStats {
  totalRequests: number;
  cacheHits: number;
  cacheMisses: number;
  cacheHitRatePct: number;
}

export interface GetOrCrawlOptions {
  forceRefresh?: boolean;
}

export class DomainCacheService {
  private readonly cacheFilePath: string;
  private readonly memoryCache = new Map<string, StoredCacheRecord>();
  private readonly inFlightLocks = new Map<string, Promise<CrawlResult>>();
  private writeChain: Promise<void> = Promise.resolve();

  private totalRequests = 0;
  private cacheHits = 0;
  private cacheMisses = 0;

  constructor(cacheFilePath?: string) {
    this.cacheFilePath =
      cacheFilePath ?? path.resolve(process.cwd(), 'data', 'domain_cache.json');
    this.ensureStoreInitialized();
    this.loadFromDisk();
  }

  private ensureStoreInitialized(): void {
    const dir = path.dirname(this.cacheFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.cacheFilePath)) {
      const initial: PersistedCacheFile = { version: 1, entries: {} };
      fs.writeFileSync(this.cacheFilePath, JSON.stringify(initial, null, 2), 'utf8');
    }
  }

  private loadFromDisk(): void {
    try {
      const raw = fs.readFileSync(this.cacheFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedCacheFile>;
      const entries = parsed?.entries;
      if (!entries || typeof entries !== 'object') {
        return;
      }

      const now = Date.now();
      for (const [domain, record] of Object.entries(entries)) {
        if (
          record &&
          typeof record.expiresAt === 'number' &&
          record.expiresAt > now &&
          typeof record.domain === 'string' &&
          Array.isArray(record.sourceUrls) &&
          record.pages &&
          typeof record.pages === 'object'
        ) {
          this.memoryCache.set(domain.toLowerCase(), record);
        }
      }
    } catch {
      // Recover gracefully if cache file was partially written or unreadable
      this.memoryCache.clear();
    }
  }

  private schedulePersistToDisk(): void {
    const snapshotEntries: Record<string, StoredCacheRecord> = {};
    const now = Date.now();

    for (const [key, record] of this.memoryCache.entries()) {
      if (record.expiresAt > now) {
        snapshotEntries[key] = record;
      } else {
        this.memoryCache.delete(key);
      }
    }

    const payload: PersistedCacheFile = {
      version: 1,
      entries: snapshotEntries,
    };

    const serialized = JSON.stringify(payload, null, 2);
    const tmpPath = `${this.cacheFilePath}.tmp`;

    this.writeChain = this.writeChain
      .then(async () => {
        await fs.promises.mkdir(path.dirname(this.cacheFilePath), { recursive: true });
        await fs.promises.writeFile(tmpPath, serialized, 'utf8');
        await fs.promises.rename(tmpPath, this.cacheFilePath);
      })
      .catch(() => {
        // Ignore transient disk persistence failures; in-memory cache remains authoritative
      });
  }

  public getCached(domain: string): StoredCacheRecord | null {
    const key = domain.toLowerCase();
    const entry = this.memoryCache.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.memoryCache.delete(key);
      return null;
    }
    return entry;
  }

  public async getOrCrawl(
    normalizedDomain: string,
    crawlFn: () => Promise<CrawlResult>,
    options: GetOrCrawlOptions = {}
  ): Promise<CrawlResult> {
    const key = normalizedDomain.toLowerCase();
    const forceRefresh = Boolean(options.forceRefresh);
    const startedAt = Date.now();

    this.totalRequests += 1;

    if (!forceRefresh) {
      const cached = this.getCached(key);
      if (cached) {
        this.cacheHits += 1;
        return {
          domain: cached.domain,
          cacheHit: true,
          cachedAt: cached.cachedAt,
          sourceUrls: [...cached.sourceUrls],
          pages: { ...cached.pages },
          durationMs: Math.max(1, Date.now() - startedAt),
        };
      }
    }

    this.cacheMisses += 1;

    // Cache Stampede Protection: coalesce concurrent crawls for the same domain
    const existingLock = this.inFlightLocks.get(key);
    if (existingLock) {
      return existingLock;
    }

    const crawlPromise = (async (): Promise<CrawlResult> => {
      const freshResult = await crawlFn();
      const cachedAt = freshResult.cachedAt || new Date().toISOString();

      const record: StoredCacheRecord = {
        domain: freshResult.domain,
        cachedAt,
        expiresAt: Date.now() + DOMAIN_CACHE_TTL_MS,
        sourceUrls: [...freshResult.sourceUrls],
        pages: { ...freshResult.pages },
        crawlDurationMs: freshResult.durationMs,
      };

      this.memoryCache.set(key, record);
      this.schedulePersistToDisk();

      return {
        ...freshResult,
        cacheHit: false,
        cachedAt,
      };
    })();

    this.inFlightLocks.set(key, crawlPromise);

    try {
      return await crawlPromise;
    } finally {
      this.inFlightLocks.delete(key);
    }
  }

  public getCacheStats(): CacheStats {
    const cacheHitRatePct =
      this.totalRequests === 0
        ? 0
        : Math.round((this.cacheHits / this.totalRequests) * 100);

    return {
      totalRequests: this.totalRequests,
      cacheHits: this.cacheHits,
      cacheMisses: this.cacheMisses,
      cacheHitRatePct,
    };
  }
}

export const domainCacheService = new DomainCacheService();
