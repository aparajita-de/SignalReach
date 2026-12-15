import type { NextFunction, Request, Response } from 'express';

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  maxTrackedClients?: number;
}

interface ClientWindow {
  timestamps: number[];
}

export function createSlidingWindowRateLimiter(options: RateLimitOptions) {
  const { windowMs, maxRequests, maxTrackedClients = 5000 } = options;
  const clients = new Map<string, ClientWindow>();

  function pruneExpiredClients(now: number): void {
    const cutoff = now - windowMs;
    for (const [key, entry] of clients.entries()) {
      entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);
      if (entry.timestamps.length === 0) {
        clients.delete(key);
      }
    }
  }

  return function rateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
    const now = Date.now();
    const cutoff = now - windowMs;
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

    if (clients.size >= maxTrackedClients && !clients.has(clientIp)) {
      pruneExpiredClients(now);
      if (clients.size >= maxTrackedClients) {
        const oldestKey = clients.keys().next().value;
        if (oldestKey) {
          clients.delete(oldestKey);
        }
      }
    }

    const record = clients.get(clientIp) ?? { timestamps: [] };
    record.timestamps = record.timestamps.filter((ts) => ts > cutoff);

    if (record.timestamps.length >= maxRequests) {
      const oldestWithinWindow = record.timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldestWithinWindow + windowMs - now) / 1000));

      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', '0');

      res.status(429).json({
        error: 'Too many requests',
        code: 'RATE_LIMIT_EXCEEDED',
        message: `Rate limit of ${maxRequests} requests per ${Math.round(
          windowMs / 1000
        )}s exceeded. Retry in ${retryAfterSec}s.`,
        retryAfterSec,
        correlationId: req.correlationId,
      });
      return;
    }

    record.timestamps.push(now);
    clients.set(clientIp, record);

    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - record.timestamps.length)));

    next();
  };
}
