import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

declare global {
  namespace Express {
    interface Request {
      correlationId: string;
    }
  }
}

const SAFE_CORRELATION_ID_REGEX = /^[a-zA-Z0-9._-]{1,64}$/;

export interface StructuredLogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  correlationId: string;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
}

export function extractOrGenerateCorrelationId(rawHeader: string | string[] | undefined): string {
  const candidate = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim();
    if (SAFE_CORRELATION_ID_REGEX.test(trimmed)) {
      return trimmed;
    }
  }
  return crypto.randomUUID();
}

export function logStructured(entry: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify(entry)}\n`);
}

export function correlationLoggerMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const correlationId = extractOrGenerateCorrelationId(req.headers['x-request-id']);
  req.correlationId = correlationId;
  res.setHeader('X-Request-ID', correlationId);

  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const elapsedNs = process.hrtime.bigint() - startedAt;
    const durationMs = Number((Number(elapsedNs) / 1_000_000).toFixed(2));
    const statusCode = res.statusCode;

    const level: StructuredLogEntry['level'] =
      statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info';

    const logEntry: StructuredLogEntry = {
      timestamp: new Date().toISOString(),
      level,
      correlationId,
      method: req.method,
      path: req.originalUrl.split('?')[0],
      statusCode,
      durationMs,
    };

    logStructured(logEntry as unknown as Record<string, unknown>);
  });

  next();
}
