import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createIdempotencyMiddleware } from './server/middleware/idempotency.ts';
import { correlationLoggerMiddleware, logStructured } from './server/middleware/logger.ts';
import { createSlidingWindowRateLimiter } from './server/middleware/rateLimit.ts';
import {
  classifyBlockedIp,
  sanitizeAndValidateDomain,
  SSRFError,
} from './server/security/ssrfGuard.ts';
import { domainCacheService } from './server/services/domainCache.ts';
import { extractResearchDossier } from './server/services/dossierExtractor.ts';
import {
  ALLOWED_EMAIL_TONES,
  draftEmailVariants,
  type EmailTone,
} from './server/services/emailDrafter.ts';
import { GeminiConfigError } from './server/services/geminiClient.ts';
import { leadsStoreService } from './server/services/leadsStore.ts';
import { crawlCompanyDomain } from './server/services/scraper.ts';
import { usageLedgerService } from './server/services/usageLedger.ts';

function buildPageSummaries(sourceUrls: string[], pages: Record<string, string>) {
  return sourceUrls.map((url) => {
    const content = pages[url] ?? '';
    let pathLabel = '/';
    try {
      pathLabel = new URL(url).pathname || '/';
    } catch {
      pathLabel = '/';
    }

    return {
      url,
      path: pathLabel,
      charCount: content.length,
      preview: content.length > 260 ? `${content.slice(0, 260).trim()}...` : content,
      content,
    };
  });
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

async function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const apiRouter = express.Router();

  // Structured JSON request logging + Correlation ID
  apiRouter.use(correlationLoggerMiddleware);

  // Sliding-window rate limit: 30 requests/minute per IP on /api/*
  apiRouter.use(
    createSlidingWindowRateLimiter({
      windowMs: 60_000,
      maxRequests: 30,
    })
  );

  // Bounded JSON parser
  apiRouter.use(express.json({ limit: '100kb' }));

  // Idempotency middleware for POST requests
  apiRouter.use(createIdempotencyMiddleware({ ttlMs: 10 * 60 * 1000 }));

  // Liveness Probe
  apiRouter.get('/health/live', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'alive',
      timestamp: new Date().toISOString(),
    });
  });

  // Readiness Probe
  apiRouter.get('/health/ready', (_req: Request, res: Response) => {
    const ssrfSelfCheck =
      classifyBlockedIp('127.0.0.1') !== null &&
      classifyBlockedIp('169.254.169.254') !== null &&
      classifyBlockedIp('::1') !== null;

    if (!ssrfSelfCheck) {
      res.status(503).json({
        status: 'not_ready',
        uptimeSec: Math.floor(process.uptime()),
        checks: {
          api: 'ok',
          ssrfGuard: 'failed',
        },
      });
      return;
    }

    res.status(200).json({
      status: 'ready',
      uptimeSec: Math.floor(process.uptime()),
      checks: {
        api: 'ok',
        ssrfGuard: 'ok',
      },
    });
  });

  // SSRF Domain Validation Endpoint
  apiRouter.post('/security/validate-domain', async (req: Request, res: Response) => {
    const rawDomain = req.body?.domain;

    try {
      const result = await sanitizeAndValidateDomain(rawDomain);
      res.status(200).json(result);
    } catch (error) {
      if (error instanceof SSRFError) {
        res.status(error.statusCode).json({
          valid: false,
          error: error.message,
          code: error.code,
          domain: error.domain,
          blockedIp: error.blockedIp,
          correlationId: req.correlationId,
        });
        return;
      }

      res.status(500).json({
        valid: false,
        error: 'Unable to validate domain at this time.',
        code: 'INTERNAL_VALIDATION_ERROR',
        correlationId: req.correlationId,
      });
    }
  });

  // Multi-Page Web Research Crawler + 14-Day Domain Cache
  apiRouter.post('/research/crawl', async (req: Request, res: Response) => {
    const rawDomain = req.body?.companyDomain;
    const forceRefresh = req.body?.forceRefresh === true;

    try {
      const validated = await sanitizeAndValidateDomain(rawDomain);
      const result = await domainCacheService.getOrCrawl(
        validated.domain,
        () => crawlCompanyDomain(validated.domain),
        { forceRefresh }
      );

      const pageSummaries = buildPageSummaries(result.sourceUrls, result.pages);

      res.status(200).json({
        domain: result.domain,
        cacheHit: result.cacheHit,
        cachedAt: result.cachedAt,
        sourceUrls: result.sourceUrls,
        pageSummaries,
        durationMs: result.durationMs,
      });
    } catch (error) {
      if (error instanceof SSRFError) {
        res.status(error.statusCode).json({
          valid: false,
          error: error.message,
          code: error.code,
          domain: error.domain,
          blockedIp: error.blockedIp,
          correlationId: req.correlationId,
        });
        return;
      }

      res.status(500).json({
        valid: false,
        error: 'Unable to crawl target company pages at this time.',
        code: 'CRAWL_FAILED',
        correlationId: req.correlationId,
      });
    }
  });

  // Stage 1 LLM: Crawl + Structured Dossier Extraction + Leads Persistence
  apiRouter.post('/research/dossier', async (req: Request, res: Response) => {
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 120) : '';
    const role = typeof req.body?.role === 'string' ? req.body.role.trim().slice(0, 120) : '';
    const companyName =
      typeof req.body?.companyName === 'string' ? req.body.companyName.trim().slice(0, 120) : '';
    const rawDomain = req.body?.companyDomain;
    const forceRefresh = req.body?.forceRefresh === true;

    if (!fullName || !role || !companyName || typeof rawDomain !== 'string' || !rawDomain.trim()) {
      res.status(400).json({
        valid: false,
        error: 'fullName, role, companyName, and companyDomain are all required.',
        code: 'INVALID_DOSSIER_INPUT',
        correlationId: req.correlationId,
      });
      return;
    }

    try {
      const validated = await sanitizeAndValidateDomain(rawDomain);
      const crawlResult = await domainCacheService.getOrCrawl(
        validated.domain,
        () => crawlCompanyDomain(validated.domain),
        { forceRefresh }
      );

      if (crawlResult.sourceUrls.length === 0) {
        res.status(422).json({
          valid: false,
          error: `No readable public HTML content could be extracted from ${validated.domain}. Stage 1 cannot extract signals without grounded source pages.`,
          code: 'NO_CRAWLABLE_PAGES',
          domain: validated.domain,
          correlationId: req.correlationId,
        });
        return;
      }

      const leadId = `lead_${crypto.randomUUID().slice(0, 12)}`;
      const extraction = await extractResearchDossier({
        leadId,
        leadName: fullName,
        role,
        companyName,
        scrapedPages: crawlResult.pages,
        validSourceUrls: crawlResult.sourceUrls,
      });

      const nowIso = new Date().toISOString();
      leadsStoreService.saveLead({
        leadId,
        fullName,
        role,
        companyName,
        companyDomain: crawlResult.domain,
        cacheHit: crawlResult.cacheHit,
        cachedAt: crawlResult.cachedAt,
        crawlDurationMs: crawlResult.durationMs,
        llmDurationMs: extraction.llmDurationMs,
        sourceUrls: crawlResult.sourceUrls,
        pages: crawlResult.pages,
        dossier: extraction.dossier,
        tokenUsage: extraction.tokenUsage,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const pageSummaries = buildPageSummaries(crawlResult.sourceUrls, crawlResult.pages);

      res.status(200).json({
        leadId,
        domain: crawlResult.domain,
        cacheHit: crawlResult.cacheHit,
        cachedAt: crawlResult.cachedAt,
        crawlDurationMs: crawlResult.durationMs,
        llmDurationMs: extraction.llmDurationMs,
        tokenUsage: extraction.tokenUsage,
        dossier: extraction.dossier,
        sourceUrls: crawlResult.sourceUrls,
        pageSummaries,
        droppedUngroundedSignals: extraction.droppedUngroundedSignals,
      });
    } catch (error) {
      if (error instanceof SSRFError) {
        res.status(error.statusCode).json({
          valid: false,
          error: error.message,
          code: error.code,
          domain: error.domain,
          blockedIp: error.blockedIp,
          correlationId: req.correlationId,
        });
        return;
      }

      if (error instanceof GeminiConfigError) {
        res.status(error.statusCode).json({
          valid: false,
          error: error.message,
          code: error.code,
          correlationId: req.correlationId,
        });
        return;
      }

      const rawMsg = error instanceof Error ? error.message : String(error);
      if (rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED')) {
        res.status(502).json({
          valid: false,
          error:
            'Gemini API authentication failed. Please check GEMINI_API_KEY in Settings > Secrets.',
          code: 'GEMINI_AUTH_ERROR',
          correlationId: req.correlationId,
        });
        return;
      }

      if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')) {
        res.status(429).json({
          valid: false,
          error:
            'Gemini API quota limit reached. Please retry shortly or check quota in Settings > Secrets.',
          code: 'GEMINI_QUOTA_EXCEEDED',
          correlationId: req.correlationId,
        });
        return;
      }

      res.status(500).json({
        valid: false,
        error: `Stage 1 dossier extraction failed: ${rawMsg}`,
        code: 'DOSSIER_EXTRACTION_FAILED',
        correlationId: req.correlationId,
      });
    }
  });

  // Stage 2 LLM: Multi-Variant Personalized Email Drafting (Zero Re-Scraping)
  apiRouter.post('/research/drafts', async (req: Request, res: Response) => {
    const leadId =
      typeof req.body?.leadId === 'string' ? req.body.leadId.trim().slice(0, 64) : '';
    const senderValueProp =
      typeof req.body?.senderValueProp === 'string'
        ? req.body.senderValueProp.trim().slice(0, 2000)
        : '';
    const senderCta =
      typeof req.body?.senderCta === 'string' ? req.body.senderCta.trim().slice(0, 300) : '';
    const rawTone = typeof req.body?.tone === 'string' ? req.body.tone.trim() : 'Direct';
    const focusSignal =
      typeof req.body?.focusSignal === 'string'
        ? req.body.focusSignal.trim().slice(0, 400)
        : undefined;

    if (!/^lead_[a-zA-Z0-9-]{4,60}$/.test(leadId)) {
      res.status(400).json({
        valid: false,
        error: 'A valid leadId from Stage 1 research is required.',
        code: 'INVALID_LEAD_ID',
        correlationId: req.correlationId,
      });
      return;
    }

    if (senderValueProp.length < 10 || !senderCta) {
      res.status(400).json({
        valid: false,
        error: 'senderValueProp (at least 10 characters) and senderCta are required.',
        code: 'INVALID_DRAFT_INPUT',
        correlationId: req.correlationId,
      });
      return;
    }

    const tone: EmailTone = ALLOWED_EMAIL_TONES.includes(rawTone as EmailTone)
      ? (rawTone as EmailTone)
      : 'Direct';

    const lead = leadsStoreService.getLead(leadId);
    if (!lead) {
      res.status(404).json({
        valid: false,
        error: `No persisted Stage 1 dossier found for leadId "${leadId}". Run Stage 1 research first.`,
        code: 'LEAD_NOT_FOUND',
        correlationId: req.correlationId,
      });
      return;
    }

    try {
      const result = await draftEmailVariants({
        leadId: lead.leadId,
        fullName: lead.fullName,
        role: lead.role,
        companyName: lead.companyName,
        senderValueProp,
        senderCta,
        dossier: lead.dossier,
        validSourceUrls: lead.sourceUrls,
        tone,
        focusSignal: focusSignal || undefined,
      });

      leadsStoreService.updateLeadDrafts(lead.leadId, {
        drafts: result.drafts,
        draftTokenUsage: result.tokenUsage,
        draftDurationMs: result.durationMs,
        senderValueProp,
        senderCta,
      });

      res.status(200).json({
        leadId: lead.leadId,
        drafts: result.drafts,
        tokenUsage: result.tokenUsage,
        durationMs: result.durationMs,
      });
    } catch (error) {
      if (error instanceof GeminiConfigError) {
        res.status(error.statusCode).json({
          valid: false,
          error: error.message,
          code: error.code,
          correlationId: req.correlationId,
        });
        return;
      }

      const rawMsg = error instanceof Error ? error.message : String(error);
      if (rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED')) {
        res.status(502).json({
          valid: false,
          error:
            'Gemini API authentication failed. Please check GEMINI_API_KEY in Settings > Secrets.',
          code: 'GEMINI_AUTH_ERROR',
          correlationId: req.correlationId,
        });
        return;
      }

      if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')) {
        res.status(429).json({
          valid: false,
          error:
            'Gemini API quota limit reached. Please retry shortly or check quota in Settings > Secrets.',
          code: 'GEMINI_QUOTA_EXCEEDED',
          correlationId: req.correlationId,
        });
        return;
      }

      res.status(500).json({
        valid: false,
        error: `Stage 2 email drafting failed: ${rawMsg}`,
        code: 'EMAIL_DRAFTING_FAILED',
        correlationId: req.correlationId,
      });
    }
  });

  // Live Cache Telemetry Metrics
  apiRouter.get('/metrics/cache', (_req: Request, res: Response) => {
    res.status(200).json(domainCacheService.getCacheStats());
  });

  // Live LLM Token & Cost Usage Ledger Metrics
  apiRouter.get('/metrics/usage', (_req: Request, res: Response) => {
    res.status(200).json(usageLedgerService.getUsageSummary());
  });

  // Malformed JSON error handler inside /api
  apiRouter.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      res.status(400).json({
        valid: false,
        error: 'Malformed JSON request payload.',
        code: 'INVALID_JSON',
        correlationId: req.correlationId,
      });
      return;
    }
    next(err);
  });

  // Unmatched /api/* routes return JSON 404
  apiRouter.use((req: Request, res: Response) => {
    res.status(404).json({
      error: 'API endpoint not found.',
      path: req.originalUrl,
      correlationId: req.correlationId,
    });
  });

  app.use('/api', apiRouter);

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

createApp()
  .then((app) => {
    app.listen(PORT, '0.0.0.0', () => {
      logStructured({
        timestamp: new Date().toISOString(),
        level: 'info',
        event: 'server_started',
        port: PORT,
        mode: IS_PRODUCTION ? 'production' : 'development',
      });
    });
  })
  .catch((error) => {
    logStructured({
      timestamp: new Date().toISOString(),
      level: 'error',
      event: 'server_boot_failed',
      message: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  });
