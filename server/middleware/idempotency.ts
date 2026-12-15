import type { NextFunction, Request, Response } from 'express';

export interface StoredIdempotentResponse {
  statusCode: number;
  body: unknown;
  contentType: string;
  storedAt: number;
  expiresAt: number;
}

/**
 * Storage abstraction designed so an external Redis/Valkey adapter
 * can replace InMemoryIdempotencyStore without touching middleware logic.
 */
export interface IdempotencyStore {
  get(key: string): Promise<StoredIdempotentResponse | null>;
  set(key: string, value: StoredIdempotentResponse, ttlMs: number): Promise<void>;
  delete(key: string): Promise<void>;
}

export class InMemoryIdempotencyStore implements IdempotencyStore {
  private readonly cache = new Map<string, StoredIdempotentResponse>();
  private readonly maxEntries: number;

  constructor(maxEntries = 1000) {
    this.maxEntries = maxEntries;
  }

  private pruneExpired(now: number): void {
    for (const [k, entry] of this.cache.entries()) {
      if (entry.expiresAt <= now) {
        this.cache.delete(k);
      }
    }
  }

  async get(key: string): Promise<StoredIdempotentResponse | null> {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.cache.delete(key);
      return null;
    }
    return entry;
  }

  async set(key: string, value: StoredIdempotentResponse, ttlMs: number): Promise<void> {
    const now = Date.now();
    if (this.cache.size >= this.maxEntries && !this.cache.has(key)) {
      this.pruneExpired(now);
      if (this.cache.size >= this.maxEntries) {
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey) {
          this.cache.delete(oldestKey);
        }
      }
    }
    this.cache.set(key, {
      ...value,
      storedAt: now,
      expiresAt: now + ttlMs,
    });
  }

  async delete(key: string): Promise<void> {
    this.cache.delete(key);
  }
}

export interface IdempotencyMiddlewareOptions {
  store?: IdempotencyStore;
  ttlMs?: number;
}

const VALID_KEY_REGEX = /^[a-zA-Z0-9._:-]{1,128}$/;

export function createIdempotencyMiddleware(options: IdempotencyMiddlewareOptions = {}) {
  const store = options.store ?? new InMemoryIdempotencyStore();
  const ttlMs = options.ttlMs ?? 10 * 60 * 1000; // 10 minutes default

  return async function idempotencyMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    if (req.method !== 'POST') {
      next();
      return;
    }

    const rawHeader = req.headers['idempotency-key'];
    const rawKey = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    if (!rawKey || !rawKey.trim()) {
      next();
      return;
    }

    const trimmedKey = rawKey.trim();
    if (!VALID_KEY_REGEX.test(trimmedKey)) {
      res.status(400).json({
        error: 'Invalid Idempotency-Key header',
        code: 'INVALID_IDEMPOTENCY_KEY',
        message: 'Idempotency-Key must be 1–128 characters (alphanumeric, ".", "_", ":", or "-").',
        correlationId: req.correlationId,
      });
      return;
    }

    const scopedKey = `${req.method}:${req.baseUrl}${req.path}:${trimmedKey}`;

    try {
      const cached = await store.get(scopedKey);
      if (cached) {
        res.setHeader('X-Idempotent-Replay', 'true');
        res.setHeader('Content-Type', cached.contentType);
        res.status(cached.statusCode).send(cached.body);
        return;
      }
    } catch {
      // Fail open on cache read errors so API requests continue processing
    }

    const originalJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (res.statusCode < 500) {
        void store.set(
          scopedKey,
          {
            statusCode: res.statusCode,
            body: JSON.stringify(body),
            contentType: 'application/json; charset=utf-8',
            storedAt: Date.now(),
            expiresAt: Date.now() + ttlMs,
          },
          ttlMs
        );
      }
      return originalJson(body);
    }) as Response['json'];

    next();
  };
}
